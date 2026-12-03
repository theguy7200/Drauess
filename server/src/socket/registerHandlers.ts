import type { Server, Socket } from 'socket.io';
import type { RoomManager } from '../engine/RoomManager.js';
import type { ActionAck, RoomJoinAck } from '../types.js';

function getClientIp(socket: Socket): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return socket.handshake.address || 'unknown';
}

export function registerSocketHandlers(io: Server, roomManager: RoomManager): void {
  io.on('connection', (socket) => {
    const ip = getClientIp(socket);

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
        ack?.(res);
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
        if (res.ok && res.room) {
          socket.join(res.room.code);
          socket.to(res.room.code).emit('room:state', res.room);
        }
        ack?.(res);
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
        if (res.ok && res.room) {
          socket.join(res.room.code);
          socket.to(res.room.code).emit('room:state', res.room);
        }
        ack?.(res);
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

    socket.on('disconnect', () => {
      const updated = roomManager.handleDisconnect(socket.id);
      if (updated) {
        io.to(updated.code).emit('room:state', updated);
      }
    });
  });
}
