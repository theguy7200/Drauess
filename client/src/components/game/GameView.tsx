import { useState } from 'react';
import { Check, Crown, Eye, Paintbrush, RotateCcw, Send, Trophy } from 'lucide-react';
import type { FeedItem, PublicRoomState, PublicTurnState } from '../../types/game';
import { Avatar } from '../common/Avatar';
import { TopBar } from './TopBar';
import { TurnSummaryModal } from './TurnSummaryModal';
import { WordPickerModal } from './WordPickerModal';

interface GameViewProps {
  room: PublicRoomState;
  turnState: PublicTurnState | null;
  feed: FeedItem[];
  playerId: string;
  isSpectator: boolean;
  dark: boolean;
  onToggleDark: () => void;
  onSelectWord: (word: string) => Promise<boolean>;
  onSubmitGuess: (text: string) => Promise<boolean>;
  onPlayAgain: () => Promise<boolean>;
  onLeaveRoom: () => void;
}

export function GameView({
  room,
  turnState,
  feed,
  playerId,
  isSpectator,
  dark,
  onToggleDark,
  onSelectWord,
  onSubmitGuess,
  onPlayAgain,
  onLeaveRoom,
}: GameViewProps) {
  const [guessInput, setGuessInput] = useState('');
  const phase = turnState?.phase ?? room.phase;
  const activeDrawerId = turnState?.drawerId ?? room.drawerId;
  const isDrawer = activeDrawerId === playerId && !isSpectator;
  const isHost = room.hostId === playerId;
  const me = room.players.find((p) => p.id === playerId);
  const canGuess = phase === 'drawing' && !isSpectator && !isDrawer && !me?.hasGuessed;

  const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);

  const handleGuessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canGuess || !guessInput.trim()) return;
    const text = guessInput;
    setGuessInput('');
    await onSubmitGuess(text);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-slate-50 to-amber-50 px-3 py-4 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <TopBar
          room={room}
          turnState={turnState}
          playerId={playerId}
          isSpectator={isSpectator}
          dark={dark}
          onToggleDark={onToggleDark}
          onLeaveRoom={onLeaveRoom}
        />

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Live Players & Scores */}
          <aside className="lg:col-span-3 rounded-3xl border border-slate-200/80 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
            <h2 className="font-display mb-3 text-sm font-bold uppercase tracking-wider text-slate-400">
              Players ({room.players.length})
            </h2>
            <ul className="space-y-2">
              {sortedPlayers.map((p, idx) => {
                const isDrawingNow = p.id === activeDrawerId;
                return (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2 transition ${
                      p.hasGuessed
                        ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                        : isDrawingNow
                          ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-800/60 dark:bg-indigo-950/30'
                          : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-4 font-mono text-xs font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <Avatar config={p.avatar} size={32} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {p.nickname}
                          </span>
                          {p.isHost && <Crown className="h-3 w-3 shrink-0 text-amber-500" />}
                          {isDrawingNow && (
                            <Paintbrush className="h-3 w-3 shrink-0 text-indigo-500" />
                          )}
                          {p.hasGuessed && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          )}
                        </div>
                        <div className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {p.score} pts {!p.connected && '· offline'}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {room.spectators.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                  <Eye className="h-3.5 w-3.5" />
                  <span>{room.spectators.length} watching</span>
                </div>
              </div>
            )}
          </aside>

          {/* Center Canvas Stage (Phase 3 will mount interactive CanvasBoard here) */}
          <main className="lg:col-span-6 relative flex min-h-[380px] flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-md dark:border-slate-800 dark:bg-slate-900 sm:min-h-[460px]">
            {phase === 'game_end' ? (
              <div className="w-full max-w-md text-center animate-float-in">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
                  <Trophy className="h-7 w-7" />
                </div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Final Standings
                </h2>
                <div className="mt-4 space-y-2 text-left">
                  {(turnState?.finalStandings ?? sortedPlayers).map((p, i) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                          #{i + 1}
                        </span>
                        <Avatar config={p.avatar} size={32} />
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {p.nickname}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                        {p.score} pts
                      </span>
                    </div>
                  ))}
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => void onPlayAgain()}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-indigo-500 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Play Again (Return to Lobby)
                  </button>
                )}
              </div>
            ) : (
              <div className="text-center text-slate-400 dark:text-slate-500">
                <Paintbrush className="mx-auto mb-3 h-10 w-10 opacity-40" />
                <p className="font-display text-lg font-bold text-slate-600 dark:text-slate-300">
                  {isDrawer
                    ? `Your word: ${turnState?.word?.toUpperCase() ?? '...'}`
                    : `${turnState?.drawerNickname ?? 'Artist'} is drawing`}
                </p>
                <p className="mt-1 text-xs">
                  Interactive drawing canvas sync arrives in Phase 3.
                </p>
              </div>
            )}

            {phase === 'word_select' && (
              <WordPickerModal
                isDrawer={isDrawer}
                drawerNickname={turnState?.drawerNickname ?? 'Someone'}
                wordChoices={turnState?.wordChoices}
                endsAt={turnState?.endsAt ?? null}
                onSelectWord={(w) => void onSelectWord(w)}
              />
            )}

            {phase === 'turn_end' && turnState && (
              <TurnSummaryModal turnState={turnState} players={room.players} />
            )}
          </main>

          {/* Right: Phase 2 Guess & Event Feed */}
          <section className="lg:col-span-3 flex h-[380px] flex-col rounded-3xl border border-slate-200/80 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/95 sm:h-[460px]">
            <h2 className="font-display mb-2 text-sm font-bold uppercase tracking-wider text-slate-400">
              Guesses &amp; Events
            </h2>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {feed.length === 0 ? (
                <p className="py-6 text-center text-slate-400">
                  Submit guesses below when drawing begins!
                </p>
              ) : (
                feed.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl px-2.5 py-1.5 font-medium ${
                      item.kind === 'guess'
                        ? 'bg-emerald-50 font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : item.kind === 'system'
                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {item.text}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleGuessSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                disabled={!canGuess}
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder={
                  isSpectator
                    ? 'Spectators cannot guess'
                    : isDrawer
                      ? 'You are drawing!'
                      : me?.hasGuessed
                        ? 'You guessed it!'
                        : phase !== 'drawing'
                          ? 'Wait for drawing...'
                          : 'Type your guess...'
                }
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={!canGuess || !guessInput.trim()}
                aria-label="Submit guess"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
