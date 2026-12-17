import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Pencil,
  Play,
  Plus,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  ActiveTimerDraft,
  formatCompactDate,
  formatDurationMinutes,
  formatHoursDecimal,
  formatShortDate,
  formatWeekdayShort,
  PROJECT_COLOR_PALETTE,
  Project,
  ReportStatus,
  shiftDateKey,
  Task,
  TimeEntry,
  toLocalDateKey,
  VALIDATION_LIMITS,
} from '../types/daylog';
import { ProjectColorPicker } from './ProjectColorPicker';
import { TimeTrackerCard } from './TimeTrackerCard';

interface TodayViewProps {
  selectedDateKey: string;
  selectedProjectFilter: string | 'all';
  searchQuery: string;
  onClearProjectFilter: () => void;
  onOpenHistory: () => void;
  onOpenTasks: () => void;
  onTrackTask: (task: Task) => void;
  activeTimer: ActiveTimerDraft;
  timerDisplayMs: number;
  onStartTimer: (projectId: string, note: string, dateKey: string) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onDiscardTimer: () => void;
  onUpdateTimerMeta: (patch: { projectId?: string; note?: string }) => void;
  onCommitTimer: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

const WEEKLY_BAR_COLORS = [
  '#5B52E5',
  '#F79009',
  '#EAB308',
  '#12B76A',
  '#2E90FA',
  '#12B76A',
  '#5B52E5',
];

export function TodayView({
  selectedDateKey,
  selectedProjectFilter,
  searchQuery,
  onClearProjectFilter,
  onOpenHistory,
  onOpenTasks,
  onTrackTask,
  activeTimer,
  timerDisplayMs,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onDiscardTimer,
  onUpdateTimerMeta,
  onCommitTimer,
  onNotify,
}: TodayViewProps) {
  const {
    projects,
    timeEntries,
    dailyReports,
    tasks,
    loadingData,
    createProject,
    addTimeEntry,
    updateTimeEntry,
    deleteTimeEntry,
    saveDailyReport,
    deleteDailyReport,
    createTask,
    updateTaskStatus,
  } = useAuth();
  const { isDark } = useTheme();

  const [timesheetScope, setTimesheetScope] = useState<'day' | 'all'>('day');
  const [chartScope, setChartScope] = useState<'day' | 'weekly' | '14d'>('day');
  const [taskBucketTab, setTaskBucketTab] = useState<'pending' | 'upcoming' | 'overdue'>('pending');
  const [rightCardTab, setRightCardTab] = useState<'report' | 'tasks' | 'actions'>('report');
  const [confirmDeleteReport, setConfirmDeleteReport] = useState(false);
  const [deletingReport, setDeletingReport] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskProjectId, setQuickTaskProjectId] = useState('');
  const [addingQuickTask, setAddingQuickTask] = useState(false);

