import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  History,
  Info,
  ListChecks,
  Settings,
} from 'lucide-react';
import type {
  DistanceUnit,
  ExerciseHistoryEntry,
  ExerciseTemplate,
  Routine,
  RoutineFolder,
  WeightUnit,
  Workout,
} from './types/hevy';
import type {
  ActiveWorkoutSession,
  AppPreferences,
  AuthState,
  CompletedWorkoutLog,
  TimingSyncTarget,
} from './types/workout';
import {
  DEFAULT_AUTH_STATE,
  deleteCompletedWorkout,
  listCompletedWorkouts,
  loadActiveWorkout,
  loadAuthState,
  loadCachedCloudWorkouts,
  loadCachedRoutines,
  loadCachedTemplates,
  loadPreferences,
  saveActiveWorkout,
  saveAuthState,
  saveCachedCloudWorkouts,
  saveCachedRoutines,
  saveCachedTemplates,
  saveCompletedWorkout,
  savePreferences,
} from './lib/storage';
import {
  extractLatestSessionSets,
  HevyClient,
} from './services/hevyApi';
import {
  exchangeOAuthCode,
  verifyOAuthState,
} from './services/hevyAuth';
import {
  createEmptyWorkoutSession,
  createSessionFromRoutine,
  createTrackedExerciseFromTemplate,
  makeId,
} from './lib/workoutFactory';
import { buildPostWorkoutPayload, computeWorkoutTimingStats } from './lib/timing';
import { mergeWorkoutSources } from './lib/analytics';
import {
  trackLogin,
  trackWorkoutDropped,
  trackWorkoutSaved,
} from './lib/telemetry';
import { useWakeLock } from './hooks/useWakeLock';
import { ConnectScreen } from './components/ConnectScreen';
import { RoutineSelector } from './components/RoutineSelector';
import { WorkoutTracker } from './components/WorkoutTracker';
import { ExercisePickerModal } from './components/ExercisePickerModal';
import { WorkoutSummaryModal } from './components/WorkoutSummaryModal';
import { HistoryView } from './components/HistoryView';
import { InsightsView } from './components/InsightsView';
import { SettingsView } from './components/SettingsView';
import { AboutView } from './components/AboutView';

type AppTab = 'routines' | 'active' | 'insights' | 'history' | 'settings' | 'about';

// Prevent React 19 StrictMode double-effect from exchanging a single-use OAuth code twice
const processedOAuthCallbacks = new Set<string>();

