import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buildOAuthAuthorizeUrl,
  fetchRuntimeOAuthConfig,
  getOAuthConfig,
  type OAuthConfig,
} from '../services/hevyAuth';

interface ConnectScreenProps {
  onConnectApiKey: (apiKey: string) => Promise<void>;
  onStartDemo: () => void;
  onOpenAbout: () => void;
  oauthError?: string | null;
}

export function ConnectScreen({
  onConnectApiKey,
  onStartDemo,
  onOpenAbout,
  oauthError,
}: ConnectScreenProps) {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localDevKey, setLocalDevKey] = useState<{ key: string; source: string } | null>(null);
  const [oauthConfig, setOauthConfig] = useState<OAuthConfig>(() => getOAuthConfig());
  const [checkingOAuth, setCheckingOAuth] = useState(() => !getOAuthConfig().enabled);

  const visibleError = error ?? oauthError ?? null;

  useEffect(() => {
    let active = true;
    fetchRuntimeOAuthConfig()
      .then((cfg) => {
        if (active) setOauthConfig(cfg);
      })
      .finally(() => {
        if (active) setCheckingOAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch('/__dev/local-key')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { available?: boolean; key?: string; source?: string } | null) => {
        if (data?.available && data.key && data.source) {
          setLocalDevKey({ key: data.key, source: data.source });
        }
      })
      .catch(() => {});
  }, []);

  const handleUseLocalDevKey = async () => {
    if (!localDevKey) return;
    setLoading(true);
    setError(null);
    try {
      await onConnectApiKey(localDevKey.key);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not verify local API key.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setError('Enter your Hevy personal API key to connect.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onConnectApiKey(trimmed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not verify API key. Check the key and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthLogin = () => {
    try {
      window.location.href = buildOAuthAuthorizeUrl();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Hevy OAuth login.');
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between px-4 py-8 sm:py-12 max-w-lg mx-auto">
      <div className="space-y-8 my-auto">
        {/* Brand Header */}
        <header className="space-y-4">
          <div className="inline-flex items-center gap-2.5">
            <img
              src="/favicon.svg"
              alt="Cadence mark"
              className="w-9 h-9 rounded-lg border border-[var(--border-strong)]"
            />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] leading-none">
                Cadence
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Precision set-timing companion for Hevy
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
              Track every set down to the second.
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Launch any routine from your Hevy library, capture exact start &amp; stop timestamps
              for every set, analyze pace slowdown &amp; fatigue, and sync directly back to Hevy.
            </p>
          </div>

          {/* Core capability pills */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
              <Clock className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="text-xs font-medium text-[var(--text-primary)]">Set Start/Stop</div>
              <div className="text-[11px] text-[var(--text-muted)]">Exact timestamps</div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
              <Layers className="w-4 h-4 text-blue-400 mb-1.5" />
              <div className="text-xs font-medium text-[var(--text-primary)]">Focus &amp; Plan</div>
              <div className="text-[11px] text-[var(--text-muted)]">Supersets &amp; RPE</div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-400 mb-1.5" />
              <div className="text-xs font-medium text-[var(--text-primary)]">Pace Insights</div>
              <div className="text-[11px] text-[var(--text-muted)]">Private &amp; local</div>
            </div>
          </div>
        </header>

        {visibleError && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-3 text-xs text-red-300 leading-relaxed"
          >
            {visibleError}
          </div>
        )}

        {/* Primary Auth Actions: Hevy OAuth + Demo */}
        <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-3.5">
          <button
            type="button"
            disabled={checkingOAuth || !oauthConfig.enabled}
            onClick={handleOAuthLogin}
            className={`w-full h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition ${
              oauthConfig.enabled
                ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer'
                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-not-allowed'
            }`}
          >
            <span>
              {checkingOAuth
                ? 'Connecting...'
                : oauthConfig.enabled
                  ? 'Continue with Hevy'
                  : 'Hevy Login Unavailable'}
            </span>
            {oauthConfig.enabled && <ArrowRight className="w-4 h-4" />}
          </button>

          <p className="text-[11px] text-[var(--text-muted)] text-center leading-relaxed">
            Sign in securely with your Hevy account. All workout telemetry stays in your browser
            and syncs directly with Hevy.
          </p>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--border-subtle)]" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-[var(--bg-surface)] px-2.5 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                or
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartDemo}
            className="w-full h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-sm font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>Try Demo</span>
          </button>
          <p className="text-[11px] text-[var(--text-muted)] text-center">
            Explore sample routines, live set timing, and pace insights without an account.
          </p>
        </section>

        {/* Local Development Only — stripped completely from Cloudflare production builds */}
        {import.meta.env.DEV && (
          <section className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/70 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Local Dev — Personal API Key
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Shown only in local dev (removed in production)
                  </p>
                </div>
              </div>
              <a
                href="https://hevy.com/settings?developer"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 shrink-0"
              >
                Get key
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {localDevKey && (
              <button
                type="button"
                disabled={loading}
                onClick={handleUseLocalDevKey}
                className="w-full h-9 rounded-lg border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Use local key from {localDevKey.source}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            <form onSubmit={handleSubmit} className="space-y-2.5">
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste personal Hevy API key"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-3 pr-10 text-xs font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-blue-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] disabled:opacity-50 text-[var(--text-primary)] text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {loading ? 'Verifying...' : 'Connect with Personal Key'}
              </button>
            </form>
          </section>
        )}
      </div>

      {/* Independent Companion Disclaimer & About Link */}
      <footer className="pt-8 text-center space-y-2">
        <button
          type="button"
          onClick={onOpenAbout}
          className="text-xs font-medium text-blue-400 hover:text-blue-300 transition cursor-pointer"
        >
          About Cadence, Product Vision &amp; Insights Guide →
        </button>
        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          Cadence is an independent workout-timing companion built for Hevy.
          <br />
          Not affiliated with, sponsored by, or endorsed by Hevy.
        </p>
      </footer>
    </div>
  );
}
