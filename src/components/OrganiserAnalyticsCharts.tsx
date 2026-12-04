import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { BarChart3, TrendingUp, Users, IndianRupee } from 'lucide-react';
import { Tournament, TournamentRegistration } from '../types';
import { CarromDbService } from '../firebase/db';

interface OrganiserAnalyticsChartsProps {
  tournaments: Tournament[];
}

type StatusScope = 'all' | 'active' | 'completed';
type RevenueMode = 'per_event' | 'cumulative';

interface RegistrationsDatum {
  label: string;
  fullName: string;
  registered: number;
  openSlots: number;
  capacity: number;
  fillRate: number;
}

interface RevenueDatum {
  dateLabel: string;
  eventName: string;
  revenue: number;
  targetPotential: number;
  entries: number;
  revenueMode: RevenueMode;
}

interface ParticipationDatum {
  monthKey: string;
  label: string;
  entriesAdded: number;
  onlineRegistrations: number;
  tournamentsCount: number;
  cumulativePlayers: number;
}

// Hoisted module-level chart config constants so Recharts v3 internal store never receives fresh object refs on re-render
const BAR_CHART_MARGIN = { top: 8, right: 8, left: -16, bottom: 0 };
const AREA_CHART_MARGIN = { top: 8, right: 8, left: -8, bottom: 0 };
const LINE_CHART_MARGIN = { top: 8, right: 16, left: -12, bottom: 0 };
const AXIS_TICK_STYLE = { fill: '#94a3b8', fontSize: 11 };
const AXIS_LINE_STYLE = { stroke: 'rgba(255,255,255,0.08)' };
const TOOLTIP_CURSOR_STYLE = { fill: 'rgba(255,255,255,0.03)' };
const LEGEND_WRAPPER_STYLE = { fontSize: '11px', color: '#94a3b8', paddingTop: '8px' };
const DOT_AMBER_STYLE = { r: 4, fill: '#f59e0b', strokeWidth: 0 };
const ACTIVE_DOT_AMBER_STYLE = { r: 6 };
const DOT_SKY_STYLE = { r: 3.5, fill: '#38bdf8', strokeWidth: 0 };
const BAR_RADIUS_FLAT: [number, number, number, number] = [0, 0, 0, 0];
const BAR_RADIUS_TOP: [number, number, number, number] = [4, 4, 0, 0];

const formatCurrencyCompact = (value: number): string => {
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)}L`;
  }
  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(0)}k`;
  }
  return `₹${value}`;
};

const formatMonthLabel = (isoOrDate: string): string => {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

const getMonthKey = (isoOrDate: string): string => {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return '2025-01';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const shortenName = (name: string, maxLen = 18): string => {
  if (name.length <= maxLen) return name;
  return `${name.slice(0, maxLen - 1)}…`;
};

interface CustomTooltipProps<T> {
  active?: boolean;
  payload?: Array<{ payload: T }>;
}

const RegistrationsTooltip = memo(({ active, payload }: CustomTooltipProps<RegistrationsDatum>) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-[#0F1218] border border-white/15 rounded-lg p-3 text-xs shadow-xl space-y-1">
      <div className="font-semibold text-white max-w-[220px]">{item.fullName}</div>
      <div className="text-amber-400 tabular-nums">
        Registered: {item.registered} players
      </div>
      <div className="text-slate-400 tabular-nums">
        Open Slots: {item.openSlots} (Max {item.capacity})
      </div>
      <div className="text-emerald-400 font-medium tabular-nums">
        Fill Rate: {item.fillRate}%
      </div>
    </div>
  );
});

const RevenueTooltip = memo(({ active, payload }: CustomTooltipProps<RevenueDatum>) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-[#0F1218] border border-white/15 rounded-lg p-3 text-xs shadow-xl space-y-1">
      <div className="font-semibold text-white max-w-[220px]">{item.eventName}</div>
      <div className="text-slate-400">Schedule: {item.dateLabel}</div>
      <div className="text-emerald-400 font-semibold tabular-nums">
        {item.revenueMode === 'cumulative' ? 'Cumulative' : 'Collected'}: ₹
        {item.revenue.toLocaleString()}
      </div>
      {item.revenueMode === 'per_event' && (
        <div className="text-slate-400 tabular-nums">
          Max Potential: ₹{item.targetPotential.toLocaleString()}
        </div>
      )}
    </div>
  );
});

