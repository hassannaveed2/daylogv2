import { useEffect, useState } from 'react';
import { BellRing, Play, X } from 'lucide-react';
import { formatCompactDate, Project, Task } from '../types/daylog';

export interface NotificationPopupPayload {
  id: string;
  headline: string;
  slotLabel: string;
  pktClock: string;
  pktDateKey: string;
  tasks: Task[];
  isPreview?: boolean;
}

interface NotificationPopupProps {
  popup: NotificationPopupPayload | null;
  projects: Project[];
  onDismiss: () => void;
  onOpenTask: (task: Task) => void;
  onOpenAllTasks: () => void;
  onTrackTask: (task: Task) => void;
}

export function NotificationPopup({
  popup,
  projects,
  onDismiss,
  onOpenTask,
  onOpenAllTasks,
  onTrackTask,
}: NotificationPopupProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setPaused(false);
  }, [popup?.id]);

  useEffect(() => {
    if (!popup || paused) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [popup, paused, onDismiss]);

  if (!popup) return null;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const hasOverdue = popup.tasks.some((t) => t.dueDate < popup.pktDateKey);
  const visibleTasks = popup.tasks.slice(0, 3);
  const remainingCount = Math.max(0, popup.tasks.length - visibleTasks.length);
  const primaryTask = popup.tasks[0] || null;

  return (
    <aside
      role="status"
      aria-live="assertive"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="fixed top-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[368px] bg-white dark:bg-[#151B25] border border-[#E8ECF2] dark:border-[#252E3D] rounded-2xl shadow-[0_16px_40px_-10px_rgba(17,24,39,0.16)] dark:shadow-[0_18px_44px_-10px_rgba(0,0,0,0.65)] p-4 transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              hasOverdue
                ? 'bg-[#FEF3F2] dark:bg-[#F04438]/15 text-[#D92D20] dark:text-[#F97066]'
                : 'bg-[#ECFDF3] dark:bg-[#12B76A]/15 text-[#12B76A]'
            }`}
          >
            <BellRing className="w-4 h-4" />
          </span>

          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#8C95A6] dark:text-[#7B879B] truncate">
              {popup.slotLabel}
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{popup.pktClock}</span>
            </p>
            <h3 className="font-display text-sm font-semibold text-[#151923] dark:text-[#F1F5F9] leading-snug mt-0.5">
              {popup.headline}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close notification popup"
          className="p-1 text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] rounded-lg transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {visibleTasks.length > 0 && (
        <ul className="mt-3 pt-3 border-t border-[#F1F4F9] dark:border-[#232C3B] space-y-2">
          {visibleTasks.map((task) => {
            const proj = projectMap.get(task.projectId);
            const isOverdue = task.dueDate < popup.pktDateKey;
            return (
              <li key={task.id} className="flex items-start justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onDismiss();
                    onOpenTask(task);
                  }}
                  className="text-left min-w-0 flex-1 group cursor-pointer"
                >
                  <p className="font-medium text-[#151923] dark:text-[#F1F5F9] group-hover:text-[#12B76A] truncate transition-colors">
                    {task.title}
                  </p>
                  <p className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] flex items-center gap-1.5 mt-0.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: proj?.color || '#5B52E5' }}
                    />
                    <span className="truncate">{proj?.name || 'Project'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isOverdue
                          ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                          : 'text-[#12B76A] font-medium'
                      }
                    >
                      {isOverdue ? `Overdue (${formatCompactDate(task.dueDate)})` : 'Due today'}
                    </span>
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onDismiss();
                    onTrackTask(task);
                  }}
                  title="Start timer for task"
                  aria-label={`Track ${task.title}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                  Track
                </button>
              </li>
            );
          })}
          {remainingCount > 0 && (
            <li className="text-[11px] text-[#8C95A6] dark:text-[#7B879B] font-mono tabular-nums">
              +{remainingCount} more due {remainingCount === 1 ? 'task' : 'tasks'}
            </li>
          )}
        </ul>
      )}

      <div className="mt-3 pt-2.5 border-t border-[#F1F4F9] dark:border-[#232C3B] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onDismiss();
            if (popup.tasks.length === 1 && primaryTask) {
              onOpenTask(primaryTask);
            } else {
              onOpenAllTasks();
            }
          }}
          className="text-xs font-semibold text-[#12B76A] hover:underline cursor-pointer whitespace-nowrap"
        >
          {popup.tasks.length === 1 ? 'Open task' : 'View due tasks'}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer whitespace-nowrap"
        >
          Dismiss
        </button>
      </div>
    </aside>
  );
}
