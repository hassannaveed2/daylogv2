import { useEffect, useState } from 'react';
import { Pause, Play, Plus, RotateCcw, Square, Check } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  ActiveTimerDraft,
  formatStopwatchMs,
  PROJECT_COLOR_PALETTE,
  Project,
  VALIDATION_LIMITS,
} from '../types/daylog';
import { ProjectColorPicker } from './ProjectColorPicker';

interface TimeTrackerCardProps {
  selectedDateKey: string;
  activeProjects: Project[];
  activeTimer: ActiveTimerDraft;
  timerDisplayMs: number;
  onStartTimer: (projectId: string, note: string, dateKey: string) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onDiscardTimer: () => void;
  onUpdateTimerMeta: (patch: { projectId?: string; note?: string }) => void;
  onCommitTimer: () => Promise<void>;
  onManualLog: (input: {
    projectId: string;
    durationMinutes: number;
    note: string;
  }) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

export function TimeTrackerCard({
  selectedDateKey,
  activeProjects,
  activeTimer,
  timerDisplayMs,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onDiscardTimer,
  onUpdateTimerMeta,
  onCommitTimer,
  onManualLog,
  onNotify,
}: TimeTrackerCardProps) {
  const { createProject, seedSampleProjects } = useAuth();
  const [manualMode, setManualMode] = useState(false);

  useEffect(() => {
    if (activeTimer.isRunning) {
      setManualMode(false);
    }
  }, [activeTimer.isRunning]);

  // Manual entry state
  const [manualProjectId, setManualProjectId] = useState<string>('');
  const [hoursInput, setHoursInput] = useState<string>('1');
  const [minutesInput, setMinutesInput] = useState<string>('0');
  const [manualNote, setManualNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Quick inline project creation when user has 0 projects
  const [quickProjectName, setQuickProjectName] = useState('');
  const [quickProjectColor, setQuickProjectColor] = useState(PROJECT_COLOR_PALETTE[0].hex);
  const [creatingProject, setCreatingProject] = useState(false);

  const effectiveTimerProjectId =
    activeProjects.some((p) => p.id === activeTimer.projectId)
      ? activeTimer.projectId
      : activeProjects[0]?.id || '';

  const effectiveManualProjectId =
    activeProjects.some((p) => p.id === manualProjectId)
      ? manualProjectId
      : activeProjects[0]?.id || '';

  const hasTimerStarted = activeTimer.isRunning || activeTimer.accumulatedMs > 0;

  async function handleQuickCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!quickProjectName.trim()) {
      onNotify('Please enter a project name.', 'error');
      return;
    }
    setCreatingProject(true);
    try {
      const newId = await createProject({
        name: quickProjectName,
        clientOrArea: '',
        color: quickProjectColor,
      });
      setQuickProjectName('');
      onUpdateTimerMeta({ projectId: newId });
      setManualProjectId(newId);
      onNotify('Project created.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create project.', 'error');
    } finally {
      setCreatingProject(false);
    }
  }

  async function handleLoadSampleProjects() {
    setCreatingProject(true);
    try {
      await seedSampleProjects();
      onNotify('Sample projects added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load sample projects.', 'error');
    } finally {
      setCreatingProject(false);
    }
  }

  function handlePresetAdd(addMinutes: number) {
    const curH = Math.max(0, parseInt(hoursInput || '0', 10) || 0);
    const curM = Math.max(0, parseInt(minutesInput || '0', 10) || 0);
    const total = Math.min(VALIDATION_LIMITS.MAX_DURATION_MINUTES, curH * 60 + curM + addMinutes);
    setHoursInput(String(Math.floor(total / 60)));
    setMinutesInput(String(total % 60));
  }

