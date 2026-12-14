import { Clock, FileText, BarChart3, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginDashboard() {
  const { signInWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#151923] flex flex-col">
      <div className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        {/* Left Column: Sign-in & Value Framing */}
        <div className="lg:col-span-6 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-10">
            <span className="w-10 h-10 rounded-full bg-[#1C212D] text-white font-display text-xs font-bold flex items-center justify-center">
              360
            </span>
            <span className="font-display text-xl font-bold tracking-tight text-[#151923]">
              Daylog
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#151923] leading-[1.12] mb-5">
            Track your project hours and daily reports in one place.
          </h1>

          <p className="text-base text-[#5C6475] leading-relaxed max-w-lg mb-8">
            Log work live or manually across active projects, write concise daily summaries
            with blockers, and follow your weekly time rhythm through live interactive graphs.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="inline-flex items-center justify-center gap-3 px-7 py-3.5 text-sm font-semibold text-white bg-[#12B76A] hover:bg-[#0E9F5B] disabled:opacity-60 rounded-full transition-colors cursor-pointer whitespace-nowrap shadow-sm"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {authError && (
            <div
              role="alert"
              className="mb-6 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] px-4 py-3 text-sm text-[#B42318]"
            >
              {authError}
            </div>
          )}

          <div className="text-xs text-[#8C95A6] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Personal private workspace</span>
            <span aria-hidden="true">·</span>
            <span>Real-time Firebase sync</span>
            <span aria-hidden="true">·</span>
            <span>Instant charts</span>
          </div>

          <div className="mt-10 pt-8 border-t border-[#E8ECF2] grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#151923] mb-1">
                <Clock className="w-4 h-4 text-[#12B76A]" />
                <span>Live &amp; Manual</span>
              </div>
              <p className="text-xs text-[#5C6475] leading-relaxed">
                Start a live stopwatch or add completed hours in seconds.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#151923] mb-1">
                <FileText className="w-4 h-4 text-[#5B52E5]" />
                <span>Daily Reports</span>
              </div>
              <p className="text-xs text-[#5C6475] leading-relaxed">
                Capture daily progress summaries and blockers effortlessly.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#151923] mb-1">
                <BarChart3 className="w-4 h-4 text-[#F79009]" />
                <span>Visual Graphs</span>
              </div>
              <p className="text-xs text-[#5C6475] leading-relaxed">
                Weekly bar trends and project donut breakdowns update live.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Dashboard Preview Card */}
        <div className="lg:col-span-6">
          <div className="soft-card p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#F1F4F9]">
              <div>
                <p className="text-xs text-[#8C95A6] mb-0.5">Sample Workspace Preview</p>
                <h2 className="font-display text-lg font-semibold text-[#151923]">
                  Timesheet &amp; Daily Tracking
                </h2>
              </div>
              <span className="font-mono tabular-nums text-2xl font-bold text-[#151923]">
                07:45:00
              </span>
            </div>

            <div className="space-y-3">
              {[
                { letter: 'C', name: 'Core Product', color: '#5B52E5', dur: '3h 30m', mode: 'Timer' },
                { letter: 'O', name: 'Client Onboarding', color: '#F79009', dur: '2h 15m', mode: 'Manual' },
                { letter: 'D', name: 'Design System', color: '#12B76A', dur: '1h 45m', mode: 'Timer' },
              ].map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between py-2.5 border-b border-[#F1F4F9] last:border-b-0"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-8 h-8 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: item.color }}
                    >
                      {item.letter}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[#151923]">{item.name}</p>
                      <p className="text-xs text-[#8C95A6]">{item.mode}</p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-medium text-[#151923]">
                    {item.dur}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium text-[#5C6475]">Total tracked · Weekly</span>
                <span className="font-mono tabular-nums text-xs text-[#151923] font-semibold">
                  38.5h
                </span>
              </div>
              <div className="grid grid-cols-6 gap-3 items-end h-24 pt-2">
                {[
                  { day: 'Mon', h: 72, color: '#5B52E5', hrs: '7.5h' },
                  { day: 'Tue', h: 58, color: '#F79009', hrs: '6.0h' },
                  { day: 'Wed', h: 80, color: '#EAB308', hrs: '8.2h' },
                  { day: 'Thu', h: 92, color: '#12B76A', hrs: '9.0h' },
                  { day: 'Fri', h: 64, color: '#2E90FA', hrs: '6.5h' },
                  { day: 'Sat', h: 35, color: '#12B76A', hrs: '1.3h' },
                ].map((bar) => (
                  <div key={bar.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono tabular-nums text-[10px] text-[#8C95A6]">
                      {bar.hrs}
                    </span>
                    <div
                      className="w-2.5 rounded-full"
                      style={{ height: `${bar.h}%`, backgroundColor: bar.color }}
                    />
                    <span className="text-[11px] text-[#8C95A6]">{bar.day}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
