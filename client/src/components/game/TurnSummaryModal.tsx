import { CheckCircle2, Clock, UserMinus } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';
import type { PublicPlayer, PublicTurnState } from '../../types/game';

interface TurnSummaryModalProps {
  turnState: PublicTurnState;
  players: PublicPlayer[];
}

export function TurnSummaryModal({ turnState, players }: TurnSummaryModalProps) {
  const secondsLeft = useCountdown(turnState.endsAt);

  const reasonLabel =
    turnState.endReason === 'all_guessed'
      ? 'Everyone guessed it!'
      : turnState.endReason === 'drawer_left'
        ? `${turnState.drawerNickname ?? 'The drawer'} disconnected — turn skipped`
        : "Time's up!";

  const ReasonIcon =
    turnState.endReason === 'all_guessed'
      ? CheckCircle2
      : turnState.endReason === 'drawer_left'
        ? UserMinus
        : Clock;

  const deltas = turnState.scoreDeltas ?? {};
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const rows = Object.entries(deltas)
    .map(([id, pts]) => ({
      id,
      nickname: playerMap.get(id)?.nickname ?? 'Player',
      pts,
      isDrawer: id === turnState.drawerId,
    }))
    .sort((a, b) => b.pts - a.pts);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-3xl bg-slate-950/65 p-4 backdrop-blur-sm animate-float-in">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
          <ReasonIcon className="h-3.5 w-3.5" />
          {reasonLabel}
        </div>

        {turnState.word ? (
          <div className="mt-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              The word was
            </div>
            <div className="font-display mt-0.5 text-2xl font-bold uppercase tracking-wide text-slate-900 dark:text-white">
              {turnState.word}
            </div>
          </div>
        ) : null}

        <div className="mt-5 space-y-1.5 text-left">
          {rows.length === 0 ? (
            <p className="py-2 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              Nobody scored points this turn.
            </p>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800"
              >
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {row.nickname}{' '}
                  {row.isDrawer && (
                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      (Drawer)
                    </span>
                  )}
                </span>
                <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                  +{row.pts}
                </span>
              </div>
            ))
          )}
        </div>

        <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
          Next turn in {secondsLeft}s...
        </p>
      </div>
    </div>
  );
}
