import { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock3, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  DailyReport,
  formatDateReadable,
  formatDurationMinutes,
  HistoryFilterMode,
  Project,
  TimeEntry,
} from '../types/daylog';

interface HistoryViewProps {
  filter: HistoryFilterMode;
  onChangeFilter: (next: HistoryFilterMode) => void;
  globalSearchQuery: string;
  onOpenDate: (dateKey: string) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

interface DayArchiveRecord {
  dateKey: string;
  report: DailyReport | null;
  entries: TimeEntry[];
  totalMinutes: number;
}

export function HistoryView({
  filter,
  onChangeFilter,
  globalSearchQuery,
  onOpenDate,
  onNotify,
}: HistoryViewProps) {
  const { projects, timeEntries, dailyReports, loadingData, deleteDailyReport } = useAuth();
  const [localSearch, setLocalSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const records = useMemo<DayArchiveRecord[]>(() => {
    const byDate = new Map<string, DayArchiveRecord>();

    for (const entry of timeEntries) {
      if (!byDate.has(entry.dateKey)) {
        byDate.set(entry.dateKey, {
          dateKey: entry.dateKey,
          report: null,
          entries: [],
          totalMinutes: 0,
        });
      }
      const bucket = byDate.get(entry.dateKey)!;
      bucket.entries.push(entry);
      bucket.totalMinutes += entry.durationMinutes;
    }

    for (const report of dailyReports) {
      if (!byDate.has(report.dateKey)) {
        byDate.set(report.dateKey, {
          dateKey: report.dateKey,
          report,
          entries: [],
          totalMinutes: report.totalMinutes,
        });
      } else {
        byDate.get(report.dateKey)!.report = report;
      }
    }

    return Array.from(byDate.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [timeEntries, dailyReports]);

  const combinedQuery = (localSearch || globalSearchQuery).trim().toLowerCase();

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      if (filter === 'submitted' && rec.report?.status !== 'submitted') return false;
      if (filter === 'draft' && rec.report?.status !== 'draft') return false;
      if (filter === 'blockers' && !rec.report?.blockers?.trim()) return false;

      if (!combinedQuery) return true;
      const summaryMatch = rec.report?.summary.toLowerCase().includes(combinedQuery) ?? false;
      const blockerMatch = rec.report?.blockers.toLowerCase().includes(combinedQuery) ?? false;
      const dateMatch = rec.dateKey.includes(combinedQuery);
      const entryMatch = rec.entries.some((e) => {
        const projName = projectMap.get(e.projectId)?.name.toLowerCase() || '';
        return e.note.toLowerCase().includes(combinedQuery) || projName.includes(combinedQuery);
      });
      return summaryMatch || blockerMatch || dateMatch || entryMatch;
    });
  }, [records, filter, combinedQuery, projectMap]);

