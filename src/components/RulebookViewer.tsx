import React, { useState } from 'react';
import {
  BookOpen,
  Search,
  CheckCircle,
  AlertOctagon,
  FileText,
  ShieldCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Rulebook, TournamentClassification } from '../types';
import { CarromDbService } from '../firebase/db';

export const RulebookViewer: React.FC = () => {
  const rulebooks = CarromDbService.getRulebooks();
  const [selectedRulebookId, setSelectedRulebookId] = useState<string>(rulebooks[0]?.id || 'icf-laws-2024');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [classificationFilter, setClassificationFilter] = useState<'all' | TournamentClassification>('all');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'sec-1': true,
    'sec-4': true,
    'sec-5': true,
    'sec-6': true
  });

  const currentBook = rulebooks.find((r) => r.id === selectedRulebookId) || rulebooks[0];

  const toggleSection = (secId: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [secId]: !prev[secId]
    }));
  };

  // Filter sections and laws based on search query
  const filteredSections = currentBook.sections
    .map((sec) => {
      const filteredLaws = sec.laws.filter(
        (law) =>
          law.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          law.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
          law.number.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (law.penalty && law.penalty.toLowerCase().includes(searchQuery.toLowerCase()))
      );
      return {
        ...sec,
        laws: filteredLaws
      };
    })
    .filter((sec) => sec.laws.length > 0 || searchQuery === '');

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-700/80 shadow-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="p-2.5 sm:p-3 bg-red-600/20 border border-red-500/40 rounded-2xl text-red-400 shrink-0">
              <BookOpen className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white">ICF & AICF Rule Engine</h1>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Official Repository
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Authoritative Laws of Carrom, striking regulations, fouls, dues & queen cover rules.
              </p>
            </div>
          </div>

          {/* Classification Tags */}
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-medium">
              ✓ Officially Sanctioned
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/30 font-medium">
              ⚖ Rules-Based
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/30 font-medium">
              🏠 Recreational
            </span>
          </div>
        </div>
      </div>

      {/* Selector & Search Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        {/* Rulebook Picker */}
        <div className="sm:col-span-5">
          <select
            value={selectedRulebookId}
            onChange={(e) => setSelectedRulebookId(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 font-semibold focus:outline-none focus:border-red-500 shadow-sm"
          >
            {rulebooks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} (v{b.version})
              </option>
            ))}
          </select>
        </div>

        {/* Search Bar */}
        <div className="sm:col-span-7 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search carrom laws (e.g., Queen, Cover, Foul, Due, Striker, Powder)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-red-500 shadow-sm"
          />
        </div>
      </div>

      {/* Selected Rulebook Meta Box */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-white text-sm flex items-center gap-2">
            <span>{currentBook.title}</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-amber-400">
              Code: {currentBook.code}
            </span>
          </div>
          <p className="text-slate-400 mt-1 max-w-2xl">{currentBook.summary}</p>
        </div>
        <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto text-[11px] text-slate-400 shrink-0">
          <span>Effective: {currentBook.effectiveYear}</span>
          <span className="text-emerald-400 font-medium">Verified ICF Authenticity</span>
        </div>
      </div>

      {/* Rule Sections Accordions */}
      <div className="space-y-4">
        {filteredSections.map((sec) => {
          const isExpanded = expandedSections[sec.id] !== false;

          return (
            <div
              key={sec.id}
              className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-sm transition-all"
            >
              {/* Section Header */}
              <button
                onClick={() => toggleSection(sec.id)}
                className="w-full px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-2 bg-slate-900/90 hover:bg-slate-800/80 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="text-xs font-mono font-bold text-red-400 bg-red-500/10 px-2 py-0.5 rounded shrink-0">
                    {sec.number}
                  </span>
                  <span className="font-bold text-sm text-slate-100 truncate">{sec.heading}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-400 shrink-0">
                  <span className="text-xs text-slate-500 font-mono whitespace-nowrap">{sec.laws.length} laws</span>
                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </button>

              {/* Laws List */}
              {isExpanded && (
                <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 border-t border-slate-800/80 bg-slate-950/40">
                  {sec.laws.map((law) => (
                    <div
                      key={law.number}
                      className="p-3.5 sm:p-4 rounded-xl bg-slate-900/50 border border-slate-800/70 hover:border-slate-700 transition-all space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex flex-wrap items-center gap-2 font-bold text-xs text-white">
                          <span className="text-amber-400 font-mono">{law.number}:</span>
                          <span>{law.title}</span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{law.text}</p>

                      {law.penalty && (
                        <div className="flex items-center gap-2 pt-1 text-[11px] text-rose-300 bg-rose-950/30 border border-rose-800/40 px-3 py-1.5 rounded-lg">
                          <AlertOctagon className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          <span>
                            <strong className="font-semibold text-rose-200">Penalty / Enforcement:</strong> {law.penalty}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
