import React, { useEffect, useState } from 'react';
import { Clock, Medal, Trophy, Users, X } from 'lucide-react';
import { CurrencyCode, Tournament, UserAccount } from '../types/market';

interface TournamentsProps {
  tournaments: Tournament[];
  user: UserAccount | null;
  currency: CurrencyCode;
  conversionRate: number;
  onJoinTournament: (tournamentId: string) => void;
  onLoginClick: () => void;
}

function formatCountdown(targetIso: string): string {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return 'Ended';
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const Tournaments: React.FC<TournamentsProps> = ({
  tournaments,
  user,
  currency,
  conversionRate,
  onJoinTournament,
  onLoginClick,
}) => {
  const [selected, setSelected] = useState<Tournament | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const sym = currency === 'USD' ? '$' : 'KSh';
  const fmtMoney = (kes: number) => {
    const val = currency === 'USD' ? kes / conversionRate : kes;
    return `${sym} ${val.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  };

  const active = tournaments.filter((t) => t.status === 'active');
  const upcoming = tournaments.filter((t) => t.status === 'upcoming');
  const ended = tournaments.filter((t) => t.status === 'ended');

  const renderCard = (t: Tournament) => (
    <button
      key={t.id}
      type="button"
      onClick={() => setSelected(t)}
      className="w-full text-left p-3 rounded-xl bg-gray-50 dark:bg-[#111827] border border-gray-200 dark:border-[#1f2937] hover:border-[var(--theme-accent)]/50 transition-colors space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-gray-900 dark:text-white truncate">{t.name}</div>
          <div className="text-[11px] text-gray-500 mt-0.5 line-clamp-1">{t.description}</div>
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
            t.joined
              ? 'bg-amber-400/20 text-amber-500'
              : t.status === 'active'
                ? 'bg-emerald-500/15 text-emerald-500'
                : t.status === 'upcoming'
                  ? 'bg-blue-500/15 text-blue-400'
                  : 'bg-gray-500/20 text-gray-400'
          }`}
        >
          {t.joined ? 'Joined' : t.status === 'active' ? 'Live' : t.status === 'upcoming' ? 'Upcoming' : 'Ended'}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-gray-200/70 dark:border-[#1f2937]">
        <span className="text-[#10b981] font-bold">Prize: {fmtMoney(t.prize_fund)}</span>
        <span className="text-gray-500 flex items-center gap-1">
          <Users className="w-3 h-3" /> {t.participant_count}
        </span>
        <span className="text-gray-500 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {t.status === 'upcoming'
            ? formatCountdown(t.starts_at)
            : t.status === 'active'
              ? formatCountdown(t.ends_at)
              : 'Closed'}
        </span>
      </div>
    </button>
  );

  const selectedLive = selected
    ? tournaments.find((x) => x.id === selected.id) || selected
    : null;

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#0a0f1c]">
      <div className="px-4 py-2.5 bg-gray-50 dark:bg-[#111827] border-b border-gray-200 dark:border-[#1f2937] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
          <Medal className="w-4 h-4 text-[var(--theme-accent)]" />
          <span>Tournaments</span>
        </div>
        <span className="text-[11px] font-mono text-gray-500">{active.length} Live</span>
      </div>

      <div className="flex-1 overflow-y-auto py-3 space-y-4">
        {active.length > 0 && (
          <div className="px-3">
            <p className="text-[11px] font-bold text-emerald-500 tracking-wider mb-2">Active</p>
            <div className="space-y-2">{active.map(renderCard)}</div>
          </div>
        )}
        {upcoming.length > 0 && (
          <div className="px-3">
            <p className="text-[11px] font-bold text-blue-400 tracking-wider mb-2">Upcoming</p>
            <div className="space-y-2">{upcoming.map(renderCard)}</div>
          </div>
        )}
        {ended.length > 0 && (
          <div className="px-3">
            <p className="text-[11px] font-bold text-gray-500 tracking-wider mb-2">Results</p>
            <div className="space-y-2">{ended.map(renderCard)}</div>
          </div>
        )}
      </div>

      {selectedLive && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] border border-gray-200 dark:border-[#1f2937] p-4 sm:p-5 text-gray-900 dark:text-white shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">{selectedLive.name}</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {selectedLive.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-gray-50 dark:bg-[#0a0f1c] border border-gray-200 dark:border-[#1f2937] rounded-xl p-2.5 sm:p-3">
              <div>
                <div className="text-[10px] text-gray-500">Prize Fund</div>
                <div className="text-xs sm:text-sm font-mono font-bold text-[#10b981] mt-0.5">
                  {fmtMoney(selectedLive.prize_fund)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-gray-500">Starting Stack</div>
                <div className="text-xs sm:text-sm font-mono font-bold mt-0.5">
                  ${selectedLive.starting_balance.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-gray-500">Entry Fee</div>
                <div className="text-xs sm:text-sm font-mono font-bold mt-0.5">
                  {selectedLive.participation_fee === 0
                    ? 'Free'
                    : fmtMoney(selectedLive.participation_fee)}
                </div>
              </div>
            </div>

            {selectedLive.leaderboard.length > 0 && (
              <div>
                <div className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                  Standings ({selectedLive.participant_count} participants)
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {selectedLive.leaderboard.map((entry, idx) => (
                    <div
                      key={entry.username}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-50 dark:bg-[#0a0f1c] text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-gray-500 w-5">#{idx + 1}</span>
                        {idx === 0 && <Trophy className="w-3.5 h-3.5 text-amber-400" />}
                        <span className="font-semibold">{entry.username}</span>
                      </div>
                      <span className="font-mono font-bold text-[#10b981]">
                        ${entry.balance_usd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              {selectedLive.status !== 'ended' && !selectedLive.joined && (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      setSelected(null);
                      onLoginClick();
                      return;
                    }
                    onJoinTournament(selectedLive.id);
                    setSelected(null);
                  }}
                  className="flex-1 py-2.5 rounded-lg bg-[var(--theme-accent)] hover:bg-[var(--theme-accent-hover)] text-black font-bold text-sm transition-colors"
                >
                  {user ? 'Join Tournament' : 'Login to Join'}
                </button>
              )}
              {selectedLive.joined && (
                <div className="flex-1 py-2.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-500 font-bold text-sm text-center">
                  Already Joined · Competing Live
                </div>
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2.5 rounded-lg border border-gray-300 dark:border-[#374151] text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#1f2937]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