  async function handleConfirmDelete(reportId: string) {
    setDeletingId(reportId);
    try {
      await deleteDailyReport(reportId);
      setConfirmDeleteId(null);
      onNotify('Daily report deleted.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete report.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C95A6] dark:text-[#7B879B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter summaries, blockers, or projects..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-full text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] focus:outline-none focus:border-[#12B76A]"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter report history"
          className="inline-flex items-center p-1 bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-full self-start"
        >
          {(
            [
              { id: 'all', label: 'All Days' },
              { id: 'submitted', label: 'Submitted' },
              { id: 'draft', label: 'Drafts' },
              { id: 'blockers', label: 'Has Blockers' },
            ] as ReadonlyArray<{ id: HistoryFilterMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => onChangeFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#12B76A] text-white'
                  : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loadingData ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 soft-card animate-pulse" />
          ))}
        </div>
      ) : filteredRecords.length === 0 ? (
        <section className="soft-card p-12 text-center">
          <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9] mb-1">
            No matching daily reports found
          </h2>
          <p className="text-sm text-[#5C6475] dark:text-[#A3B0C2]">
            {records.length === 0
              ? 'Once you log time or save a daily report, your archive will appear here.'
              : 'Try clearing your search or switching the status filter.'}
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredRecords.map((rec) => {
            const projMap = new Map<
              string,
              {
                totalMinutes: number;
                tasks: Map<string, { label: string; minutes: number; count: number }>;
              }
            >();

            for (const e of rec.entries) {
              if (!projMap.has(e.projectId)) {
                projMap.set(e.projectId, {
                  totalMinutes: 0,
                  tasks: new Map(),
                });
              }
              const bucket = projMap.get(e.projectId)!;
              bucket.totalMinutes += e.durationMinutes;

              const rawLabel = e.note.trim();
              const taskKey = rawLabel
                ? rawLabel.toLowerCase()
                : `__general_${e.entryMode}`;
              const taskLabel =
                rawLabel ||
                (e.entryMode === 'timer' ? 'General timer work' : 'General manual log');

              const existingTask = bucket.tasks.get(taskKey);
              if (existingTask) {
                existingTask.minutes += e.durationMinutes;
                existingTask.count += 1;
              } else {
                bucket.tasks.set(taskKey, {
                  label: taskLabel,
                  minutes: e.durationMinutes,
                  count: 1,
                });
              }
            }

            const projSegments = Array.from(projMap.entries())
              .map(([pid, data]) => ({
                projectId: pid,
                name: projectMap.get(pid)?.name || 'Project',
                color: projectMap.get(pid)?.color || '#5B52E5',
                minutes: data.totalMinutes,
                tasks: Array.from(data.tasks.entries())
                  .map(([key, item]) => ({ key, ...item }))
                  .sort((a, b) => b.minutes - a.minutes),
              }))
              .sort((a, b) => b.minutes - a.minutes);

            const reportId = rec.report?.id || null;
            const isConfirming = reportId !== null && confirmDeleteId === reportId;
            const isDeleting = reportId !== null && deletingId === reportId;

            return (
              <article key={rec.dateKey} className="soft-card p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                      {formatDateReadable(rec.dateKey)}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8C95A6] dark:text-[#7B879B] mt-1">
                      <span className="font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9] font-semibold">
                        {formatDurationMinutes(rec.totalMinutes)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {rec.entries.length}{' '}
                        {rec.entries.length === 1 ? 'session' : 'sessions'}
                      </span>
                      <span aria-hidden="true">·</span>
                      {rec.report?.status === 'submitted' ? (
                        <span className="inline-flex items-center gap-1 text-[#12B76A] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Submitted
                        </span>
                      ) : rec.report?.status === 'draft' ? (
                        <span className="inline-flex items-center gap-1 text-[#F79009] dark:text-[#FBBF24] font-medium">
                          <Clock3 className="w-3.5 h-3.5" />
                          Draft
                        </span>
                      ) : (
                        <span>No report written</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {reportId &&
                      (isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleConfirmDelete(reportId)}
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#D92D20] hover:bg-[#B42318] disabled:opacity-60 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm delete'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-2 text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] bg-[#F6F8FB] dark:bg-[#1E2633] hover:bg-[#EEF1F6] dark:hover:bg-[#283244] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(reportId)}
                          aria-label={`Delete report for ${rec.dateKey}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#D92D20] dark:text-[#F97066] bg-[#FEF3F2] dark:bg-[#F04438]/15 hover:bg-[#FEE4E2] dark:hover:bg-[#F04438]/25 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      ))}

                    <button
                      type="button"
                      onClick={() => onOpenDate(rec.dateKey)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Day</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 space-y-3">
                    <div>
                      <p className="text-xs font-medium text-[#8C95A6] dark:text-[#7B879B] mb-1">Daily Summary</p>
                      <p className="text-sm text-[#151923] dark:text-[#F1F5F9] leading-relaxed whitespace-pre-wrap">
                        {rec.report?.summary?.trim() || 'No summary added for this date.'}
                      </p>
                    </div>

                    {rec.report?.blockers?.trim() && (
                      <div className="pt-2 border-t border-[#F1F4F9] dark:border-[#232C3B]">
                        <p className="text-xs font-medium text-[#D92D20] dark:text-[#F97066] mb-1">Blockers</p>
                        <p className="text-sm text-[#5C6475] dark:text-[#A3B0C2] leading-relaxed whitespace-pre-wrap">
                          {rec.report.blockers}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 lg:border-l lg:border-[#F1F4F9] dark:lg:border-[#232C3B] lg:pl-6">
                    <p className="text-xs font-medium text-[#8C95A6] dark:text-[#7B879B] mb-2.5">
                      Projects &amp; Task Breakdown
                    </p>
                    {projSegments.length === 0 ? (
                      <p className="text-xs text-[#8C95A6] dark:text-[#7B879B]">No time blocks logged</p>
                    ) : (
                      <ul className="space-y-3.5">
                        {projSegments.map((seg) => (
                          <li key={seg.projectId}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: seg.color }}
                                />
                                <span className="font-semibold text-[#151923] dark:text-[#F1F5F9] truncate">
                                  {seg.name}
                                </span>
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-[#151923] dark:text-[#F1F5F9] shrink-0">
                                {formatDurationMinutes(seg.minutes)}
                              </span>
                            </div>

                            {seg.tasks.length > 0 && (
                              <ul className="ml-1.5 pl-3 border-l border-[#EEF1F6] dark:border-[#232C3B] space-y-1.5 mt-1.5">
                                {seg.tasks.map((t) => (
                                  <li
                                    key={t.key}
                                    className="flex items-start justify-between gap-3 text-xs"
                                  >
                                    <span className="text-[#5C6475] dark:text-[#A3B0C2] leading-snug break-words min-w-0">
                                      {t.label}
                                      {t.count > 1 && (
                                        <span className="text-[#8C95A6] dark:text-[#7B879B] ml-1.5 font-mono tabular-nums">
                                          · {t.count}x
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-mono tabular-nums text-[#5C6475] dark:text-[#A3B0C2] shrink-0">
                                      {formatDurationMinutes(t.minutes)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
