import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Columns3,
  Flag,
  FolderKanban,
  Layers,
  List as ListIcon,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  formatCompactDate,
  Project,
  shiftDateKey,
  Task,
  TaskFilterMode,
  TaskPriority,
  TaskStatus,
  toLocalDateKey,
  VALIDATION_LIMITS,
} from '../types/daylog';

interface TasksViewProps {
  selectedProjectFilter: string | 'all';
  onChangeProjectFilter: (projectId: string | 'all') => void;
  statusFilter: TaskFilterMode;
  onChangeStatusFilter: (next: TaskFilterMode) => void;
  globalSearchQuery: string;
  onTrackTask: (task: Task) => void;
  onOpenProjects: () => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

type TaskLayoutMode = 'project' | 'board' | 'list';
type PriorityFilter = 'all' | TaskPriority;

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

function getNextQuickStatus(current: TaskStatus): TaskStatus {
  if (current === 'todo') return 'in_progress';
  if (current === 'in_progress') return 'done';
  return 'todo';
}

function getDueMeta(dueDate: string, status: TaskStatus, todayKey: string) {
  if (!dueDate) return null;
  if (status === 'done') {
    return { label: formatCompactDate(dueDate), tone: 'muted' as const };
  }
  if (dueDate < todayKey) {
    return { label: `Overdue · ${formatCompactDate(dueDate)}`, tone: 'overdue' as const };
  }
  if (dueDate === todayKey) {
    return { label: 'Due today', tone: 'today' as const };
  }
  return { label: `Due ${formatCompactDate(dueDate)}`, tone: 'muted' as const };
}

export function TasksView({
  selectedProjectFilter,
  onChangeProjectFilter,
  statusFilter,
  onChangeStatusFilter,
  globalSearchQuery,
  onTrackTask,
  onOpenProjects,
  onNotify,
}: TasksViewProps) {
  const {
    projects,
    tasks,
    loadingData,
    createTask,
    updateTask,
    updateTaskStatus,
    deleteTask,
    seedSampleProjects,
  } = useAuth();

  const [layoutMode, setLayoutMode] = useState<TaskLayoutMode>('project');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');

  // Inline quick-add input per project (for By Project mode)
  const [quickTitleByProject, setQuickTitleByProject] = useState<Record<string, string>>({});
  const [quickSavingProject, setQuickSavingProject] = useState<string | null>(null);

  // Add / Edit Task modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [formProjectId, setFormProjectId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formStatus, setFormStatus] = useState<TaskStatus>('todo');
  const [formPriority, setFormPriority] = useState<TaskPriority>('medium');
  const [formDueDate, setFormDueDate] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // Two-step inline delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const todayKey = toLocalDateKey();
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  // Metrics scoped to project filter (or all tasks)
  const scopedTasks = useMemo(() => {
    if (selectedProjectFilter === 'all') return tasks;
    return tasks.filter((t) => t.projectId === selectedProjectFilter);
  }, [tasks, selectedProjectFilter]);

  const metrics = useMemo(() => {
    let todo = 0;
    let inProgress = 0;
    let done = 0;
    let overdue = 0;
    for (const t of scopedTasks) {
      if (t.status === 'todo') todo += 1;
      else if (t.status === 'in_progress') inProgress += 1;
      else done += 1;
      if (t.status !== 'done' && t.dueDate && t.dueDate < todayKey) {
        overdue += 1;
      }
    }
    return {
      open: todo + inProgress,
      todo,
      inProgress,
      done,
      overdue,
    };
  }, [scopedTasks, todayKey]);

  const filteredTasks = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    return scopedTasks.filter((task) => {
      if (layoutMode !== 'board') {
        if (statusFilter === 'open' && task.status === 'done') return false;
        if (
          statusFilter === 'due_today' &&
          (task.status === 'done' || task.dueDate !== todayKey)
        ) {
          return false;
        }
        if (
          statusFilter === 'overdue' &&
          (task.status === 'done' || !task.dueDate || task.dueDate >= todayKey)
        ) {
          return false;
        }
        if (
          (statusFilter === 'todo' ||
            statusFilter === 'in_progress' ||
            statusFilter === 'done') &&
          task.status !== statusFilter
        ) {
          return false;
        }
      }
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const projName = projectMap.get(task.projectId)?.name.toLowerCase() || '';
        const titleMatch = task.title.toLowerCase().includes(q);
        const descMatch = task.description.toLowerCase().includes(q);
        if (!projName.includes(q) && !titleMatch && !descMatch) return false;
      }
      return true;
    });
  }, [scopedTasks, layoutMode, statusFilter, priorityFilter, globalSearchQuery, projectMap, todayKey]);

  // Grouped projects for "By Project" layout
  const projectGroups = useMemo(() => {
    const targetProjects =
      selectedProjectFilter !== 'all'
        ? projects.filter((p) => p.id === selectedProjectFilter)
        : activeProjects;

    const tasksByProj = new Map<string, Task[]>();
    for (const task of filteredTasks) {
      const list = tasksByProj.get(task.projectId) || [];
      list.push(task);
      tasksByProj.set(task.projectId, list);
    }

    const totalStatsByProj = new Map<string, { open: number; done: number; total: number }>();
    for (const task of tasks) {
      const prev = totalStatsByProj.get(task.projectId) || { open: 0, done: 0, total: 0 };
      totalStatsByProj.set(task.projectId, {
        open: prev.open + (task.status === 'done' ? 0 : 1),
        done: prev.done + (task.status === 'done' ? 1 : 0),
        total: prev.total + 1,
      });
    }

    const groups = targetProjects.map((project) => ({
      project,
      items: tasksByProj.get(project.id) || [],
      stats: totalStatsByProj.get(project.id) || { open: 0, done: 0, total: 0 },
    }));

    // Include archived projects only if they still have visible filtered tasks when viewing All
    if (selectedProjectFilter === 'all') {
      for (const proj of projects) {
        if (!proj.archived) continue;
        const items = tasksByProj.get(proj.id) || [];
        if (items.length > 0) {
          groups.push({
            project: proj,
            items,
            stats: totalStatsByProj.get(proj.id) || { open: 0, done: 0, total: 0 },
          });
        }
      }
    }

    return groups;
  }, [projects, activeProjects, selectedProjectFilter, filteredTasks, tasks]);

  function openCreateModal(defaultProjectId?: string, defaultStatus: TaskStatus = 'todo') {
    const fallbackProj =
      defaultProjectId ||
      (selectedProjectFilter !== 'all' ? selectedProjectFilter : activeProjects[0]?.id || '');
    if (!fallbackProj) {
      onNotify('Create a project first before adding tasks.', 'info');
      onOpenProjects();
      return;
    }
    setEditingTask(null);
    setFormProjectId(fallbackProj);
    setFormTitle('');
    setFormDescription('');
    setFormStatus(defaultStatus);
    setFormPriority('medium');
    setFormDueDate('');
    setModalOpen(true);
  }

  function openEditModal(task: Task) {
    setEditingTask(task);
    setFormProjectId(task.projectId);
    setFormTitle(task.title);
    setFormDescription(task.description);
    setFormStatus(task.status);
    setFormPriority(task.priority);
    setFormDueDate(task.dueDate);
    setModalOpen(true);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!formProjectId) {
      onNotify('Please choose a project.', 'error');
      return;
    }
    if (!formTitle.trim()) {
      onNotify('Please enter a task title.', 'error');
      return;
    }
    setSavingForm(true);
    try {
      if (editingTask) {
        await updateTask(editingTask.id, {
          projectId: formProjectId,
          title: formTitle,
          description: formDescription,
          status: formStatus,
          priority: formPriority,
          dueDate: formDueDate,
        });
        onNotify('Task updated.');
      } else {
        await createTask({
          projectId: formProjectId,
          title: formTitle,
          description: formDescription,
          status: formStatus,
          priority: formPriority,
          dueDate: formDueDate,
        });
        onNotify('Task added.');
      }
      setModalOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save task.', 'error');
    } finally {
      setSavingForm(false);
    }
  }

  async function handleQuickAdd(e: React.FormEvent, projectId: string) {
    e.preventDefault();
    const title = (quickTitleByProject[projectId] || '').trim();
    if (!title) return;
    setQuickSavingProject(projectId);
    try {
      await createTask({
        projectId,
        title,
        status: 'todo',
        priority: 'medium',
      });
      setQuickTitleByProject((prev) => ({ ...prev, [projectId]: '' }));
      onNotify('Task added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add task.', 'error');
    } finally {
      setQuickSavingProject(null);
    }
  }

  async function handleStatusChange(task: Task, nextStatus: TaskStatus) {
    if (task.status === nextStatus) return;
    try {
      await updateTaskStatus(task.id, nextStatus);
      if (nextStatus === 'done') {
        onNotify('Task marked done.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    }
  }

  async function handleConfirmDelete(taskId: string) {
    setDeletingId(taskId);
    try {
      await deleteTask(taskId);
      setConfirmDeleteId(null);
      onNotify('Task deleted.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete task.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  function renderStatusButton(task: Task) {
    const next = getNextQuickStatus(task.status);
    const label = `Mark ${STATUS_LABELS[next]}`;
    return (
      <button
        type="button"
        onClick={() => void handleStatusChange(task, next)}
        title={label}
        aria-label={`${task.title} — ${STATUS_LABELS[task.status]}. Click to ${label}`}
        className="mt-0.5 shrink-0 rounded-full p-0.5 transition-transform hover:scale-105 cursor-pointer"
      >
        {task.status === 'done' ? (
          <CheckCircle2 className="w-[18px] h-[18px] text-[#12B76A]" />
        ) : task.status === 'in_progress' ? (
          <Clock3 className="w-[18px] h-[18px] text-[#D97706] dark:text-[#FBBF24]" />
        ) : (
          <Circle className="w-[18px] h-[18px] text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9]" />
        )}
      </button>
    );
  }

  function renderTaskRow(task: Task, showProjectLabel: boolean) {
    const project = projectMap.get(task.projectId);
    const dueMeta = getDueMeta(task.dueDate, task.status, todayKey);
    const isConfirming = confirmDeleteId === task.id;
    const isDeleting = deletingId === task.id;

    return (
      <li
        key={task.id}
        className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 group"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {renderStatusButton(task)}

          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-medium leading-snug ${
                task.status === 'done'
                  ? 'line-through text-[#8C95A6] dark:text-[#7B879B]'
                  : 'text-[#151923] dark:text-[#F1F5F9]'
              }`}
            >
              {task.title}
            </p>

            {task.description && (
              <p className="text-xs text-[#5C6475] dark:text-[#A3B0C2] mt-1 line-clamp-2 leading-relaxed">
                {task.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs text-[#8C95A6] dark:text-[#7B879B]">
              {showProjectLabel && project && (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[#5C6475] dark:text-[#A3B0C2] font-medium">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: project.color }}
                    />
                    <span className="truncate max-w-[160px]">{project.name}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}

              <span
                className={
                  task.status === 'done'
                    ? 'text-[#12B76A]'
                    : task.status === 'in_progress'
                    ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                    : 'text-[#5C6475] dark:text-[#A3B0C2]'
                }
              >
                {STATUS_LABELS[task.status]}
              </span>

              <span aria-hidden="true">·</span>

              <span
                className={`inline-flex items-center gap-1 ${
                  task.priority === 'high'
                    ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                    : task.priority === 'medium'
                    ? 'text-[#5C6475] dark:text-[#A3B0C2]'
                    : 'text-[#8C95A6] dark:text-[#7B879B]'
                }`}
              >
                <Flag className="w-3 h-3" />
                <span>{PRIORITY_LABELS[task.priority]} priority</span>
              </span>

              {dueMeta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                      dueMeta.tone === 'overdue'
                        ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                        : dueMeta.tone === 'today'
                        ? 'text-[#12B76A] font-medium'
                        : 'text-[#8C95A6] dark:text-[#7B879B]'
                    }`}
                  >
                    <Calendar className="w-3 h-3" />
                    <span>{dueMeta.label}</span>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
          {task.status !== 'done' && (
            <button
              type="button"
              onClick={() => onTrackTask(task)}
              title="Start live timer on this task"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Track</span>
            </button>
          )}

          <select
            aria-label={`Change status for ${task.title}`}
            value={task.status}
            onChange={(e) => void handleStatusChange(task, e.target.value as TaskStatus)}
            className="px-2.5 py-1.5 text-xs text-[#5C6475] dark:text-[#A3B0C2] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-lg focus:outline-none focus:border-[#12B76A] cursor-pointer"
          >
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="done">Done</option>
          </select>

          <button
            type="button"
            onClick={() => openEditModal(task)}
            aria-label={`Edit ${task.title}`}
            className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          {isConfirming ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete(task.id)}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#D92D20] hover:bg-[#B42318] disabled:opacity-60 rounded-full cursor-pointer whitespace-nowrap"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteId(null)}
                aria-label="Cancel delete"
                className="p-1.5 text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(task.id)}
              aria-label={`Delete ${task.title}`}
              className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#D92D20] dark:hover:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#F04438]/15 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </li>
    );
  }

  if (loadingData) {
    return (
      <div className="space-y-4">
        <div className="h-14 rounded-2xl bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] animate-pulse" />
        <div className="h-56 rounded-2xl bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] animate-pulse" />
        <div className="h-56 rounded-2xl bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] animate-pulse" />
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <section className="soft-card p-10 text-center max-w-xl mx-auto mt-4">
        <div className="w-11 h-11 rounded-2xl bg-[#ECFDF3] dark:bg-[#12B76A]/15 text-[#12B76A] flex items-center justify-center mx-auto mb-3">
          <FolderKanban className="w-5 h-5" />
        </div>
        <h2 className="font-display text-lg font-semibold text-[#151923] dark:text-[#F1F5F9]">
          Create a project to start adding tasks
        </h2>
        <p className="text-sm text-[#5C6475] dark:text-[#A3B0C2] mt-1.5 max-w-md mx-auto">
          Every task belongs to a project so your task list stays aligned with your daily time logs and reports.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
          <button
            type="button"
            onClick={() => void seedSampleProjects()}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full transition-colors cursor-pointer"
          >
            Create 4 sample projects
          </button>
          <button
            type="button"
            onClick={onOpenProjects}
            className="px-5 py-2.5 text-xs font-semibold text-[#5C6475] dark:text-[#A3B0C2] bg-[#F6F8FB] dark:bg-[#1E2633] hover:bg-[#EEF1F6] dark:hover:bg-[#283244] rounded-full transition-colors cursor-pointer"
          >
            Go to Projects
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action & Layout Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add task</span>
          </button>

          {/* Summary Metrics Strip (unboxed, tabular numerals) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C6475] dark:text-[#A3B0C2] pl-1">
            <span>
              <strong className="font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9]">{metrics.open}</strong> open
            </span>
            <span aria-hidden="true" className="text-[#D0D7E2] dark:text-[#344156]">·</span>
            <span>
              <strong className="font-mono tabular-nums text-[#D97706] dark:text-[#FBBF24]">{metrics.inProgress}</strong> in progress
            </span>
            <span aria-hidden="true" className="text-[#D0D7E2] dark:text-[#344156]">·</span>
            <span>
              <strong className="font-mono tabular-nums text-[#12B76A]">{metrics.done}</strong> done
            </span>
            {metrics.overdue > 0 && (
              <>
                <span aria-hidden="true" className="text-[#D0D7E2] dark:text-[#344156]">·</span>
                <span className="text-[#D92D20] dark:text-[#F97066] font-medium">
                  <strong className="font-mono tabular-nums">{metrics.overdue}</strong> overdue
                </span>
              </>
            )}
          </div>
        </div>

        {/* Layout Mode Switcher */}
        <div
          role="tablist"
          aria-label="Task layout mode"
          className="inline-flex items-center p-1 bg-white dark:bg-[#151B25] border border-[#EEF1F6] dark:border-[#232C3B] rounded-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === 'project'}
            onClick={() => setLayoutMode('project')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              layoutMode === 'project'
                ? 'bg-[#1C212D] dark:bg-[#12B76A] text-white'
                : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>By Project</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === 'board'}
            onClick={() => setLayoutMode('board')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              layoutMode === 'board'
                ? 'bg-[#1C212D] dark:bg-[#12B76A] text-white'
                : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Board</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layoutMode === 'list'}
            onClick={() => setLayoutMode('list')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              layoutMode === 'list'
                ? 'bg-[#1C212D] dark:bg-[#12B76A] text-white'
                : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <ListIcon className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="soft-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="tasks-project-filter" className="text-xs font-medium text-[#8C95A6] dark:text-[#7B879B]">
            Project
          </label>
          <select
            id="tasks-project-filter"
            value={selectedProjectFilter}
            onChange={(e) => onChangeProjectFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-full focus:outline-none focus:border-[#12B76A] cursor-pointer"
          >
            <option value="all">All active projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}{p.archived ? ' (Archived)' : ''}
              </option>
            ))}
          </select>

          <label htmlFor="tasks-priority-filter" className="text-xs font-medium text-[#8C95A6] dark:text-[#7B879B] ml-1">
            Priority
          </label>
          <select
            id="tasks-priority-filter"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
            className="px-3 py-1.5 text-xs font-medium text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-full focus:outline-none focus:border-[#12B76A] cursor-pointer"
          >
            <option value="all">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {layoutMode !== 'board' && (
          <div
            role="tablist"
            aria-label="Filter tasks by status"
            className="inline-flex items-center p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-full overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'open', label: 'Open' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'due_today', label: 'Due Today' },
                { id: 'overdue', label: 'Overdue' },
                { id: 'done', label: 'Done' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => onChangeStatusFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Layout 1: Grouped By Project */}
      {layoutMode === 'project' && (
        <div className="space-y-5">
          {projectGroups.length === 0 ? (
            <section className="soft-card p-10 text-center">
              <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9]">No active projects to show</p>
              <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-1">
                Create or restore a project to organize tasks under it.
              </p>
            </section>
          ) : (
            projectGroups.map(({ project, items, stats }) => {
              const letter = (project.name?.[0] || 'P').toUpperCase();
              const completionPct =
                stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
              const quickValue = quickTitleByProject[project.id] || '';
              const isQuickSaving = quickSavingProject === project.id;

              return (
                <section key={project.id} className="soft-card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: project.color }}
                      >
                        {letter}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9] truncate">
                          {project.name}
                        </h3>
                        <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
                          {project.clientOrArea || 'Personal'} ·{' '}
                          <span className="font-mono tabular-nums text-[#5C6475] dark:text-[#A3B0C2]">
                            {stats.open} open
                          </span>{' '}
                          ·{' '}
                          <span className="font-mono tabular-nums">
                            {stats.done} done
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {stats.total > 0 && (
                        <div className="hidden sm:flex items-center gap-2">
                          <div className="w-20 h-1.5 rounded-full bg-[#EEF1F6] dark:bg-[#232C3B] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${completionPct}%`,
                                backgroundColor: project.color,
                              }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                            {completionPct}%
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => openCreateModal(project.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#12B76A] hover:bg-[#ECFDF3] dark:hover:bg-[#12B76A]/15 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Detailed task</span>
                      </button>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <p className="py-5 text-xs text-[#8C95A6] dark:text-[#7B879B]">
                      {tasks.some((t) => t.projectId === project.id)
                        ? 'No tasks match your current status/search filters.'
                        : 'No tasks for this project yet — add one below.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
                      {items.map((task) => renderTaskRow(task, false))}
                    </ul>
                  )}

                  {!project.archived && (
                    <form
                      onSubmit={(e) => void handleQuickAdd(e, project.id)}
                      className="mt-3 pt-3 border-t border-[#F1F4F9] dark:border-[#232C3B] flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={quickValue}
                        maxLength={VALIDATION_LIMITS.MAX_TASK_TITLE_LENGTH}
                        onChange={(e) =>
                          setQuickTitleByProject((prev) => ({
                            ...prev,
                            [project.id]: e.target.value,
                          }))
                        }
                        placeholder={`Quick-add task to ${project.name}...`}
                        aria-label={`Quick-add task to ${project.name}`}
                        className="flex-1 px-3.5 py-2 text-sm bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] focus:outline-none focus:border-[#12B76A]"
                      />
                      <button
                        type="submit"
                        disabled={isQuickSaving || !quickValue.trim()}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-45 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isQuickSaving ? 'Adding...' : 'Add'}
                      </button>
                    </form>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* Layout 2: 3-Column Board */}
      {layoutMode === 'board' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {(['todo', 'in_progress', 'done'] as const).map((colStatus) => {
            const colTasks = filteredTasks.filter((t) => t.status === colStatus);
            return (
              <section key={colStatus} className="soft-card p-5">
                <div className="flex items-center justify-between pb-3.5 mb-2 border-b border-[#F1F4F9] dark:border-[#232C3B]">
                  <div className="flex items-center gap-2">
                    {colStatus === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#12B76A]" />
                    ) : colStatus === 'in_progress' ? (
                      <Clock3 className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#8C95A6] dark:text-[#7B879B]" />
                    )}
                    <h3 className="font-display text-sm font-semibold text-[#151923] dark:text-[#F1F5F9]">
                      {STATUS_LABELS[colStatus]}
                    </h3>
                    <span className="font-mono tabular-nums text-xs text-[#8C95A6] dark:text-[#7B879B]">
                      {colTasks.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => openCreateModal(undefined, colStatus)}
                    aria-label={`Add task to ${STATUS_LABELS[colStatus]}`}
                    className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#12B76A] hover:bg-[#ECFDF3] dark:hover:bg-[#12B76A]/15 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {colTasks.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#8C95A6] dark:text-[#7B879B]">
                    No {STATUS_LABELS[colStatus].toLowerCase()} tasks
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
                    {colTasks.map((task) => {
                      const project = projectMap.get(task.projectId);
                      const dueMeta = getDueMeta(task.dueDate, task.status, todayKey);
                      const isConfirming = confirmDeleteId === task.id;
                      const isDeleting = deletingId === task.id;

                      return (
                        <li key={task.id} className="py-3.5 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-sm font-medium leading-snug ${
                                task.status === 'done'
                                  ? 'line-through text-[#8C95A6] dark:text-[#7B879B]'
                                  : 'text-[#151923] dark:text-[#F1F5F9]'
                              }`}
                            >
                              {task.title}
                            </p>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditModal(task)}
                                aria-label={`Edit ${task.title}`}
                                className="p-1 rounded-md text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {isConfirming ? (
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleConfirmDelete(task.id)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-white bg-[#D92D20] rounded-full cursor-pointer"
                                >
                                  {isDeleting ? '...' : 'Confirm'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(task.id)}
                                  aria-label={`Delete ${task.title}`}
                                  className="p-1 rounded-md text-[#8C95A6] dark:text-[#7B879B] hover:text-[#D92D20] dark:hover:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#F04438]/15 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {task.description && (
                            <p className="text-xs text-[#5C6475] dark:text-[#A3B0C2] line-clamp-2">
                              {task.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8C95A6] dark:text-[#7B879B]">
                            {project && (
                              <span className="inline-flex items-center gap-1.5 text-[#5C6475] dark:text-[#A3B0C2]">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: project.color }}
                                />
                                <span className="truncate max-w-[130px]">{project.name}</span>
                              </span>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                task.priority === 'high'
                                  ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                                  : 'text-[#8C95A6] dark:text-[#7B879B]'
                              }
                            >
                              {PRIORITY_LABELS[task.priority]}
                            </span>
                            {dueMeta && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-mono tabular-nums ${
                                    dueMeta.tone === 'overdue'
                                      ? 'text-[#D92D20] dark:text-[#F97066] font-medium'
                                      : dueMeta.tone === 'today'
                                      ? 'text-[#12B76A] font-medium'
                                      : ''
                                  }`}
                                >
                                  {dueMeta.label}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <select
                              aria-label={`Status for ${task.title}`}
                              value={task.status}
                              onChange={(e) =>
                                void handleStatusChange(task, e.target.value as TaskStatus)
                              }
                              className="px-2 py-1 text-xs text-[#5C6475] dark:text-[#A3B0C2] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-lg focus:outline-none focus:border-[#12B76A] cursor-pointer"
                            >
                              <option value="todo">To Do</option>
                              <option value="in_progress">In Progress</option>
                              <option value="done">Done</option>
                            </select>

                            {task.status !== 'done' && (
                              <button
                                type="button"
                                onClick={() => onTrackTask(task)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Track</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Layout 3: Unified List */}
      {layoutMode === 'list' && (
        <section className="soft-card p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
            <h3 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
              All Matching Tasks
            </h3>
            <span className="font-mono tabular-nums text-xs text-[#8C95A6] dark:text-[#7B879B]">
              {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9]">No tasks match your filters</p>
              <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-1">
                Try switching status filters or add a new task.
              </p>
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="mt-4 inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add task</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
              {filteredTasks.map((task) => renderTaskRow(task, true))}
            </ul>
          )}
        </section>
      )}

      {/* Add / Edit Task Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
          className="fixed inset-0 z-50 bg-[#151923]/30 dark:bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="soft-card max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
              <h2 id="task-modal-title" className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
                {editingTask ? 'Edit task' : 'Add new task'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="space-y-4">
              <div>
                <label htmlFor="task-modal-project" className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">
                  Project
                </label>
                <select
                  id="task-modal-project"
                  value={formProjectId}
                  onChange={(e) => setFormProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl text-[#151923] dark:text-[#F1F5F9] focus:outline-none focus:border-[#12B76A]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{p.archived ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="task-modal-title-input" className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
                    Task Title
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                    {formTitle.length}/{VALIDATION_LIMITS.MAX_TASK_TITLE_LENGTH}
                  </span>
                </div>
                <input
                  id="task-modal-title-input"
                  type="text"
                  autoFocus
                  value={formTitle}
                  maxLength={VALIDATION_LIMITS.MAX_TASK_TITLE_LENGTH}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Finalize API error handling for time entries"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] focus:outline-none focus:border-[#12B76A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">Status</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-xl border border-[#E8ECF2] dark:border-[#252E3D]">
                    {(['todo', 'in_progress', 'done'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setFormStatus(s)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          formStatus === s
                            ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                            : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                        }`}
                      >
                        {s === 'in_progress' ? 'Active' : STATUS_LABELS[s]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">Priority</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-xl border border-[#E8ECF2] dark:border-[#252E3D]">
                    {(['low', 'medium', 'high'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setFormPriority(p)}
                        className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          formPriority === p
                            ? p === 'high'
                              ? 'bg-white dark:bg-[#151B25] text-[#D92D20] dark:text-[#F97066] shadow-xs font-semibold'
                              : 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                            : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
                        }`}
                      >
                        {PRIORITY_LABELS[p]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="task-modal-due" className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
                    Due Date (optional)
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFormDueDate(todayKey)}
                      className="text-[#12B76A] hover:underline cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormDueDate(shiftDateKey(todayKey, 1))}
                      className="text-[#5C6475] dark:text-[#A3B0C2] hover:underline cursor-pointer"
                    >
                      Tomorrow
                    </button>
                    {formDueDate && (
                      <button
                        type="button"
                        onClick={() => setFormDueDate('')}
                        className="text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="task-modal-due"
                  type="date"
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl text-[#151923] dark:text-[#F1F5F9] focus:outline-none focus:border-[#12B76A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="task-modal-desc" className="text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2]">
                    Notes (optional)
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-[#8C95A6] dark:text-[#7B879B]">
                    {formDescription.length}/{VALIDATION_LIMITS.MAX_TASK_DESC_LENGTH}
                  </span>
                </div>
                <textarea
                  id="task-modal-desc"
                  rows={3}
                  value={formDescription}
                  maxLength={VALIDATION_LIMITS.MAX_TASK_DESC_LENGTH}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Context, links, or checklist notes..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] focus:outline-none focus:border-[#12B76A] resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#5C6475] dark:text-[#A3B0C2] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingForm ? 'Saving...' : editingTask ? 'Save changes' : 'Create task'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
