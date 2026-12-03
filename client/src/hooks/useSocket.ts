import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ActionAck, AvatarConfig, PublicRoomState, RoomJoinAck, RoomSettings } from '../types/game';

const SESSION_KEY = 'drauess_session';

interface SavedSession {
  code: string;
  sessionToken: string;
}

export function useSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        try {
          const saved = JSON.parse(raw) as SavedSession;
          if (saved.code && saved.sessionToken) {
            socket.emit(
              'room:rejoin',
              { code: saved.code, sessionToken: saved.sessionToken },
              (res: RoomJoinAck) => {
                if (res.ok && res.room && res.playerId) {
                  setRoom(res.room);
                  setPlayerId(res.playerId);
                  setIsSpectator(Boolean(res.isSpectator));
                  setError(null);
                } else {
                  sessionStorage.removeItem(SESSION_KEY);
                }
              },
            );
          }
        } catch {
          sessionStorage.removeItem(SESSION_KEY);
        }
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (nextRoom: PublicRoomState) => {
      setRoom(nextRoom);
    });

    socket.on('room:kicked', (payload: { reason?: string }) => {
      sessionStorage.removeItem(SESSION_KEY);
      setRoom(null);
      setPlayerId(null);
      setIsSpectator(false);
      setError(payload?.reason || 'You were removed from the room.');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const saveSession = (code: string, sessionToken: string) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, sessionToken }));
  };

  const createRoom = (nickname: string, avatar: AvatarConfig): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      setError(null);
      socket.emit('room:create', { nickname, avatar }, (res: RoomJoinAck) => {
        if (res.ok && res.room && res.playerId && res.sessionToken) {
          saveSession(res.room.code, res.sessionToken);
          setRoom(res.room);
          setPlayerId(res.playerId);
          setIsSpectator(false);
          resolve(true);
        } else {
          setError(res.error || 'Could not create room.');
          resolve(false);
        }
      });
    });
  };

  const joinRoom = (
    code: string,
    nickname: string,
    avatar: AvatarConfig,
    asSpectator = false,
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      setError(null);
      socket.emit('room:join', { code, nickname, avatar, asSpectator }, (res: RoomJoinAck) => {
        if (res.ok && res.room && res.playerId && res.sessionToken) {
          saveSession(res.room.code, res.sessionToken);
          setRoom(res.room);
          setPlayerId(res.playerId);
          setIsSpectator(Boolean(res.isSpectator));
          if (res.isSpectator && !asSpectator) {
            setNotice('Room is full or in progress — you joined as a spectator.');
          }
          resolve(true);
        } else {
          setError(res.error || 'Could not join room.');
          resolve(false);
        }
      });
    });
  };

  const updateSettings = (patch: Partial<RoomSettings>): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      socket.emit('room:settings_update', patch, (res: ActionAck) => {
        if (!res.ok) {
          setError(res.error || 'Failed to update settings.');
          resolve(false);
        } else {
          setError(null);
          resolve(true);
        }
      });
    });
  };

  const kickPlayer = (targetId: string): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      socket.emit('room:kick', { targetId }, (res: ActionAck) => {
        if (!res.ok) {
          setError(res.error || 'Could not kick player.');
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  };

  const voteKickPlayer = (targetId: string): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      socket.emit('room:vote_kick', { targetId }, (res: ActionAck) => {
        if (!res.ok) {
          setError(res.error || 'Could not submit vote.');
          resolve(false);
        } else {
          setError(null);
          resolve(true);
        }
      });
    });
  };

  const leaveRoom = () => {
    const socket = socketRef.current;
    sessionStorage.removeItem(SESSION_KEY);
    if (socket) {
      socket.emit('room:leave');
    }
    setRoom(null);
    setPlayerId(null);
    setIsSpectator(false);
  };

  return {
    connected,
    room,
    playerId,
    isSpectator,
    error,
    notice,
    clearError: () => setError(null),
    clearNotice: () => setNotice(null),
    createRoom,
    joinRoom,
    updateSettings,
    kickPlayer,
    voteKickPlayer,
    leaveRoom,
  };
}
