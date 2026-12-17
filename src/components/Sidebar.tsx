import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  FolderKanban,
  LayoutGrid,
  ListTodo,
  LogOut,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  ActiveTimerDraft,
  AnalyticsRangeDays,
  AppView,
  DailyReport,
  formatCompactDate,
  formatDurationMinutes,
  formatStopwatchMs,
  HistoryFilterMode,
  Project,
  Task,
  TaskFilterMode,
  TimeEntry,
  toLocalDateKey,
} from '../types/daylog';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  selectedProjectFilter: string | 'all';
  onSelectProjectFilter: (projectId: string | 'all') => void;
  taskStatusFilter: TaskFilterMode;
  onChangeTaskStatusFilter: (next: TaskFilterMode) => void;
  analyticsRangeDays: AnalyticsRangeDays;
  onChangeAnalyticsRangeDays: (days: AnalyticsRangeDays) => void;
  analyticsProjectId: string;
  onChangeAnalyticsProjectId: (projectId: string) => void;
  historyFilter: HistoryFilterMode;
  onChangeHistoryFilter: (filter: HistoryFilterMode) => void;
  projectsShowArchived: boolean;
  onChangeProjectsShowArchived: (archived: boolean) => void;
  onOpenDate: (dateKey: string) => void;
  onOpenProjectTasks: (projectId: string) => void;
  todayMinutes: number;
  dailyGoalHours: number;
  activeTimer: ActiveTimerDraft;
  timerDisplayMs: number;
  projects: Project[];
  tasks: Task[];
  timeEntries: TimeEntry[];
  dailyReports: DailyReport[];
  mobileDrawerOpen: boolean;
  onCloseMobileDrawer: () => void;
}

const RAIL_ITEMS: ReadonlyArray<{
  id: AppView;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'today', label: 'Dashboard', icon: LayoutGrid },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'analytics', label: 'Analytics', icon: TrendingUp },
  { id: 'history', label: 'Reports', icon: FileText },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
];

