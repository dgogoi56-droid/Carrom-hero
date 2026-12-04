import React, { useState } from 'react';
import {
  X,
  Clock,
  MapPin,
  CheckCircle2,
  Calendar,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Radio,
  Gamepad2
} from 'lucide-react';
import { UserProfile } from '../types';
import { CarromDbService } from '../firebase/db';

interface PlayerAvailabilityModalProps {
  player: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updated: UserProfile) => void;
}

export const PlayerAvailabilityModal: React.FC<PlayerAvailabilityModalProps> = ({
  player,
  isOpen,
  onClose,
  onSaved
}) => {
  if (!isOpen) return null;

  const [isAvailable, setIsAvailable] = useState<boolean>(player.isAvailable ?? true);
  const [selectedDay, setSelectedDay] = useState<'today' | 'tomorrow' | 'weekend'>('today');
  const [startTime, setStartTime] = useState<string>(player.availableFrom || '18:00');
  const [endTime, setEndTime] = useState<string>(player.availableUntil || '21:00');
  const [customText, setCustomText] = useState<string>(player.availableTimeSlot || '');
  const [venue, setVenue] = useState<string>(player.availabilityVenue || player.club || '');
  const [gamePreference, setGamePreference] = useState<'Singles' | 'Doubles' | 'Any'>(
    player.availabilityGamePreference || 'Any'
  );
  const [note, setNote] = useState<string>(player.availabilityNote || '');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Helper to format 24h string to 12h AM/PM
  const formatTime12h = (time24: string): string => {
    if (!time24) return '';
    const [hStr, mStr] = time24.split(':');
    const h = parseInt(hStr, 10);
    const m = mStr || '00';
    if (isNaN(h)) return time24;
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${period}`;
  };

  // Compute live formatted time string
  const getComputedTimeSlot = (): string => {
    if (!isAvailable) return 'Not Available';
    if (customText.trim()) return customText.trim();
    const dayLabel =
      selectedDay === 'today' ? 'Today' : selectedDay === 'tomorrow' ? 'Tomorrow' : 'This Weekend';
    if (startTime && endTime) {
      return `${dayLabel}, ${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
    } else if (endTime) {
      return `${dayLabel} until ${formatTime12h(endTime)}`;
    } else if (startTime) {
      return `${dayLabel} from ${formatTime12h(startTime)}`;
    }
    return `${dayLabel} (Flexible)`;
  };

  // Presets
  const applyPreset = (preset: 'next1h' | 'next2h' | 'evening' | 'tonight' | 'tomorrowMorning') => {
    setIsAvailable(true);
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');

    if (preset === 'next1h') {
      setSelectedDay('today');
      const start = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const endH = (now.getHours() + 1) % 24;
      const end = `${pad(endH)}:${pad(now.getMinutes())}`;
      setStartTime(start);
      setEndTime(end);
      setCustomText(`Today until ${formatTime12h(end)} (Next 1 hour)`);
    } else if (preset === 'next2h') {
      setSelectedDay('today');
      const start = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const endH = (now.getHours() + 2) % 24;
      const end = `${pad(endH)}:${pad(now.getMinutes())}`;
      setStartTime(start);
      setEndTime(end);
      setCustomText(`Today until ${formatTime12h(end)} (Next 2 hours)`);
    } else if (preset === 'evening') {
      setSelectedDay('today');
      setStartTime('17:00');
      setEndTime('20:00');
      setCustomText('Today, 5:00 PM – 8:00 PM');
    } else if (preset === 'tonight') {
      setSelectedDay('today');
      setStartTime('20:00');
      setEndTime('23:00');
      setCustomText('Tonight, 8:00 PM – 11:00 PM');
    } else if (preset === 'tomorrowMorning') {
      setSelectedDay('tomorrow');
      setStartTime('09:00');
      setEndTime('12:00');
      setCustomText('Tomorrow, 9:00 AM – 12:00 PM');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveSuccess(false);

    const timeSlot = getComputedTimeSlot();
    const payload: Partial<UserProfile> = {
      isAvailable,
      availableTimeSlot: isAvailable ? timeSlot : '',
      availableFrom: isAvailable ? startTime : '',
      availableUntil: isAvailable ? endTime : '',
      availabilityVenue: isAvailable ? venue.trim() : '',
      availabilityGamePreference: isAvailable ? gamePreference : 'Any',
      availabilityNote: isAvailable ? note.trim() : '',
      availabilityUpdatedAt: new Date().toISOString()
    };

    try {
      await CarromDbService.updatePlayerAvailability(player.uid, payload);
      setSaveSuccess(true);
      if (onSaved) {
        onSaved({
          ...player,
          ...payload
        });
      }
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      console.error('Failed to update player availability:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTurnOff = async () => {
    setIsSaving(true);
    const payload: Partial<UserProfile> = {
      isAvailable: false,
      availableTimeSlot: '',
      availableFrom: '',
      availableUntil: '',
      availabilityUpdatedAt: new Date().toISOString()
    };
    try {
      await CarromDbService.updatePlayerAvailability(player.uid, payload);
      setIsAvailable(false);
      setSaveSuccess(true);
      if (onSaved) {
        onSaved({
          ...player,
          ...payload
        });
      }
      setTimeout(() => {
        onClose();
      }, 500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-[#12151C] border border-white/15 rounded-2xl max-w-lg w-full p-4 sm:p-6 text-slate-100 shadow-2xl relative my-auto animate-in zoom-in-95 max-h-[92dvh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          aria-label="Close availability settings"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              Playing Availability & Match Time
            </h3>
            <p className="text-xs text-slate-400">
              Let other registered players and organisers know when you are free to play.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-4 text-xs">
          {/* Main Availability Toggle Card */}
          <div
            onClick={() => setIsAvailable(!isAvailable)}
            className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
              isAvailable
                ? 'bg-emerald-950/30 border-emerald-500/40'
                : 'bg-slate-900/60 border-white/10'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    isAvailable ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                  }`}
                />
                <span className="font-bold text-sm text-white">
                  {isAvailable ? 'Available to Play' : 'Unavailable / Busy'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isAvailable
                  ? 'Your profile shows you as ready for matches with the specific time below.'
                  : 'You will appear offline and won’t receive match invitations.'}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsAvailable(!isAvailable);
              }}
              className="text-slate-300 hover:text-white shrink-0"
              aria-label="Toggle availability"
            >
              {isAvailable ? (
                <ToggleRight className="w-8 h-8 text-emerald-400" />
              ) : (
                <ToggleLeft className="w-8 h-8 text-slate-500" />
              )}
            </button>
          </div>

          {/* Availability Details (Only visible when toggled ON) */}
          {isAvailable && (
            <div className="space-y-4 animate-in fade-in-50 duration-200">
              {/* Quick Presets */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Quick Time Presets
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset('next1h')}
                    className="p-2 rounded-lg bg-[#181C25] hover:bg-[#202532] border border-white/10 hover:border-amber-400/40 text-left transition-colors"
                  >
                    <div className="font-semibold text-white text-[11px]">Next 1 Hour</div>
                    <div className="text-[10px] text-slate-400">Quick practice</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('next2h')}
                    className="p-2 rounded-lg bg-[#181C25] hover:bg-[#202532] border border-white/10 hover:border-amber-400/40 text-left transition-colors"
                  >
                    <div className="font-semibold text-white text-[11px]">Next 2 Hours</div>
                    <div className="text-[10px] text-slate-400">Full match session</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('evening')}
                    className="p-2 rounded-lg bg-[#181C25] hover:bg-[#202532] border border-white/10 hover:border-amber-400/40 text-left transition-colors"
                  >
                    <div className="font-semibold text-white text-[11px]">This Evening</div>
                    <div className="text-[10px] text-slate-400">5:00 PM – 8:00 PM</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('tonight')}
                    className="p-2 rounded-lg bg-[#181C25] hover:bg-[#202532] border border-white/10 hover:border-amber-400/40 text-left transition-colors"
                  >
                    <div className="font-semibold text-white text-[11px]">Tonight</div>
                    <div className="text-[10px] text-slate-400">8:00 PM – 11:00 PM</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('tomorrowMorning')}
                    className="p-2 rounded-lg bg-[#181C25] hover:bg-[#202532] border border-white/10 hover:border-amber-400/40 text-left transition-colors col-span-2 sm:col-span-2"
                  >
                    <div className="font-semibold text-white text-[11px]">Tomorrow Morning</div>
                    <div className="text-[10px] text-slate-400">9:00 AM – 12:00 PM weekend slot</div>
                  </button>
                </div>
              </div>

              {/* Day & Specific Time Hours */}
              <div className="p-3.5 rounded-xl bg-[#181C25] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">Specific Day & Hours</span>
                  <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/10">
                    {(['today', 'tomorrow', 'weekend'] as const).map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          setSelectedDay(day);
                          setCustomText('');
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                          selectedDay === day
                            ? 'bg-amber-500 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {day === 'weekend' ? 'Weekend' : day}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">From Time</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        setCustomText('');
                      }}
                      className="w-full bg-[#12151C] border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Until Time</label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        setCustomText('');
                      }}
                      className="w-full bg-[#12151C] border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Custom Label Override (Optional) */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Display Label / Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="e.g. Today, 6:00 PM – 9:00 PM (or leave blank to auto-format)"
                    className="w-full bg-[#12151C] border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400 placeholder:text-slate-600"
                  />
                </div>

                {/* Live Preview Box */}
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider block">
                      Preview on your card
                    </span>
                    <span className="text-xs font-semibold text-white truncate block">
                      🟢 Available to Play • {getComputedTimeSlot()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Venue & Game Preference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-500" />
                    Board Venue / Club
                  </label>
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Dadar Club / Home Board"
                    className="w-full bg-[#181C25] border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 flex items-center gap-1">
                    <Gamepad2 className="w-3 h-3 text-slate-500" />
                    Format Preference
                  </label>
                  <select
                    value={gamePreference}
                    onChange={(e) => setGamePreference(e.target.value as 'Singles' | 'Doubles' | 'Any')}
                    className="w-full bg-[#181C25] border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                  >
                    <option value="Any">Any Format (Singles or Doubles)</option>
                    <option value="Singles">Singles Only (1v1)</option>
                    <option value="Doubles">Doubles Only (2v2)</option>
                  </select>
                </div>
              </div>

              {/* Note / Equipment */}
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Note to Players / Challengers (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Looking for 3 boards ICF practice, tournament approved striker ready"
                  maxLength={180}
                  className="w-full bg-[#181C25] border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
            {player.isAvailable ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleTurnOff}
                className="px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold text-xs transition-colors"
              >
                Go Offline
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-slate-400 hover:text-white font-medium text-xs transition-colors"
              >
                Cancel
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-slate-400 hover:text-white font-medium text-xs transition-colors"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all flex items-center gap-1.5 shadow-lg shadow-amber-500/20 disabled:opacity-50"
              >
                {saveSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-950" />
                    Updated!
                  </>
                ) : isSaving ? (
                  'Saving...'
                ) : (
                  'Save Availability'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
