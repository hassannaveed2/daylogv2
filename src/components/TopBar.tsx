import { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LogOut,
  Menu,
  Moon,
  Play,
  Search,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { PakistanTimeInfo } from '../lib/notifications';
import {
  AppView,
  formatCompactDate,
  formatDateReadable,
  Project,
  shiftDateKey,
  Task,
  toLocalDateKey,
} from '../types/daylog';

interface TopBarProps {
  activeView: AppView;
  selectedDateKey: string;
  onChangeDateKey: (nextKey: string) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  onOpenSidebarDrawer: () => void;
  tasks: Task[];
  projects: Project[];
  pktTime: PakistanTimeInfo;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onPreviewNotification: () => void;
  readAlertKeys: string[];
  onMarkAlertRead: (alertKey: string) => void;
  onMarkAllAlertsRead: (alertKeys: string[]) => void;
  onOpenAlertTask: (task: Task) => void;
  onTrackTask: (task: Task) => void;
  onOpenTasksView: () => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

export interface DueDateAlertItem {
  alertKey: string;
  task: Task;
  projectName: string;
  projectColor: string;
  isOverdue: boolean;
  isRead: boolean;
}

export function getTaskAlertKey(task: Task): string {
  return `${task.id}:${task.dueDate}`;
}

export function TopBar({
  activeView,
  selectedDateKey,
  onChangeDateKey,
  searchQuery,
  onChangeSearchQuery,
  onOpenSidebarDrawer,
  tasks,
  projects,
  pktTime,
  soundEnabled,
  onToggleSound,
  onPreviewNotification,
  readAlertKeys,
  onMarkAlertRead,
  onMarkAllAlertsRead,
  onOpenAlertTask,
  onTrackTask,
  onOpenTasksView,
  onNotify,
}: TopBarProps) {
  const { user, profile, signOutUser, updateDailyGoal } = useAuth();
  const { theme, isDark, setTheme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [goalInput, setGoalInput] = useState(String(profile?.dailyGoalHours ?? 8));
  const [savingGoal, setSavingGoal] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setGoalInput(String(profile?.dailyGoalHours ?? 8));
  }, [profile?.dailyGoalHours]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    }
    if (menuOpen || notifOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen, notifOpen]);

  const todayKey = toLocalDateKey();

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const dueAlerts = useMemo<DueDateAlertItem[]>(() => {
    const readSet = new Set(readAlertKeys);
    return tasks
      .filter((t) => t.status !== 'done' && Boolean(t.dueDate) && t.dueDate <= pktTime.dateKey)
      .map((t) => {
        const proj = projectMap.get(t.projectId);
        const alertKey = getTaskAlertKey(t);
        return {
          alertKey,
          task: t,
          projectName: proj?.name || 'Project',
          projectColor: proj?.color || '#5B52E5',
          isOverdue: t.dueDate < pktTime.dateKey,
          isRead: readSet.has(alertKey),
        };
      })
      .sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        return b.task.dueDate.localeCompare(a.task.dueDate);
      });
  }, [tasks, projectMap, readAlertKeys, pktTime.dateKey]);

  const unreadAlerts = useMemo(() => dueAlerts.filter((a) => !a.isRead), [dueAlerts]);
  const hasUnreadOverdue = useMemo(() => unreadAlerts.some((a) => a.isOverdue), [unreadAlerts]);

  const displayName = profile?.displayName || user?.displayName || 'Workspace';
  const firstName = displayName.split(' ')[0] || displayName;
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  async function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(goalInput);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 24) {
      onNotify('Daily goal must be between 1 and 24 hours.', 'error');
      return;
    }
    setSavingGoal(true);
    try {
      await updateDailyGoal(parsed);
      onNotify('Daily hour goal updated.');
      setMenuOpen(false);
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleEnableDesktopAlerts() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === 'granted') {
        onNotify('Desktop due-date alerts enabled.');
      } else {
        onNotify('Browser alerts remain disabled.', 'info');
      }
    } catch {
      onNotify('Could not request notification permission in this browser.', 'info');
    }
  }

  return (
    <header className="px-4 sm:px-6 lg:px-8 pt-5 pb-4">
      <div className="max-w-[1280px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Drawer Trigger (< lg) + Greeting + Date Subtitle & Picker */}
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebarDrawer}
            aria-label="Open projects and navigation panel"
            className="lg:hidden mt-0.5 w-10 h-10 rounded-xl bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] text-[#151923] dark:text-[#F1F5F9] flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633]"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl lg:text-[26px] font-normal text-[#151923] dark:text-[#F1F5F9] tracking-tight leading-tight truncate">
              Welcome Back, <span className="font-bold">{firstName}</span>
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <p className="text-xs sm:text-sm text-[#8C95A6] dark:text-[#7B879B]">
                {formatDateReadable(selectedDateKey)}
              </p>

              {activeView === 'today' && (
                <div className="flex items-center gap-1 ml-1">
                  <button
                    type="button"
                    onClick={() => onChangeDateKey(shiftDateKey(selectedDateKey, -1))}
                    aria-label="Previous day"
                    className="p-1 rounded-md text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-white dark:hover:bg-[#151B25] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="date"
                    value={selectedDateKey}
                    max={todayKey}
                    onChange={(e) => {
                      if (e.target.value) onChangeDateKey(e.target.value);
                    }}
                    aria-label="Select date"
                    className="px-2 py-0.5 text-xs font-mono tabular-nums text-[#5C6475] dark:text-[#A3B0C2] bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-md focus:outline-none focus:border-[#12B76A] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => onChangeDateKey(shiftDateKey(selectedDateKey, 1))}
                    disabled={selectedDateKey >= todayKey}
                    aria-label="Next day"
                    className="p-1 rounded-md text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-white dark:hover:bg-[#151B25] disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  {selectedDateKey !== todayKey && (
                    <button
                      type="button"
                      onClick={() => onChangeDateKey(todayKey)}
                      className="px-2 py-0.5 text-xs font-medium text-[#12B76A] hover:bg-[#ECFDF3] dark:hover:bg-[#12B76A]/15 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Today
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Search Field + Theme Toggle + Notification Bell + Goal Trigger + Avatar */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="relative flex-1 sm:w-52 lg:w-60 xl:w-68">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="Search using keyword"
              aria-label="Search using keyword"
              className="w-full pl-4 pr-10 py-2.5 text-sm bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-full text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] shadow-[0_2px_10px_rgba(17,24,39,0.03)] dark:shadow-none focus:outline-none focus:border-[#12B76A]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C95A6] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <Search className="w-4 h-4 text-[#8C95A6] dark:text-[#7B879B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-10 h-10 rounded-full bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] hover:border-[#D0D7E2] dark:hover:border-[#344156] text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] flex items-center justify-center shadow-[0_2px_10px_rgba(17,24,39,0.03)] dark:shadow-none transition-colors cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#F79009]" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Due-Date Task Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setNotifOpen((prev) => !prev);
              }}
              title="Task due-date notifications"
              aria-label={`Task notifications${unreadAlerts.length > 0 ? ` (${unreadAlerts.length} unread)` : ''}`}
              aria-expanded={notifOpen}
              className={`relative w-10 h-10 rounded-full bg-white dark:bg-[#151B25] border flex items-center justify-center shadow-[0_2px_10px_rgba(17,24,39,0.03)] dark:shadow-none transition-colors cursor-pointer ${
                notifOpen
                  ? 'border-[#12B76A] text-[#151923] dark:text-[#F1F5F9]'
                  : 'border-[#EEF1F6] dark:border-[#232C3B] hover:border-[#D0D7E2] dark:hover:border-[#344156] text-[#5C6475] dark:text-[#A3B0C2]'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadAlerts.length > 0 && (
                <span
                  className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center border-2 border-[#F6F8FB] dark:border-[#0D1117] font-mono tabular-nums ${
                    hasUnreadOverdue ? 'bg-[#D92D20]' : 'bg-[#12B76A]'
                  }`}
                >
                  {unreadAlerts.length > 9 ? '9+' : unreadAlerts.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2.5 w-[320px] sm:w-[376px] bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-2xl shadow-xl dark:shadow-[0_18px_42px_rgba(0,0,0,0.55)] p-4 z-40">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-[#151923] dark:text-[#F1F5F9]">
                      Notifications
                    </h2>
                    <p className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                      {unreadAlerts.length > 0
                        ? `${unreadAlerts.length} due-date ${unreadAlerts.length === 1 ? 'alert' : 'alerts'} unread`
                        : dueAlerts.length > 0
                          ? 'All due-date alerts reviewed'
                          : 'No due-date alerts'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onToggleSound}
                      title={soundEnabled ? 'Mute notification sound' : 'Unmute notification sound'}
                      aria-label={soundEnabled ? 'Mute notification sound' : 'Unmute notification sound'}
                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        soundEnabled
                          ? 'border-[#EEF1F6] dark:border-[#12B76A]/30 text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25'
                          : 'border-[#EEF1F6] dark:border-[#252E3D] text-[#8C95A6] dark:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {unreadAlerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkAllAlertsRead(unreadAlerts.map((a) => a.alertKey))}
                        className="text-xs font-semibold text-[#12B76A] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 px-3 py-2 rounded-xl bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#EEF1F6] dark:border-[#252E3D] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#151923] dark:text-[#F1F5F9] flex items-center gap-1.5">
                      <Clock3 className="w-3 h-3 text-[#12B76A] shrink-0" />
                      <span className="truncate">10:00 AM &amp; 8:00 PM PKT (GMT+5)</span>
                    </p>
                    <p className="text-[10px] text-[#8C95A6] dark:text-[#7B879B] mt-0.5 truncate font-mono tabular-nums">
                      {pktTime.formattedClock} · {pktTime.nextDispatchLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onPreviewNotification();
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-[#5C6475] dark:text-[#A3B0C2] bg-white dark:bg-[#151B25] border border-[#E8ECF2] dark:border-[#2B3547] hover:border-[#12B76A] hover:text-[#12B76A] rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Test alert
                  </button>
                </div>

                {notifPermission === 'default' && (
                  <div className="mt-2 px-3 py-2 rounded-xl bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#EEF1F6] dark:border-[#252E3D] flex items-center justify-between gap-3">
                    <span className="text-[11px] text-[#5C6475] dark:text-[#A3B0C2] leading-snug">
                      Get browser alerts when tasks hit their due date
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleEnableDesktopAlerts()}
                      className="px-2.5 py-1 text-[11px] font-semibold text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Enable
                    </button>
                  </div>
                )}

                {dueAlerts.length === 0 ? (
                  <div className="py-8 text-center">
                    <div className="w-10 h-10 rounded-full bg-[#F6F8FB] dark:bg-[#1E2633] text-[#8C95A6] dark:text-[#7B879B] flex items-center justify-center mx-auto mb-2">
                      <Bell className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-medium text-[#151923] dark:text-[#F1F5F9]">
                      No due-date alerts right now
                    </p>
                    <p className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] mt-1">
                      Tasks reaching their due date or becoming overdue will alert you here.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-2 max-h-[320px] overflow-y-auto divide-y divide-[#F1F4F9] dark:divide-[#232C3B] pr-1">
                    {dueAlerts.map((alert) => (
                      <li key={alert.alertKey} className="py-3 first:pt-2 last:pb-1">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                              alert.isRead
                                ? 'bg-transparent'
                                : alert.isOverdue
                                  ? 'bg-[#D92D20]'
                                  : 'bg-[#12B76A]'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  onOpenAlertTask(alert.task);
                                }}
                                className={`text-left text-xs leading-snug cursor-pointer hover:text-[#12B76A] transition-colors ${
                                  alert.isRead
                                    ? 'font-medium text-[#5C6475] dark:text-[#A3B0C2]'
                                    : 'font-semibold text-[#151923] dark:text-[#F1F5F9]'
                                }`}
                              >
                                {alert.task.title}
                              </button>
                              {!alert.isRead && (
                                <button
                                  type="button"
                                  onClick={() => onMarkAlertRead(alert.alertKey)}
                                  title="Mark alert as read"
                                  aria-label={`Mark ${alert.task.title} as read`}
                                  className="p-1 text-[#8C95A6] dark:text-[#7B879B] hover:text-[#12B76A] rounded-md cursor-pointer shrink-0"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: alert.projectColor }}
                                />
                                <span className="truncate max-w-[120px]">{alert.projectName}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-medium ${
                                  alert.isOverdue ? 'text-[#D92D20] dark:text-[#F97066]' : 'text-[#12B76A]'
                                }`}
                              >
                                {alert.isOverdue
                                  ? `Overdue · ${formatCompactDate(alert.task.dueDate)}`
                                  : 'Due today'}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 mt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  onOpenAlertTask(alert.task);
                                }}
                                className="text-[11px] font-medium text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
                              >
                                Open task
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  onMarkAlertRead(alert.alertKey);
                                  onTrackTask(alert.task);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#12B76A] hover:text-[#0E9F5B] cursor-pointer"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                Track
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="pt-2.5 mt-2 border-t border-[#F1F4F9] dark:border-[#232C3B] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onOpenTasksView();
                    }}
                    className="text-xs font-medium text-[#12B76A] hover:underline cursor-pointer"
                  >
                    Manage all tasks
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="relative" ref={menuRef}>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setMenuOpen((prev) => !prev);
                }}
                title="Daily goal & account"
                aria-label="Daily goal and account settings"
                className="w-10 h-10 rounded-full bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] hover:border-[#D0D7E2] dark:hover:border-[#344156] text-[#5C6475] dark:text-[#A3B0C2] flex items-center justify-center shadow-[0_2px_10px_rgba(17,24,39,0.03)] dark:shadow-none transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setMenuOpen((prev) => !prev);
                }}
                aria-label="Account menu"
                className="w-10 h-10 rounded-full overflow-hidden border-2 border-white dark:border-[#232C3B] shadow-[0_2px_10px_rgba(17,24,39,0.08)] cursor-pointer shrink-0"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="w-full h-full bg-[#ECFDF3] dark:bg-[#12B76A]/20 text-[#12B76A] text-xs font-bold flex items-center justify-center">
                    {initials || 'U'}
                  </span>
                )}
              </button>
            </div>

            {menuOpen && (
              <div className="absolute right-0 mt-2.5 w-72 bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-2xl shadow-lg dark:shadow-[0_18px_42px_rgba(0,0,0,0.55)] p-4 z-40">
                <div className="pb-3 mb-3 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                  <p className="text-sm font-semibold text-[#151923] dark:text-[#F1F5F9] truncate">{displayName}</p>
                  <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] truncate">{user?.email}</p>
                </div>

                <div className="pb-3 mb-3 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                  <span className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-2">
                    Appearance
                  </span>
                  <div
                    role="group"
                    aria-label="Theme mode"
                    className="grid grid-cols-2 gap-1 p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-xl border border-[#E8ECF2] dark:border-[#252E3D]"
                  >
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        theme === 'light'
                          ? 'bg-white text-[#151923] shadow-xs'
                          : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        theme === 'dark'
                          ? 'bg-[#151B25] text-[#F1F5F9] shadow-xs'
                          : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>Dark</span>
                    </button>
                  </div>
                </div>

                <form onSubmit={(e) => void handleSaveGoal(e)} className="pb-3 mb-3 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                  <label
                    htmlFor="daily-goal-input"
                    className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-2"
                  >
                    Daily target hours
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="daily-goal-input"
                      type="number"
                      min={1}
                      max={24}
                      step={0.5}
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-lg focus:outline-none focus:border-[#12B76A]"
                    />
                    <span className="text-xs text-[#8C95A6] dark:text-[#7B879B]">hrs / day</span>
                    <button
                      type="submit"
                      disabled={savingGoal}
                      className="ml-auto px-3.5 py-1.5 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {savingGoal ? 'Saving' : 'Save'}
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-sm font-medium text-[#D92D20] dark:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#F04438]/12 rounded-xl transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