export function Sidebar({
  activeView,
  onSelectView,
  selectedProjectFilter,
  onSelectProjectFilter,
  taskStatusFilter,
  onChangeTaskStatusFilter,
  analyticsRangeDays,
  onChangeAnalyticsRangeDays,
  analyticsProjectId,
  onChangeAnalyticsProjectId,
  historyFilter,
  onChangeHistoryFilter,
  projectsShowArchived,
  onChangeProjectsShowArchived,
  onOpenDate,
  onOpenProjectTasks,
  todayMinutes,
  dailyGoalHours,
  activeTimer,
  timerDisplayMs,
  projects,
  tasks,
  timeEntries,
  dailyReports,
  mobileDrawerOpen,
  onCloseMobileDrawer,
}: SidebarProps) {
  const { signOutUser } = useAuth();
  const [inProcessOpen, setInProcessOpen] = useState(true);
  const [doneOpen, setDoneOpen] = useState(false);
  const [taskProjectsOpen, setTaskProjectsOpen] = useState(true);

  const todayKey = toLocalDateKey();
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const archivedProjects = useMemo(() => projects.filter((p) => p.archived), [projects]);

  const goalMinutes = Math.max(60, Math.round(dailyGoalHours * 60));
  const progressPct = Math.min(100, Math.round((todayMinutes / goalMinutes) * 100));
  const hasTimerActivity = activeTimer.isRunning || activeTimer.accumulatedMs > 0;
  const runningProject = projects.find((p) => p.id === activeTimer.projectId);

  const viewTitles: Record<AppView, string> = {
    today: 'Dashboard',
    tasks: 'Tasks',
    analytics: 'Analytics',
    history: 'Reports',
    projects: 'Projects',
  };

  // Precomputed task counts for Tasks context panel
  const taskCounts = useMemo(() => {
    const scoped =
      selectedProjectFilter === 'all'
        ? tasks
        : tasks.filter((t) => t.projectId === selectedProjectFilter);
    const byProjOpen = new Map<string, number>();
    for (const t of tasks) {
      if (t.status !== 'done') {
        byProjOpen.set(t.projectId, (byProjOpen.get(t.projectId) || 0) + 1);
      }
    }
    return {
      open: scoped.filter((t) => t.status !== 'done').length,
      inProgress: scoped.filter((t) => t.status === 'in_progress').length,
      dueToday: scoped.filter((t) => t.status !== 'done' && t.dueDate === todayKey).length,
      overdue: scoped.filter(
        (t) => t.status !== 'done' && t.dueDate !== '' && t.dueDate < todayKey
      ).length,
      done: scoped.filter((t) => t.status === 'done').length,
      byProjOpen,
    };
  }, [tasks, selectedProjectFilter, todayKey]);

  // Precomputed report counts & recent dates for Reports context panel
  const reportStats = useMemo(() => {
    const daySet = new Set<string>();
    for (const e of timeEntries) daySet.add(e.dateKey);
    for (const r of dailyReports) daySet.add(r.dateKey);
    return {
      allDays: daySet.size,
      submitted: dailyReports.filter((r) => r.status === 'submitted').length,
      draft: dailyReports.filter((r) => r.status === 'draft').length,
      blockers: dailyReports.filter((r) => r.blockers.trim().length > 0).length,
      recentReports: dailyReports.slice(0, 6),
    };
  }, [timeEntries, dailyReports]);

  // Precomputed logged minutes per project for Projects context panel
  const projectMinutesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of timeEntries) {
      map.set(e.projectId, (map.get(e.projectId) || 0) + e.durationMinutes);
    }
    return map;
  }, [timeEntries]);

  function handleNavSelect(view: AppView) {
    onSelectView(view);
    onCloseMobileDrawer();
  }

  function handleDashboardProjectSelect(projectId: string | 'all') {
    onSelectProjectFilter(projectId);
    onCloseMobileDrawer();
  }

  const railContent = (
    <div className="w-[64px] bg-[#1C212D] dark:bg-[#090C11] dark:border-r dark:border-[#1B2230] text-white flex flex-col items-center justify-between py-4 h-full shrink-0">
      <div className="flex flex-col items-center gap-5 w-full">
        <button
          type="button"
          onClick={() => {
            onSelectProjectFilter('all');
            handleNavSelect('today');
          }}
          aria-label="Daylog home"
          className="w-10 h-10 rounded-full bg-white dark:bg-[#1E2633] text-[#1C212D] dark:text-[#F1F5F9] font-display text-xs font-bold flex items-center justify-center tracking-tight cursor-pointer hover:scale-105 transition-transform shrink-0"
        >
          DL
        </button>

        <nav aria-label="Primary rail navigation" className="flex flex-col items-center gap-1.5 w-full px-2">
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavSelect(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#2C3344] dark:bg-[#1D2534] text-white'
                    : 'text-[#8C95A6] dark:text-[#7B879B] hover:text-white hover:bg-[#252B3B] dark:hover:bg-[#161D29]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            );
          })}
        </nav>
      </div>

      <button
        type="button"
        onClick={() => void signOutUser()}
        title="Sign out"
        aria-label="Sign out"
        className="w-10 h-10 rounded-xl flex items-center justify-center text-[#8C95A6] dark:text-[#7B879B] hover:text-white hover:bg-[#252B3B] dark:hover:bg-[#161D29] transition-colors cursor-pointer shrink-0"
      >
        <LogOut className="w-[18px] h-[18px]" />
      </button>
    </div>
  );

  function renderDashboardPanel() {
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => handleDashboardProjectSelect('all')}
          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
            selectedProjectFilter === 'all'
              ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
              : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <LayoutGrid className="w-4 h-4 text-[#8C95A6] dark:text-[#7B879B]" />
            <span>All Projects</span>
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
        </button>

        <div>
          <button
            type="button"
            onClick={() => setInProcessOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium text-[#151923] dark:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#5C6475] dark:text-[#A3B0C2]" />
              <span>In Process</span>
            </span>
            {inProcessOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
            )}
          </button>

          {inProcessOpen && (
            <ul className="mt-1 ml-3 pl-3 border-l border-[#EEF1F6] dark:border-[#232C3B] space-y-0.5">
              {activeProjects.length === 0 ? (
                <li className="py-1.5 text-xs text-[#8C95A6] dark:text-[#7B879B]">No active projects</li>
              ) : (
                activeProjects.map((proj) => {
                  const isSelected = selectedProjectFilter === proj.id;
                  return (
                    <li key={proj.id}>
                      <button
                        type="button"
                        onClick={() => handleDashboardProjectSelect(isSelected ? 'all' : proj.id)}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer text-left ${
                          isSelected
                            ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                            : 'text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: proj.color }}
                        />
                        <span className="truncate">{proj.name}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setDoneOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#8C95A6] dark:text-[#7B879B]" />
              <span>Project done</span>
            </span>
            {doneOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
            )}
          </button>

          {doneOpen && (
            <ul className="mt-1 ml-3 pl-3 border-l border-[#EEF1F6] dark:border-[#232C3B] space-y-0.5">
              {archivedProjects.length === 0 ? (
                <li className="py-1.5 text-xs text-[#8C95A6] dark:text-[#7B879B]">None archived</li>
              ) : (
                archivedProjects.map((proj) => (
                  <li key={proj.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeProjectsShowArchived(true);
                        handleNavSelect('projects');
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer text-left"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0 opacity-60"
                        style={{ backgroundColor: proj.color }}
                      />
                      <span className="truncate">{proj.name}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      </div>
    );
  }

  function renderTasksPanel() {
    const queueItems: ReadonlyArray<{
      id: TaskFilterMode;
      label: string;
      count: number;
      icon: typeof ListTodo;
      accent?: string;
    }> = [
      { id: 'open', label: 'All Open', count: taskCounts.open, icon: ListTodo },
      {
        id: 'in_progress',
        label: 'In Progress',
        count: taskCounts.inProgress,
        icon: Clock,
        accent: 'text-[#D97706] dark:text-[#FBBF24]',
      },
      {
        id: 'due_today',
        label: 'Due Today',
        count: taskCounts.dueToday,
        icon: Calendar,
        accent: 'text-[#12B76A]',
      },
      {
        id: 'overdue',
        label: 'Overdue',
        count: taskCounts.overdue,
        icon: AlertCircle,
        accent:
          taskCounts.overdue > 0
            ? 'text-[#D92D20] dark:text-[#F97066]'
            : 'text-[#8C95A6] dark:text-[#7B879B]',
      },
      { id: 'done', label: 'Completed', count: taskCounts.done, icon: CheckCircle2 },
    ];

    return (
      <div className="space-y-4">
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">Queues</p>
          {queueItems.map((item) => {
            const Icon = item.icon;
            const isSelected = taskStatusFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeTaskStatusFilter(item.id);
                  onCloseMobileDrawer();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${item.accent || 'text-[#8C95A6] dark:text-[#7B879B]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B] shrink-0">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#F1F4F9] dark:border-[#232C3B]">
          <button
            type="button"
            onClick={() => setTaskProjectsOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
          >
            <span>By Project</span>
            {taskProjectsOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
            )}
          </button>

          {taskProjectsOpen && (
            <ul className="mt-1 space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onSelectProjectFilter('all');
                    onCloseMobileDrawer();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    selectedProjectFilter === 'all'
                      ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                      : 'text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <span>All active projects</span>
                </button>
              </li>
              {activeProjects.map((proj) => {
                const isSelected = selectedProjectFilter === proj.id;
                const openCount = taskCounts.byProjOpen.get(proj.id) || 0;
                return (
                  <li key={proj.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProjectFilter(isSelected ? 'all' : proj.id);
                        onCloseMobileDrawer();
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left ${
                        isSelected
                          ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                          : 'text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: proj.color }}
                        />
                        <span className="truncate">{proj.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B] shrink-0">
                        {openCount}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    );
  }

  function renderAnalyticsPanel() {
    return (
      <div className="space-y-4">
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">Timeframe</p>
          {([7, 14, 30] as AnalyticsRangeDays[]).map((days) => {
            const isSelected = analyticsRangeDays === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => {
                  onChangeAnalyticsRangeDays(days);
                  onCloseMobileDrawer();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
                  <span>Last {days} days</span>
                </span>
                {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#12B76A]" />}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#F1F4F9] dark:border-[#232C3B] space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">Project Scope</p>
          <button
            type="button"
            onClick={() => {
              onChangeAnalyticsProjectId('all');
              onCloseMobileDrawer();
            }}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
              analyticsProjectId === 'all'
                ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                : 'text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <span>All projects</span>
          </button>

          {projects.map((proj) => {
            const isSelected = analyticsProjectId === proj.id;
            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => {
                  onChangeAnalyticsProjectId(isSelected ? 'all' : proj.id);
                  onCloseMobileDrawer();
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left ${
                  isSelected
                    ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                    : 'text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: proj.color }}
                />
                <span className="truncate">{proj.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  function renderHistoryPanel() {
    const filterItems: ReadonlyArray<{
      id: HistoryFilterMode;
      label: string;
      count: number;
    }> = [
      { id: 'all', label: 'All Days', count: reportStats.allDays },
      { id: 'submitted', label: 'Submitted', count: reportStats.submitted },
      { id: 'draft', label: 'Drafts', count: reportStats.draft },
      { id: 'blockers', label: 'Has Blockers', count: reportStats.blockers },
    ];

    return (
      <div className="space-y-4">
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">Status</p>
          {filterItems.map((item) => {
            const isSelected = historyFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeHistoryFilter(item.id);
                  onCloseMobileDrawer();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]'
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#F1F4F9] dark:border-[#232C3B] space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">
            Recent Check-ins
          </p>
          {reportStats.recentReports.length === 0 ? (
            <p className="px-2.5 py-1.5 text-xs text-[#8C95A6] dark:text-[#7B879B]">No saved reports yet</p>
          ) : (
            reportStats.recentReports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => {
                  onOpenDate(rep.dateKey);
                  onCloseMobileDrawer();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      rep.status === 'submitted' ? 'bg-[#12B76A]' : 'bg-[#F79009]'
                    }`}
                  />
                  <span className="truncate">{formatCompactDate(rep.dateKey)}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B] shrink-0">
                  {formatDurationMinutes(rep.totalMinutes)}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    );
  }

  function renderProjectsPanel() {
    return (
      <div className="space-y-4">
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">Directory</p>
          <button
            type="button"
            onClick={() => {
              onChangeProjectsShowArchived(false);
              onCloseMobileDrawer();
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
              !projectsShowArchived
                ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]'
            }`}
          >
            <span className="flex items-center gap-2">
              <FolderKanban className="w-3.5 h-3.5 text-[#12B76A]" />
              <span>Active Projects</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
              {activeProjects.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeProjectsShowArchived(true);
              onCloseMobileDrawer();
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
              projectsShowArchived
                ? 'text-[#151923] dark:text-[#F1F5F9] font-semibold bg-[#F6F8FB] dark:bg-[#1E2633]'
                : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Archive className="w-3.5 h-3.5 text-[#8C95A6] dark:text-[#7B879B]" />
              <span>Archived</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
              {archivedProjects.length}
            </span>
          </button>
        </div>

        <div className="pt-2 border-t border-[#F1F4F9] dark:border-[#232C3B] space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#8C95A6] dark:text-[#7B879B]">
            Hours by Project
          </p>
          {activeProjects.length === 0 ? (
            <p className="px-2.5 py-1.5 text-xs text-[#8C95A6] dark:text-[#7B879B]">No active projects</p>
          ) : (
            activeProjects.map((proj) => {
              const mins = projectMinutesMap.get(proj.id) || 0;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    onOpenProjectTasks(proj.id);
                    onCloseMobileDrawer();
                  }}
                  title={`Open tasks for ${proj.name}`}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: proj.color }}
                    />
                    <span className="truncate">{proj.name}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B] shrink-0">
                    {formatDurationMinutes(mins)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  const contextPanelContent = (isDrawer: boolean) => (
    <div className="w-48 xl:w-52 bg-white dark:bg-[#121721] border-r border-[#EEF1F6] dark:border-[#232C3B] flex flex-col justify-between py-5 px-3.5 h-full shrink-0">
      <div className="flex flex-col min-h-0 flex-1">
        <div className="flex items-center justify-between px-2 mb-4 shrink-0">
          <h2 className="font-display text-lg font-semibold text-[#151923] dark:text-[#F1F5F9]">
            {viewTitles[activeView]}
          </h2>
          {isDrawer && (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              aria-label="Close sidebar"
              className="p-1 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="overflow-y-auto pr-0.5 flex-1 min-h-0">
          {activeView === 'today' && renderDashboardPanel()}
          {activeView === 'tasks' && renderTasksPanel()}
          {activeView === 'analytics' && renderAnalyticsPanel()}
          {activeView === 'history' && renderHistoryPanel()}
          {activeView === 'projects' && renderProjectsPanel()}
        </div>
      </div>

      <div className="space-y-2.5 pt-3 shrink-0">
        {hasTimerActivity && activeView !== 'today' && (
          <button
            type="button"
            onClick={() => handleNavSelect('today')}
            className="w-full text-left bg-[#ECFDF3] dark:bg-[#12B76A]/15 border border-[#D1FADF] dark:border-[#12B76A]/30 rounded-xl p-2.5 transition-colors cursor-pointer"
          >
            <span className="text-[11px] font-medium text-[#12B76A] block">
              {activeTimer.isRunning ? 'Timer running' : 'Timer paused'}
            </span>
            <p className="font-mono tabular-nums text-sm font-bold text-[#151923] dark:text-[#F1F5F9] mt-0.5">
              {formatStopwatchMs(timerDisplayMs)}
            </p>
            <p className="text-[11px] text-[#5C6475] dark:text-[#A3B0C2] truncate">
              {runningProject ? runningProject.name : 'Active session'}
            </p>
          </button>
        )}

        <div className="bg-[#F6F8FB] dark:bg-[#1E2633] rounded-xl p-3">
          <div className="flex items-baseline justify-between mb-1.5">
            <span className="text-[11px] font-medium text-[#5C6475] dark:text-[#A3B0C2]">Today</span>
            <span className="font-mono tabular-nums text-xs font-semibold text-[#151923] dark:text-[#F1F5F9]">
              {formatDurationMinutes(todayMinutes)} / {dailyGoalHours}h
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#E8ECF2] dark:bg-[#2A3446] overflow-hidden">
            <div
              className="h-full bg-[#12B76A] rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Tablet (md): Sticky 100vh dark icon rail always visible */}
      <aside className="hidden md:flex lg:hidden sticky top-0 h-screen shrink-0 z-20">
        {railContent}
      </aside>

      {/* Desktop (lg+): Sticky 100vh full dual-rail sidebar always visible in viewport */}
      <aside className="hidden lg:flex sticky top-0 h-screen shrink-0 z-20">
        {railContent}
        {contextPanelContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer for full sidebar access */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace sidebar"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div
            className="fixed inset-0 bg-[#151923]/35 dark:bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobileDrawer}
          />
          <div className="relative z-10 flex h-full shadow-xl">
            {railContent}
            {contextPanelContent(true)}
          </div>
        </div>
      )}

      {/* Mobile (< md) Compact Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#151B25]/95 backdrop-blur-sm border-t border-[#EEF1F6] dark:border-[#232C3B] px-2 py-1.5 flex items-center justify-around"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavSelect(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer min-w-[52px] ${
                isActive ? 'text-[#12B76A]' : 'text-[#5C6475] dark:text-[#A3B0C2]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
