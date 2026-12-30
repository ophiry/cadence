import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Database,
  ExternalLink,
  Focus,
  GitCompareArrows,
  HeartPulse,
  Layers,
  LayoutList,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
} from 'lucide-react';

interface AboutViewProps {
  onBack?: () => void;
  showBackButton?: boolean;
}

export function AboutView({ onBack, showBackButton = false }: AboutViewProps) {
  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          {showBackButton && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <img
              src="/favicon.svg"
              alt="Cadence mark"
              className="w-7 h-7 rounded-lg border border-[var(--border-strong)]"
            />
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              About Cadence
            </h1>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Per-set timing telemetry and velocity-fatigue insights built as an independent
            companion for Hevy.
          </p>
        </div>
      </div>

      {/* Section 1: Useful Today, Built to Inspire Native Integration */}
      <section className="rounded-2xl border border-blue-500/35 bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-blue-400 font-semibold">
            Product Vision
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Useful today — and far more powerful natively inside Hevy
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Cadence works out of the box today as a lightweight PWA for executing your Hevy
            routines while capturing exact start and stop timestamps for every set. However,{' '}
            <span className="text-[var(--text-primary)] font-medium">
              the main long-term value comes from bringing per-set start/stop tracking natively
              into the main Hevy app
            </span>
            , which would unlock capabilities no third-party API client can reach on its own:
          </p>
        </div>

        <div className="grid gap-2.5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <Users className="w-4 h-4 text-blue-400" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Trainer &amp; Coach Sessions
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Capture set timing on Hevy Coach / Trainer-assigned routines and structured
                programs — giving coaches objective set-tempo and fatigue visibility that isn&apos;t
                available through the public REST API.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <Database className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                First-Class Structured Data (Not Text Notes)
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Store <code className="font-mono-tabular text-[var(--text-primary)]">started_at</code>{' '}
                and <code className="font-mono-tabular text-[var(--text-primary)]">ended_at</code>{' '}
                directly on every set record instead of serializing timestamps into exercise text
                notes — keeping coaching notes clean while enabling fast, reliable cross-session
                analytics.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <HeartPulse className="w-4 h-4 text-red-400" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Correlation With Heart Rate &amp; Wearable Sensors
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Align exact set start/stop windows with Apple Watch, Wear OS, or chest-strap
                heart rate and accelerometer streams — separating peak working heart rate from
                inter-set heart-rate recovery (HRR) to measure true cardiovascular and systemic
                fatigue per exercise.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: How to Use — Focus Mode vs. Detailed Plan View */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-blue-400 font-semibold">
            How to Use
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Two workout views — switch anytime in one tap
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Use the <span className="font-mono-tabular text-[var(--text-primary)]">Focus | Plan</span>{' '}
            toggle at the top of any active workout to switch modes seamlessly — even mid-set or
            during a rest timer — with all timers and logged values staying live in sync.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-blue-500/30 bg-[var(--bg-canvas)] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                <Focus className="w-3.5 h-3.5 text-blue-400" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Focus Mode
                </h3>
                <div className="text-[10px] text-[var(--text-muted)]">
                  Zero-scroll, watch-style HUD
                </div>
              </div>
            </div>
            <ul className="space-y-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
              <li>
                Fits a single screen with <strong className="text-[var(--text-primary)]">no scrolling</strong> — shows only the current set, up-next preview, and done/remaining progress bar.
              </li>
              <li>
                Large thumb-friendly <span className="font-mono-tabular text-[var(--text-primary)]">Start Set</span>,{' '}
                <span className="font-mono-tabular text-[var(--text-primary)]">Stop Set</span>,{' '}
                <span className="font-mono-tabular text-[var(--text-primary)]">Skip</span>, and rest controls.
              </li>
              <li>
                Automatically interleaves supersets round-by-round (Exercise A Set 1 → Exercise B Set 1 → Set 2…) with inline weight/rep/RPE steppers.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                <LayoutList className="w-3.5 h-3.5 text-[var(--text-primary)]" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Detailed Plan View
                </h3>
                <div className="text-[10px] text-[var(--text-muted)]">
                  Full routine overview &amp; editing
                </div>
              </div>
            </div>
            <ul className="space-y-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
              <li>
                See every exercise, superset group, previous session performance, target rep range, and set-by-set timestamp at a glance.
              </li>
              <li>
                Ideal for mid-session changes: add or delete sets, swap or reorder exercises, link/unlink supersets, and write session notes.
              </li>
              <li>
                Tap any completed set&apos;s timestamp pill (<span className="font-mono-tabular text-[var(--text-primary)]">19:04:12 → 19:04:49</span>) to inspect or adjust start/stop times if you tapped late.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section 3: Insights Guide */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-emerald-400 font-semibold">
            Insights Guide
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            What insights we gather — and how to improve your routines
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Even without a heart rate strap or barbell velocity sensor, recording when each set
            starts and stops unlocks practical training signals directly from your tempo and
            rest patterns:
          </p>
        </div>

        {/* Insight 1: Set Pace Slowdown -> Failure & Weight Progression */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-400 shrink-0" />
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              1. Set-by-Set Pace Slowdown (sec/rep) → Load Progression &amp; Proximity to Failure
            </h3>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            As a muscle approaches failure, concentric bar speed drops and{' '}
            <span className="font-mono-tabular text-[var(--text-primary)]">
              seconds per rep (set time ÷ reps)
            </span>{' '}
            rises across working sets (warmups are excluded). Cadence tracks this slope to guide
            weight selection:
          </p>
          <div className="grid gap-1.5 text-[11px]">
            <div className="rounded-lg border border-blue-500/25 bg-blue-500/[0.06] px-3 py-2 flex items-start gap-2">
              <ArrowUpRight className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
              <div className="text-[var(--text-secondary)]">
                <span className="font-semibold text-blue-300">Flat Pace (&lt;8% slowdown):</span>{' '}
                Your final set moved nearly as fast as Set 1 with steady reps — strong reserve.{' '}
                <strong className="text-[var(--text-primary)]">Action:</strong> increase weight next
                session.
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2 flex items-start gap-2">
              <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-[var(--text-secondary)]">
                <span className="font-semibold text-emerald-300">
                  Controlled Slowdown (8–25%):
                </span>{' '}
                Productive proximity to failure for strength &amp; hypertrophy.{' '}
                <strong className="text-[var(--text-primary)]">Action:</strong> keep the current
                weight until your tempo levels out across sessions.
              </div>
            </div>
            <div className="rounded-lg border border-red-500/25 bg-red-500/[0.06] px-3 py-2 flex items-start gap-2">
              <Clock className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
              <div className="text-[var(--text-secondary)]">
                <span className="font-semibold text-red-300">
                  Steep Slowdown (&gt;25%) or Rep Collapse:
                </span>{' '}
                Heavy grind or early fatigue.{' '}
                <strong className="text-[var(--text-primary)]">Action:</strong> hold load, add
                rest between sets, or check whether earlier exercises pre-fatigued this lift.
              </div>
            </div>
          </div>
        </div>

        {/* Insight 2: Routine Position & Exercise Ordering */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              2. Routine Position vs. Fatigue → Optimizing Exercise Order
            </h3>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            Because different lifts naturally have different rep durations (e.g., squats vs. lateral
            raises), Cadence normalizes each exercise against its own median first-set pace and
            plots slowdown across routine slots (<span className="font-mono-tabular">#1 → #N</span>).
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <strong className="text-[var(--text-primary)]">How to use it:</strong> If a priority
            exercise shows sharply higher slowdown or slower pace when placed late in a workout
            (e.g., slot #4 vs. #1), move it earlier in your Hevy routine or split conflicting
            muscle groups across training days.
          </p>
        </div>

        {/* Insight 3: Measured Rest Creep & Session Density */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-emerald-400 shrink-0" />
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              3. True Rest Creep &amp; Work-to-Rest Ratio → Session Density
            </h3>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            Planned rest timers only tell you what you intended; measuring actual time between Set{' '}
            <em>N</em> stop and Set <em>N+1</em> start reveals true recovery behavior.
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <strong className="text-[var(--text-primary)]">How to use it:</strong> Rising rest
            durations late in a session signal systemic fatigue (or overly aggressive volume),
            while consistently long rests on isolation lifts show where supersets or tighter rest
            targets can save 10–15 minutes per workout without losing output.
          </p>
        </div>
      </section>

      {/* Section 3: Lightweight Privacy-First Architecture & Hevy Labs Notice */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--text-secondary)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Privacy-First &amp; Independent Companion
            </h2>
          </div>
          <a
            href="https://www.hevyapp.com/labs/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
          >
            Hevy Labs
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="grid sm:grid-cols-2 gap-2 text-[11px] text-[var(--text-muted)]">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 flex items-start gap-2">
            <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
            <span>
              Zero external database — all workout data and analytics stay in your browser
              and Hevy. Only minimal anonymous operational counts (login, workout
              saved/discarded) are logged on Cloudflare with no personal or exercise content.
            </span>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 flex items-start gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Cadence is an independent companion built for Hevy and is not affiliated with,
              sponsored by, or endorsed by Hevy.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
