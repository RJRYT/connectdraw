import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Room, DrawingOperationModel, Message } from '../models/index.js';
export function attachSockets(http: HttpServer) {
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
    socket.on('room:join', async ({ roomId }) => {
      const room = await Room.findOne({ _id: roomId, participants: socket.data.userId });
      if (!room) return socket.emit('room:error', { message: 'Access denied' });
      socket.join(String(room._id));
      socket.emit('room:joined', { roomId: String(room._id), version: room.version });
      socket
        .to(String(room._id))
        .emit('presence:updated', { userId: socket.data.userId, status: 'online' });
    });
    socket.on('room:leave', ({ roomId }) => socket.leave(roomId));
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
    socket.on('disconnect', () => {});
  });
  return io;
}
