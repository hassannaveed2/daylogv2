import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { LoginDashboard } from './components/LoginDashboard';
import { NotificationPopup, NotificationPopupPayload } from './components/NotificationPopup';
import { ProjectsView } from './components/ProjectsView';
import { Sidebar } from './components/Sidebar';
import { TasksView } from './components/TasksView';
import { ToastContainer, ToastItem } from './components/Toast';
import { TodayView } from './components/TodayView';
import { getTaskAlertKey, TopBar } from './components/TopBar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import {
  getPakistanTimeInfo,
  getSlotStorageToken,
  PakistanTimeInfo,
  playNotificationChime,
  unlockNotificationAudio,
} from './lib/notifications';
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

function getSentSlotsStorageKey(uid: string): string {
  return `daylog_sent_slots_v1_${uid}`;
}

function getSoundPrefStorageKey(uid: string): string {
  return `daylog_notif_sound_v1_${uid}`;
}

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function loadSoundPref(uid: string): boolean {
  try {
    const raw = localStorage.getItem(getSoundPrefStorageKey(uid));
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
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
  const [sentSlotKeys, setSentSlotKeys] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [pktTime, setPktTime] = useState<PakistanTimeInfo>(() => getPakistanTimeInfo());
  const [activePopup, setActivePopup] = useState<NotificationPopupPayload | null>(null);
  const dispatchedSessionSlotsRef = useRef<Set<string>>(new Set());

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

  // Keep Pakistan GMT+5 clock fresh so 10:00 AM and 8:00 PM windows fire while app stays open
  useEffect(() => {
    const tick = () => setPktTime(getPakistanTimeInfo());
    tick();
    const interval = window.setInterval(tick, 15000);
    return () => window.clearInterval(interval);
  }, []);

  // Unlock Web Audio on first user gesture so scheduled chimes can play cleanly
  useEffect(() => {
    const handleUnlock = () => unlockNotificationAudio();
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  useEffect(() => {
    dispatchedSessionSlotsRef.current = new Set();
    setActivePopup(null);
    if (!user) {
      setActiveTimer({ ...EMPTY_TIMER, dateKey: toLocalDateKey() });
      setReadAlertKeys([]);
      setSentSlotKeys([]);
      setSoundEnabled(true);
      return;
    }
    setActiveTimer(loadTimerDraft(user.uid));
    setReadAlertKeys(loadStringArray(getAlertStorageKey(user.uid)));
    setSentSlotKeys(loadStringArray(getSentSlotsStorageKey(user.uid)));
    setSoundEnabled(loadSoundPref(user.uid));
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
      localStorage.setItem(getSentSlotsStorageKey(user.uid), JSON.stringify(sentSlotKeys.slice(-60)));
    } catch {
      // Ignore storage quota errors
    }
  }, [user, sentSlotKeys]);

  useEffect(() => {
    if (!user) return;
    try {
      localStorage.setItem(getSoundPrefStorageKey(user.uid), String(soundEnabled));
    } catch {
      // Ignore storage quota errors
    }
  }, [user, soundEnabled]);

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

  const dispatchNotificationPopup = useCallback(
    (dueTasks: Task[], slotLabel: string, timeInfo: PakistanTimeInfo, isPreview = false) => {
      const headline =
        dueTasks.length === 0
          ? 'Notification chime & popup preview'
          : dueTasks.length === 1
            ? dueTasks[0].dueDate < timeInfo.dateKey
              ? `Overdue task: ${dueTasks[0].title}`
              : `Due today: ${dueTasks[0].title}`
            : `${dueTasks.length} tasks due or overdue`;

      setActivePopup({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        headline,
        slotLabel,
        pktClock: timeInfo.formattedClock,
        pktDateKey: timeInfo.dateKey,
        tasks: dueTasks,
        isPreview,
      });

      if (soundEnabled) {
        void playNotificationChime();
      }

      if (
        !isPreview &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const body =
            dueTasks.length === 1
              ? `${dueTasks[0].title} (${dueTasks[0].dueDate === timeInfo.dateKey ? 'Due today' : `Due ${dueTasks[0].dueDate}`})`
              : `${dueTasks.length} tasks require your attention (${slotLabel}).`;
          new Notification('Daylog Task Alert (PKT)', { body });
        } catch {
          // Ignore browser notification restrictions inside sandboxed iframes
        }
      }
    },
    [soundEnabled]
  );

  // Scheduled notification dispatch: ONLY at Start of Day (10:00 AM PKT) and Day End (8:00 PM PKT), GMT+5
  useEffect(() => {
    if (!user || loadingData) return;
    if (!pktTime.activeSlot || !pktTime.activeSlotLabel) return;

    const slotToken = getSlotStorageToken(pktTime.dateKey, pktTime.activeSlot);
    if (sentSlotKeys.includes(slotToken) || dispatchedSessionSlotsRef.current.has(slotToken)) {
      return;
    }

    const readSet = new Set(readAlertKeys);
    const dueTasks = tasks
      .filter(
        (t) =>
          t.status !== 'done' &&
          Boolean(t.dueDate) &&
          t.dueDate <= pktTime.dateKey &&
          !readSet.has(getTaskAlertKey(t))
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    if (dueTasks.length === 0) return;

    dispatchedSessionSlotsRef.current.add(slotToken);
    setSentSlotKeys((prev) => (prev.includes(slotToken) ? prev : [...prev.slice(-60), slotToken]));
    dispatchNotificationPopup(dueTasks, pktTime.activeSlotLabel, pktTime, false);
  }, [user, loadingData, tasks, readAlertKeys, sentSlotKeys, pktTime, dispatchNotificationPopup]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockNotificationAudio();
        void playNotificationChime();
      }
      notify(next ? 'Notification sound enabled.' : 'Notification sound muted.', 'info');
      return next;
    });
  }, [notify]);

  const handlePreviewNotification = useCallback(() => {
    unlockNotificationAudio();
    const currentPkt = getPakistanTimeInfo();
    const dueNow = tasks
      .filter((t) => t.status !== 'done' && Boolean(t.dueDate) && t.dueDate <= currentPkt.dateKey)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const sampleTasks =
      dueNow.length > 0
        ? dueNow
        : tasks.filter((t) => t.status !== 'done').slice(0, 2);
    const previewLabel = currentPkt.activeSlotLabel || 'Preview · PKT Schedule (10 AM / 8 PM)';
    dispatchNotificationPopup(sampleTasks, previewLabel, currentPkt, true);
  }, [tasks, dispatchNotificationPopup]);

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
      setTaskStatusFilter(task.dueDate < pktTime.dateKey ? 'overdue' : 'due_today');
      setActiveView('tasks');
    },
    [handleMarkAlertRead, pktTime.dateKey]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-semibold text-[#151923] dark:text-[#F1F5F9]">Daylog</p>
          <p className="text-xs text-[#8C95A6] dark:text-[#7B879B]">Preparing your workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginDashboard />;
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] text-[#151923] dark:text-[#F1F5F9] flex overflow-x-clip">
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
          pktTime={pktTime}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onPreviewNotification={handlePreviewNotification}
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

      <NotificationPopup
        popup={activePopup}
        projects={projects}
        onDismiss={() => setActivePopup(null)}
        onOpenTask={handleOpenAlertTask}
        onOpenAllTasks={() => {
          setSelectedProjectFilter('all');
          setTaskStatusFilter('due_today');
          setActiveView('tasks');
        }}
        onTrackTask={(task) => {
          handleMarkAlertRead(getTaskAlertKey(task));
          handleTrackTask(task);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <AuthProvider>
          <WorkspaceApp />
        </AuthProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}