export function App() {
  const [auth, setAuth] = useState<AuthState>(() => loadAuthState());
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [tab, setTab] = useState<AppTab>('routines');
  const [showPublicAbout, setShowPublicAbout] = useState(false);
  const [oauthProcessing, setOauthProcessing] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  // Library state
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [folders, setFolders] = useState<RoutineFolder[]>([]);
  const [templates, setTemplates] = useState<ExerciseTemplate[]>([]);
  const [loadingRoutines, setLoadingRoutines] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [routinesError, setRoutinesError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // Active workout state
  const [activeSession, setActiveSession] = useState<ActiveWorkoutSession | null>(null);
  const [sessionHydrated, setSessionHydrated] = useState(false);
  const [startingRoutineId, setStartingRoutineId] = useState<string | null>(null);
  const [pickerState, setPickerState] = useState<
    | { mode: 'add' }
    | { mode: 'replace'; exerciseId: string }
    | null
  >(null);
  const [showSummary, setShowSummary] = useState(false);

  // History & Analytics state
  const [localLogs, setLocalLogs] = useState<CompletedWorkoutLog[]>([]);
  const [hevyWorkouts, setHevyWorkouts] = useState<Workout[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<number | null>(null);

  // Toast notification
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [prefs.theme]);

  // Keep screen awake during active workout
  useWakeLock(Boolean(activeSession) && prefs.wakeLockEnabled);

  // Memoized Hevy API client
  const client = useMemo(
    () =>
      new HevyClient(auth, (refreshedSession) => {
        setAuth((prev) => {
          const next: AuthState = { ...prev, oauth: refreshedSession };
          saveAuthState(next);
          return next;
        });
      }),
    [auth],
  );

  // Handle OAuth callback URL (/oauth/callback?code=...&state=...)
  useEffect(() => {
    const href = window.location.href;
    const url = new URL(href);
    if (!url.pathname.endsWith('/oauth/callback')) return;
    if (processedOAuthCallbacks.has(href)) return;
    processedOAuthCallbacks.add(href);

    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const errParam = url.searchParams.get('error');
    const errDesc = url.searchParams.get('error_description');

    // Clean URL immediately
    window.history.replaceState({}, document.title, '/');

    if (errParam) {
      setOauthError(
        `Hevy OAuth authorization denied: ${errDesc || errParam}`,
      );
      return;
    }

    if (!code) {
      setOauthError('Missing OAuth authorization code in callback.');
      return;
    }

    if (!verifyOAuthState(state)) {
      setOauthError(
        'OAuth state verification failed (session expired or opened in a different browser). Please tap "Continue with Hevy" again.',
      );
      return;
    }

    setOauthProcessing(true);
    exchangeOAuthCode(code)
      .then(async (oauthSession) => {
        const tempAuth: AuthState = {
          mode: 'oauth',
          apiKey: null,
          oauth: oauthSession,
          user: null,
        };
        const tempClient = new HevyClient(tempAuth);
        let user: AuthState['user'] = null;
        try {
          user = await tempClient.getUserInfo();
        } catch {
          // Graceful fallback if app was registered without `read-profile` scope
          user = {
            id: oauthSession.userId ?? 'hevy-oauth-user',
            username: oauthSession.username ?? 'hevy_user',
            name: oauthSession.username ?? 'Hevy Athlete',
            url: oauthSession.username
              ? `https://hevy.com/user/${oauthSession.username}`
              : 'https://hevy.com',
            weight_unit: 'kg',
            distance_unit: 'kilometers',
            is_pro: false,
          };
        }
        const finalAuth: AuthState = {
          ...tempAuth,
          user,
        };
        saveAuthState(finalAuth);
        setAuth(finalAuth);
        setOauthError(null);
        trackLogin({
          authMode: 'oauth',
          userId: user.id,
          isPro: user.is_pro,
        });
      })
      .catch((err) => {
        setOauthError(
          err instanceof Error ? err.message : 'OAuth login failed.',
        );
      })
      .finally(() => setOauthProcessing(false));
  }, []);

  // Hydrate persisted active workout & local history from IndexedDB
  useEffect(() => {
    Promise.all([loadActiveWorkout(), listCompletedWorkouts()])
      .then(([savedActive, logs]) => {
        if (savedActive) {
          setActiveSession(savedActive);
          setTab('active');
        }
        setLocalLogs(logs);
      })
      .finally(() => setSessionHydrated(true));
  }, []);

  // Auto-persist active workout draft to IndexedDB on every state update
  useEffect(() => {
    if (!sessionHydrated) return;
    saveActiveWorkout(activeSession);
  }, [activeSession, sessionHydrated]);

  const cacheScope = auth.mode === 'demo' ? 'demo' : (auth.user?.id ?? 'default');

  const syncRoutinesAndFolders = useCallback(async () => {
    if (auth.mode === 'none') return;
    setLoadingRoutines(true);
    setRoutinesError(null);
    try {
      const [fetchedFolders, fetchedRoutines] = await Promise.all([
        client.getAllRoutineFolders(),
        client.getAllRoutines(),
      ]);
      const fetchedAt = Date.now();
      setFolders(fetchedFolders);
      setRoutines(fetchedRoutines);
      setLastSyncedAt(fetchedAt);
      await saveCachedRoutines(cacheScope, {
        fetchedAt,
        folders: fetchedFolders,
        routines: fetchedRoutines,
      });
    } catch (err) {
      setRoutinesError(
        err instanceof Error ? err.message : 'Failed to load routines from Hevy.',
      );
    } finally {
      setLoadingRoutines(false);
    }
  }, [auth.mode, client, cacheScope]);

  const syncRemoteHistory = useCallback(async () => {
    if (auth.mode === 'none') return;
    setLoadingHistory(true);
    try {
      const workouts = await client.getRecentWorkoutsForAnalytics(5);
      const fetchedAt = Date.now();
      setHevyWorkouts(workouts);
      setCloudSyncedAt(fetchedAt);
      await saveCachedCloudWorkouts(cacheScope, { fetchedAt, workouts });
    } catch {
      // Non-fatal; local logs & cached cloud workouts still display
    } finally {
      setLoadingHistory(false);
    }
  }, [auth.mode, client, cacheScope]);

  const ensureTemplatesLoaded = useCallback(async (): Promise<ExerciseTemplate[]> => {
    if (templates.length > 0) return templates;
    const cached = await loadCachedTemplates(cacheScope);
    if (cached && cached.length > 0) {
      setTemplates(cached);
      return cached;
    }
    setLoadingTemplates(true);
    try {
      const fetched = await client.getAllExerciseTemplates();
      setTemplates(fetched);
      await saveCachedTemplates(cacheScope, fetched);
      return fetched;
    } catch {
      return [];
    } finally {
      setLoadingTemplates(false);
    }
  }, [templates, cacheScope, client]);

  // Initial load on auth change
  useEffect(() => {
    if (auth.mode === 'none') {
      setRoutines([]);
      setFolders([]);
      setTemplates([]);
      setHevyWorkouts([]);
      return;
    }

    // Load cached routines & cloud workouts immediately for instant UI, then refresh from API
    loadCachedRoutines(cacheScope).then((cached) => {
      if (cached) {
        setFolders(cached.folders);
        setRoutines(cached.routines);
        setLastSyncedAt(cached.fetchedAt);
      }
    });

    loadCachedCloudWorkouts(cacheScope).then((cached) => {
      if (cached) {
        setHevyWorkouts(cached.workouts);
        setCloudSyncedAt(cached.fetchedAt);
      }
    });

    syncRoutinesAndFolders();
    syncRemoteHistory();
  }, [auth.mode, cacheScope, syncRoutinesAndFolders, syncRemoteHistory]);

  const analyticWorkouts = useMemo(
    () => mergeWorkoutSources(localLogs, hevyWorkouts),
    [localLogs, hevyWorkouts],
  );

  const weightUnit: WeightUnit =
    prefs.weightUnitOverride === 'auto'
      ? (auth.user?.weight_unit ?? 'kg')
      : prefs.weightUnitOverride;

  const distanceUnit: DistanceUnit =
    prefs.distanceUnitOverride === 'auto'
      ? (auth.user?.distance_unit ?? 'kilometers')
      : prefs.distanceUnitOverride;

  const handleConnectApiKey = async (apiKey: string) => {
    const candidateAuth: AuthState = {
      mode: 'api_key',
      apiKey,
      oauth: null,
      user: null,
    };
    const tempClient = new HevyClient(candidateAuth);
    const user = await tempClient.getUserInfo();
    const verifiedAuth: AuthState = {
      ...candidateAuth,
      user,
    };
    saveAuthState(verifiedAuth);
    setAuth(verifiedAuth);
    setTab('routines');
    showToast(`Connected as @${user.username}`);
    trackLogin({
      authMode: 'api_key',
      userId: user.id,
      isPro: user.is_pro,
    });
  };

  const handleStartDemo = async () => {
    const demoAuth: AuthState = {
      mode: 'demo',
      apiKey: null,
      oauth: null,
      user: null,
    };
    const tempClient = new HevyClient(demoAuth);
    const user = await tempClient.getUserInfo();
    const verifiedAuth: AuthState = { ...demoAuth, user };
    saveAuthState(verifiedAuth);
    setAuth(verifiedAuth);
    setTab('routines');
    trackLogin({
      authMode: 'demo',
      userId: user.id,
      isPro: user.is_pro,
    });
  };

  const handleDisconnect = () => {
    saveAuthState(DEFAULT_AUTH_STATE);
    setAuth(DEFAULT_AUTH_STATE);
    setActiveSession(null);
    setTab('routines');
  };

  const handleUpdatePrefs = (patch: Partial<AppPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  };

  const handleStartRoutine = async (routine: Routine) => {
    if (activeSession) {
      const ok = window.confirm(
        'You already have a workout in progress. Replace it with this routine?',
      );
      if (!ok) return;
    }

    setStartingRoutineId(routine.id);
    try {
      const uniqueTemplateIds = Array.from(
        new Set(routine.exercises.map((e) => e.exercise_template_id)),
      );

      // Fetch exercise templates (for accurate exercise types) & previous history in parallel
      const [templateResults, historyResults] = await Promise.all([
        Promise.all(
          uniqueTemplateIds.map(async (id) => {
            const existing = templates.find((t) => t.id === id);
            if (existing) return existing;
            return client.getExerciseTemplate(id);
          }),
        ),
        Promise.all(
          uniqueTemplateIds.map(async (id) => {
            const entries = await client.getExerciseHistory(id);
            return [id, extractLatestSessionSets(entries)] as const;
          }),
        ),
      ]);

      const templatesById = new Map<string, ExerciseTemplate>();
      for (const t of templateResults) {
        if (t) templatesById.set(t.id, t);
      }

      const historyByTemplateId = new Map<string, ExerciseHistoryEntry[]>();
      for (const [id, sets] of historyResults) {
        historyByTemplateId.set(id, sets);
      }

      const session = createSessionFromRoutine(
        routine,
        templatesById,
        historyByTemplateId,
      );
      setActiveSession(session);
      setTab('active');
    } finally {
      setStartingRoutineId(null);
    }
  };

  const handleStartEmpty = () => {
    if (activeSession) {
      const ok = window.confirm(
        'You already have a workout in progress. Replace it with an empty workout?',
      );
      if (!ok) return;
    }
    setActiveSession(createEmptyWorkoutSession());
    setTab('active');
  };

  const handleOpenExercisePicker = async (
    state: { mode: 'add' } | { mode: 'replace'; exerciseId: string },
  ) => {
    setPickerState(state);
    await ensureTemplatesLoaded();
  };

  const handleSelectExerciseTemplate = async (template: ExerciseTemplate) => {
    const mode = pickerState;
    setPickerState(null);
    if (!mode) return;

    const history = extractLatestSessionSets(
      await client.getExerciseHistory(template.id),
    );
    const trackedEx = createTrackedExerciseFromTemplate(template, history);

    setActiveSession((prev) => {
      if (!prev) return prev;
      if (mode.mode === 'add') {
        return { ...prev, exercises: [...prev.exercises, trackedEx] };
      }
      return {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id === mode.exerciseId
            ? { ...trackedEx, superset_id: ex.superset_id }
            : ex,
        ),
      };
    });
  };

  const handleConfirmFinish = async (opts: {
    title: string;
    description: string;
    isPrivate: boolean;
    endedAt: number;
    timingTarget: TimingSyncTarget;
  }) => {
    if (!activeSession) return;

    // Auto-close running set at endedAt
    const finalized: ActiveWorkoutSession = {
      ...activeSession,
      title: opts.title,
      description: opts.description,
      isPrivate: opts.isPrivate,
      activeSetRef: null,
      restTimer: null,
      exercises: activeSession.exercises.map((ex) => {
        if (ex.id !== activeSession.activeSetRef?.exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.id === activeSession.activeSetRef?.setId
              ? { ...s, endedAt: opts.endedAt, completed: true }
              : s,
          ),
        };
      }),
    };

    const { payload, stats } = buildPostWorkoutPayload(
      finalized,
      opts.endedAt,
      opts.timingTarget,
    );

    let hevyWorkoutId: string | null = null;
    let syncStatus: CompletedWorkoutLog['syncStatus'] =
      auth.mode === 'demo' ? 'demo' : 'synced';
    let syncError: string | null = null;
    let syncedAt: number | null = null;

    try {
      const created = await client.createWorkout(payload);
      hevyWorkoutId = created?.id ?? null;
      syncedAt = Date.now();
    } catch (err) {
      syncStatus = 'pending_sync';
      syncError =
        err instanceof Error ? err.message : 'Network error syncing to Hevy.';
    }

    const completedLog: CompletedWorkoutLog = {
      id: makeId('log'),
      hevyWorkoutId,
      syncStatus,
      syncError,
      syncedAt,
      timingSyncTarget: opts.timingTarget,
      routineId: finalized.routineId,
      title: finalized.title,
      description: finalized.description,
      isPrivate: finalized.isPrivate,
      startedAt: finalized.startedAt,
      endedAt: opts.endedAt,
      exercises: finalized.exercises,
      stats,
    };

    await saveCompletedWorkout(completedLog);
    setLocalLogs((prev) => [completedLog, ...prev]);
    setActiveSession(null);
    setShowSummary(false);
    setTab('history');

    trackWorkoutSaved({
      authMode: auth.mode,
      userId: auth.user?.id,
      syncStatus,
      durationSec: Math.round(stats.totalWorkoutMs / 1000),
      completedSets: stats.completedSetCount,
      timedSets: stats.timedSetCount,
      exerciseCount: finalized.exercises.length,
      timingSyncTarget: opts.timingTarget,
      fromRoutine: Boolean(finalized.routineId),
    });

    if (syncStatus === 'synced') {
      showToast('Workout & set timestamps synced to Hevy.');
      syncRemoteHistory();
    } else if (syncStatus === 'demo') {
      showToast('Demo workout saved with full set timing telemetry.');
    } else {
      showToast('Saved locally. Retry Hevy sync from History when online.');
    }
  };

  const handleRetrySync = async (log: CompletedWorkoutLog) => {
    const pseudoSession: ActiveWorkoutSession = {
      id: log.id,
      routineId: log.routineId,
      routineTitle: log.title,
      title: log.title,
      description: log.description,
      isPrivate: log.isPrivate,
      startedAt: log.startedAt,
      exercises: log.exercises,
      activeSetRef: null,
      lastSetEndedAt: null,
      restTimer: null,
    };
    const { payload } = buildPostWorkoutPayload(
      pseudoSession,
      log.endedAt,
      log.timingSyncTarget,
    );

    try {
      const created = await client.createWorkout(payload);
      const updated: CompletedWorkoutLog = {
        ...log,
        hevyWorkoutId: created?.id ?? null,
        syncStatus: 'synced',
        syncError: null,
        syncedAt: Date.now(),
      };
      await saveCompletedWorkout(updated);
      setLocalLogs((prev) => prev.map((l) => (l.id === log.id ? updated : l)));
      showToast('Synced workout to Hevy.');
      syncRemoteHistory();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed.';
      const updated: CompletedWorkoutLog = { ...log, syncError: msg };
      await saveCompletedWorkout(updated);
      setLocalLogs((prev) => prev.map((l) => (l.id === log.id ? updated : l)));
      showToast(`Sync failed: ${msg}`);
    }
  };

  const handleDeleteLocalLog = async (id: string) => {
    await deleteCompletedWorkout(id);
    setLocalLogs((prev) => prev.filter((l) => l.id !== id));
  };

  if (oauthProcessing) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin mx-auto" />
          <div className="text-sm font-medium text-[var(--text-primary)]">
            Completing Hevy sign-in...
          </div>
        </div>
      </div>
    );
  }

  if (auth.mode === 'none') {
    if (showPublicAbout) {
      return (
        <div className="min-h-dvh max-w-2xl mx-auto px-4 py-6">
          <AboutView
            showBackButton
            onBack={() => setShowPublicAbout(false)}
          />
        </div>
      );
    }
    return (
      <ConnectScreen
        onConnectApiKey={handleConnectApiKey}
        onStartDemo={handleStartDemo}
        onOpenAbout={() => setShowPublicAbout(true)}
        oauthError={oauthError}
      />
    );
  }

  const navItems: {
    id: AppTab;
    label: string;
    icon: typeof ListChecks;
    badge?: boolean;
  }[] = [
    { id: 'routines', label: 'Routines', icon: ListChecks },
    ...(activeSession
      ? [{ id: 'active' as const, label: 'Workout', icon: Activity, badge: true }]
      : []),
    { id: 'insights', label: 'Insights', icon: BarChart3 },
    { id: 'history', label: 'History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top Navigation Shell (hidden on active tracker so tracker owns sticky top telemetry) */}
      {tab !== 'active' && (
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md pt-safe">
          <div className="max-w-2xl mx-auto px-4 h-13 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/favicon.svg"
                alt="Cadence"
                className="w-6 h-6 rounded-md border border-[var(--border-strong)]"
              />
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                Cadence
              </span>
              {auth.mode === 'demo' && (
                <span className="text-[10px] font-mono-tabular uppercase px-1.5 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 text-amber-400">
                  Demo
                </span>
              )}
            </div>

            {/* Desktop Tab Nav */}
            <nav className="hidden sm:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-live-dot" />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setTab('about')}
                aria-label="About Cadence"
                className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                  tab === 'about'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>About</span>
              </button>
            </nav>

            {/* Mobile Top-Right About Button */}
            <button
              type="button"
              onClick={() => setTab(tab === 'about' ? 'routines' : 'about')}
              aria-label="About Cadence"
              className={`sm:hidden h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                tab === 'about'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>About</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full mx-auto ${
          tab === 'active' && prefs.trackerViewMode === 'focus'
            ? ''
            : tab === 'active'
              ? 'max-w-2xl px-4'
              : 'max-w-2xl px-4 py-5 pb-24 sm:pb-8'
        }`}
      >
        {startingRoutineId && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center">
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-4 flex items-center gap-3 shadow-xl">
              <div className="w-4 h-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
              <span className="text-xs font-medium text-[var(--text-primary)]">
                Loading routine &amp; previous sets...
              </span>
            </div>
          </div>
        )}

        {tab === 'routines' && (
          <RoutineSelector
            routines={routines}
            folders={folders}
            loading={loadingRoutines}
            error={routinesError}
            lastSyncedAt={lastSyncedAt}
            hasActiveWorkout={Boolean(activeSession)}
            onRefresh={syncRoutinesAndFolders}
            onStartRoutine={handleStartRoutine}
            onStartEmpty={handleStartEmpty}
            onResumeActive={() => setTab('active')}
          />
        )}

        {tab === 'active' && activeSession && (
          <WorkoutTracker
            session={activeSession}
            viewMode={prefs.trackerViewMode}
            weightUnit={weightUnit}
            distanceUnit={distanceUnit}
            prefs={prefs}
            templates={templates}
            onChangeViewMode={(mode) => handleUpdatePrefs({ trackerViewMode: mode })}
            onBackToRoutines={() => setTab('routines')}
            onUpdateSession={(updater) =>
              setActiveSession((prev) => (prev ? updater(prev) : prev))
            }
            onRequestAddExercise={() => handleOpenExercisePicker({ mode: 'add' })}
            onRequestReplaceExercise={(exerciseId) =>
              handleOpenExercisePicker({ mode: 'replace', exerciseId })
            }
            onRequestFinish={() => setShowSummary(true)}
            onRequestDiscard={() => {
              const droppedStats = computeWorkoutTimingStats(
                activeSession.exercises,
                activeSession.startedAt,
                Date.now(),
              );
              trackWorkoutDropped({
                authMode: auth.mode,
                userId: auth.user?.id,
                durationSec: Math.round(droppedStats.totalWorkoutMs / 1000),
                completedSets: droppedStats.completedSetCount,
                timedSets: droppedStats.timedSetCount,
                exerciseCount: activeSession.exercises.length,
                fromRoutine: Boolean(activeSession.routineId),
              });
              setActiveSession(null);
              setTab('routines');
              showToast('Workout discarded.');
            }}
          />
        )}

        {tab === 'insights' && (
          <InsightsView
            workouts={analyticWorkouts}
            weightUnit={weightUnit}
            syncingCloud={loadingHistory}
            cloudSyncedAt={cloudSyncedAt}
            onSyncCloudAnalytics={syncRemoteHistory}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            localLogs={localLogs}
            hevyWorkouts={hevyWorkouts}
            weightUnit={weightUnit}
            loadingRemote={loadingHistory}
            onRefreshRemote={syncRemoteHistory}
            onRetrySync={handleRetrySync}
            onDeleteLocalLog={handleDeleteLocalLog}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            auth={auth}
            prefs={prefs}
            onUpdatePrefs={handleUpdatePrefs}
            onDisconnect={handleDisconnect}
            onOpenAbout={() => setTab('about')}
          />
        )}

        {tab === 'about' && (
          <AboutView />
        )}
      </main>

      {/* Mobile Bottom Nav (hidden in Focus HUD or while active set focus bar is docked) */}
      {!(
        tab === 'active' &&
        (prefs.trackerViewMode === 'focus' || activeSession?.activeSetRef)
      ) && (
        <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-md pb-safe">
          <div className="flex items-center justify-around h-14 px-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition cursor-pointer ${
                    active ? 'text-blue-400' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {item.badge && (
                      <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-live-dot" />
                    )}
                  </div>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Exercise Picker Modal */}
      {pickerState && (
        <ExercisePickerModal
          templates={templates}
          loading={loadingTemplates}
          title={pickerState.mode === 'replace' ? 'Replace Exercise' : 'Add Exercise'}
          onSelect={handleSelectExerciseTemplate}
          onClose={() => setPickerState(null)}
        />
      )}

      {/* Finish Workout Summary Modal */}
      {showSummary && activeSession && (
        <WorkoutSummaryModal
          session={activeSession}
          weightUnit={weightUnit}
          authMode={auth.mode}
          defaultTimingTarget={prefs.timingSyncTarget}
          onConfirmSave={handleConfirmFinish}
          onClose={() => setShowSummary(false)}
        />
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-xs rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
