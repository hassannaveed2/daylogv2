import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DailyReport,
  EntryMode,
  generateFirestoreId,
  PROJECT_COLOR_PALETTE,
  Project,
  ReportStatus,
  Task,
  TaskPriority,
  TaskStatus,
  TimeEntry,
  UserProfile,
  VALIDATION_LIMITS,
} from '../types/daylog';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  projects: Project[];
  timeEntries: TimeEntry[];
  dailyReports: DailyReport[];
  tasks: Task[];
  loadingData: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateDailyGoal: (hours: number) => Promise<void>;
  createProject: (input: { name: string; clientOrArea: string; color: string }) => Promise<string>;
  updateProject: (
    projectId: string,
    input: { name: string; clientOrArea: string; color: string }
  ) => Promise<void>;
  toggleArchiveProject: (projectId: string, archived: boolean) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  addTimeEntry: (input: {
    projectId: string;
    dateKey: string;
    durationMinutes: number;
    note: string;
    entryMode: EntryMode;
  }) => Promise<string>;
  updateTimeEntry: (
    entryId: string,
    input: {
      projectId: string;
      dateKey: string;
      durationMinutes: number;
      note: string;
    }
  ) => Promise<void>;
  deleteTimeEntry: (entryId: string) => Promise<void>;
  saveDailyReport: (input: {
    dateKey: string;
    summary: string;
    blockers: string;
    status: ReportStatus;
    totalMinutes: number;
  }) => Promise<void>;
  deleteDailyReport: (reportId: string) => Promise<void>;
  createTask: (input: {
    projectId: string;
    title: string;
    description?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string;
  }) => Promise<string>;
  updateTask: (
    taskId: string,
    input: {
      projectId: string;
      title: string;
      description: string;
      status: TaskStatus;
      priority: TaskPriority;
      dueDate: string;
    }
  ) => Promise<void>;
  updateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  seedSampleProjects: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<Error | null>(null);

  if (syncError) {
    throw syncError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProjects([]);
        setTimeEntries([]);
        setDailyReports([]);
        setTasks([]);
        setLoadingData(false);
      }
    });
    return unsubscribe;
  }, []);

  // Load or initialize UserProfile once per signed-in user
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const uid = user.uid;
    const userPath = `users/${uid}`;

    async function ensureUserProfile() {
      try {
        const userRef = doc(db, 'users', uid);
        const snap = await getDoc(userRef);
        if (cancelled) return;

        const safeName = (
          user?.displayName?.trim() ||
          user?.email?.split('@')[0] ||
          'Team Member'
        ).slice(0, VALIDATION_LIMITS.MAX_DISPLAY_NAME_LENGTH);
        const safeEmail = (user?.email || 'user@example.com').slice(
          0,
          VALIDATION_LIMITS.MAX_EMAIL_LENGTH
        );

        if (!snap.exists()) {
          const initialProfile = {
            uid,
            displayName: safeName,
            email: safeEmail,
            dailyGoalHours: 8,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, initialProfile);
          if (!cancelled) {
            setProfile({
              uid,
              displayName: safeName,
              email: safeEmail,
              dailyGoalHours: 8,
            });
          }
        } else {
          const data = snap.data() as UserProfile;
          if (!cancelled) {
            setProfile(data);
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, userPath);
        } catch (wrapped) {
          if (!cancelled) setSyncError(wrapped as Error);
        }
      }
    }

    void ensureUserProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time Firestore listeners scoped to ownerId and bounded with limit()
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    setLoadingData(true);

    let loadedProjects = false;
    let loadedEntries = false;
    let loadedReports = false;
    let loadedTasks = false;
    const checkAllLoaded = () => {
      if (loadedProjects && loadedEntries && loadedReports && loadedTasks) {
        setLoadingData(false);
      }
    };

    const projectsQuery = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubProjects = onSnapshot(
      projectsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as Project);
        list.sort((a, b) => a.name.localeCompare(b.name));
        setProjects(list);
        loadedProjects = true;
        checkAllLoaded();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'projects');
        } catch (wrapped) {
          setSyncError(wrapped as Error);
        }
      }
    );

    const entriesQuery = query(
      collection(db, 'timeEntries'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const unsubEntries = onSnapshot(
      entriesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as TimeEntry);
        list.sort((a, b) => {
          const dateDiff = b.dateKey.localeCompare(a.dateKey);
          if (dateDiff !== 0) return dateDiff;
          const aSec = a.createdAt?.seconds ?? 0;
          const bSec = b.createdAt?.seconds ?? 0;
          return bSec - aSec;
        });
        setTimeEntries(list);
        loadedEntries = true;
        checkAllLoaded();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'timeEntries');
        } catch (wrapped) {
          setSyncError(wrapped as Error);
        }
      }
    );

    const reportsQuery = query(
      collection(db, 'dailyReports'),
      where('ownerId', '==', uid),
      limit(180)
    );
    const unsubReports = onSnapshot(
      reportsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as DailyReport);
        list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setDailyReports(list);
        loadedReports = true;
        checkAllLoaded();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'dailyReports');
        } catch (wrapped) {
          setSyncError(wrapped as Error);
        }
      }
    );

    const tasksQuery = query(
      collection(db, 'tasks'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const unsubTasks = onSnapshot(
      tasksQuery,
      (snapshot) => {
        const statusOrder: Record<TaskStatus, number> = {
          in_progress: 0,
          todo: 1,
          done: 2,
        };
        const priorityOrder: Record<TaskPriority, number> = {
          high: 0,
          medium: 1,
          low: 2,
        };
        const list = snapshot.docs.map((d) => d.data() as Task);
        list.sort((a, b) => {
          const sDiff = statusOrder[a.status] - statusOrder[b.status];
          if (sDiff !== 0) return sDiff;
          const pDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
          if (pDiff !== 0) return pDiff;
          if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
            return a.dueDate.localeCompare(b.dueDate);
          }
          if (a.dueDate && !b.dueDate) return -1;
          if (!a.dueDate && b.dueDate) return 1;
          const aSec = a.createdAt?.seconds ?? 0;
          const bSec = b.createdAt?.seconds ?? 0;
          return bSec - aSec;
        });
        setTasks(list);
        loadedTasks = true;
        checkAllLoaded();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'tasks');
        } catch (wrapped) {
          setSyncError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubProjects();
      unsubEntries();
      unsubReports();
      unsubTasks();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const updateDailyGoal = useCallback(
    async (hours: number) => {
      if (!user) return;
      const clamped = Math.min(24, Math.max(1, Math.round(hours * 10) / 10));
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          dailyGoalHours: clamped,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, dailyGoalHours: clamped } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const createProject = useCallback(
    async (input: { name: string; clientOrArea: string; color: string }) => {
      if (!user) throw new Error('Must be signed in.');
      const trimmedName = input.name.trim().slice(0, VALIDATION_LIMITS.MAX_PROJECT_NAME_LENGTH);
      const trimmedArea = input.clientOrArea
        .trim()
        .slice(0, VALIDATION_LIMITS.MAX_CLIENT_AREA_LENGTH);
      const safeColor = VALIDATION_LIMITS.COLOR_PATTERN.test(input.color)
        ? input.color
        : PROJECT_COLOR_PALETTE[0].hex;

      if (!trimmedName) {
        throw new Error('Project name is required.');
      }

      const id = generateFirestoreId('proj');
      const path = `projects/${id}`;
      try {
        await setDoc(doc(db, 'projects', id), {
          id,
          ownerId: user.uid,
          name: trimmedName,
          clientOrArea: trimmedArea,
          color: safeColor,
          archived: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateProject = useCallback(
    async (
      projectId: string,
      input: { name: string; clientOrArea: string; color: string }
    ) => {
      if (!user) throw new Error('Must be signed in.');
      const trimmedName = input.name.trim().slice(0, VALIDATION_LIMITS.MAX_PROJECT_NAME_LENGTH);
      const trimmedArea = input.clientOrArea
        .trim()
        .slice(0, VALIDATION_LIMITS.MAX_CLIENT_AREA_LENGTH);
      const safeColor = VALIDATION_LIMITS.COLOR_PATTERN.test(input.color)
        ? input.color
        : PROJECT_COLOR_PALETTE[0].hex;

      if (!trimmedName) {
        throw new Error('Project name is required.');
      }

      const path = `projects/${projectId}`;
      try {
        await updateDoc(doc(db, 'projects', projectId), {
          name: trimmedName,
          clientOrArea: trimmedArea,
          color: safeColor,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const toggleArchiveProject = useCallback(
    async (projectId: string, archived: boolean) => {
      if (!user) return;
      const path = `projects/${projectId}`;
      try {
        await updateDoc(doc(db, 'projects', projectId), {
          archived,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!user) return;
      const path = `projects/${projectId}`;
      try {
        await deleteDoc(doc(db, 'projects', projectId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const addTimeEntry = useCallback(
    async (input: {
      projectId: string;
      dateKey: string;
      durationMinutes: number;
      note: string;
      entryMode: EntryMode;
    }) => {
      if (!user) throw new Error('Must be signed in.');
      if (!VALIDATION_LIMITS.ID_PATTERN.test(input.projectId)) {
        throw new Error('Please choose a valid project.');
      }
      if (!VALIDATION_LIMITS.DATE_KEY_PATTERN.test(input.dateKey)) {
        throw new Error('Invalid date format.');
      }
      const clampedMinutes = Math.min(
        VALIDATION_LIMITS.MAX_DURATION_MINUTES,
        Math.max(VALIDATION_LIMITS.MIN_DURATION_MINUTES, Math.round(input.durationMinutes))
      );
      const cleanNote = input.note.trim().slice(0, VALIDATION_LIMITS.MAX_NOTE_LENGTH);

      const id = generateFirestoreId('entry');
      const path = `timeEntries/${id}`;
      try {
        await setDoc(doc(db, 'timeEntries', id), {
          id,
          ownerId: user.uid,
          projectId: input.projectId,
          dateKey: input.dateKey,
          durationMinutes: clampedMinutes,
          note: cleanNote,
          entryMode: input.entryMode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateTimeEntry = useCallback(
    async (
      entryId: string,
      input: {
        projectId: string;
        dateKey: string;
        durationMinutes: number;
        note: string;
      }
    ) => {
      if (!user) throw new Error('Must be signed in.');
      const clampedMinutes = Math.min(
        VALIDATION_LIMITS.MAX_DURATION_MINUTES,
        Math.max(VALIDATION_LIMITS.MIN_DURATION_MINUTES, Math.round(input.durationMinutes))
      );
      const cleanNote = input.note.trim().slice(0, VALIDATION_LIMITS.MAX_NOTE_LENGTH);
      const path = `timeEntries/${entryId}`;
      try {
        await updateDoc(doc(db, 'timeEntries', entryId), {
          projectId: input.projectId,
          dateKey: input.dateKey,
          durationMinutes: clampedMinutes,
          note: cleanNote,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteTimeEntry = useCallback(
    async (entryId: string) => {
      if (!user) return;
      const path = `timeEntries/${entryId}`;
      try {
        await deleteDoc(doc(db, 'timeEntries', entryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveDailyReport = useCallback(
    async (input: {
      dateKey: string;
      summary: string;
      blockers: string;
      status: ReportStatus;
      totalMinutes: number;
    }) => {
      if (!user) throw new Error('Must be signed in.');
      if (!VALIDATION_LIMITS.DATE_KEY_PATTERN.test(input.dateKey)) {
        throw new Error('Invalid date format.');
      }
      const cleanSummary = input.summary.trim().slice(0, VALIDATION_LIMITS.MAX_SUMMARY_LENGTH);
      const cleanBlockers = input.blockers.trim().slice(0, VALIDATION_LIMITS.MAX_BLOCKERS_LENGTH);
      const clampedMinutes = Math.min(1440, Math.max(0, Math.round(input.totalMinutes)));

      const reportId = `${user.uid}_${input.dateKey}`.slice(0, VALIDATION_LIMITS.MAX_ID_LENGTH);
      const existing = dailyReports.find((r) => r.id === reportId);
      const path = `dailyReports/${reportId}`;

      try {
        if (existing) {
          await updateDoc(doc(db, 'dailyReports', reportId), {
            summary: cleanSummary,
            blockers: cleanBlockers,
            status: input.status,
            totalMinutes: clampedMinutes,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'dailyReports', reportId), {
            id: reportId,
            ownerId: user.uid,
            dateKey: input.dateKey,
            summary: cleanSummary,
            blockers: cleanBlockers,
            status: input.status,
            totalMinutes: clampedMinutes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user, dailyReports]
  );

  const deleteDailyReport = useCallback(
    async (reportId: string) => {
      if (!user) return;
      const path = `dailyReports/${reportId}`;
      try {
        await deleteDoc(doc(db, 'dailyReports', reportId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const createTask = useCallback(
    async (input: {
      projectId: string;
      title: string;
      description?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      dueDate?: string;
    }) => {
      if (!user) throw new Error('Must be signed in.');
      if (!VALIDATION_LIMITS.ID_PATTERN.test(input.projectId)) {
        throw new Error('Please choose a valid project.');
      }
      const cleanTitle = input.title.trim().slice(0, VALIDATION_LIMITS.MAX_TASK_TITLE_LENGTH);
      if (!cleanTitle) {
        throw new Error('Task title is required.');
      }
      const cleanDesc = (input.description || '')
        .trim()
        .slice(0, VALIDATION_LIMITS.MAX_TASK_DESC_LENGTH);
      const safeStatus: TaskStatus =
        input.status === 'in_progress' || input.status === 'done' ? input.status : 'todo';
      const safePriority: TaskPriority =
        input.priority === 'low' || input.priority === 'high' ? input.priority : 'medium';
      const rawDue = (input.dueDate || '').trim();
      const safeDueDate =
        rawDue === '' || VALIDATION_LIMITS.DATE_KEY_PATTERN.test(rawDue) ? rawDue : '';

      const id = generateFirestoreId('task');
      const path = `tasks/${id}`;
      try {
        await setDoc(doc(db, 'tasks', id), {
          id,
          ownerId: user.uid,
          projectId: input.projectId,
          title: cleanTitle,
          description: cleanDesc,
          status: safeStatus,
          priority: safePriority,
          dueDate: safeDueDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateTask = useCallback(
    async (
      taskId: string,
      input: {
        projectId: string;
        title: string;
        description: string;
        status: TaskStatus;
        priority: TaskPriority;
        dueDate: string;
      }
    ) => {
      if (!user) throw new Error('Must be signed in.');
      if (!VALIDATION_LIMITS.ID_PATTERN.test(input.projectId)) {
        throw new Error('Please choose a valid project.');
      }
      const cleanTitle = input.title.trim().slice(0, VALIDATION_LIMITS.MAX_TASK_TITLE_LENGTH);
      if (!cleanTitle) {
        throw new Error('Task title is required.');
      }
      const cleanDesc = input.description.trim().slice(0, VALIDATION_LIMITS.MAX_TASK_DESC_LENGTH);
      const safeStatus: TaskStatus =
        input.status === 'in_progress' || input.status === 'done' ? input.status : 'todo';
      const safePriority: TaskPriority =
        input.priority === 'low' || input.priority === 'high' ? input.priority : 'medium';
      const rawDue = input.dueDate.trim();
      const safeDueDate =
        rawDue === '' || VALIDATION_LIMITS.DATE_KEY_PATTERN.test(rawDue) ? rawDue : '';

      const path = `tasks/${taskId}`;
      try {
        await updateDoc(doc(db, 'tasks', taskId), {
          projectId: input.projectId,
          title: cleanTitle,
          description: cleanDesc,
          status: safeStatus,
          priority: safePriority,
          dueDate: safeDueDate,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateTaskStatus = useCallback(
    async (taskId: string, status: TaskStatus) => {
      if (!user) throw new Error('Must be signed in.');
      const path = `tasks/${taskId}`;
      try {
        await updateDoc(doc(db, 'tasks', taskId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!user) return;
      const path = `tasks/${taskId}`;
      try {
        await deleteDoc(doc(db, 'tasks', taskId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const seedSampleProjects = useCallback(async () => {
    if (!user || projects.length > 0) return;
    const starter = [
      { name: 'Core Product', clientOrArea: 'Engineering', color: '#5B52E5' },
      { name: 'Client Onboarding', clientOrArea: 'Operations', color: '#F79009' },
      { name: 'Design System', clientOrArea: 'UI & UX', color: '#12B76A' },
      { name: 'Planning & Sync', clientOrArea: 'Team', color: '#2E90FA' },
    ];
    try {
      const batch = writeBatch(db);
      for (const item of starter) {
        const id = generateFirestoreId('proj');
        batch.set(doc(db, 'projects', id), {
          id,
          ownerId: user.uid,
          name: item.name,
          clientOrArea: item.clientOrArea,
          color: item.color,
          archived: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'projects');
    }
  }, [user, projects.length]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      user,
      profile,
      projects,
      timeEntries,
      dailyReports,
      tasks,
      loadingData,
      signingIn,
      authError,
      signInWithGoogle,
      signOutUser,
      updateDailyGoal,
      createProject,
      updateProject,
      toggleArchiveProject,
      deleteProject,
      addTimeEntry,
      updateTimeEntry,
      deleteTimeEntry,
      saveDailyReport,
      deleteDailyReport,
      createTask,
      updateTask,
      updateTaskStatus,
      deleteTask,
      seedSampleProjects,
    }),
    [
      authReady,
      user,
      profile,
      projects,
      timeEntries,
      dailyReports,
      tasks,
      loadingData,
      signingIn,
      authError,
      signInWithGoogle,
      signOutUser,
      updateDailyGoal,
      createProject,
      updateProject,
      toggleArchiveProject,
      deleteProject,
      addTimeEntry,
      updateTimeEntry,
      deleteTimeEntry,
      saveDailyReport,
      deleteDailyReport,
      createTask,
      updateTask,
      updateTaskStatus,
      deleteTask,
      seedSampleProjects,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