  function handlePresetSet(totalMinutes: number) {
    setHoursInput(String(Math.floor(totalMinutes / 60)));
    setMinutesInput(String(totalMinutes % 60));
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveManualProjectId) {
      onNotify('Please select a project first.', 'error');
      return;
    }
    const hrs = Math.max(0, parseInt(hoursInput || '0', 10) || 0);
    const mins = Math.max(0, parseInt(minutesInput || '0', 10) || 0);
    const totalMinutes = hrs * 60 + mins;
    if (totalMinutes < 1 || totalMinutes > VALIDATION_LIMITS.MAX_DURATION_MINUTES) {
      onNotify('Duration must be between 1 minute and 24 hours.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await onManualLog({
        projectId: effectiveManualProjectId,
        durationMinutes: totalMinutes,
        note: manualNote,
      });
      setManualNote('');
      onNotify('Time entry logged.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save entry.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStopAndLog() {
    if (!effectiveTimerProjectId) {
      onNotify('Select a project before saving.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (activeTimer.projectId !== effectiveTimerProjectId) {
        onUpdateTimerMeta({ projectId: effectiveTimerProjectId });
      }
      await onCommitTimer();
      onNotify('Timer session logged.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save timer log.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (activeProjects.length === 0) {
    return (
      <section className="soft-card p-6">
        <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9] mb-1">
          Time Tracking
        </h2>
        <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mb-4">
          Add your first project or load starter categories to start tracking.
        </p>

        <form onSubmit={(e) => void handleQuickCreateProject(e)} className="space-y-3">
          <input
            type="text"
            value={quickProjectName}
            onChange={(e) => setQuickProjectName(e.target.value)}
            maxLength={VALIDATION_LIMITS.MAX_PROJECT_NAME_LENGTH}
            placeholder="Project name (e.g. Design System)"
            className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
          />

          <ProjectColorPicker
            value={quickProjectColor}
            onChange={setQuickProjectColor}
            size="sm"
          />

          <button
            type="submit"
            disabled={creatingProject}
            className="w-full inline-flex items-center justify-center gap-1.5 px-5 py-3 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLoadSampleProjects()}
            disabled={creatingProject}
            className="w-full py-2 text-xs font-medium text-[#12B76A] hover:underline cursor-pointer"
          >
            Or load 4 sample projects
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="soft-card p-6">
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-display text-base font-semibold text-[#151923] dark:text-[#F1F5F9]">
          Time Tracking
        </h2>
        <span className="text-xs text-[#8C95A6] dark:text-[#7B879B]">
          {manualMode ? 'Manual log' : activeTimer.isRunning ? 'Recording' : 'Live timer'}
        </span>
      </div>

      {!manualMode ? (
        <div>
          {/* Centered Stopwatch Readout matching reference */}
          <div className="text-center py-3">
            <p
              className={`font-mono tabular-nums text-[38px] leading-none font-bold tracking-tight ${
                activeTimer.isRunning ? 'text-[#12B76A]' : 'text-[#151923] dark:text-[#F1F5F9]'
              }`}
            >
              {formatStopwatchMs(timerDisplayMs)}
            </p>
            <p className="text-xs text-[#8C95A6] dark:text-[#7B879B] mt-2 truncate px-2">
              {activeTimer.note.trim() ||
                activeProjects.find((p) => p.id === effectiveTimerProjectId)?.name ||
                'Select project below'}
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            <select
              aria-label="Timer project"
              value={effectiveTimerProjectId}
              onChange={(e) => onUpdateTimerMeta({ projectId: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A] cursor-pointer"
            >
              {activeProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                  {project.clientOrArea ? ` · ${project.clientOrArea}` : ''}
                </option>
              ))}
            </select>

            <input
              type="text"
              aria-label="Task note"
              value={activeTimer.note}
              maxLength={VALIDATION_LIMITS.MAX_NOTE_LENGTH}
              onChange={(e) => onUpdateTimerMeta({ note: e.target.value })}
              placeholder="What are you working on?"
              className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
            />
          </div>

          {/* Toggle Switch Row matching reference style */}
          <div className="flex items-center justify-between py-4">
            <span className="text-sm text-[#5C6475] dark:text-[#A3B0C2]">Manual entry mode</span>
            <button
              type="button"
              role="switch"
              aria-checked={manualMode}
              aria-label="Switch to manual entry mode"
              onClick={() => setManualMode(true)}
              className="w-11 h-6 rounded-full bg-[#E8ECF2] dark:bg-[#2A3446] p-0.5 transition-colors cursor-pointer flex items-center"
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs transition-transform translate-x-0" />
            </button>
          </div>

          {/* Primary Pill Action Button */}
          {!hasTimerStarted ? (
            <button
              type="button"
              onClick={() =>
                onStartTimer(effectiveTimerProjectId, activeTimer.note, selectedDateKey)
              }
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] rounded-full transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start time</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleStopAndLog()}
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{submitting ? 'Saving...' : 'Stop & Log'}</span>
              </button>

              <div className="flex items-center justify-center gap-4 pt-0.5">
                {activeTimer.isRunning ? (
                  <button
                    type="button"
                    onClick={onPauseTimer}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6475] dark:text-[#A3B0C2] hover:text-[#151923] dark:hover:text-[#F1F5F9] cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onResumeTimer}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#12B76A] hover:text-[#0E9F5B] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onDiscardTimer}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8C95A6] dark:text-[#7B879B] hover:text-[#D92D20] dark:hover:text-[#F97066] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={(e) => void handleManualSubmit(e)}>
          <div className="space-y-3">
            <select
              aria-label="Manual entry project"
              value={effectiveManualProjectId}
              onChange={(e) => setManualProjectId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A] cursor-pointer"
            >
              {activeProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                  {project.clientOrArea ? ` · ${project.clientOrArea}` : ''}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="manual-hours" className="block text-[11px] font-medium text-[#8C95A6] dark:text-[#7B879B] mb-1">
                  Hours
                </label>
                <input
                  id="manual-hours"
                  type="number"
                  min={0}
                  max={24}
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                />
              </div>
              <div>
                <label htmlFor="manual-minutes" className="block text-[11px] font-medium text-[#8C95A6] dark:text-[#7B879B] mb-1">
                  Minutes
                </label>
                <input
                  id="manual-minutes"
                  type="number"
                  min={0}
                  max={59}
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { label: '30m', val: 30, add: false },
                { label: '1h', val: 60, add: false },
                { label: '2h', val: 120, add: false },
                { label: '+15m', val: 15, add: true },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    preset.add ? handlePresetAdd(preset.val) : handlePresetSet(preset.val)
                  }
                  className="flex-1 py-1.5 text-xs font-mono tabular-nums font-medium text-[#5C6475] dark:text-[#A3B0C2] bg-[#F1F4F9] dark:bg-[#1E2633] hover:bg-[#E8ECF2] dark:hover:bg-[#283244] rounded-lg transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              aria-label="Manual task note"
              value={manualNote}
              maxLength={VALIDATION_LIMITS.MAX_NOTE_LENGTH}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Brief note of what you worked on"
              className="w-full px-3.5 py-2.5 text-sm text-[#151923] dark:text-[#F1F5F9] placeholder:text-[#8C95A6] dark:placeholder:text-[#7B879B] bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-xl focus:outline-none focus:border-[#12B76A]"
            />
          </div>

          <div className="flex items-center justify-between py-4">
            <span className="text-sm text-[#5C6475] dark:text-[#A3B0C2]">Manual entry mode</span>
            <button
              type="button"
              role="switch"
              aria-checked={manualMode}
              aria-label="Switch to live timer mode"
              onClick={() => setManualMode(false)}
              className="w-11 h-6 rounded-full bg-[#12B76A] p-0.5 transition-colors cursor-pointer flex items-center justify-end"
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs transition-transform" />
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{submitting ? 'Logging...' : 'Log time'}</span>
          </button>
        </form>
      )}
    </section>
  );
}
