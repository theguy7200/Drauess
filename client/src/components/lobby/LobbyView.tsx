import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  Flag,
  Link as LinkIcon,
  LogOut,
  Moon,
  Play,
  Settings,
  Sun,
  UserX,
  Users,
} from 'lucide-react';
import {
  WORD_PACK_OPTIONS,
  type PublicRoomState,
  type RoomSettings,
  type WordPackId,
} from '../../types/game';
import { Avatar } from '../common/Avatar';
import { Textarea } from '../common/FormField';

interface LobbyViewProps {
  room: PublicRoomState;
  playerId: string;
  isSpectator: boolean;
  error: string | null;
  notice: string | null;
  onClearError: () => void;
  onClearNotice: () => void;
  dark: boolean;
  onToggleDark: () => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => Promise<boolean>;
  onKickPlayer: (targetId: string) => Promise<boolean>;
  onVoteKickPlayer: (targetId: string) => Promise<boolean>;
  onStartGame: () => Promise<boolean>;
  onLeaveRoom: () => void;
}

export function LobbyView({
  room,
  playerId,
  isSpectator,
  error,
  notice,
  onClearError,
  onClearNotice,
  dark,
  onToggleDark,
  onUpdateSettings,
  onKickPlayer,
  onVoteKickPlayer,
  onStartGame,
  onLeaveRoom,
}: LobbyViewProps) {
  const isHost = room.hostId === playerId;
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [customWordsDraft, setCustomWordsDraft] = useState(
    room.settings.customWords.join(', '),
  );

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Clipboard fallback ignored
    }
  };

  const toggleWordPack = (packId: WordPackId) => {
    if (!isHost) return;
    const exists = room.settings.wordPacks.includes(packId);
    if (exists && room.settings.wordPacks.length === 1) return;
    const next = exists
      ? room.settings.wordPacks.filter((p) => p !== packId)
      : [...room.settings.wordPacks, packId];
    void onUpdateSettings({ wordPacks: next });
  };

  const applyCustomWords = () => {
    if (!isHost) return;
    const list = customWordsDraft
      .split(/[\n,]+/)
      .map((w) => w.trim())
      .filter(Boolean);
    void onUpdateSettings({ customWords: list });
  };

  const inviteUrl = `${window.location.origin}/?room=${room.code}`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-amber-50 px-4 py-6 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
      <div className="mx-auto max-w-5xl">
        {/* Lobby Header */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-3.5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-display text-xl font-bold text-indigo-600 dark:text-indigo-400">
              Drauess
            </span>
            <span className="h-5 w-px bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Room
              </span>
              <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-sm font-extrabold tracking-widest text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {room.code}
              </span>
              <button
                type="button"
                onClick={() => copyText(room.code, 'code')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCode ? 'Copied' : 'Code'}
              </button>
              <button
                type="button"
                onClick={() => copyText(inviteUrl, 'link')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <LinkIcon className="h-3.5 w-3.5" />}
                {copiedLink ? 'Link Copied' : 'Invite Link'}
              </button>
            </div>
            {isSpectator && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                <Eye className="h-3.5 w-3.5" />
                Spectator
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
            <span>{error}</span>
            <button type="button" onClick={onClearError} className="text-xs font-bold uppercase cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
            <span>{notice}</span>
            <button type="button" onClick={onClearNotice} className="text-xs font-bold uppercase cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Active Vote-Kick Banner */}
        {room.voteKick && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <span>
                Vote-kick active for <strong>{room.voteKick.targetNickname}</strong> (
                {room.voteKick.voterIds.length}/{room.voteKick.requiredVotes} votes)
              </span>
            </div>
            {!isSpectator &&
              room.voteKick.targetId !== playerId &&
              !room.voteKick.voterIds.includes(playerId) && (
                <button
                  type="button"
                  onClick={() => void onVoteKickPlayer(room.voteKick!.targetId)}
                  className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer"
                >
                  Vote to Kick
                </button>
              )}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Players & Spectators */}
          <section className="lg:col-span-5 rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-xl shadow-slate-200/30 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Players ({room.players.length}/{room.settings.maxPlayers})
                </h2>
              </div>
            </div>

            <ul className="space-y-2.5">
              {room.players.map((player) => {
                const isMe = player.id === playerId;
                const canVoteKick =
                  !isSpectator && !isMe && room.players.length >= 3;

                return (
                  <li
                    key={player.id}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 transition ${
                      isMe
                        ? 'border-indigo-200 bg-indigo-50/70 dark:border-indigo-800/60 dark:bg-indigo-950/30'
                        : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar config={player.avatar} size={40} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {player.nickname}
                          </span>
                          {player.isHost && (
                            <span
                              title="Room Host"
                              className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:bg-amber-900/60 dark:text-amber-300"
                            >
                              <Crown className="h-3 w-3" />
                              HOST
                            </span>
                          )}
                          {isMe && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {player.connected ? 'Ready' : 'Reconnecting...'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {canVoteKick && (
                        <button
                          type="button"
                          title={`Vote-kick ${player.nickname}`}
                          onClick={() => void onVoteKickPlayer(player.id)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-amber-100 hover:text-amber-700 dark:text-slate-400 dark:hover:bg-amber-900/40 dark:hover:text-amber-300 cursor-pointer"
                        >
                          <Flag className="h-4 w-4" />
                        </button>
                      )}
                      {isHost && !isMe && (
                        <button
                          type="button"
                          title={`Kick ${player.nickname}`}
                          onClick={() => void onKickPlayer(player.id)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-900/40 dark:hover:text-rose-300 cursor-pointer"
                        >
                          <UserX className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {room.spectators.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Eye className="h-3.5 w-3.5" />
                  Spectators ({room.spectators.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {room.spectators.map((spec) => (
                    <div
                      key={spec.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Avatar config={spec.avatar} size={20} />
                      <span>{spec.nickname}</span>
                      {isHost && (
                        <button
                          type="button"
                          title={`Kick spectator ${spec.nickname}`}
                          onClick={() => void onKickPlayer(spec.id)}
                          className="ml-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Host Settings Panel */}
          <section className="lg:col-span-7 rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-xl shadow-slate-200/30 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Room Settings
                </h2>
              </div>
              {!isHost && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Host controls settings
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Rounds ({room.settings.rounds})
                </span>
                <input
                  type="range"
                  min={2}
                  max={10}
                  disabled={!isHost}
                  value={room.settings.rounds}
                  onChange={(e) => void onUpdateSettings({ rounds: Number(e.target.value) })}
                  className="w-full accent-indigo-600 disabled:opacity-60"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Draw Time ({room.settings.drawTime}s)
                </span>
                <input
                  type="range"
                  min={30}
                  max={120}
                  step={10}
                  disabled={!isHost}
                  value={room.settings.drawTime}
                  onChange={(e) => void onUpdateSettings({ drawTime: Number(e.target.value) })}
                  className="w-full accent-indigo-600 disabled:opacity-60"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Max Players ({room.settings.maxPlayers})
                </span>
                <input
                  type="range"
                  min={Math.max(2, room.players.length)}
                  max={12}
                  disabled={!isHost}
                  value={room.settings.maxPlayers}
                  onChange={(e) => void onUpdateSettings({ maxPlayers: Number(e.target.value) })}
                  className="w-full accent-indigo-600 disabled:opacity-60"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Word Choices ({room.settings.wordChoices})
                </span>
                <input
                  type="range"
                  min={2}
                  max={5}
                  disabled={!isHost}
                  value={room.settings.wordChoices}
                  onChange={(e) => void onUpdateSettings({ wordChoices: Number(e.target.value) })}
                  className="w-full accent-indigo-600 disabled:opacity-60"
                />
              </label>
            </div>

            {/* Feature Toggles */}
            <div className="mt-4 flex flex-wrap gap-2.5">
              {[
                { key: 'allowSpectators' as const, label: 'Allow Spectators' },
                { key: 'hintsEnabled' as const, label: 'Letter Hints' },
                { key: 'powerUpsEnabled' as const, label: 'Power-Ups' },
              ].map((toggle) => {
                const active = room.settings[toggle.key];
                return (
                  <button
                    key={toggle.key}
                    type="button"
                    disabled={!isHost}
                    onClick={() => void onUpdateSettings({ [toggle.key]: !active })}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-default ${
                      active
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {toggle.label}: {active ? 'ON' : 'OFF'}
                  </button>
                );
              })}
            </div>

            {/* 8 Word Packs */}
            <div className="mt-5">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Word Packs
              </div>
              <div className="flex flex-wrap gap-2">
                {WORD_PACK_OPTIONS.map((pack) => {
                  const selected = room.settings.wordPacks.includes(pack.id);
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      disabled={!isHost}
                      title={pack.desc}
                      onClick={() => toggleWordPack(pack.id)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-default ${
                        selected
                          ? 'border-violet-400 bg-violet-600 text-white shadow-sm hover:bg-violet-500'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {pack.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Words */}
            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Custom Words ({room.settings.customWords.length} saved)
                </span>
                {isHost && (
                  <button
                    type="button"
                    onClick={applyCustomWords}
                    className="text-xs font-bold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Save Custom Words
                  </button>
                )}
              </div>
              <Textarea
                rows={2}
                disabled={!isHost}
                value={isHost ? customWordsDraft : room.settings.customWords.join(', ')}
                onChange={(e) => setCustomWordsDraft(e.target.value)}
                onBlur={applyCustomWords}
                placeholder="Comma-separated custom words (e.g., masala chai, rocket, guitar)..."
                className="px-3 py-2 text-xs font-medium"
              />
            </div>

            {/* Start Game Footer */}
            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {room.players.length < 2
                  ? 'Need at least 2 players in the room to start.'
                  : isHost
                    ? 'Ready! Click Start Game when everyone is in.'
                    : 'Waiting for the host to start the game...'}
              </p>
              {isHost && (
                <button
                  type="button"
                  disabled={room.players.length < 2}
                  onClick={() => void onStartGame()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  Start Game
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
