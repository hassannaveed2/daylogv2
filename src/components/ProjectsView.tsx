import { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  CheckSquare,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  formatDurationMinutes,
  PROJECT_COLOR_PALETTE,
  Project,
  VALIDATION_LIMITS,
} from '../types/daylog';
import { ProjectColorPicker } from './ProjectColorPicker';

interface ProjectsViewProps {
  showArchived: boolean;
  onChangeShowArchived: (archived: boolean) => void;
  onOpenProjectTasks: (projectId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

export function ProjectsView({
  showArchived,
  onChangeShowArchived,
  onOpenProjectTasks,
  onNotify,
}: ProjectsViewProps) {
  const {
    projects,
    timeEntries,
    tasks,
    createProject,
    updateProject,
    toggleArchiveProject,
    deleteProject,
    seedSampleProjects,
  } = useAuth();

  const [name, setName] = useState('');
  const [clientOrArea, setClientOrArea] = useState('');
  const [color, setColor] = useState(PROJECT_COLOR_PALETTE[0].hex);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editArea, setEditArea] = useState('');
  const [editColor, setEditColor] = useState(PROJECT_COLOR_PALETTE[0].hex);
  const [savingEdit, setSavingEdit] = useState(false);

  const projectStats = useMemo(() => {
    const map = new Map<string, { totalMinutes: number; sessions: number }>();
    for (const entry of timeEntries) {
      const prev = map.get(entry.projectId) || { totalMinutes: 0, sessions: 0 };
      map.set(entry.projectId, {
        totalMinutes: prev.totalMinutes + entry.durationMinutes,
        sessions: prev.sessions + 1,
      });
    }
    return map;
  }, [timeEntries]);

  const projectTaskStats = useMemo(() => {
    const map = new Map<string, { open: number; total: number }>();
    for (const task of tasks) {
      const prev = map.get(task.projectId) || { open: 0, total: 0 };
      map.set(task.projectId, {
        open: prev.open + (task.status === 'done' ? 0 : 1),
        total: prev.total + 1,
      });
    }
    return map;
  }, [tasks]);

  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const archivedProjects = useMemo(() => projects.filter((p) => p.archived), [projects]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('Please enter a project name.', 'error');
      return;
    }
    setCreating(true);
    try {
      await createProject({ name, clientOrArea, color });
      setName('');
      setClientOrArea('');
      onNotify('Project added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to add project.', 'error');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(project: Project) {
    setEditingId(project.id);
    setEditName(project.name);
    setEditArea(project.clientOrArea);
    setEditColor(project.color);
  }

  async function saveEdit(projectId: string) {
    if (!editName.trim()) {
      onNotify('Project name cannot be empty.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await updateProject(projectId, {
        name: editName,
        clientOrArea: editArea,
        color: editColor,
      });
      setEditingId(null);
      onNotify('Project updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update project.', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleArchive(project: Project) {
    try {
      await toggleArchiveProject(project.id, !project.archived);
      onNotify(project.archived ? 'Project restored.' : 'Project archived.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update project.', 'error');
    }
  }

  async function handleDelete(project: Project) {
    const stats = projectStats.get(project.id);
    const taskStats = projectTaskStats.get(project.id);
    if ((stats && stats.sessions > 0) || (taskStats && taskStats.total > 0)) {
      onNotify('Archive projects with logged time or tasks instead of deleting.', 'info');
      return;
    }
    try {
      await deleteProject(project.id);
      onNotify('Project deleted.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete project.', 'error');
    }
  }

  const displayedProjects = showArchived ? archivedProjects : activeProjects;

  return (
    <div className="space-y-6">
      <section className="soft-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-[#F1F4F9] dark:border-[#232C3B]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
              Add Project
            </h2>
            <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-0.5">
              Organize the initiatives or clients you report time against
            </p>
          </div>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={() => void seedSampleProjects()}
              className="px-4 py-1.5 text-xs font-semibold text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer self-start sm:self-auto"
            >
              Add 4 sample projects
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          <div className="sm:col-span-5">
            <label htmlFor="new-proj-name" className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">
              Project Name
            </label>
            <input
              id="new-proj-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={VALIDATION_LIMITS.MAX_PROJECT_NAME_LENGTH}
              placeholder="e.g. Web Platform Redesign"
              className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="new-proj-area" className="block text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] mb-1.5">
              Client / Focus Area (optional)
            </label>
            <input
              id="new-proj-area"
              type="text"
              value={clientOrArea}
              onChange={(e) => setClientOrArea(e.target.value)}
              maxLength={VALIDATION_LIMITS.MAX_CLIENT_AREA_LENGTH}
              placeholder="e.g. Engineering"
              className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
            />
          </div>

          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{creating ? 'Adding...' : 'Add project'}</span>
            </button>
          </div>

          <div className="sm:col-span-12 flex flex-wrap items-center gap-3 pt-1">
            <span className="text-xs text-[#8C95A6] dark:text-[#7B879B]">Color Marker</span>
            <ProjectColorPicker value={color} onChange={setColor} />
          </div>
        </form>
      </section>

      <section className="soft-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F4F9] dark:border-[#232C3B]">
          <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
            {showArchived ? 'Archived Projects' : 'Active Projects'}
          </h2>

          <div
            role="tablist"
            aria-label="Project status filter"
            className="inline-flex items-center p-1 bg-[#F6F8FB] dark:bg-[#1E2633] rounded-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!showArchived}
              onClick={() => onChangeShowArchived(false)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                !showArchived
                  ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Active ({activeProjects.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showArchived}
              onClick={() => onChangeShowArchived(true)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                showArchived
                  ? 'bg-white dark:bg-[#151B25] text-[#151923] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9]'
              }`}
            >
              Archived ({archivedProjects.length})
            </button>
          </div>
        </div>

        {displayedProjects.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9] mb-1">
              {showArchived ? 'No archived projects' : 'No active projects yet'}
            </p>
            <p className="text-xs text-[#8C95A6] dark:text-[#7B879B]">
              {showArchived
                ? 'Archived projects keep their historical hours intact in Analytics and History.'
                : 'Use the form above to add your first project.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F1F4F9] dark:divide-[#232C3B]">
            {displayedProjects.map((project) => {
              const stats = projectStats.get(project.id) || { totalMinutes: 0, sessions: 0 };
              const tStats = projectTaskStats.get(project.id) || { open: 0, total: 0 };
              const letter = (project.name?.[0] || 'P').toUpperCase();
              const isEditing = editingId === project.id;

              if (isEditing) {
                return (
                  <li key={project.id} className="py-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <input
                        type="text"
                        value={editName}
                        maxLength={VALIDATION_LIMITS.MAX_PROJECT_NAME_LENGTH}
                        onChange={(e) => setEditName(e.target.value)}
                        className="sm:col-span-6 px-3.5 py-2 text-sm text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                      />
                      <input
                        type="text"
                        value={editArea}
                        maxLength={VALIDATION_LIMITS.MAX_CLIENT_AREA_LENGTH}
                        onChange={(e) => setEditArea(e.target.value)}
                        placeholder="Team or area"
                        className="sm:col-span-6 px-3.5 py-2 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <ProjectColorPicker value={editColor} onChange={setEditColor} size="sm" />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] rounded-full cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void saveEdit(project.id)}
                          className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{savingEdit ? 'Saving' : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                  </li>
                );
              }

              return (
                <li
                  key={project.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-8 h-8 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: project.color }}
                    >
                      {letter}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#151923] dark:text-[#F1F5F9] truncate">
                        {project.name}
                      </p>
                      <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] truncate">
                        {project.clientOrArea || 'Personal'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatDurationMinutes(stats.totalMinutes)}
                        </span>{' '}
                        ({stats.sessions} {stats.sessions === 1 ? 'session' : 'sessions'}) ·{' '}
                        <span className="font-mono tabular-nums">
                          {tStats.open}
                        </span>{' '}
                        open {tStats.open === 1 ? 'task' : 'tasks'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenProjectTasks(project.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#12B76A] bg-[#ECFDF3] dark:bg-[#12B76A]/15 hover:bg-[#D1FADF] dark:hover:bg-[#12B76A]/25 rounded-full transition-colors cursor-pointer whitespace-nowrap mr-1"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>Tasks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(project)}
                      aria-label={`Edit ${project.name}`}
                      className="p-2 rounded-lg text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive(project)}
                      aria-label={project.archived ? `Restore ${project.name}` : `Archive ${project.name}`}
                      title={project.archived ? 'Restore project' : 'Archive project'}
                      className="p-2 rounded-lg text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] hover:bg-[#F6F8FB] dark:hover:bg-[#1E2633] transition-colors cursor-pointer"
                    >
                      {project.archived ? (
                        <ArchiveRestore className="w-4 h-4" />
                      ) : (
                        <Archive className="w-4 h-4" />
                      )}
                    </button>
                    {stats.sessions === 0 && tStats.total === 0 && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(project)}
                        aria-label={`Delete ${project.name}`}
                        title="Delete unused project"
                        className="p-2 rounded-lg text-[#8C95A6] dark:text-[#7B879B] hover:text-[#D92D20] dark:hover:text-[#F97066] hover:bg-[#FEF3F2] dark:hover:bg-[#F04438]/15 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
