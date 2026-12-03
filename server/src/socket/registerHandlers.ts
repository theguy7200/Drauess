import type { Server } from 'socket.io';
import type { GameEngine } from '../engine/GameEngine.js';
import type { RoomManager } from '../engine/RoomManager.js';
import type { ActionAck, RoomJoinAck } from '../types.js';
import { getSocketClientIp } from '../utils/clientIp.js';

export function registerSocketHandlers(
  io: Server,
  roomManager: RoomManager,
  gameEngine: GameEngine,
): void {
  io.on('connection', (socket) => {
    const ip = getSocketClientIp(socket);

    socket.on(
      'room:create',
      (
        payload: { nickname?: unknown; avatar?: unknown } = {},
        ack?: (res: RoomJoinAck) => void,
      ) => {
        const res = roomManager.createRoom({
          socketId: socket.id,
          ip,
          nickname: payload?.nickname,
          avatar: payload?.avatar,
        });
        if (res.ok && res.room) {
          socket.join(res.room.code);
        }
        ack?.({ ...res, turnState: null });
      },
    );

    socket.on(
      'room:join',
      (
        payload: { code?: unknown; nickname?: unknown; avatar?: unknown; asSpectator?: boolean } = {},
        ack?: (res: RoomJoinAck) => void,
      ) => {
        const res = roomManager.joinRoom({
          code: payload?.code,
          socketId: socket.id,
          ip,
          nickname: payload?.nickname,
          avatar: payload?.avatar,
          asSpectator: payload?.asSpectator,
        });
        let turnState = null;
        if (res.ok && res.room && res.playerId) {
          socket.join(res.room.code);
          turnState = gameEngine.getTurnStateForMember(res.room.code, res.playerId);
          socket.to(res.room.code).emit('room:state', res.room);
        }
        ack?.({ ...res, turnState });
      },
    );

    socket.on(
      'room:rejoin',
      (
        payload: { code?: unknown; sessionToken?: unknown } = {},
        ack?: (res: RoomJoinAck) => void,
      ) => {
        const res = roomManager.rejoinRoom({
          code: payload?.code,
          sessionToken: payload?.sessionToken,
          socketId: socket.id,
          ip,
        });
        let turnState = null;
        if (res.ok && res.room && res.playerId) {
          socket.join(res.room.code);
          turnState = gameEngine.getTurnStateForMember(res.room.code, res.playerId);
          socket.to(res.room.code).emit('room:state', res.room);
        }
        ack?.({ ...res, turnState });
      },
    );

    socket.on('room:settings_update', (patch: unknown, ack?: (res: ActionAck) => void) => {
      const res = roomManager.updateSettings(socket.id, patch);
      if (res.ok) {
        io.to(res.room.code).emit('room:state', res.room);
        ack?.({ ok: true });
      } else {
        ack?.({ ok: false, error: res.error });
      }
    });

    socket.on(
      'room:kick',
      (payload: { targetId?: unknown } = {}, ack?: (res: ActionAck) => void) => {
        const res = roomManager.hostKickPlayer(socket.id, payload?.targetId);
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        const kickedSocket = io.sockets.sockets.get(res.targetSocketId);
        if (kickedSocket) {
          kickedSocket.emit('room:kicked', { reason: 'You were kicked by the host.' });
          kickedSocket.leave(res.room.code);
        }
        io.to(res.room.code).emit('room:state', res.room);
        ack?.({ ok: true });
      },
    );

    socket.on(
      'room:vote_kick',
      (payload: { targetId?: unknown } = {}, ack?: (res: ActionAck) => void) => {
        const res = roomManager.castVoteKick(socket.id, payload?.targetId);
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        if (res.kicked && res.targetSocketId) {
          const kickedSocket = io.sockets.sockets.get(res.targetSocketId);
          if (kickedSocket) {
            kickedSocket.emit('room:kicked', {
              reason: 'You were vote-kicked by the room.',
            });
            kickedSocket.leave(res.room.code);
          }
        }
        io.to(res.room.code).emit('room:state', res.room);
        ack?.({ ok: true });
      },
    );

    socket.on('room:leave', (ack?: (res: ActionAck) => void) => {
      const res = roomManager.leaveRoom(socket.id);
      if (res) {
        socket.leave(res.roomCode);
        if (res.room) {
          io.to(res.roomCode).emit('room:state', res.room);
        }
      }
      ack?.({ ok: true });
    });

    // Game Loop Events (Phase 2)
    socket.on('game:start', (ack?: (res: ActionAck) => void) => {
      const res = gameEngine.startGame(socket.id);
      ack?.(res);
    });

    socket.on(
      'game:select_word',
      (payload: { word?: unknown } = {}, ack?: (res: ActionAck) => void) => {
        const res = gameEngine.selectWord(socket.id, payload?.word);
        ack?.(res);
      },
    );

    socket.on(
      'game:guess',
      (
        payload: { text?: unknown } = {},
        ack?: (res: { ok: boolean; matched?: boolean; error?: string }) => void,
      ) => {
        const res = gameEngine.submitGuess(socket.id, payload?.text);
        ack?.(res);
      },
    );

    socket.on('game:play_again', (ack?: (res: ActionAck) => void) => {
      const res = gameEngine.returnToLobby(socket.id);
      ack?.(res);
    });

    socket.on('disconnect', () => {
      const updated = roomManager.handleDisconnect(socket.id);
      if (updated) {
        io.to(updated.code).emit('room:state', updated);
      }
    });
  });
}
