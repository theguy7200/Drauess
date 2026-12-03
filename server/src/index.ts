import http from 'node:http';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { SERVER_PORT } from './config/constants.js';
import { GameEngine, type GameEngineOptions } from './engine/GameEngine.js';
import { RoomManager, type RoomManagerOptions } from './engine/RoomManager.js';
import { registerSocketHandlers } from './socket/registerHandlers.js';
import { SlidingWindowRateLimiter } from './socket/validation.js';
import { normalizeIp } from './utils/clientIp.js';

export interface AppServerInstance {
  app: express.Express;
  httpServer: http.Server;
  io: Server;
  roomManager: RoomManager;
  gameEngine: GameEngine;
  close: () => Promise<void>;
}

export function createAppServer(
  roomOptions: RoomManagerOptions = {},
  httpRateLimitOptions = { maxRequests: 60, windowMs: 60_000 },
  gameOptions: GameEngineOptions = {},
): AppServerInstance {
  const app = express();
  app.set('trust proxy', 1);

  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const expressLimiter = new SlidingWindowRateLimiter(
    httpRateLimitOptions.maxRequests,
    httpRateLimitOptions.windowMs,
  );

  app.use(
    cors({
      origin: clientOrigin,
      credentials: true,
    }),
  );
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: clientOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  const roomManager = new RoomManager({
    ...roomOptions,
    onRoomUpdated: (room) => {
      io.to(room.code).emit('room:state', room);
      roomOptions.onRoomUpdated?.(room);
    },
    onPlayerRemoved: (info) => {
      const targetSocket = io.sockets.sockets.get(info.socketId);
      if (targetSocket) {
        targetSocket.leave(info.roomCode);
      }
      roomOptions.onPlayerRemoved?.(info);
    },
  });

  const gameEngine = new GameEngine(
    roomManager,
    {
      emitRoomState: (roomCode, state) => {
        io.to(roomCode).emit('room:state', state);
      },
      emitTurnStateToSocket: (socketId, turnState) => {
        io.to(socketId).emit('game:turn_state', turnState);
      },
      emitHintReveal: (roomCode, payload) => {
        io.to(roomCode).emit('game:hint_reveal', payload);
      },
      emitGuessCorrect: (roomCode, payload) => {
        io.to(roomCode).emit('guess:correct', payload);
      },
      emitSystemNotice: (roomCode, text) => {
        io.to(roomCode).emit('game:notice', { text });
      },
      emitCanvasSync: (roomCode, payload) => {
        io.to(roomCode).emit('canvas:sync', payload);
      },
    },
    gameOptions,
  );

  app.use('/api', (req, res, next) => {
    const clientIp = normalizeIp(req.ip);
    if (!expressLimiter.consume(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please slow down.' });
      return;
    }
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomManager.getRoomCount(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const state = roomManager.getPublicRoomState(req.params.code);
    if (!state) {
      res.status(404).json({ ok: false, error: 'Room not found.' });
      return;
    }
    res.json({
      ok: true,
      code: state.code,
      phase: state.phase,
      playerCount: state.players.length,
      maxPlayers: state.settings.maxPlayers,
      allowSpectators: state.settings.allowSpectators,
    });
  });

  registerSocketHandlers(io, roomManager, gameEngine);

  const close = async () => {
    roomManager.dispose();
    expressLimiter.clear();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (httpServer.listening) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  };

  return { app, httpServer, io, roomManager, gameEngine, close };
}

const isEntrypoint = process.argv[1] === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const { httpServer } = createAppServer();
  httpServer.listen(SERVER_PORT, () => {
    console.log(`Drauess server listening on http://localhost:${SERVER_PORT}`);
  });
}
