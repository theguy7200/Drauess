import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ActionAck,
  AvatarConfig,
  CanvasPoint,
  CanvasSyncPayload,
  CanvasTool,
  FeedItem,
  FillOp,
  GameHintPayload,
  PublicRoomState,
  PublicTurnState,
  RoomJoinAck,
  RoomSettings,
  StrokeOp,
} from '../types/game';

const SESSION_KEY = 'drauess_session';

interface SavedSession {
  code: string;
  sessionToken: string;
}

export interface CanvasStreamHandlers {
  onStrokeStart: (stroke: StrokeOp) => void;
  onStrokePoints: (payload: { strokeId: string; points: CanvasPoint[] }) => void;
  onStrokeEnd: (payload: { strokeId: string }) => void;
  onFill: (op: FillOp) => void;
  onSync: (payload: CanvasSyncPayload) => void;
}

export function useSocket() {
  const socketRef = useRef<Socket | null>(null);
  const canvasHandlersRef = useRef<CanvasStreamHandlers | null>(null);

  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [turnState, setTurnState] = useState<PublicTurnState | null>(null);
  const [initialCanvasSync, setInitialCanvasSync] = useState<CanvasSyncPayload | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [isSpectator, setIsSpectator] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pushFeed = (kind: FeedItem['kind'], text: string) => {
    setFeed((prev) => [
      ...prev.slice(-80),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind, text },
    ]);
  };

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
                  setTurnState(res.turnState ?? null);
                  setInitialCanvasSync(res.canvasSync ?? null);
                  if (res.canvasSync) {
                    canvasHandlersRef.current?.onSync(res.canvasSync);
                  }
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
      if (nextRoom.phase === 'lobby') {
        setTurnState(null);
        setInitialCanvasSync(null);
      }
    });

    socket.on('game:turn_state', (nextTurn: PublicTurnState) => {
      setTurnState(nextTurn);
    });

    socket.on('game:hint_reveal', (payload: GameHintPayload) => {
      setTurnState((prev) =>
        prev
          ? {
              ...prev,
              wordMask: payload.wordMask,
              wordLengthCounts: payload.wordLengthCounts,
            }
          : prev,
      );
    });

    socket.on(
      'guess:correct',
      (payload: { playerId: string; nickname: string; points: number }) => {
        pushFeed('guess', `${payload.nickname} guessed the word! (+${payload.points} pts)`);
      },
    );

    socket.on('game:notice', (payload: { text?: string }) => {
      if (payload?.text) {
        pushFeed('system', payload.text);
      }
    });

    socket.on('draw:stroke_start', (stroke: StrokeOp) => {
      canvasHandlersRef.current?.onStrokeStart(stroke);
    });

    socket.on('draw:stroke_points', (payload: { strokeId: string; points: CanvasPoint[] }) => {
      canvasHandlersRef.current?.onStrokePoints(payload);
    });

    socket.on('draw:stroke_end', (payload: { strokeId: string }) => {
      canvasHandlersRef.current?.onStrokeEnd(payload);
    });

    socket.on('draw:fill', (op: FillOp) => {
      canvasHandlersRef.current?.onFill(op);
    });

    socket.on('canvas:sync', (payload: CanvasSyncPayload) => {
      setInitialCanvasSync(payload);
      canvasHandlersRef.current?.onSync(payload);
    });

    socket.on('room:kicked', (payload: { reason?: string }) => {
      sessionStorage.removeItem(SESSION_KEY);
      setRoom(null);
      setTurnState(null);
      setInitialCanvasSync(null);
      setFeed([]);
      setPlayerId(null);
      setIsSpectator(false);
      setError(payload?.reason || 'You were removed from the room.');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const registerCanvasHandlers = useCallback((handlers: CanvasStreamHandlers | null) => {
    canvasHandlersRef.current = handlers;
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
          setTurnState(res.turnState ?? null);
          setInitialCanvasSync(res.canvasSync ?? null);
          setFeed([]);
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
          setTurnState(res.turnState ?? null);
          setInitialCanvasSync(res.canvasSync ?? null);
          setFeed([]);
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

  const startGame = (): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      socket.emit('game:start', (res: ActionAck) => {
        if (!res.ok) {
          setError(res.error || 'Could not start game.');
          resolve(false);
        } else {
          setError(null);
          setFeed([]);
          resolve(true);
        }
      });
    });
  };

  const selectWord = (word: string): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      socket.emit('game:select_word', { word }, (res: ActionAck) => {
        if (!res.ok) {
          setError(res.error || 'Could not select word.');
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  };

  const submitGuess = (text: string): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !text.trim()) return resolve(false);
      socket.emit(
        'game:guess',
        { text },
        (res: { ok: boolean; matched?: boolean; error?: string }) => {
          if (!res.ok) {
            setError(res.error || 'Could not submit guess.');
            resolve(false);
          } else {
            if (!res.matched) {
              pushFeed('miss', `Not "${text.trim()}" — keep guessing!`);
            }
            resolve(Boolean(res.matched));
          }
        },
      );
    });
  };

  const playAgain = (): Promise<boolean> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket) return resolve(false);
      socket.emit('game:play_again', (res: ActionAck) => {
        if (!res.ok) {
          setError(res.error || 'Could not return to lobby.');
          resolve(false);
        } else {
          setFeed([]);
          resolve(true);
        }
      });
    });
  };

  const emitStrokeStart = useCallback(
    (payload: { id: string; tool: CanvasTool; color: string; size: number; point: CanvasPoint }) => {
      socketRef.current?.emit('draw:stroke_start', payload);
    },
    [],
  );

  const emitStrokePoints = useCallback((strokeId: string, points: CanvasPoint[]) => {
    if (points.length === 0) return;
    socketRef.current?.emit('draw:stroke_points', { strokeId, points });
  }, []);

  const emitStrokeEnd = useCallback((strokeId: string) => {
    socketRef.current?.emit('draw:stroke_end', { strokeId });
  }, []);

  const emitFill = useCallback((payload: { id: string; color: string; x: number; y: number }) => {
    socketRef.current?.emit('draw:fill', payload);
  }, []);

  const emitUndo = useCallback(() => {
    socketRef.current?.emit('canvas:undo');
  }, []);

  const emitClear = useCallback(() => {
    socketRef.current?.emit('canvas:clear');
  }, []);

  const emitSnapshot = useCallback((dataUrl: string) => {
    socketRef.current?.emit('canvas:snapshot', { dataUrl });
  }, []);

  const leaveRoom = () => {
    const socket = socketRef.current;
    sessionStorage.removeItem(SESSION_KEY);
    if (socket) {
      socket.emit('room:leave');
    }
    setRoom(null);
    setTurnState(null);
    setInitialCanvasSync(null);
    setFeed([]);
    setPlayerId(null);
    setIsSpectator(false);
  };

  return {
    connected,
    room,
    turnState,
    initialCanvasSync,
    feed,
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
    startGame,
    selectWord,
    submitGuess,
    playAgain,
    leaveRoom,
    registerCanvasHandlers,
    emitStrokeStart,
    emitStrokePoints,
    emitStrokeEnd,
    emitFill,
    emitUndo,
    emitClear,
    emitSnapshot,
  };
}
