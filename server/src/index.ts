import http from 'node:http';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { SERVER_PORT } from './config/constants.js';
import { RoomManager, type RoomManagerOptions } from './engine/RoomManager.js';
import { registerSocketHandlers } from './socket/registerHandlers.js';

export interface AppServerInstance {
  app: express.Express;
  httpServer: http.Server;
  io: Server;
  roomManager: RoomManager;
  close: () => Promise<void>;
}

export function createAppServer(roomOptions: RoomManagerOptions = {}): AppServerInstance {
  const app = express();
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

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

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomManager.getRoomCount(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  registerSocketHandlers(io, roomManager);

  const close = async () => {
    roomManager.dispose();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (httpServer.listening) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  };

  return { app, httpServer, io, roomManager, close };
}

const isEntrypoint = process.argv[1] === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const { httpServer } = createAppServer();
  httpServer.listen(SERVER_PORT, () => {
    console.log(`Drauess server listening on http://localhost:${SERVER_PORT}`);
  });
}
