import { useEffect, useState } from 'react';
import {
  Bell,
  ExternalLink,
  KeyRound,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import type { DistanceUnit, WeightUnit } from '../types/hevy';
import type {
  AppPreferences,
  AuthState,
  TimingSyncTarget,
} from '../types/workout';
import { fetchRuntimeOAuthConfig, getOAuthConfig } from '../services/hevyAuth';

interface SettingsViewProps {
  auth: AuthState;
  prefs: AppPreferences;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onDisconnect: () => void;
  onOpenAbout: () => void;
}

export function SettingsView({
  auth,
  prefs,
  onUpdatePrefs,
  onDisconnect,
  onOpenAbout,
}: SettingsViewProps) {
  const [oauthEnabled, setOauthEnabled] = useState(() => getOAuthConfig().enabled);

  useEffect(() => {
    fetchRuntimeOAuthConfig().then((cfg) => setOauthEnabled(cfg.enabled));
  }, []);

  const authLabel =
    auth.mode === 'oauth'
      ? 'Hevy OAuth 2.0'
      : auth.mode === 'api_key'
        ? 'Personal API Key'
        : 'Demo Mode';

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Account connection, tracking ergonomics, and Hevy sync preferences.
        </p>
      </div>

      {/* Account Section */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {auth.oauth?.profilePic ? (
              <img
                src={auth.oauth.profilePic}
                alt=""
                className="w-10 h-10 rounded-full border border-[var(--border-strong)] object-cover shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-[var(--text-secondary)]" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {auth.user?.name || auth.user?.username || 'Connected User'}
              </div>
              <div className="text-xs text-[var(--text-muted)] font-mono-tabular truncate">
                @{auth.user?.username ?? 'hevy'} · {authLabel}
              </div>
            </div>
          </div>

          {auth.user?.is_pro && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border border-blue-500/35 bg-blue-500/10 text-blue-400 shrink-0">
              Hevy Pro
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
          <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {auth.mode === 'oauth'
                ? 'Signed in via Hevy OAuth'
                : auth.mode === 'demo'
                  ? 'Demo session (not synced to Hevy)'
                  : oauthEnabled
                    ? 'Personal API Key (dev)'
                    : 'Personal API Key'}
            </span>
          </div>
          <button
            type="button"
            onClick={onDisconnect}
            className="h-8 px-3 rounded-lg border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-xs font-medium text-red-300 inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{auth.mode === 'demo' ? 'Exit Demo' : 'Sign Out'}</span>
          </button>
        </div>
      </section>

      {/* Appearance & Units */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">Theme</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Obsidian dark is optimized for low-glare gym readability
            </div>
          </div>
          <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ theme: 'dark' })}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                prefs.theme === 'dark'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Moon className="w-3 h-3" />
              Dark
            </button>
            <button
              type="button"
              onClick={() => onUpdatePrefs({ theme: 'light' })}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                prefs.theme === 'light'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Sun className="w-3 h-3" />
              Light
            </button>
          </div>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">Weight Unit</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Hevy profile default: {auth.user?.weight_unit ?? 'kg'}
            </div>
          </div>
          <select
            value={prefs.weightUnitOverride}
            onChange={(e) =>
              onUpdatePrefs({
                weightUnitOverride: e.target.value as WeightUnit | 'auto',
              })
            }
            className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer"
          >
            <option value="auto">Auto ({auth.user?.weight_unit ?? 'kg'})</option>
            <option value="kg">Kilograms (kg)</option>
            <option value="lbs">Pounds (lbs)</option>
          </select>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">Distance Unit</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Hevy profile default: {auth.user?.distance_unit ?? 'kilometers'}
            </div>
          </div>
          <select
            value={prefs.distanceUnitOverride}
            onChange={(e) =>
              onUpdatePrefs({
                distanceUnitOverride: e.target.value as DistanceUnit | 'auto',
              })
            }
            className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer"
          >
            <option value="auto">Auto ({auth.user?.distance_unit ?? 'kilometers'})</option>
            <option value="kilometers">Kilometers (km)</option>
            <option value="miles">Miles (mi)</option>
          </select>
        </div>
      </section>

      {/* Set Timing & Workout Ergonomics */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
        <div className="p-4 space-y-2">
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Default Set Timing Sync Target
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Where per-set start/stop timestamps are written when syncing to Hevy
            </div>
          </div>
          <select
            value={prefs.timingSyncTarget}
            onChange={(e) =>
              onUpdatePrefs({
                timingSyncTarget: e.target.value as TimingSyncTarget,
              })
            }
            className="w-full h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer"
          >
            <option value="notes_and_description">
              Exercise Notes + Workout Description Summary (Recommended)
            </option>
            <option value="exercise_notes">Exercise Notes Only</option>
            <option value="workout_description">Workout Description Only</option>
            <option value="local_only">Local Telemetry Only</option>
          </select>
        </div>

        {(
          [
            {
              key: 'autoStartRestOnStop',
              label: 'Auto-start rest timer on set stop',
              desc: 'Begins exercise rest countdown automatically when you stop a set',
              icon: Bell,
            },
            {
              key: 'showRpe',
              label: 'Show RPE column',
              desc: 'Log Rating of Perceived Exertion (6–10) per set',
              icon: ShieldCheck,
            },
            {
              key: 'soundEnabled',
              label: 'Audio cues',
              desc: 'Subtle tones for set start, set stop, and rest timer completion',
              icon: Bell,
            },
            {
              key: 'hapticsEnabled',
              label: 'Haptic vibration',
              desc: 'Tactile confirmation on supported mobile browsers',
              icon: Smartphone,
            },
            {
              key: 'wakeLockEnabled',
              label: 'Keep screen awake during workout',
              desc: 'Uses the Screen Wake Lock API while a session is active',
              icon: Smartphone,
            },
          ] as const
        ).map((item) => {
          const checked = prefs[item.key];
          return (
            <div
              key={item.key}
              className="p-4 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {item.label}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">{item.desc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => onUpdatePrefs({ [item.key]: !checked })}
                className={`w-10 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                  checked ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-subtle)] border border-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                    checked ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </section>

      {/* Privacy & Hevy Labs Attribution */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[var(--text-primary)]">
            About Cadence &amp; Privacy
          </span>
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
        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          Cadence is an independent workout-timing companion built for Hevy and is not
          affiliated with, sponsored by, or endorsed by Hevy. Workout data is stored
          locally in your browser&apos;s IndexedDB and synced directly to Hevy&apos;s official
          API (<span className="font-mono-tabular">api.hevyapp.com</span>). No third-party
          tracking SDKs are used; only minimal anonymous operational logs (login, workout
          saved/discarded counts — no personal or exercise data) are recorded on our
          Cloudflare Worker.
        </p>
        <button
          type="button"
          onClick={onOpenAbout}
          className="text-xs font-medium text-blue-400 hover:text-blue-300 transition cursor-pointer pt-1"
        >
          Read Product Vision &amp; Insights Guide →
        </button>
      </section>
    </div>
  );
}
