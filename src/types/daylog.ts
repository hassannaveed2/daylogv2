import { Timestamp } from 'firebase/firestore';

export type AppView = 'today' | 'tasks' | 'analytics' | 'history' | 'projects';

export type EntryMode = 'timer' | 'manual';
export type ReportStatus = 'draft' | 'submitted';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskFilterMode =
  | 'open'
  | 'in_progress'
  | 'todo'
  | 'due_today'
  | 'overdue'
  | 'done'
  | 'all';
export type AnalyticsRangeDays = 7 | 14 | 30;
export type HistoryFilterMode = 'all' | 'submitted' | 'draft' | 'blockers';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  dailyGoalHours: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  clientOrArea: string;
  color: string;
  archived: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TimeEntry {
  id: string;
  ownerId: string;
  projectId: string;
  dateKey: string;
  durationMinutes: number;
  note: string;
  entryMode: EntryMode;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DailyReport {
  id: string;
  ownerId: string;
  dateKey: string;
  summary: string;
  blockers: string;
  status: ReportStatus;
  totalMinutes: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Task {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActiveTimerDraft {
  projectId: string;
  note: string;
  dateKey: string;
  isRunning: boolean;
  accumulatedMs: number;
  startedAtMs: number | null;
}

export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  DATE_KEY_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  COLOR_PATTERN: /^#[0-9A-Fa-f]{6}$/,
  MAX_ID_LENGTH: 128,
  MAX_DISPLAY_NAME_LENGTH: 100,
  MAX_EMAIL_LENGTH: 160,
  MAX_PROJECT_NAME_LENGTH: 80,
  MAX_CLIENT_AREA_LENGTH: 60,
  MAX_NOTE_LENGTH: 240,
  MAX_SUMMARY_LENGTH: 3000,
  MAX_BLOCKERS_LENGTH: 1500,
  MAX_TASK_TITLE_LENGTH: 140,
  MAX_TASK_DESC_LENGTH: 600,
  MIN_DURATION_MINUTES: 1,
  MAX_DURATION_MINUTES: 1440,
} as const;

export const PROJECT_COLOR_PALETTE: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Emerald', hex: '#12B76A' },
  { label: 'Indigo', hex: '#5B52E5' },
  { label: 'Amber', hex: '#F79009' },
  { label: 'Sky Blue', hex: '#2E90FA' },
  { label: 'Sun Gold', hex: '#EAB308' },
  { label: 'Rose', hex: '#F04438' },
  { label: 'Teal', hex: '#0D9488' },
  { label: 'Violet', hex: '#7C3AED' },
];

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

export function formatDateReadable(dateKey: string): string {
  const todayKey = toLocalDateKey();
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const dt = parseDateKey(dateKey);
  const formatted = dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  if (dateKey === todayKey) return formatted;
  if (dateKey === yesterdayKey) return `Yesterday · ${formatted}`;
  return formatted;
}

export function formatShortDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCompactDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatWeekdayShort(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatHoursDecimal(totalMinutes: number): string {
  return (Math.max(0, totalMinutes) / 60).toFixed(1);
}

export function formatStopwatchMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function generateFirestoreId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${randomPart}`.slice(0, VALIDATION_LIMITS.MAX_ID_LENGTH);
}
