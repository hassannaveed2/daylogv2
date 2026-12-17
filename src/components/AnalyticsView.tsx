import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  AnalyticsRangeDays,
  formatCompactDate,
  formatDurationMinutes,
  formatHoursDecimal,
  formatWeekdayShort,
  Project,
  shiftDateKey,
  toLocalDateKey,
} from '../types/daylog';

interface AnalyticsViewProps {
  rangeDays: AnalyticsRangeDays;
  onChangeRangeDays: (days: AnalyticsRangeDays) => void;
  filterProjectId: string;
  onChangeFilterProjectId: (projectId: string) => void;
  onOpenDate: (dateKey: string) => void;
}

interface BarTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
}

interface CustomBarTooltipProps {
  active?: boolean;
  label?: string;
  payload?: BarTooltipPayloadItem[];
}

function CustomBarTooltip({ active, label, payload }: CustomBarTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const nonZero = payload.filter((item) => (item.value ?? 0) > 0);
  const total = nonZero.reduce((sum, item) => sum + (item.value ?? 0), 0);

  return (
    <div className="bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#252E3D] rounded-xl px-3.5 py-2.5 shadow-md text-xs">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-[#F1F4F9] dark:border-[#232C3B]">
        <span className="font-semibold text-[#151923] dark:text-[#F1F5F9]">{label}</span>
        <span className="font-mono tabular-nums font-semibold text-[#12B76A]">
          {total.toFixed(1)}h
        </span>
      </div>
      {nonZero.length === 0 ? (
        <span className="text-[#8C95A6] dark:text-[#7B879B]">No hours logged</span>
      ) : (
        <div className="space-y-1">
          {nonZero.map((item) => (
            <div key={String(item.dataKey)} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#5C6475] dark:text-[#A3B0C2]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color || '#12B76A' }}
                />
                <span className="truncate max-w-[140px]">{item.name}</span>
              </span>
              <span className="font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9]">
                {Number(item.value || 0).toFixed(1)}h
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface CustomPieTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: { color?: string; minutes?: number; pct?: number };
  }>;
}

function CustomPieTooltip({ active, payload }: CustomPieTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const minutes = item.payload?.minutes ?? 0;
  const pct = item.payload?.pct ?? 0;

  return (
    <div className="bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#252E3D] rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-[#151923] dark:text-[#F1F5F9] mb-0.5">{item.name}</p>
      <p className="font-mono tabular-nums text-[#5C6475] dark:text-[#A3B0C2]">
        {formatDurationMinutes(minutes)} ({pct}%)
      </p>
    </div>
  );
}

export function AnalyticsView({
  rangeDays,
  onChangeRangeDays,
  filterProjectId,
  onChangeFilterProjectId,
  onOpenDate,
}: AnalyticsViewProps) {
  const { profile, projects, timeEntries, dailyReports, loadingData } = useAuth();
  const { isDark } = useTheme();

  const todayKey = toLocalDateKey();
  const dailyGoalHours = profile?.dailyGoalHours ?? 8;

  const dateKeys = useMemo(() => {
    const keys: string[] = [];
    for (let i = rangeDays - 1; i >= 0; i -= 1) {
      keys.push(shiftDateKey(todayKey, -i));
    }
    return keys;
  }, [rangeDays, todayKey]);

  const dateKeySet = useMemo(() => new Set(dateKeys), [dateKeys]);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const filteredEntries = useMemo(() => {
    return timeEntries.filter((entry) => {
      if (!dateKeySet.has(entry.dateKey)) return false;
      if (filterProjectId !== 'all' && entry.projectId !== filterProjectId) return false;
      return true;
    });
  }, [timeEntries, dateKeySet, filterProjectId]);

  const activeChartProjects = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of filteredEntries) ids.add(entry.projectId);
    return Array.from(ids).map((id) => {
      const p = projectMap.get(id);
      return {
        id,
        name: p?.name || 'Project',
        color: p?.color || '#5B52E5',
      };
    });
  }, [filteredEntries, projectMap]);

  const totalMinutes = useMemo(
    () => filteredEntries.reduce((sum, e) => sum + e.durationMinutes, 0),
    [filteredEntries]
  );

  const activeDaysCount = useMemo(() => {
    const days = new Set<string>();
    for (const entry of filteredEntries) days.add(entry.dateKey);
    return days.size;
  }, [filteredEntries]);

  const dailyAverageMinutes = activeDaysCount > 0 ? Math.round(totalMinutes / activeDaysCount) : 0;

  const submittedReportsInRange = useMemo(
    () =>
      dailyReports.filter((r) => dateKeySet.has(r.dateKey) && r.status === 'submitted').length,
    [dailyReports, dateKeySet]
  );

  const projectDistribution = useMemo(() => {
    const totals = new Map<string, { minutes: number; sessions: number }>();
    for (const entry of filteredEntries) {
      const prev = totals.get(entry.projectId) || { minutes: 0, sessions: 0 };
      totals.set(entry.projectId, {
        minutes: prev.minutes + entry.durationMinutes,
        sessions: prev.sessions + 1,
      });
    }
    return Array.from(totals.entries())
      .map(([projectId, stats]) => {
        const proj = projectMap.get(projectId);
        const hours = Number((stats.minutes / 60).toFixed(2));
        return {
          projectId,
          name: proj?.name || 'Project',
          color: proj?.color || '#5B52E5',
          minutes: stats.minutes,
          hours,
          sessions: stats.sessions,
          pct: totalMinutes > 0 ? Math.round((stats.minutes / totalMinutes) * 100) : 0,
        };
      })
      .sort((a, b) => b.minutes - a.minutes);
  }, [filteredEntries, projectMap, totalMinutes]);

  const topProject = projectDistribution[0] || null;

  const dailyChartData = useMemo(() => {
    const byDate = new Map<string, Map<string, number>>();
    for (const entry of filteredEntries) {
      if (!byDate.has(entry.dateKey)) byDate.set(entry.dateKey, new Map());
      const projBucket = byDate.get(entry.dateKey)!;
      projBucket.set(
        entry.projectId,
        (projBucket.get(entry.projectId) || 0) + entry.durationMinutes
      );
    }

    return dateKeys.map((dateKey) => {
      const row: Record<string, string | number> = {
        dateKey,
        label:
          rangeDays === 7
            ? `${formatWeekdayShort(dateKey)} ${formatCompactDate(dateKey)}`
            : formatCompactDate(dateKey),
      };
      const bucket = byDate.get(dateKey);
      let dayMins = 0;
      for (const proj of activeChartProjects) {
        const mins = bucket?.get(proj.id) || 0;
        dayMins += mins;
        row[proj.id] = Number((mins / 60).toFixed(2));
      }
      row.totalHours = Number((dayMins / 60).toFixed(2));
      return row;
    });
  }, [dateKeys, filteredEntries, activeChartProjects, rangeDays]);

  const reportByDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of dailyReports) map.set(r.dateKey, r.status);
    return map;
  }, [dailyReports]);

  return (
    <div className="space-y-6">
      {/* Filter Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Analytics timeframe"
          className="inline-flex items-center p-1 bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-full self-start"
        >
          {([7, 14, 30] as AnalyticsRangeDays[]).map((days) => (
            <button
              key={days}
              type="button"
              role="tab"
              aria-selected={rangeDays === days}
              onClick={() => onChangeRangeDays(days)}
              className={`px-4 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                rangeDays === days
                  ? 'bg-[#12B76A] text-white'
                  : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Last {days} Days
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="analytics-project-filter" className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
            Project
          </label>
          <select
            id="analytics-project-filter"
            value={filterProjectId}
            onChange={(e) => onChangeFilterProjectId(e.target.value)}
            className="px-3.5 py-2 text-xs sm:text-sm bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-full text-[#151923] dark:text-[#F1F5F9] focus:outline-none focus:border-[#12B76A] cursor-pointer"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Column KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="soft-card p-5">
          <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mb-1">Total Hours ({rangeDays}d)</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#151923] dark:text-[#F1F5F9]">
            {formatHoursDecimal(totalMinutes)}h
          </p>
          <p className="text-xs text-[#5C6475] dark:text-[#A3B0C2] mt-1 tabular-nums">
            {filteredEntries.length} logged sessions
          </p>
        </div>

        <div className="soft-card p-5">
          <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mb-1">Active Day Average</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#151923] dark:text-[#F1F5F9]">
            {formatDurationMinutes(dailyAverageMinutes)}
          </p>
          <p className="text-xs text-[#5C6475] dark:text-[#A3B0C2] mt-1 tabular-nums">
            Across {activeDaysCount} active {activeDaysCount === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="soft-card p-5">
          <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mb-1">Top Focus Project</p>
          <p className="font-display text-xl font-bold text-[#151923] dark:text-[#F1F5F9] truncate">
            {topProject ? topProject.name : '—'}
          </p>
          <p className="text-xs text-[#5C6475] dark:text-[#A3B0C2] mt-1 font-mono tabular-nums">
            {topProject
              ? `${formatDurationMinutes(topProject.minutes)} · ${topProject.pct}% share`
              : 'No time logged yet'}
          </p>
        </div>

        <div className="soft-card p-5">
          <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mb-1">Reports Submitted</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#12B76A]">
            {submittedReportsInRange}
          </p>
          <p className="text-xs text-[#5C6475] dark:text-[#A3B0C2] mt-1 tabular-nums">
            Out of {rangeDays} days in range
          </p>
        </div>
      </section>

      {loadingData ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-96 soft-card animate-pulse" />
          <div className="lg:col-span-5 h-96 soft-card animate-pulse" />
        </div>
      ) : filteredEntries.length === 0 ? (
        <section className="soft-card p-12 text-center">
          <h2 className="font-display text-lg font-semibold text-[#151923] dark:text-[#F1F5F9] mb-2">
            No hours logged in this window yet
          </h2>
          <p className="text-sm text-[#5C6475] dark:text-[#A3B0C2] max-w-md mx-auto mb-6">
            Start tracking time on your projects from the Dashboard and your graphs will
            update automatically.
          </p>
          <button
            type="button"
            onClick={() => onOpenDate(todayKey)}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full transition-colors cursor-pointer"
          >
            <span>Go to Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Daily Stacked Hours Bar Chart */}
          <section className="lg:col-span-7 soft-card p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                  Daily Hours by Project
                </h2>
                <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                  Dashed line marks your {dailyGoalHours}h daily target
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-[#5C6475] dark:text-[#A3B0C2]">
                {formatHoursDecimal(totalMinutes)}h total
              </span>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyChartData}
                  margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#232C3B' : '#F1F4F9'}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: isDark ? '#7B879B' : '#8C95A6', fontSize: 11 }}
                    axisLine={{ stroke: isDark ? '#232C3B' : '#EEF1F6' }}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fill: isDark ? '#7B879B' : '#8C95A6', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="h"
                  />
                  <Tooltip
                    content={<CustomBarTooltip />}
                    cursor={{ fill: isDark ? '#1E2633' : '#F6F8FB', opacity: 0.7 }}
                  />
                  <ReferenceLine
                    y={dailyGoalHours}
                    stroke={isDark ? '#7B879B' : '#8C95A6'}
                    strokeDasharray="4 4"
                    strokeWidth={1}
                  />
                  {activeChartProjects.map((proj, index) => (
                    <Bar
                      key={proj.id}
                      dataKey={proj.id}
                      name={proj.name}
                      stackId="day"
                      fill={proj.color}
                      radius={
                        index === activeChartProjects.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]
                      }
                      maxBarSize={24}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Project Share Donut & Breakdown */}
          <section className="lg:col-span-5 soft-card p-6">
            <div className="pb-4 mb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
              <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                Project Distribution
              </h2>
              <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                Share of tracked time across projects
              </p>
            </div>

            <div className="relative h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={projectDistribution}
                    dataKey="minutes"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={88}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {projectDistribution.map((item) => (
                      <Cell key={item.projectId} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomPieTooltip />} />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono tabular-nums text-xl font-bold text-[#151923] dark:text-[#F1F5F9]">
                  {formatHoursDecimal(totalMinutes)} h
                </span>
                <span className="text-[11px] text-[#8C95A6] dark:text-[#7B879B]">Total</span>
              </div>
            </div>

            <ul className="mt-4 divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
              {projectDistribution.map((item) => (
                <li
                  key={item.projectId}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-[#151923] dark:text-[#F1F5F9] truncate">{item.name}</span>
                  </div>
                  <div className="font-mono tabular-nums text-xs text-[#5C6475] dark:text-[#A3B0C2] shrink-0">
                    {formatDurationMinutes(item.minutes)} · {item.pct}%
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Daily Rhythm & Report Cadence Strip */}
      <section className="soft-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
              Daily Cadence &amp; Report Check-ins
            </h2>
            <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
              Click any date to inspect or update its time logs and daily report
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#5C6475] dark:text-[#A3B0C2]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#12B76A]" />
              Submitted
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F79009]" />
              Draft
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E8ECF2] dark:bg-[#3A465C]" />
              No report
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
          {dailyChartData.map((day) => {
            const dk = String(day.dateKey);
            const hrs = Number(day.totalHours || 0);
            const status = reportByDate.get(dk);
            const dotColor =
              status === 'submitted'
                ? '#12B76A'
                : status === 'draft'
                ? '#F79009'
                : isDark
                ? '#3A465C'
                : '#D0D7E2';

            return (
              <button
                key={dk}
                type="button"
                onClick={() => onOpenDate(dk)}
                className="text-left p-3 rounded-xl border border-[#F1F4F9] dark:border-[#232C3B] hover:border-[#12B76A]/60 bg-[#F9FAFC] dark:bg-[#1A2230] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1 mb-2">
                  <span className="text-xs font-medium text-[#151923] dark:text-[#F1F5F9]">
                    {formatCompactDate(dk)}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                </div>
                <p className="font-mono tabular-nums text-sm font-bold text-[#151923] dark:text-[#F1F5F9]">
                  {hrs.toFixed(1)}h
                </p>
                <p className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] mt-0.5 capitalize">
                  {status || 'Unreported'}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
