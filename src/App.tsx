import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { LoginDashboard } from './components/LoginDashboard';
import { ProjectsView } from './components/ProjectsView';
import { Sidebar } from './components/Sidebar';
import { TasksView } from './components/TasksView';
import { ToastContainer, ToastItem } from './components/Toast';
import { TodayView } from './components/TodayView';
import { getTaskAlertKey, TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import {
  ActiveTimerDraft,
  AnalyticsRangeDays,
  AppView,
  HistoryFilterMode,
  Task,
  TaskFilterMode,
  toLocalDateKey,
} from './types/daylog';

const EMPTY_TIMER: ActiveTimerDraft = {
  projectId: '',
  note: '',
  dateKey: toLocalDateKey(),
  isRunning: false,
  accumulatedMs: 0,
  startedAtMs: null,
};

function getTimerStorageKey(uid: string): string {
  return `daylog_active_timer_v1_${uid}`;
}

function loadTimerDraft(uid: string): ActiveTimerDraft {
  try {
    const raw = localStorage.getItem(getTimerStorageKey(uid));
    if (!raw) return { ...EMPTY_TIMER, dateKey: toLocalDateKey() };
    const parsed = JSON.parse(raw) as Partial<ActiveTimerDraft>;
    return {
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : '',
      note: typeof parsed.note === 'string' ? parsed.note : '',
      dateKey: typeof parsed.dateKey === 'string' ? parsed.dateKey : toLocalDateKey(),
      isRunning: Boolean(parsed.isRunning),
      accumulatedMs: typeof parsed.accumulatedMs === 'number' ? parsed.accumulatedMs : 0,
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
    };
  } catch {
    return { ...EMPTY_TIMER, dateKey: toLocalDateKey() };
  }
}

function getAlertStorageKey(uid: string): string {
  return `daylog_read_alerts_v1_${uid}`;
}

function loadReadAlertKeys(uid: string): string[] {
  try {
    const raw = localStorage.getItem(getAlertStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function WorkspaceApp() {
  const { authReady, user, profile, projects, timeEntries, dailyReports, tasks, loadingData, addTimeEntry, updateTaskStatus } = useAuth();
  const [activeView, setActiveView] = useState<AppView>('today');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toLocalDateKey());
  const [selectedProjectFilter, setSelectedProjectFilter] = useState<string | 'all'>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskFilterMode>('open');
  const [analyticsRangeDays, setAnalyticsRangeDays] = useState<AnalyticsRangeDays>(7);
  const [analyticsProjectId, setAnalyticsProjectId] = useState<string>('all');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilterMode>('all');
  const [projectsShowArchived, setProjectsShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeTimer, setActiveTimer] = useState<ActiveTimerDraft>(EMPTY_TIMER);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [readAlertKeys, setReadAlertKeys] = useState<string[]>([]);
  const notifiedAlertKeysRef = useRef<Set<string>>(new Set());

  const notify = useCallback((message: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    notifiedAlertKeysRef.current = new Set();
    if (!user) {
      setActiveTimer({ ...EMPTY_TIMER, dateKey: toLocalDateKey() });
      setReadAlertKeys([]);
      return;
    }
    setActiveTimer(loadTimerDraft(user.uid));
    setReadAlertKeys(loadReadAlertKeys(user.uid));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    try {
      localStorage.setItem(getAlertStorageKey(user.uid), JSON.stringify(readAlertKeys.slice(-200)));
    } catch {
      // Ignore storage quota errors
    }
  }, [user, readAlertKeys]);

  useEffect(() => {
    if (!user) return;
    try {
      localStorage.setItem(getTimerStorageKey(user.uid), JSON.stringify(activeTimer));
    } catch {
      // Ignore storage quota errors
    }
  }, [user, activeTimer]);

  useEffect(() => {
    if (!activeTimer.isRunning) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTimer.isRunning]);

  const timerDisplayMs = useMemo(() => {
    if (!activeTimer.isRunning || activeTimer.startedAtMs === null) {
      return activeTimer.accumulatedMs;
    }
    return activeTimer.accumulatedMs + Math.max(0, nowMs - activeTimer.startedAtMs);
  }, [activeTimer, nowMs]);

  const handleStartTimer = useCallback((projectId: string, note: string, dateKey: string) => {
    const now = Date.now();
    setNowMs(now);
    setActiveTimer({
      projectId,
      note,
      dateKey,
      isRunning: true,
      accumulatedMs: 0,
      startedAtMs: now,
    });
  }, []);

  const handlePauseTimer = useCallback(() => {
    const now = Date.now();
    setActiveTimer((prev) => {
      if (!prev.isRunning || prev.startedAtMs === null) return prev;
      return {
        ...prev,
        isRunning: false,
        accumulatedMs: prev.accumulatedMs + Math.max(0, now - prev.startedAtMs),
        startedAtMs: null,
      };
    });
  }, []);

  const handleResumeTimer = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setActiveTimer((prev) => {
      if (prev.isRunning) return prev;
      return {
        ...prev,
        isRunning: true,
        startedAtMs: now,
      };
    });
  }, []);

  const handleDiscardTimer = useCallback(() => {
    setActiveTimer((prev) => ({
      ...EMPTY_TIMER,
      projectId: prev.projectId,
      dateKey: selectedDateKey,
    }));
    notify('Timer discarded.', 'info');
  }, [selectedDateKey, notify]);

  const handleUpdateTimerMeta = useCallback((patch: { projectId?: string; note?: string }) => {
    setActiveTimer((prev) => ({
      ...prev,
      ...patch,
    }));
  }, []);

  const handleCommitTimer = useCallback(async () => {
    const now = Date.now();
    const totalMs =
      activeTimer.isRunning && activeTimer.startedAtMs !== null
        ? activeTimer.accumulatedMs + Math.max(0, now - activeTimer.startedAtMs)
        : activeTimer.accumulatedMs;
    const durationMinutes = Math.max(1, Math.min(1440, Math.round(totalMs / 60000)));
    const activeFallbackProject = projects.find((p) => !p.archived)?.id || '';
    const targetProjectId = activeTimer.projectId || activeFallbackProject;

    if (!targetProjectId) {
      throw new Error('Please choose a project first.');
    }

    await addTimeEntry({
      projectId: targetProjectId,
      dateKey: selectedDateKey,
      durationMinutes,
      note: activeTimer.note,
      entryMode: 'timer',
    });

    setActiveTimer({
      ...EMPTY_TIMER,
      projectId: targetProjectId,
      dateKey: selectedDateKey,
    });
  }, [activeTimer, projects, selectedDateKey, addTimeEntry]);

  const handleOpenDate = useCallback((dateKey: string) => {
    setSelectedDateKey(dateKey);
    setActiveView('today');
  }, []);

  const handleSelectProjectFromSidebar = useCallback((projectId: string | 'all') => {
    setSelectedProjectFilter(projectId);
    if (projectId !== 'all') {
      setActiveTimer((prev) => (prev.isRunning ? prev : { ...prev, projectId }));
    }
  }, []);

  const handleTrackTask = useCallback(
    (task: Task) => {
      if (activeTimer.isRunning || activeTimer.accumulatedMs > 0) {
        notify('Save or discard your current timer session first.', 'info');
        setActiveView('today');
        return;
      }
      handleStartTimer(task.projectId, task.title, selectedDateKey);
      if (task.status === 'todo') {
        void updateTaskStatus(task.id, 'in_progress');
      }
      setActiveView('today');
      notify('Timer started for task.');
    },
    [
      activeTimer.isRunning,
      activeTimer.accumulatedMs,
      handleStartTimer,
      selectedDateKey,
      updateTaskStatus,
      notify,
    ]
  );

  const handleOpenProjectTasks = useCallback((projectId: string) => {
    setSelectedProjectFilter(projectId);
    setActiveView('tasks');
  }, []);

  const todayKey = toLocalDateKey();
  const todayMinutes = useMemo(
    () =>
      timeEntries
        .filter((e) => e.dateKey === todayKey)
        .reduce((sum, e) => sum + e.durationMinutes, 0),
    [timeEntries, todayKey]
  );

  // Send in-app toast & optional desktop notification when open tasks reach their due date
  useEffect(() => {
    if (!user || loadingData) return;
    const readSet = new Set(readAlertKeys);
    const newlyDue = tasks.filter((t) => {
      if (t.status === 'done' || !t.dueDate || t.dueDate > todayKey) return false;
      const key = getTaskAlertKey(t);
      return !readSet.has(key) && !notifiedAlertKeysRef.current.has(key);
    });
    if (newlyDue.length === 0) return;

    for (const task of newlyDue) {
      notifiedAlertKeysRef.current.add(getTaskAlertKey(task));
    }

    if (newlyDue.length === 1) {
      const only = newlyDue[0];
      const msg =
        only.dueDate === todayKey
          ? `Task due today: ${only.title}`
          : `Overdue task alert: ${only.title}`;
      notify(msg, 'info');
    } else {
      notify(`${newlyDue.length} tasks have reached their due date — check notifications.`, 'info');
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const body =
          newlyDue.length === 1
            ? `${newlyDue[0].title} (${newlyDue[0].dueDate === todayKey ? 'Due today' : `Due ${newlyDue[0].dueDate}`})`
            : `${newlyDue.length} tasks are due today or overdue.`;
        new Notification('Daylog Task Due-Date Alert', { body });
      } catch {
        // Ignore browser notification restrictions inside sandboxed iframes
      }
    }
  }, [user, loadingData, tasks, readAlertKeys, todayKey, notify]);

  const handleMarkAlertRead = useCallback((alertKey: string) => {
    setReadAlertKeys((prev) => (prev.includes(alertKey) ? prev : [...prev, alertKey]));
  }, []);

  const handleMarkAllAlertsRead = useCallback((alertKeys: string[]) => {
    setReadAlertKeys((prev) => Array.from(new Set([...prev, ...alertKeys])));
  }, []);

  const handleOpenAlertTask = useCallback(
    (task: Task) => {
      handleMarkAlertRead(getTaskAlertKey(task));
      setSelectedProjectFilter(task.projectId);
      setTaskStatusFilter(task.dueDate < todayKey ? 'overdue' : 'due_today');
      setActiveView('tasks');
    },
    [handleMarkAlertRead, todayKey]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-semibold text-[#151923]">Daylog</p>
          <p className="text-xs text-[#8C95A6]">Preparing your workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginDashboard />;
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#151923] flex overflow-x-clip">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        selectedProjectFilter={selectedProjectFilter}
        onSelectProjectFilter={handleSelectProjectFromSidebar}
        taskStatusFilter={taskStatusFilter}
        onChangeTaskStatusFilter={setTaskStatusFilter}
        analyticsRangeDays={analyticsRangeDays}
        onChangeAnalyticsRangeDays={setAnalyticsRangeDays}
        analyticsProjectId={analyticsProjectId}
        onChangeAnalyticsProjectId={setAnalyticsProjectId}
        historyFilter={historyFilter}
        onChangeHistoryFilter={setHistoryFilter}
        projectsShowArchived={projectsShowArchived}
        onChangeProjectsShowArchived={setProjectsShowArchived}
        onOpenDate={handleOpenDate}
        onOpenProjectTasks={handleOpenProjectTasks}
        todayMinutes={todayMinutes}
        dailyGoalHours={profile?.dailyGoalHours ?? 8}
        activeTimer={activeTimer}
        timerDisplayMs={timerDisplayMs}
        projects={projects}
        tasks={tasks}
        timeEntries={timeEntries}
        dailyReports={dailyReports}
        mobileDrawerOpen={mobileDrawerOpen}
        onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col pb-20 md:pb-8">
        <TopBar
          activeView={activeView}
          selectedDateKey={selectedDateKey}
          onChangeDateKey={setSelectedDateKey}
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
          onOpenSidebarDrawer={() => setMobileDrawerOpen(true)}
          tasks={tasks}
          projects={projects}
          readAlertKeys={readAlertKeys}
          onMarkAlertRead={handleMarkAlertRead}
          onMarkAllAlertsRead={handleMarkAllAlertsRead}
          onOpenAlertTask={handleOpenAlertTask}
          onTrackTask={handleTrackTask}
          onOpenTasksView={() => setActiveView('tasks')}
          onNotify={notify}
        />

        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-6">
          {activeView === 'today' && (
            <TodayView
              selectedDateKey={selectedDateKey}
              selectedProjectFilter={selectedProjectFilter}
              searchQuery={searchQuery}
              onClearProjectFilter={() => setSelectedProjectFilter('all')}
              onOpenHistory={() => setActiveView('history')}
              onOpenTasks={() => setActiveView('tasks')}
              onTrackTask={handleTrackTask}
              activeTimer={activeTimer}
              timerDisplayMs={timerDisplayMs}
              onStartTimer={handleStartTimer}
              onPauseTimer={handlePauseTimer}
              onResumeTimer={handleResumeTimer}
              onDiscardTimer={handleDiscardTimer}
              onUpdateTimerMeta={handleUpdateTimerMeta}
              onCommitTimer={handleCommitTimer}
              onNotify={notify}
            />
          )}

          {activeView === 'tasks' && (
            <TasksView
              selectedProjectFilter={selectedProjectFilter}
              onChangeProjectFilter={handleSelectProjectFromSidebar}
              statusFilter={taskStatusFilter}
              onChangeStatusFilter={setTaskStatusFilter}
              globalSearchQuery={searchQuery}
              onTrackTask={handleTrackTask}
              onOpenProjects={() => setActiveView('projects')}
              onNotify={notify}
            />
          )}

          {activeView === 'analytics' && (
            <AnalyticsView
              rangeDays={analyticsRangeDays}
              onChangeRangeDays={setAnalyticsRangeDays}
              filterProjectId={analyticsProjectId}
              onChangeFilterProjectId={setAnalyticsProjectId}
              onOpenDate={handleOpenDate}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              filter={historyFilter}
              onChangeFilter={setHistoryFilter}
              globalSearchQuery={searchQuery}
              onOpenDate={handleOpenDate}
              onNotify={notify}
            />
          )}

          {activeView === 'projects' && (
            <ProjectsView
              showArchived={projectsShowArchived}
              onChangeShowArchived={setProjectsShowArchived}
              onOpenProjectTasks={handleOpenProjectTasks}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
