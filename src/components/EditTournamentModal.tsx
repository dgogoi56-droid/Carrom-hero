import React, { useEffect, useState } from 'react';
import {
  X,
  Pencil,
  CheckCircle2,
  AlertCircle,
  Bell,
  Trophy
} from 'lucide-react';
import {
  Tournament,
  TournamentCategory,
  TournamentClassification,
  TournamentFormat
} from '../types';
import { CarromDbService } from '../firebase/db';

interface EditTournamentModalProps {
  tournament: Tournament;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updated: Tournament) => void;
}

const ALL_CATEGORIES: TournamentCategory[] = [
  "Men's Singles",
  "Women's Singles",
  "Men's Doubles",
  "Women's Doubles",
  "Mixed Doubles",
  "Junior Singles",
  "Junior Doubles",
  "Team Championship",
  "Open Category"
];

export const EditTournamentModal: React.FC<EditTournamentModalProps> = ({
  tournament,
  isOpen,
  onClose,
  onSaved
}) => {
  const [name, setName] = useState(tournament.name);
  const [status, setStatus] = useState<Tournament['status']>(tournament.status);
  const [venue, setVenue] = useState(tournament.venue);
  const [city, setCity] = useState(tournament.city);
  const [state, setState] = useState(tournament.state);
  const [contactPhone, setContactPhone] = useState(tournament.contactPhone);
  const [startDate, setStartDate] = useState(tournament.startDate);
  const [endDate, setEndDate] = useState(tournament.endDate);
  const [registrationDeadline, setRegistrationDeadline] = useState(
    tournament.registrationDeadline
  );
  const [entryFee, setEntryFee] = useState(tournament.entryFee);
  const [prizePool, setPrizePool] = useState(tournament.prizePool);
  const [maxCapacity, setMaxCapacity] = useState(tournament.maxCapacity);
  const [format, setFormat] = useState<TournamentFormat>(tournament.format);
  const [classification, setClassification] = useState<TournamentClassification>(
    tournament.classification
  );
  const [rulebookVersion, setRulebookVersion] = useState(tournament.rulebookVersion);
  const [categories, setCategories] = useState<TournamentCategory[]>(
    tournament.categories.length > 0 ? tournament.categories : ["Men's Singles"]
  );
  const [description, setDescription] = useState(tournament.description || '');
  const [notifyUsers, setNotifyUsers] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(tournament.name);
    setStatus(tournament.status);
    setVenue(tournament.venue);
    setCity(tournament.city);
    setState(tournament.state);
    setContactPhone(tournament.contactPhone);
    setStartDate(tournament.startDate);
    setEndDate(tournament.endDate);
    setRegistrationDeadline(tournament.registrationDeadline);
    setEntryFee(tournament.entryFee);
    setPrizePool(tournament.prizePool);
    setMaxCapacity(tournament.maxCapacity);
    setFormat(tournament.format);
    setClassification(tournament.classification);
    setRulebookVersion(tournament.rulebookVersion);
    setCategories(
      tournament.categories.length > 0 ? tournament.categories : ["Men's Singles"]
    );
    setDescription(tournament.description || '');
    setNotifyUsers(false);
    setError(null);
  }, [isOpen, tournament.id]);

  if (!isOpen) return null;

  const handleToggleCategory = (cat: TournamentCategory) => {
    if (categories.includes(cat)) {
      if (categories.length > 1) {
        setCategories(categories.filter((c) => c !== cat));
      }
    } else if (categories.length < 15) {
      setCategories([...categories, cat]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Tournament title is required.');
      return;
    }

    setError(null);
    setIsSaving(true);

    const parsedPrize = Math.max(0, Number(prizePool) || 0);
    const updates: Partial<Tournament> = {
      name: trimmedName.slice(0, 200),
      description: description.trim().slice(0, 2000),
      venue: venue.trim().slice(0, 200),
      city: city.trim().slice(0, 80),
      state: state.trim().slice(0, 80),
      contactPhone: contactPhone.trim().slice(0, 40),
      startDate,
      endDate,
      registrationDeadline,
      entryFee: Math.max(0, Number(entryFee) || 0),
      prizePool: parsedPrize,
      prizeBreakdown: {
        first: Math.round(parsedPrize * 0.5),
        second: Math.round(parsedPrize * 0.25),
        third: Math.round(parsedPrize * 0.15),
        trophy: tournament.prizeBreakdown?.trophy ?? true,
        certificates: tournament.prizeBreakdown?.certificates ?? true
      },
      maxCapacity: Math.max(4, Number(maxCapacity) || 64),
      categories,
      format,
      classification,
      rulebookVersion,
      status
    };

    try {
      await CarromDbService.updateTournament(tournament.id, updates, { notifyUsers });
      onSaved?.({ ...tournament, ...updates });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save tournament updates.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#12151C] border border-white/10 rounded-2xl max-w-2xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl my-auto max-h-[94dvh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
              <Pencil className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-white">Modify Tournament Details</h3>
              <p className="text-xs text-slate-400 truncate">{tournament.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            aria-label="Close edit tournament modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-4 text-xs">
          {error && (
            <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-slate-300 font-semibold mb-1">
                  Tournament Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Event Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Tournament['status'])}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="ongoing">Ongoing / Live</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Venue Name &amp; Hall</label>
              <input
                type="text"
                required
                maxLength={200}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Organiser Phone</label>
              <input
                type="text"
                required
                maxLength={40}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">City</label>
              <input
                type="text"
                required
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">State / Province</label>
              <input
                type="text"
                required
                maxLength={80}
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Tournament Dates</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Registration Deadline
              </label>
              <input
                type="date"
                value={registrationDeadline}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:col-span-2">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Entry Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={entryFee}
                  onChange={(e) => setEntryFee(Number(e.target.value))}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Prize Pool (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={prizePool}
                  onChange={(e) => setPrizePool(Number(e.target.value))}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Max Capacity</label>
                <input
                  type="number"
                  min={4}
                  max={1024}
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(Number(e.target.value))}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Tournament Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              >
                <option value="single_elimination">Single Elimination Knockout</option>
                <option value="double_elimination">Double Elimination</option>
                <option value="round_robin">Round Robin League</option>
                <option value="group_knockout">Group Stage + Knockout</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Classification &amp; Ruleset
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value as TournamentClassification)}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="official_sanctioned">Official (AICF)</option>
                  <option value="rules_based">Rules-Based (ICF)</option>
                  <option value="recreational">Recreational / Club</option>
                </select>
                <select
                  value={rulebookVersion}
                  onChange={(e) => setRulebookVersion(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="ICF-2024-V3">ICF 8th Edition (2024)</option>
                  <option value="AICF-REG-2024">AICF National Regulations</option>
                  <option value="REC-CLUB-HOUSE">Recreational Club House</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Event Categories</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CATEGORIES.map((cat) => {
                const selected = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleToggleCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      selected
                        ? 'bg-amber-500 border-amber-400 text-slate-950'
                        : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {selected ? '✓ ' : ''}
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Description &amp; Player Guidelines
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#0B0D11] border border-white/10 rounded-lg p-3 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <label className="flex items-center gap-2.5 bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={notifyUsers}
              onChange={(e) => setNotifyUsers(e.target.checked)}
              className="rounded border-white/20 bg-slate-900 text-amber-500 focus:ring-amber-500"
            />
            <Bell className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-[11px] text-slate-300">
              Broadcast an announcement to all users that tournament venue, dates, or details were updated
            </span>
          </label>

          <div className="pt-3 border-t border-white/[0.08] flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/[0.05] border border-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-lg text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isSaving ? 'Saving Changes...' : 'Save Tournament Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
