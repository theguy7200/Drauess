import { useState } from 'react';
import { Eye, LogIn, Moon, Paintbrush, Plus, Sun, Users } from 'lucide-react';
import type { AvatarConfig } from '../../types/game';
import { AvatarBuilder } from './AvatarBuilder';

interface HomeScreenProps {
  connected: boolean;
  initialRoomCode: string;
  nickname: string;
  onNicknameChange: (name: string) => void;
  avatar: AvatarConfig;
  onAvatarChange: (avatar: AvatarConfig) => void;
  error: string | null;
  onClearError: () => void;
  dark: boolean;
  onToggleDark: () => void;
  onCreateRoom: (nickname: string, avatar: AvatarConfig) => Promise<boolean>;
  onJoinRoom: (
    code: string,
    nickname: string,
    avatar: AvatarConfig,
    asSpectator?: boolean,
  ) => Promise<boolean>;
}

export function HomeScreen({
  connected,
  initialRoomCode,
  nickname,
  onNicknameChange,
  avatar,
  onAvatarChange,
  error,
  onClearError,
  dark,
  onToggleDark,
  onCreateRoom,
  onJoinRoom,
}: HomeScreenProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !connected) return;
    setBusy(true);
    await onCreateRoom(nickname, avatar);
    setBusy(false);
  };

  const handleJoin = async (asSpectator: boolean) => {
    if (busy || !connected) return;
    setBusy(true);
    await onJoinRoom(roomCode, nickname, avatar, asSpectator);
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-amber-50 px-4 py-8 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
      <div className="mx-auto max-w-4xl">
        {/* Top bar */}
        <header className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <Paintbrush className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                Drauess
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Draw fast, guess clever, outscore everyone
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                connected
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {connected ? 'Connected' : 'Connecting...'}
            </span>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle dark mode"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-6 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200 animate-float-in">
            <span>{error}</span>
            <button
              type="button"
              onClick={onClearError}
              className="ml-4 text-xs font-bold uppercase tracking-wide opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {/* Identity & Avatar Card */}
          <section className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-xl shadow-slate-200/40 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none animate-float-in">
            <h2 className="font-display mb-4 text-lg font-bold text-slate-900 dark:text-white">
              Your Artist Profile
            </h2>

            <div className="mb-5">
              <label
                htmlFor="nickname-input"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Nickname
              </label>
              <input
                id="nickname-input"
                type="text"
                maxLength={16}
                value={nickname}
                onChange={(e) => {
                  onClearError();
                  onNicknameChange(e.target.value);
                }}
                placeholder="Enter a nickname..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-400"
              />
            </div>

            <AvatarBuilder value={avatar} onChange={onAvatarChange} />
          </section>

          {/* Create / Join Actions */}
          <div className="flex flex-col gap-6">
            {/* Join existing room */}
            <section className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-xl shadow-slate-200/40 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none animate-float-in">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Join a Room
                </h2>
              </div>

              <div className="mb-4">
                <label
                  htmlFor="room-code-input"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Room Code
                </label>
                <input
                  id="room-code-input"
                  type="text"
                  maxLength={6}
                  value={roomCode}
                  onChange={(e) => {
                    onClearError();
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                  }}
                  placeholder="e.g. K7M9PQ"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.25em] text-slate-900 uppercase outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy || !connected || roomCode.trim().length < 4}
                  onClick={() => handleJoin(false)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-500/25 transition hover:bg-indigo-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  Join Game
                </button>
                <button
                  type="button"
                  disabled={busy || !connected || roomCode.trim().length < 4}
                  onClick={() => handleJoin(true)}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Eye className="h-4 w-4" />
                  Spectate
                </button>
              </div>
            </section>

            {/* Create new room */}
            <section className="rounded-3xl border border-indigo-200/70 bg-gradient-to-br from-indigo-600 to-violet-600 p-6 text-white shadow-xl shadow-indigo-500/20 animate-float-in">
              <h2 className="font-display mb-1.5 text-lg font-bold">Host a Private Room</h2>
              <p className="mb-5 text-sm text-indigo-100">
                Create a room, share the 6-letter code or invite link, and pick from 8 word packs
                including Hinglish &amp; Desi!
              </p>

              <form onSubmit={handleCreate}>
                <button
                  type="submit"
                  disabled={busy || !connected}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-extrabold text-indigo-700 shadow-lg transition hover:bg-indigo-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="h-5 w-5" />
                  Create Room
                </button>
              </form>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
