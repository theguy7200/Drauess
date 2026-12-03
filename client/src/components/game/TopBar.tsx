import { Clock, Eye, LogOut, Moon, Paintbrush, Sun } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';
import type { PublicRoomState, PublicTurnState } from '../../types/game';

interface TopBarProps {
  room: PublicRoomState;
  turnState: PublicTurnState | null;
  playerId: string;
  isSpectator: boolean;
  dark: boolean;
  onToggleDark: () => void;
  onLeaveRoom: () => void;
}

export function TopBar({
  room,
  turnState,
  playerId,
  isSpectator,
  dark,
  onToggleDark,
  onLeaveRoom,
}: TopBarProps) {
  const secondsLeft = useCountdown(turnState?.endsAt ?? room.turnEndsAt);
  const isDrawer = turnState?.drawerId === playerId && !isSpectator;
  const phase = turnState?.phase ?? room.phase;
  const isUrgent = phase === 'drawing' && secondsLeft > 0 && secondsLeft <= 10;

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      {/* Left: Brand, Round, Timer */}
      <div className="flex items-center gap-3">
        <span className="font-display hidden text-lg font-bold text-indigo-600 dark:text-indigo-400 sm:inline">
          Drauess
        </span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          Round {turnState?.round || room.round || 1} / {turnState?.totalRounds || room.totalRounds}
        </span>
        <div
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-extrabold transition ${
            isUrgent
              ? 'bg-rose-100 text-rose-700 animate-pulse dark:bg-rose-950/70 dark:text-rose-300'
              : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>{secondsLeft}s</span>
        </div>
        {isSpectator && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
            <Eye className="h-3.5 w-3.5" />
            Spectating
          </span>
        )}
      </div>

      {/* Center: Word / Masked Word Blanks */}
      <div className="flex flex-col items-center justify-center">
        {phase === 'word_select' && (
          <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
            {isDrawer
              ? 'Pick a word to draw!'
              : `${turnState?.drawerNickname ?? 'Someone'} is choosing a word...`}
          </div>
        )}

        {phase === 'drawing' && (
          <div className="flex items-center gap-2.5">
            {isDrawer && turnState?.word ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-1 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Paintbrush className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wider">Draw:</span>
                <span className="font-mono text-base font-extrabold tracking-wide uppercase">
                  {turnState.word}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-extrabold tracking-[0.28em] text-slate-900 dark:text-white sm:text-xl">
                  {turnState?.wordMask ?? ''}
                </span>
                {turnState?.wordLengthCounts && turnState.wordLengthCounts.length > 0 && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    ({turnState.wordLengthCounts.join(', ')})
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {phase === 'turn_end' && (
          <div className="text-sm font-extrabold text-indigo-600 dark:text-indigo-300">
            {turnState?.word ? `Word: ${turnState.word.toUpperCase()}` : 'Turn Skipped'}
          </div>
        )}

        {phase === 'game_end' && (
          <div className="font-display text-base font-bold text-amber-600 dark:text-amber-400">
            Match Complete!
          </div>
        )}
      </div>

      {/* Right: Theme + Leave */}
      <div className="flex items-center gap-2">
        <span className="hidden rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400 md:inline">
          {room.code}
        </span>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label="Toggle dark mode"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
        >
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>
    </header>
  );
}