  // Add project modal state
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjArea, setNewProjArea] = useState('');
  const [newProjColor, setNewProjColor] = useState(PROJECT_COLOR_PALETTE[0].hex);
  const [creatingProj, setCreatingProj] = useState(false);

  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const dayEntries = useMemo(
    () => timeEntries.filter((e) => e.dateKey === selectedDateKey),
    [timeEntries, selectedDateKey]
  );

  const totalMinutesSelectedDay = useMemo(
    () => dayEntries.reduce((sum, item) => sum + item.durationMinutes, 0),
    [dayEntries]
  );

  // Filtered entries for the Timesheet table (all matching entries, scrollable)
  const timesheetEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return timeEntries.filter((entry) => {
      if (timesheetScope === 'day' && entry.dateKey !== selectedDateKey) return false;
      if (selectedProjectFilter !== 'all' && entry.projectId !== selectedProjectFilter) {
        return false;
      }
      if (q) {
        const projName = projectMap.get(entry.projectId)?.name.toLowerCase() || '';
        const noteMatch = entry.note.toLowerCase().includes(q);
        if (!projName.includes(q) && !noteMatch && !entry.dateKey.includes(q)) return false;
      }
      return true;
    });
  }, [timeEntries, timesheetScope, selectedDateKey, selectedProjectFilter, searchQuery, projectMap]);

  // Chart data synced to selectedDateKey and chosen scope (Day / Weekly / 14d)
  const todayKey = toLocalDateKey();
  const windowDaysCount = chartScope === 'weekly' ? 6 : chartScope === '14d' ? 14 : 1;

  const chartDateKeys = useMemo(() => {
    const anchor = selectedDateKey || todayKey;
    if (chartScope === 'day') return [anchor];
    const keys: string[] = [];
    for (let i = windowDaysCount - 1; i >= 0; i -= 1) {
      keys.push(shiftDateKey(anchor, -i));
    }
    return keys;
  }, [chartScope, windowDaysCount, selectedDateKey, todayKey]);

  const barChartData = useMemo(() => {
    if (chartScope === 'day') {
      const totalsByProject = new Map<string, number>();
      for (const entry of dayEntries) {
        if (selectedProjectFilter !== 'all' && entry.projectId !== selectedProjectFilter) continue;
        totalsByProject.set(
          entry.projectId,
          (totalsByProject.get(entry.projectId) || 0) + entry.durationMinutes
        );
      }
      return Array.from(totalsByProject.entries())
        .map(([projectId, mins]) => {
          const proj = projectMap.get(projectId);
          const hours = Number((mins / 60).toFixed(2));
          const shortName =
            (proj?.name || 'Project').length > 12
              ? `${(proj?.name || 'Project').slice(0, 11)}…`
              : proj?.name || 'Project';
          return {
            key: projectId,
            label: shortName,
            fullLabel: proj?.name || 'Project',
            hours,
            hoursLabel: hours > 0 ? `${hours.toFixed(1)}h` : '',
            color: proj?.color || '#12B76A',
          };
        })
        .sort((a, b) => b.hours - a.hours);
    }

    const totals = new Map<string, number>();
    for (const entry of timeEntries) {
      if (selectedProjectFilter !== 'all' && entry.projectId !== selectedProjectFilter) continue;
      totals.set(entry.dateKey, (totals.get(entry.dateKey) || 0) + entry.durationMinutes);
    }

    return chartDateKeys.map((dk, idx) => {
      const mins = totals.get(dk) || 0;
      const hours = Number((mins / 60).toFixed(2));
      return {
        key: dk,
        label: chartScope === 'weekly' ? formatWeekdayShort(dk) : formatCompactDate(dk),
        fullLabel: formatShortDate(dk),
        hours,
        hoursLabel: hours > 0 ? `${hours.toFixed(1)}h` : '',
        color: WEEKLY_BAR_COLORS[idx % WEEKLY_BAR_COLORS.length],
      };
    });
  }, [
    chartScope,
    dayEntries,
    timeEntries,
    chartDateKeys,
    selectedProjectFilter,
    projectMap,
  ]);

  const windowTotalMinutes = useMemo(() => {
    const keys = new Set(chartDateKeys);
    return timeEntries
      .filter((e) => {
        if (!keys.has(e.dateKey)) return false;
        if (selectedProjectFilter !== 'all' && e.projectId !== selectedProjectFilter) return false;
        return true;
      })
      .reduce((sum, e) => sum + e.durationMinutes, 0);
  }, [chartDateKeys, timeEntries, selectedProjectFilter]);

  // Donut distribution data synced to selectedDateKey / chart window
  const donutData = useMemo(() => {
    const keys = new Set(chartDateKeys);
    const totals = new Map<string, number>();
    for (const entry of timeEntries) {
      if (!keys.has(entry.dateKey)) continue;
      if (selectedProjectFilter !== 'all' && entry.projectId !== selectedProjectFilter) continue;
      totals.set(entry.projectId, (totals.get(entry.projectId) || 0) + entry.durationMinutes);
    }
    return Array.from(totals.entries())
      .map(([projectId, minutes]) => {
        const proj = projectMap.get(projectId);
        return {
          projectId,
          name: proj?.name || 'Project',
          color: proj?.color || '#5B52E5',
          minutes,
          hours: Number((minutes / 60).toFixed(1)),
        };
      })
      .sort((a, b) => b.minutes - a.minutes);
  }, [chartDateKeys, timeEntries, projectMap, selectedProjectFilter]);

  const donutTotalMinutes = useMemo(
    () => donutData.reduce((sum, item) => sum + item.minutes, 0),
    [donutData]
  );

  // Daily report composer state
  const currentReport = useMemo(
    () => dailyReports.find((r) => r.dateKey === selectedDateKey) || null,
    [dailyReports, selectedDateKey]
  );
  const [summary, setSummary] = useState('');
  const [blockers, setBlockers] = useState('');
  const [dirty, setDirty] = useState(false);
  const [savingReport, setSavingReport] = useState(false);

  useEffect(() => {
    setDirty(false);
    setConfirmDeleteReport(false);
    setSummary(currentReport?.summary || '');
    setBlockers(currentReport?.blockers || '');
  }, [selectedDateKey]);

  useEffect(() => {
    if (!dirty) {
      setSummary(currentReport?.summary || '');
      setBlockers(currentReport?.blockers || '');
    }
  }, [currentReport?.summary, currentReport?.blockers, dirty]);

  // Inline time entry editing
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editProjectId, setEditProjectId] = useState('');
  const [editMinutes, setEditMinutes] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  function startEditEntry(entry: TimeEntry) {
    setEditingEntryId(entry.id);
    setEditProjectId(entry.projectId);
    setEditMinutes(String(entry.durationMinutes));
    setEditNote(entry.note);
  }

  async function saveEditEntry(entry: TimeEntry) {
    const mins = parseInt(editMinutes, 10);
    if (!Number.isFinite(mins) || mins < 1 || mins > VALIDATION_LIMITS.MAX_DURATION_MINUTES) {
      onNotify('Minutes must be between 1 and 1440.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await updateTimeEntry(entry.id, {
        projectId: editProjectId || entry.projectId,
        dateKey: entry.dateKey,
        durationMinutes: mins,
        note: editNote,
      });
      setEditingEntryId(null);
      onNotify('Time entry updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update entry.', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteEntry(entryId: string) {
    try {
      await deleteTimeEntry(entryId);
      onNotify('Time entry removed.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete entry.', 'error');
    }
  }

  async function handleSaveReport(nextStatus: ReportStatus) {
    if (nextStatus === 'submitted' && !summary.trim() && dayEntries.length === 0) {
      onNotify('Add a brief summary or log time before submitting.', 'error');
      return;
    }
    setSavingReport(true);
    try {
      await saveDailyReport({
        dateKey: selectedDateKey,
        summary,
        blockers,
        status: nextStatus,
        totalMinutes: totalMinutesSelectedDay,
      });
      setDirty(false);
      onNotify(
        nextStatus === 'submitted' ? 'Daily report submitted.' : 'Daily report draft saved.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save report.', 'error');
    } finally {
      setSavingReport(false);
    }
  }

  async function handleDeleteCurrentReport() {
    if (!currentReport) return;
    setDeletingReport(true);
    try {
      await deleteDailyReport(currentReport.id);
      setDirty(false);
      setSummary('');
      setBlockers('');
      setConfirmDeleteReport(false);
      onNotify('Daily report deleted.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete report.', 'error');
    } finally {
      setDeletingReport(false);
    }
  }

  async function handleCreateProjectModal(e: React.FormEvent) {
    e.preventDefault();
    if (!newProjName.trim()) {
      onNotify('Please enter a project name.', 'error');
      return;
    }
    setCreatingProj(true);
    try {
      await createProject({
        name: newProjName,
        clientOrArea: newProjArea,
        color: newProjColor,
      });
      setNewProjName('');
      setNewProjArea('');
      setAddProjectOpen(false);
      onNotify('Project added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add project.', 'error');
    } finally {
      setCreatingProj(false);
    }
  }

  const recentActions = useMemo(() => timeEntries.slice(0, 5), [timeEntries]);
  const selectedProjObj =
    selectedProjectFilter !== 'all' ? projectMap.get(selectedProjectFilter) : null;

  const openTasksList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((task) => {
        if (task.status === 'done') return false;
        if (selectedProjectFilter !== 'all' && task.projectId !== selectedProjectFilter) {
          return false;
        }
        if (q) {
          const projName = projectMap.get(task.projectId)?.name.toLowerCase() || '';
          if (!task.title.toLowerCase().includes(q) && !projName.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 8);
  }, [tasks, selectedProjectFilter, searchQuery, projectMap]);

  useEffect(() => {
    if (selectedProjectFilter !== 'all') {
      setQuickTaskProjectId(selectedProjectFilter);
    } else if (!quickTaskProjectId && activeProjects.length > 0) {
      setQuickTaskProjectId(activeProjects[0].id);
    }
  }, [selectedProjectFilter, activeProjects, quickTaskProjectId]);

  async function handleQuickAddTask(e: React.FormEvent) {
    e.preventDefault();
    const targetProjectId =
      selectedProjectFilter !== 'all'
        ? selectedProjectFilter
        : quickTaskProjectId || activeProjects[0]?.id || '';
    if (!targetProjectId) {
      onNotify('Create a project first before adding tasks.', 'info');
      return;
    }
    if (!quickTaskTitle.trim()) return;
    setAddingQuickTask(true);
    try {
      await createTask({
        projectId: targetProjectId,
        title: quickTaskTitle,
        status: 'todo',
        priority: 'medium',
      });
      setQuickTaskTitle('');
      onNotify('Task added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add task.', 'error');
    } finally {
      setAddingQuickTask(false);
    }
  }

  // Pending, Upcoming, and Overdue buckets for main Dashboard Tasks card
  const taskBuckets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pending: Task[] = [];
    const upcoming: Task[] = [];
    const overdue: Task[] = [];

    for (const task of tasks) {
      if (task.status === 'done') continue;
      if (selectedProjectFilter !== 'all' && task.projectId !== selectedProjectFilter) {
        continue;
      }
      if (q) {
        const projName = projectMap.get(task.projectId)?.name.toLowerCase() || '';
        if (!task.title.toLowerCase().includes(q) && !projName.includes(q)) continue;
      }
      if (task.dueDate && task.dueDate < todayKey) {
        overdue.push(task);
      } else if (task.dueDate && task.dueDate > todayKey) {
        upcoming.push(task);
      } else {
        pending.push(task);
      }
    }

    upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    return { pending, upcoming, overdue };
  }, [tasks, selectedProjectFilter, searchQuery, projectMap, todayKey]);

  const activeBucketTasks = taskBuckets[taskBucketTab];

  function handleAutoGenerateSummary() {
    const items: string[] = [];
    const seenNormalized = new Set<string>();

    // Aggregate time entries on selectedDateKey by (project + note)
    const entryGroups = new Map<string, { label: string; projectName: string; minutes: number }>();
    for (const entry of dayEntries) {
      const projName = projectMap.get(entry.projectId)?.name || 'Project';
      const rawNote = entry.note.trim();
      const label = rawNote || `${projName} session`;
      const key = `${entry.projectId}::${label.toLowerCase()}`;
      const prev = entryGroups.get(key);
      if (prev) {
        prev.minutes += entry.durationMinutes;
      } else {
        entryGroups.set(key, { label, projectName: projName, minutes: entry.durationMinutes });
      }
    }

    for (const grp of entryGroups.values()) {
      const norm = grp.label.toLowerCase();
      seenNormalized.add(norm);
      items.push(`${grp.label} (${grp.projectName} · ${formatDurationMinutes(grp.minutes)})`);
    }

    // If looking at Today, also include tasks completed or actively in progress that aren't already listed
    if (selectedDateKey === todayKey) {
      for (const task of tasks) {
        if (task.status === 'in_progress' || (task.status === 'done' && task.dueDate === todayKey)) {
          const norm = task.title.trim().toLowerCase();
          if (!seenNormalized.has(norm)) {
            seenNormalized.add(norm);
            const projName = projectMap.get(task.projectId)?.name || 'Project';
            const suffix = task.status === 'done' ? 'Completed' : 'In progress';
            items.push(`${task.title.trim()} (${projName} · ${suffix})`);
          }
        }
      }
    }

    if (items.length === 0) {
      onNotify('Log time or work on a task on this date to auto-generate a summary.', 'info');
      return;
    }

    const existingTrimmed = summary.trim();
    if (!existingTrimmed) {
      const numbered = items.map((line, i) => `${i + 1}. ${line}`).join('\n');
      setSummary(numbered.slice(0, VALIDATION_LIMITS.MAX_SUMMARY_LENGTH));
      setDirty(true);
      onNotify('Daily summary generated from your tasks.');
      return;
    }

    const existingLower = existingTrimmed.toLowerCase();
    const newItems = items.filter((line) => {
      const baseTitle = line.split(' (')[0].toLowerCase();
      return !existingLower.includes(baseTitle);
    });

    if (newItems.length === 0) {
      onNotify('Your summary already includes all tasks from this date.', 'info');
      return;
    }

    const existingLines = existingTrimmed.split('\n').filter(Boolean);
    const startIdx = existingLines.length;
    const appended = newItems.map((line, idx) => `${startIdx + idx + 1}. ${line}`).join('\n');
    setSummary(`${existingTrimmed}\n${appended}`.slice(0, VALIDATION_LIMITS.MAX_SUMMARY_LENGTH));
    setDirty(true);
    onNotify('Added worked tasks to your daily summary.');
  }

  const rangeStartLabel = chartDateKeys[0] ? formatCompactDate(chartDateKeys[0]) : '';
  const rangeEndLabel = chartDateKeys[chartDateKeys.length - 1]
    ? formatShortDate(chartDateKeys[chartDateKeys.length - 1])
    : '';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 8-Column Dashboard Main Canvas */}
      <div className="xl:col-span-8 space-y-6 min-w-0">
        {/* Action Bar above Timesheet */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAddProjectOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add project</span>
            </button>

            {selectedProjObj && (
              <button
                type="button"
                onClick={onClearProjectFilter}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] bg-white dark:bg-[#151B25] border border-[#E8ECF2] dark:border-[#252E3D] hover:border-[#12B76A] rounded-full transition-colors cursor-pointer"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: selectedProjObj.color }}
                />
                <span>{selectedProjObj.name}</span>
                <X className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
              </button>
            )}
          </div>

          <div className="text-xs sm:text-sm text-[#5C6475] dark:text-[#A3B0C2] font-mono tabular-nums">
            <span className="text-[#8C95A6] dark:text-[#7B879B] font-sans mr-1.5">Logged today:</span>
            <span className="font-semibold text-[#151923] dark:text-[#F1F5F9]">
              {formatDurationMinutes(totalMinutesSelectedDay)}
            </span>
          </div>
        </div>

        {/* Timesheet Card */}
        <section className="soft-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
              Timesheet
            </h2>

            <div
              role="tablist"
              aria-label="Timesheet range"
              className="inline-flex items-center p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={timesheetScope === 'day'}
                onClick={() => setTimesheetScope('day')}
                className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  timesheetScope === 'day'
                    ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Selected Day
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={timesheetScope === 'all'}
                onClick={() => setTimesheetScope('all')}
                className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  timesheetScope === 'all'
                    ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                All Entries ({timeEntries.length})
              </button>
            </div>
          </div>

          {loadingData ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-11 rounded-xl bg-[#F6F8FB] dark:bg-[#1E2633] animate-pulse" />
              ))}
            </div>
          ) : timesheetEntries.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9] mb-1">
                No timesheet entries {timesheetScope === 'day' ? 'for this date' : 'matching filter'}
              </p>
              <p className="text-xs text-[#8C95A6] dark:text-[#7B879B]">
                Use Time Tracking on the right to start the timer or log hours manually.
              </p>
            </div>
          ) : (
            <div className="max-h-[340px] overflow-y-auto overflow-x-auto pr-1">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-white dark:bg-[#151B25] z-10">
                  <tr className="text-xs font-semibold text-[#12B76A] border-b border-[#F1F4F9] dark:border-[#232C3B]">
                    <th className="pb-3 pr-4 font-semibold">Project</th>
                    <th className="pb-3 pr-4 font-semibold">Date</th>
                    <th className="pb-3 pr-4 font-semibold">Note</th>
                    <th className="pb-3 pr-4 font-semibold text-right">Duration</th>
                    <th className="pb-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
                  {timesheetEntries.map((entry) => {
                    const project = projectMap.get(entry.projectId);
                    const letter = (project?.name?.[0] || 'P').toUpperCase();
                    const isEditing = editingEntryId === entry.id;

                    if (isEditing) {
                      return (
                        <tr key={entry.id}>
                          <td colSpan={5} className="py-3">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                              <select
                                value={editProjectId}
                                onChange={(e) => setEditProjectId(e.target.value)}
                                className="sm:col-span-4 px-3 py-1.5 text-xs text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-lg focus:outline-none focus:border-[#12B76A]"
                              >
                                {projects.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={editNote}
                                maxLength={VALIDATION_LIMITS.MAX_NOTE_LENGTH}
                                onChange={(e) => setEditNote(e.target.value)}
                                placeholder="Task note"
                                className="sm:col-span-4 px-3 py-1.5 text-xs text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-lg focus:outline-none focus:border-[#12B76A]"
                              />
                              <div className="sm:col-span-2 flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={1440}
                                  value={editMinutes}
                                  onChange={(e) => setEditMinutes(e.target.value)}
                                  className="w-full px-2 py-1.5 text-xs font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-lg focus:outline-none focus:border-[#12B76A]"
                                />
                                <span className="text-[11px] text-[#8C95A6] dark:text-[#7B879B]">m</span>
                              </div>
                              <div className="sm:col-span-2 flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingEntryId(null)}
                                  aria-label="Cancel edit"
                                  className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:bg-[#F1F4F9] dark:hover:bg-[#1E2633] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={savingEdit}
                                  onClick={() => void saveEditEntry(entry)}
                                  aria-label="Save edit"
                                  className="p-1.5 rounded-lg text-white bg-[#12B76A] hover:bg-[#0E9F5B] cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={entry.id} className="group hover:bg-[#F9FAFC] dark:hover:bg-[#1A2230] transition-colors">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <span
                              className="w-7 h-7 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: project?.color || '#5B52E5' }}
                            >
                              {letter}
                            </span>
                            <span className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9] whitespace-nowrap">
                              {project?.name || 'Project'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#5C6475] dark:text-[#A3B0C2] whitespace-nowrap">
                          {formatShortDate(entry.dateKey)}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#5C6475] dark:text-[#A3B0C2] max-w-[200px] truncate">
                          {entry.note || (entry.entryMode === 'timer' ? 'Timer session' : 'Manual log')}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums text-xs font-semibold text-[#151923] dark:text-[#F1F5F9] whitespace-nowrap">
                          {formatDurationMinutes(entry.durationMinutes)}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditEntry(entry)}
                              aria-label="Edit entry"
                              className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F1F4F9] dark:hover:bg-[#1E2633] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEntry(entry.id)}
                              aria-label="Delete entry"
                              className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#D92D20] dark:hover:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#F04438]/15 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-4 mt-2 border-t border-[#F1F4F9] dark:border-[#232C3B] text-center">
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-xs font-medium text-[#12B76A] hover:text-[#0E9F5B] hover:underline cursor-pointer"
            >
              View full history
            </button>
          </div>
        </section>

        {/* Bottom Twin Graphs Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Total Tracked Rounded Bar Chart */}
          <section className="md:col-span-7 soft-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                  Total tracked
                </h2>
                <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                  {chartScope === 'day'
                    ? formatShortDate(selectedDateKey)
                    : `${rangeStartLabel} – ${rangeEndLabel}`}{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums text-[#5C6475] dark:text-[#A3B0C2]">
                    {formatHoursDecimal(windowTotalMinutes)}h
                  </span>
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Chart date range"
                className="inline-flex items-center p-0.5 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-full"
              >
                {(
                  [
                    { id: 'day', label: 'Selected Day' },
                    { id: 'weekly', label: 'Weekly' },
                    { id: '14d', label: '14d' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={chartScope === opt.id}
                    onClick={() => setChartScope(opt.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      chartScope === opt.id
                        ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                        : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-48 w-full">
              {barChartData.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <p className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
                    No hours logged on {formatShortDate(selectedDateKey)}
                  </p>
                  <p className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] mt-1">
                    Log time or switch to Weekly to view recent days.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={barChartData}
                    margin={{ top: 20, right: 6, left: 6, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: isDark ? '#7B879B' : '#8C95A6', fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? '#1E2633' : '#F6F8FB', radius: 8 }}
                      labelFormatter={(_label, payload) =>
                        String(payload?.[0]?.payload?.fullLabel || _label || '')
                      }
                      formatter={(value) => [`${Number(value || 0).toFixed(1)}h`, 'Logged']}
                      contentStyle={{
                        backgroundColor: isDark ? '#151B25' : '#FFFFFF',
                        borderRadius: '12px',
                        border: isDark ? '1px solid #252E3D' : '1px solid #EEF1F6',
                        color: isDark ? '#F1F5F9' : '#151923',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: isDark ? '#F1F5F9' : '#151923' }}
                      labelStyle={{ color: isDark ? '#A3B0C2' : '#5C6475', fontWeight: 600 }}
                    />
                    <Bar
                      dataKey="hours"
                      barSize={chartScope === '14d' ? 8 : 14}
                      radius={[8, 8, 8, 8]}
                    >
                      {barChartData.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={
                            entry.hours > 0
                              ? entry.color
                              : isDark
                              ? '#1E2633'
                              : '#EEF1F6'
                          }
                        />
                      ))}
                      <LabelList
                        dataKey="hoursLabel"
                        position="top"
                        fill={isDark ? '#A3B0C2' : '#5C6475'}
                        fontSize={10}
                        offset={6}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          {/* Project Share Donut Chart */}
          <section className="md:col-span-5 soft-card p-6 flex flex-col justify-between">
            <div className="relative h-44 w-full">
              {donutData.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <div className="w-28 h-28 rounded-full border-[12px] border-[#F1F4F9] dark:border-[#1E2633] flex flex-col items-center justify-center">
                    <span className="font-mono tabular-nums text-base font-bold text-[#151923] dark:text-[#F1F5F9]">
                      0h
                    </span>
                    <span className="text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                      {chartScope === 'day' ? formatCompactDate(selectedDateKey) : 'Total'}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="minutes"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={76}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {donutData.map((item) => (
                          <Cell key={item.projectId} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [
                          formatDurationMinutes(Number(value || 0)),
                          'Time',
                        ]}
                        contentStyle={{
                          backgroundColor: isDark ? '#151B25' : '#FFFFFF',
                          borderRadius: '12px',
                          border: isDark ? '1px solid #252E3D' : '1px solid #EEF1F6',
                          color: isDark ? '#F1F5F9' : '#151923',
                          fontSize: '12px',
                        }}
                        itemStyle={{ color: isDark ? '#F1F5F9' : '#151923' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono tabular-nums text-lg font-bold text-[#151923] dark:text-[#F1F5F9]">
                      {formatHoursDecimal(donutTotalMinutes)} h
                    </span>
                    <span className="text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                      {chartScope === 'day' ? formatCompactDate(selectedDateKey) : 'Total'}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-3 border-t border-[#F1F4F9] dark:border-[#232C3B]">
              {donutData.length === 0 ? (
                <p className="col-span-2 text-center text-xs text-[#8C95A6] dark:text-[#7B879B]">
                  Projects appear as you log hours
                </p>
              ) : (
                donutData.slice(0, 4).map((item) => (
                  <div key={item.projectId} className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs text-[#5C6475] dark:text-[#A3B0C2] truncate">{item.name}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Tasks Overview Card: Pending, Upcoming, Overdue */}
        <section className="soft-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                Tasks Overview
              </h2>
              <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                Pending, upcoming, and overdue items across your projects
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Task schedule buckets"
                className="inline-flex items-center p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-full"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={taskBucketTab === 'pending'}
                  onClick={() => setTaskBucketTab('pending')}
                  className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    taskBucketTab === 'pending'
                      ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                      : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  Pending ({taskBuckets.pending.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={taskBucketTab === 'upcoming'}
                  onClick={() => setTaskBucketTab('upcoming')}
                  className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    taskBucketTab === 'upcoming'
                      ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                      : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  Upcoming ({taskBuckets.upcoming.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={taskBucketTab === 'overdue'}
                  onClick={() => setTaskBucketTab('overdue')}
                  className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    taskBucketTab === 'overdue'
                      ? 'bg-white dark:bg-[#151B25] text-[#D92D20] dark:text-[#F97066] shadow-xs'
                      : taskBuckets.overdue.length > 0
                      ? 'text-[#D92D20] dark:text-[#F97066] hover:bg-white/60 dark:hover:bg-[#151B25]/60'
                      : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  Overdue ({taskBuckets.overdue.length})
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenTasks}
                className="text-xs font-medium text-[#12B76A] hover:text-[#0E9F5B] hover:underline cursor-pointer whitespace-nowrap"
              >
                Manage tasks
              </button>
            </div>
          </div>

          {activeBucketTasks.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9]">
                {taskBucketTab === 'overdue'
                  ? 'No overdue tasks'
                  : taskBucketTab === 'upcoming'
                  ? 'No upcoming scheduled tasks'
                  : 'No pending tasks'}
              </p>
              <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-1">
                {taskBucketTab === 'overdue'
                  ? 'Everything with a due date is right on track.'
                  : 'Add tasks in the Tasks tab or quick-add panel to organize your day.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B] max-h-[260px] overflow-y-auto pr-1">
              {activeBucketTasks.map((task) => {
                const proj = projectMap.get(task.projectId);
                const isOverdue = task.dueDate !== '' && task.dueDate < todayKey;
                const isToday = task.dueDate === todayKey;

                return (
                  <li
                    key={task.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => void updateTaskStatus(task.id, 'done')}
                        aria-label={`Complete ${task.title}`}
                        title="Mark done"
                        className="mt-0.5 text-[#8C95A6] dark:text-[#7B879B] hover:text-[#12B76A] shrink-0 cursor-pointer"
                      >
                        {task.status === 'in_progress' ? (
                          <Clock3 className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9] truncate">
                          {task.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                          <span className="inline-flex items-center gap-1.5 text-[#5C6475] dark:text-[#A3B0C2]">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: proj?.color || '#5B52E5' }}
                            />
                            <span className="truncate max-w-[140px]">
                              {proj?.name || 'Project'}
                            </span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'high'
                                ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                                : 'text-[#8C95A6] dark:text-[#7B879B]'
                            }
                          >
                            {task.priority === 'high'
                              ? 'High priority'
                              : task.priority === 'medium'
                              ? 'Medium'
                              : 'Low'}
                          </span>
                          {task.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                  isOverdue
                                    ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                                    : isToday
                                    ? 'text-[#12B76A] font-medium'
                                    : 'text-[#8C95A6] dark:text-[#7B879B]'
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                <span>
                                  {isOverdue
                                    ? `Overdue · ${formatCompactDate(task.dueDate)}`
                                    : isToday
                                    ? 'Due today'
                                    : formatCompactDate(task.dueDate)}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onTrackTask(task)}
                      title="Start live timer on task"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Track</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Right 4-Column Rail: Time Tracking + Daily Report / Last Actions */}
      <div className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-6 items-start min-w-0">
        <TimeTrackerCard
          selectedDateKey={selectedDateKey}
          activeProjects={activeProjects}
          activeTimer={activeTimer}
          timerDisplayMs={timerDisplayMs}
          onStartTimer={onStartTimer}
          onPauseTimer={onPauseTimer}
          onResumeTimer={onResumeTimer}
          onDiscardTimer={onDiscardTimer}
          onUpdateTimerMeta={onUpdateTimerMeta}
          onCommitTimer={onCommitTimer}
          onManualLog={async ({ projectId, durationMinutes, note }) => {
            await addTimeEntry({
              projectId,
              dateKey: selectedDateKey,
              durationMinutes,
              note,
              entryMode: 'manual',
            });
          }}
          onNotify={onNotify}
        />

        {/* Daily Report & Last Actions Card */}
        <section className="soft-card p-6">
          <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
            <div
              role="tablist"
              aria-label="Right panel view"
              className="inline-flex items-center p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={rightCardTab === 'report'}
                onClick={() => setRightCardTab('report')}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  rightCardTab === 'report'
                    ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Daily Report
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightCardTab === 'tasks'}
                onClick={() => setRightCardTab('tasks')}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  rightCardTab === 'tasks'
                    ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Tasks ({tasks.filter((t) => t.status !== 'done').length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightCardTab === 'actions'}
                onClick={() => setRightCardTab('actions')}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  rightCardTab === 'actions'
                    ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Recent
              </button>
            </div>

            {rightCardTab === 'report' && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-medium flex items-center gap-1">
                  {currentReport?.status === 'submitted' ? (
                    <span className="inline-flex items-center gap-1 text-[#12B76A]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Submitted
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#8C95A6] dark:text-[#7B879B]">
                      <Clock3 className="w-3.5 h-3.5" />
                      {currentReport ? 'Draft' : 'New'}
                    </span>
                  )}
                </span>

                {currentReport &&
                  (confirmDeleteReport ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingReport}
                        onClick={() => void handleDeleteCurrentReport()}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#D92D20] hover:bg-[#B42318] disabled:opacity-60 rounded-full cursor-pointer whitespace-nowrap"
                      >
                        {deletingReport ? 'Deleting...' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingReport}
                        onClick={() => setConfirmDeleteReport(false)}
                        className="p-1 text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
                        aria-label="Cancel delete report"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteReport(true)}
                      aria-label="Delete daily report"
                      title="Delete daily report"
                      className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#D92D20] dark:hover:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#F04438]/15 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ))}
              </div>
            )}
          </div>

          {rightCardTab === 'report' ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="daily-summary" className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
                    Daily Summary
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                    {summary.length}/{VALIDATION_LIMITS.MAX_SUMMARY_LENGTH}
                  </span>
                </div>
                <div className="relative">
                  <textarea
                    id="daily-summary"
                    rows={4}
                    value={summary}
                    maxLength={VALIDATION_LIMITS.MAX_SUMMARY_LENGTH}
                    onChange={(e) => {
                      setSummary(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="What did you accomplish today?"
                    className="w-full px-3.5 pt-2.5 pb-10 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A] leading-relaxed resize-y"
                  />
                  <button
                    type="button"
                    onClick={handleAutoGenerateSummary}
                    title="Auto-generate summary from tasks worked on"
                    aria-label="Auto-generate summary from tasks worked on"
                    className="absolute bottom-2.5 right-3 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#12B76A] bg-white dark:bg-[#151B25] border border-[#D1FADF] dark:border-[#12B76A]/35 hover:bg-[#ECFDF3] dark:hover:bg-[#12B76A]/15 rounded-lg shadow-2xs transition-colors cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Auto</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="daily-blockers" className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
                    Blockers &amp; Notes
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                    {blockers.length}/{VALIDATION_LIMITS.MAX_BLOCKERS_LENGTH}
                  </span>
                </div>
                <textarea
                  id="daily-blockers"
                  rows={3}
                  value={blockers}
                  maxLength={VALIDATION_LIMITS.MAX_BLOCKERS_LENGTH}
                  onChange={(e) => {
                    setBlockers(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Anything blocking progress or carry-over items?"
                  className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A] leading-relaxed resize-y"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={savingReport}
                  onClick={() => void handleSaveReport('draft')}
                  className="flex-1 py-2.5 text-xs font-semibold text-[#5C6475] dark:text-[#A3B0C2] bg-[#F6F8FB] dark:bg-[#1E2633] hover:bg-[#EEF1F6] dark:hover:bg-[#283244] disabled:opacity-60 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={savingReport}
                  onClick={() => void handleSaveReport('submitted')}
                  className="flex-1 py-2.5 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                >
                  {savingReport
                    ? 'Saving...'
                    : currentReport?.status === 'submitted'
                    ? 'Update Report'
                    : 'Submit Report'}
                </button>
              </div>
            </div>
          ) : rightCardTab === 'tasks' ? (
            <div className="space-y-4">
              {openTasksList.length === 0 ? (
                <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] py-5 text-center">
                  No open tasks{selectedProjObj ? ` for ${selectedProjObj.name}` : ''}.
                </p>
              ) : (
                <ul className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
                  {openTasksList.map((task) => {
                    const proj = projectMap.get(task.projectId);
                    return (
                      <li key={task.id} className="py-2.5 flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => void updateTaskStatus(task.id, 'done')}
                            aria-label={`Complete ${task.title}`}
                            title="Mark done"
                            className="mt-0.5 text-[#8C95A6] dark:text-[#7B879B] hover:text-[#12B76A] shrink-0 cursor-pointer"
                          >
                            {task.status === 'in_progress' ? (
                              <Clock3 className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#151923] dark:text-[#F1F5F9] truncate">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] truncate">
                              {proj?.name || 'Project'}
                              {task.priority === 'high' ? ' · High priority' : ''}
                              {task.dueDate ? ` · ${formatCompactDate(task.dueDate)}` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onTrackTask(task)}
                          title="Start timer on task"
                          aria-label={`Track ${task.title}`}
                          className="p-1.5 rounded-full text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 shrink-0 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {activeProjects.length > 0 && (
                <form onSubmit={(e) => void handleQuickAddTask(e)} className="space-y-2 pt-2 border-t border-[#F1F4F9] dark:border-[#232C3B]">
                  {selectedProjectFilter === 'all' && (
                    <select
                      aria-label="Project for quick task"
                      value={quickTaskProjectId}
                      onChange={(e) => setQuickTaskProjectId(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl text-[#151923] dark:text-[#F1F5F9] focus:outline-none focus:border-[#12B76A]"
                    >
                      {activeProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickTaskTitle}
                      maxLength={VALIDATION_LIMITS.MAX_TASK_TITLE_LENGTH}
                      onChange={(e) => setQuickTaskTitle(e.target.value)}
                      placeholder="Quick add task..."
                      className="flex-1 px-3 py-2 text-xs text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                    />
                    <button
                      type="submit"
                      disabled={addingQuickTask || !quickTaskTitle.trim()}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-45 rounded-full cursor-pointer whitespace-nowrap"
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={onOpenTasks}
                  className="text-xs font-medium text-[#12B76A] hover:text-[#0E9F5B] hover:underline cursor-pointer"
                >
                  Open full task workspace
                </button>
              </div>
            </div>
          ) : recentActions.length === 0 ? (
            <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] py-8 text-center">
              Your recent logged sessions will appear here.
            </p>
          ) : (
            <ul className="space-y-3.5">
              {recentActions.map((entry) => {
                const proj = projectMap.get(entry.projectId);
                const letter = (proj?.name?.[0] || 'P').toUpperCase();
                return (
                  <li key={entry.id} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: proj?.color || '#5B52E5' }}
                      >
                        {letter}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9] truncate">
                          {proj?.name || 'Project'}
                        </p>
                        <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] truncate">
                          {formatCompactDate(entry.dateKey)}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#151923] dark:text-[#F1F5F9] shrink-0">
                      {formatDurationMinutes(entry.durationMinutes)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Add Project Modal */}
      {addProjectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-project-modal-title"
          className="fixed inset-0 z-50 bg-[#151923]/30 dark:bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="soft-card max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
              <h2 id="add-project-modal-title" className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                Add new project
              </h2>
              <button
                type="button"
                onClick={() => setAddProjectOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateProjectModal(e)} className="space-y-4">
              <div>
                <label htmlFor="modal-proj-name" className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">
                  Project Name
                </label>
                <input
                  id="modal-proj-name"
                  type="text"
                  autoFocus
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  maxLength={VALIDATION_LIMITS.MAX_PROJECT_NAME_LENGTH}
                  placeholder="e.g. Mobile App V2"
                  className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                />
              </div>

              <div>
                <label htmlFor="modal-proj-area" className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">
                  Team or Area (optional)
                </label>
                <input
                  id="modal-proj-area"
                  type="text"
                  value={newProjArea}
                  onChange={(e) => setNewProjArea(e.target.value)}
                  maxLength={VALIDATION_LIMITS.MAX_CLIENT_AREA_LENGTH}
                  placeholder="e.g. Product Engineering"
                  className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-2">Color</span>
                <ProjectColorPicker value={newProjColor} onChange={setNewProjColor} />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddProjectOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#5C6475] dark:text-[#A3B0C2] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingProj}
                  className="px-6 py-2.5 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer"
                >
                  {creatingProj ? 'Adding...' : 'Create project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
