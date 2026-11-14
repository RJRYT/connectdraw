import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Room, DrawingOperationModel, Message } from '../models/index.js';
export function attachSockets(http: HttpServer) {
  const onlineConnections = new Map<string, number>();
  const isOnline = (userId: string) => (onlineConnections.get(userId) || 0) > 0;
  const io = new Server(http, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
    maxHttpBufferSize: 1e6,
  });
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) throw Error('Missing token');
      const p = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub: string };
      socket.data.userId = p.sub;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });
  io.on('connection', (socket) => {
    const userId = String(socket.data.userId);
    onlineConnections.set(userId, (onlineConnections.get(userId) || 0) + 1);
    socket.join(`user:${userId}`);
    socket.on('room:join', async ({ roomId }) => {
      const room = await Room.findOne({ _id: roomId, participants: userId });
      if (!room) return socket.emit('room:error', { message: 'Access denied' });
      socket.join(String(room._id));
      const onlineUserIds = room.participants.map(String).filter(isOnline);
      socket.emit('room:joined', {
        roomId: String(room._id),
        version: room.version,
        onlineUserIds,
      });
      socket.to(String(room._id)).emit('presence:updated', { userId, status: 'online' });
    });
    socket.on('room:leave', ({ roomId }) => socket.leave(roomId));
    socket.on('drawing:preview', async (raw) => {
      try {
        const value = raw as any;
        const room = await Room.findOne({ _id: value.roomId, participants: userId }).select('_id');
        if (!room) throw Error('Access denied');
        if (!value.strokeId || !Array.isArray(value.points) || value.points.length > 2048)
          throw Error('Invalid preview');
        socket.to(String(room._id)).emit('drawing:preview', {
          roomId: String(room._id),
          userId,
          strokeId: String(value.strokeId),
          points: value.points,
          style: value.style,
        });
      } catch {
        socket.emit('room:error', { message: 'Live drawing preview failed' });
      }
    });
    socket.on('drawing:operation', async (raw, ack) => {
      try {
        const v = raw as any;
        const room = await Room.findOne({ _id: v.roomId, participants: socket.data.userId });
        if (!room) throw Error('Access denied');
        if (!['stroke', 'undo', 'redo', 'clear'].includes(v.type)) throw Error('Invalid operation');
        if (v.type === 'stroke' && (!Array.isArray(v.points) || v.points.length > 2048))
          throw Error('Invalid points');
        const seq = room.version + 1;
        const op = {
          id: String(v.id),
          roomId: room._id,
          userId: socket.data.userId,
          seq,
          type: v.type,
          strokeId: v.strokeId,
          points: v.points,
          style: v.style,
          createdAt: new Date(),
          canvasVersion: seq,
        };
        await DrawingOperationModel.create(op);
        room.version = seq;
        await room.save();
        io.to(String(room._id)).emit('drawing:operation', op);
        ack?.({ ok: true, seq });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : 'Operation failed' });
      }
    });
    socket.on('chat:message', async ({ roomId, body }, ack) => {
      try {
        const room = await Room.findOne({ _id: roomId, participants: socket.data.userId });
        if (!room) throw Error('Access denied');
        if (typeof body !== 'string' || !body.trim() || body.length > 4000)
          throw Error('Invalid message');
        const msg = await Message.create({
          roomId: room._id,
          senderId: socket.data.userId,
          body: body.trim(),
        });
        io.to(String(room._id)).emit('chat:new-message', msg);
        ack?.({ ok: true, id: String(msg._id) });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : 'Message failed' });
      }
    });
    socket.on('chat:typing', async ({ roomId, typing }) => {
      const room = await Room.findOne({ _id: roomId, participants: socket.data.userId });
      if (room)
        socket
          .to(String(room._id))
          .emit('chat:typing', { userId: socket.data.userId, typing: !!typing });
    });
    socket.on('nudge:send', async ({ roomId }, ack) => {
      try {
        const room = await Room.findOne({ _id: roomId, participants: userId });
        if (!room) throw Error('Access denied');
        socket.to(String(room._id)).emit('nudge:received', {
          roomId: String(room._id),
          fromUserId: userId,
          createdAt: new Date().toISOString(),
        });
        ack?.({ ok: true });
      } catch (error) {
        ack?.({
          ok: false,
          error: error instanceof Error ? error.message : 'Could not send nudge',
        });
      }
    });
    // `disconnecting` runs while `socket.rooms` still contains the rooms that need
    // a presence update. At `disconnect`, Socket.IO has already cleared them.
    socket.on('disconnecting', () => {
      const remaining = (onlineConnections.get(userId) || 1) - 1;
      if (remaining > 0) return onlineConnections.set(userId, remaining);
      onlineConnections.delete(userId);
      for (const joinedRoomId of socket.rooms) {
        if (joinedRoomId !== socket.id)
          socket.to(joinedRoomId).emit('presence:updated', { userId, status: 'offline' });
      }
    });
  });
  return io;
}