const ParticipationTooltip = memo(({ active, payload }: CustomTooltipProps<ParticipationDatum>) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-[#0F1218] border border-white/15 rounded-lg p-3 text-xs shadow-xl space-y-1">
      <div className="font-semibold text-white">{item.label}</div>
      <div className="text-amber-400 tabular-nums">
        Cumulative Players: {item.cumulativePlayers.toLocaleString()}
      </div>
      <div className="text-sky-400 tabular-nums">
        Period Entries Added: {item.entriesAdded.toLocaleString()}
      </div>
      <div className="text-slate-400 tabular-nums">
        Events Hosted: {item.tournamentsCount}
      </div>
    </div>
  );
});

const getRegsSignature = (regs: TournamentRegistration[]): string =>
  regs.map((r) => `${r.id}:${r.status}`).join('|');

export const OrganiserAnalyticsCharts: React.FC<OrganiserAnalyticsChartsProps> = ({
  tournaments
}) => {
  const [statusScope, setStatusScope] = useState<StatusScope>('all');
  const [revenueMode, setRevenueMode] = useState<RevenueMode>('per_event');
  const [registrationsMap, setRegistrationsMap] = useState<
    Record<string, TournamentRegistration[]>
  >({});

  // Key subscriptions strictly by sorted unique tournament IDs so property edits don't tear down / re-fire subscriptions in a loop
  const tournamentIdsKey = useMemo(
    () => Array.from(new Set(tournaments.map((t) => t.id))).sort().join(','),
    [tournaments]
  );

  useEffect(() => {
    if (!tournamentIdsKey) return;
    const ids = tournamentIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((id) =>
      CarromDbService.subscribeRegistrations(id, (regs) => {
        setRegistrationsMap((prev) => {
          const prevList = prev[id];
          if (prevList && getRegsSignature(prevList) === getRegsSignature(regs)) {
            return prev;
          }
          return {
            ...prev,
            [id]: regs
          };
        });
      })
    );
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [tournamentIdsKey]);

  const scopedTournaments = useMemo(() => {
    const filtered = tournaments.filter((t) => {
      if (statusScope === 'active') {
        return t.status === 'upcoming' || t.status === 'ongoing';
      }
      if (statusScope === 'completed') {
        return t.status === 'completed';
      }
      return t.status !== 'cancelled';
    });

    return [...filtered].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
  }, [tournaments, statusScope]);

  // 1. Summary KPIs
  const summaryStats = useMemo(() => {
    let totalEntries = 0;
    let totalCapacity = 0;
    let totalRevenue = 0;

    scopedTournaments.forEach((t) => {
      const activeRegs = (registrationsMap[t.id] || []).filter(
        (r) => r.status !== 'rejected'
      );
      const count = Math.max(activeRegs.length, t.registeredCount || 0);
      totalEntries += count;
      totalCapacity += t.maxCapacity || 0;
      totalRevenue += count * (t.entryFee || 0);
    });

    const avgFillRate =
      totalCapacity > 0 ? Math.min(100, Math.round((totalEntries / totalCapacity) * 100)) : 0;

    return {
      tournamentCount: scopedTournaments.length,
      totalEntries,
      totalRevenue,
      avgFillRate
    };
  }, [scopedTournaments, registrationsMap]);

  // 2. Registrations vs Capacity Data (BarChart)
  const registrationsChartData = useMemo<RegistrationsDatum[]>(() => {
    return scopedTournaments.map((t) => {
      const activeRegs = (registrationsMap[t.id] || []).filter(
        (r) => r.status !== 'rejected'
      );
      const registered = Math.max(activeRegs.length, t.registeredCount || 0);
      const openSlots = Math.max(0, (t.maxCapacity || 0) - registered);
      const fillRate =
        t.maxCapacity > 0 ? Math.min(100, Math.round((registered / t.maxCapacity) * 100)) : 0;

      return {
        label: shortenName(t.name, 16),
        fullName: t.name,
        registered,
        openSlots,
        capacity: t.maxCapacity,
        fillRate
      };
    });
  }, [scopedTournaments, registrationsMap]);

  // 3. Revenue Trends Data (AreaChart)
  const revenueChartData = useMemo<RevenueDatum[]>(() => {
    let runningRevenue = 0;
    return scopedTournaments.map((t) => {
      const activeRegs = (registrationsMap[t.id] || []).filter(
        (r) => r.status !== 'rejected'
      );
      const registered = Math.max(activeRegs.length, t.registeredCount || 0);
      const eventRevenue = registered * (t.entryFee || 0);
      runningRevenue += eventRevenue;
      const targetRevenue = (t.maxCapacity || 0) * (t.entryFee || 0);

      return {
        dateLabel: formatMonthLabel(t.startDate),
        eventName: t.name,
        revenue: revenueMode === 'cumulative' ? runningRevenue : eventRevenue,
        targetPotential: targetRevenue,
        entries: registered,
        revenueMode
      };
    });
  }, [scopedTournaments, registrationsMap, revenueMode]);

  // 4. Player Participation Growth Over Time (LineChart)
  const participationChartData = useMemo<ParticipationDatum[]>(() => {
    const bucketMap = new Map<
      string,
      {
        monthKey: string;
        label: string;
        entriesAdded: number;
        onlineRegistrations: number;
        tournamentsCount: number;
      }
    >();

    scopedTournaments.forEach((t) => {
      const monthKey = getMonthKey(t.startDate);
      const existing = bucketMap.get(monthKey) || {
        monthKey,
        label: formatMonthLabel(`${monthKey}-01`),
        entriesAdded: 0,
        onlineRegistrations: 0,
        tournamentsCount: 0
      };

      const activeRegs = (registrationsMap[t.id] || []).filter(
        (r) => r.status !== 'rejected'
      );
      const effectiveEntries = Math.max(activeRegs.length, t.registeredCount || 0);

      existing.entriesAdded += effectiveEntries;
      existing.onlineRegistrations += activeRegs.length;
      existing.tournamentsCount += 1;
      bucketMap.set(monthKey, existing);
    });

    const sortedBuckets = Array.from(bucketMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );

    let cumulativePlayers = 0;
    return sortedBuckets.map((bucket) => {
      cumulativePlayers += bucket.entriesAdded;
      return {
        ...bucket,
        cumulativePlayers
      };
    });
  }, [scopedTournaments, registrationsMap]);

  return (
    <section className="space-y-4">
      {/* Section Header & Scope Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-amber-400" />
            Tournament Analytics &amp; Growth
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live registrations, entry fee revenue, and cumulative player participation across your events.
          </p>
        </div>

        {/* Interactive Scope Tabs */}
        <div
          className="inline-flex items-center p-1 rounded-lg bg-[#12151C] border border-white/[0.08] self-start sm:self-auto overflow-x-auto no-scrollbar max-w-full"
          role="group"
          aria-label="Filter analytics by tournament status"
        >
          {(
            [
              { id: 'all', label: 'All Events' },
              { id: 'active', label: 'Upcoming & Live' },
              { id: 'completed', label: 'Completed' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusScope(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                statusScope === tab.id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="bg-white/[0.08] border border-white/[0.08] rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px">
        <div className="bg-[#12151C] p-3.5 sm:p-4">
          <div className="text-xs text-slate-400">Events in Scope</div>
          <div className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
            {summaryStats.tournamentCount}
          </div>
        </div>
        <div className="bg-[#12151C] p-3.5 sm:p-4">
          <div className="text-xs text-slate-400">Total Player Entries</div>
          <div className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
            {summaryStats.totalEntries.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#12151C] p-3.5 sm:p-4">
          <div className="text-xs text-slate-400">Entry Fee Revenue</div>
          <div className="text-lg sm:text-xl font-bold text-amber-400 mt-1 tabular-nums">
            ₹{summaryStats.totalRevenue.toLocaleString()}
          </div>
        </div>
        <div className="bg-[#12151C] p-3.5 sm:p-4">
          <div className="text-xs text-slate-400">Average Capacity Fill</div>
          <div className="text-lg sm:text-xl font-bold text-emerald-400 mt-1 tabular-nums">
            {summaryStats.avgFillRate}%
          </div>
        </div>
      </div>

      {scopedTournaments.length === 0 ? (
        <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-200">
            No tournaments match this filter
          </div>
          <p className="text-xs text-slate-400">
            Switch to All Events or host a new tournament to visualize registration and revenue metrics.
          </p>
          {statusScope !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusScope('all')}
              className="mt-2 px-3.5 py-2 rounded-lg bg-[#181C25] hover:bg-[#202531] text-slate-200 text-xs font-semibold border border-white/[0.08] transition-colors"
            >
              Show All Events
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Chart 1: Tournament Registrations vs Capacity */}
          <div className="lg:col-span-6 bg-[#12151C] border border-white/[0.08] rounded-xl p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  Tournament Registrations vs Capacity
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Confirmed entries compared against open bracket slots
                </p>
              </div>
            </div>

            <div className="h-56 sm:h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" debounce={150}>
                <BarChart data={registrationsChartData} margin={BAR_CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={AXIS_TICK_STYLE}
                    axisLine={AXIS_LINE_STYLE}
                    tickLine={false}
                  />
                  <YAxis
                    tick={AXIS_TICK_STYLE}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={TOOLTIP_CURSOR_STYLE}
                    content={<RegistrationsTooltip />}
                  />
                  <Legend wrapperStyle={LEGEND_WRAPPER_STYLE} />
                  <Bar
                    dataKey="registered"
                    name="Registered Players"
                    stackId="slots"
                    fill="#f59e0b"
                    radius={BAR_RADIUS_FLAT}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="openSlots"
                    name="Remaining Slots"
                    stackId="slots"
                    fill="#262c3a"
                    radius={BAR_RADIUS_TOP}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Entry Fee Revenue Trends */}
          <div className="lg:col-span-6 bg-[#12151C] border border-white/[0.08] rounded-xl p-4 sm:p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-400" />
                  Entry Fee Revenue Trends
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {revenueMode === 'per_event'
                    ? 'Realized fee collection vs full-capacity potential per event'
                    : 'Cumulative entry fee revenue across tournament schedule'}
                </p>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-md bg-[#0B0D11] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setRevenueMode('per_event')}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    revenueMode === 'per_event'
                      ? 'bg-white/[0.1] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Per Event
                </button>
                <button
                  type="button"
                  onClick={() => setRevenueMode('cumulative')}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    revenueMode === 'cumulative'
                      ? 'bg-white/[0.1] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Cumulative
                </button>
              </div>
            </div>

            <div className="h-56 sm:h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" debounce={150}>
                <AreaChart data={revenueChartData} margin={AREA_CHART_MARGIN}>
                  <defs>
                    <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={AXIS_TICK_STYLE}
                    axisLine={AXIS_LINE_STYLE}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCurrencyCompact}
                    tick={AXIS_TICK_STYLE}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<RevenueTooltip />} />
                  <Legend wrapperStyle={LEGEND_WRAPPER_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name={revenueMode === 'cumulative' ? 'Cumulative Revenue (₹)' : 'Entry Revenue (₹)'}
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#revenueFill)"
                    isAnimationActive={false}
                  />
                  {revenueMode === 'per_event' && (
                    <Area
                      type="monotone"
                      dataKey="targetPotential"
                      name="Full-Capacity Potential (₹)"
                      stroke="#64748b"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      fill="transparent"
                      isAnimationActive={false}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 3: Player Participation Growth Over Time */}
          <div className="lg:col-span-12 bg-[#12151C] border border-white/[0.08] rounded-xl p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
                  Player Participation Growth Over Time
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Monthly tournament entries vs cumulative participating player base across the season
                </p>
              </div>
            </div>

            <div className="h-56 sm:h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" debounce={150}>
                <LineChart data={participationChartData} margin={LINE_CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={AXIS_TICK_STYLE}
                    axisLine={AXIS_LINE_STYLE}
                    tickLine={false}
                  />
                  <YAxis
                    tick={AXIS_TICK_STYLE}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={<ParticipationTooltip />} />
                  <Legend wrapperStyle={LEGEND_WRAPPER_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="cumulativePlayers"
                    name="Cumulative Player Participation"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={DOT_AMBER_STYLE}
                    activeDot={ACTIVE_DOT_AMBER_STYLE}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="entriesAdded"
                    name="Monthly Entries"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={DOT_SKY_STYLE}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
