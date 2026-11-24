import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import {
  User,
  Room,
  DrawingOperationModel,
  Message,
  RefreshToken,
  ConnectionRequest,
} from '../models/index.js';
import { auth } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { generateUserCode } from '../utils/user-code.js';
export const api = Router();
function isDuplicateUserCode(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000 &&
    'keyPattern' in error &&
    typeof error.keyPattern === 'object' &&
    error.keyPattern !== null &&
    'userCode' in error.keyPattern
  );
}
const register = z.object({
  username: z
    .string()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/),
  displayName: z.string().min(1).max(60),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});
function issue(userId: string) {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, { subject: userId, expiresIn: '15m' });
}
api.post('/auth/register', async (req, res, next) => {
  try {
    const v = register.parse(req.body);
    const passwordHash = await argon2.hash(v.password);
    let user;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        user = await User.create({ ...v, passwordHash, userCode: generateUserCode() });
        break;
      } catch (error) {
        if (!isDuplicateUserCode(error) || attempt === 4) throw error;
      }
    }
    if (!user) throw new Error('Could not generate a unique user code');
    const raw = crypto.randomBytes(48).toString('hex');
    await RefreshToken.create({
      userId: user._id,
      tokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });
    res.cookie('refreshToken', raw, {
      httpOnly: true,
      secure: env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 30 * 864e5,
    });
    const accessToken = issue(String(user._id));
    res.status(201).json({
      accessToken,
      user: {
        id: String(user._id),
        username: user.username,
        displayName: user.displayName,
        userCode: user.userCode,
      },
    });
  } catch (e) {
    next(e);
  }
});
api.post('/auth/login', async (req, res, next) => {
  try {
    const v = z.object({ email: z.string().email(), password: z.string() }).parse(req.body);
    const user = await User.findOne({ email: v.email.toLowerCase() });
    if (!user || !(await argon2.verify(user.passwordHash, v.password)))
      return res.status(401).json({ error: 'Invalid email or password' });
    const raw = crypto.randomBytes(48).toString('hex');
    await RefreshToken.create({
      userId: user._id,
      tokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });
    res.cookie('refreshToken', raw, {
      httpOnly: true,
      secure: env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 30 * 864e5,
    });
    res.json({
      accessToken: issue(String(user._id)),
      user: {
        id: String(user._id),
        username: user.username,
        displayName: user.displayName,
        userCode: user.userCode,
      },
    });
  } catch (e) {
    next(e);
  }
});
api.post('/auth/refresh', async (req, res) => {
  const raw = req.cookies?.refreshToken;
  if (!raw) return res.status(401).json({ error: 'Refresh token required' });
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const old = await RefreshToken.findOne({ tokenHash: hash });
  if (!old) return res.status(401).json({ error: 'Refresh token invalid' });
  await old.deleteOne();
  const next = crypto.randomBytes(48).toString('hex');
  await RefreshToken.create({
    userId: old.userId,
    tokenHash: crypto.createHash('sha256').update(next).digest('hex'),
    expiresAt: new Date(Date.now() + 30 * 864e5),
  });
  res.cookie('refreshToken', next, {
    httpOnly: true,
    secure: env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 30 * 864e5,
  });
  res.json({ accessToken: issue(String(old.userId)) });
});
api.post('/auth/logout', async (req, res) => {
  const raw = req.cookies?.refreshToken;
  if (raw)
    await RefreshToken.deleteOne({
      tokenHash: crypto.createHash('sha256').update(raw).digest('hex'),
    });
  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.json({ ok: true });
});
api.get('/auth/me', auth, async (req, res) => {
  const u = await User.findById(req.userId).select('username displayName email avatarUrl userCode');
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json({
    id: String(u._id),
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    avatarUrl: u.avatarUrl,
    userCode: u.userCode,
  });
});
api.get('/users/me', auth, async (req, res) => {
  const u = await User.findById(req.userId).select('-passwordHash');
  res.json(u);
});
api.patch('/users/me', auth, async (req, res, next) => {
  try {
    const v = z
      .object({
        displayName: z.string().min(1).max(60).optional(),
        avatarUrl: z.string().url().optional(),
      })
      .parse(req.body);
    const updated = await User.findByIdAndUpdate(req.userId, v, { new: true }).select(
      '-passwordHash',
    );
    const rooms = await Room.find({ participants: req.userId }).select('_id');
    const io = req.app.get('io') as Server;
    for (const room of rooms) {
      io.to(String(room._id)).emit('partner:profile-updated', {
        userId: req.userId,
        displayName: updated?.displayName,
        avatarUrl: updated?.avatarUrl,
      });
    }
    res.json(updated);
  } catch (e) {
    next(e);
  }
});
api.get('/connection-requests', auth, async (req, res) => {
  const requests = await ConnectionRequest.find({
    status: 'pending',
    $or: [{ senderId: req.userId }, { receiverId: req.userId }],
  })
    .populate('senderId', 'displayName username userCode avatarUrl')
    .populate('receiverId', 'displayName username userCode avatarUrl')
    .sort({ createdAt: -1 });
  res.json({
    incoming: requests.filter((request) => String(request.receiverId._id) === req.userId),
    outgoing: requests.filter((request) => String(request.senderId._id) === req.userId),
  });
});
api.post('/connection-requests', auth, async (req, res, next) => {
  try {
    const { userCode } = z
      .object({
        userCode: z
          .string()
          .trim()
          .length(6)
          .transform((value) => value.toUpperCase())
          .pipe(z.string().regex(/^[A-Z0-9]{6}$/)),
      })
      .parse(req.body);
    const senderId = req.userId!;
    const receiver = await User.findOne({ userCode }).select('_id displayName username userCode');
    if (!receiver) return res.status(404).json({ error: 'No account has that connection code.' });
    if (String(receiver._id) === senderId)
      return res.status(400).json({ error: 'You cannot send a request to yourself.' });
    const occupiedRoom = await Room.findOne({
      participants: { $in: [senderId, receiver._id] },
    }).select('_id');
    if (occupiedRoom)
      return res.status(409).json({
        error: 'You or this person already has a partner. Disconnect before pairing again.',
      });
    const pairKey = [senderId, String(receiver._id)].sort().join(':');
    const existing = await ConnectionRequest.findOne({ pairKey });
    if (existing?.status === 'pending') {
      if (String(existing.receiverId) === senderId)
        return res.status(409).json({ error: 'This person has already requested to connect.' });
      return res.status(409).json({ error: 'A request is already pending for this person.' });
    }
    let request;
    if (existing) {
      request = await ConnectionRequest.findOneAndUpdate(
        { _id: existing._id, status: { $in: ['declined', 'cancelled', 'accepted'] } },
        { $set: { senderId, receiverId: receiver._id, status: 'pending' } },
        { new: true },
      );
      if (!request) return res.status(409).json({ error: 'A request is already being processed.' });
    } else {
      request = await ConnectionRequest.create({
        pairKey,
        senderId,
        receiverId: receiver._id,
      });
    }
    const io = req.app.get('io') as Server;
    io.to(`user:${receiver._id}`).emit('connection-request:new');
    res.status(201).json({ request });
  } catch (e) {
    if (
      typeof e === 'object' &&
      e !== null &&
      'code' in e &&
      e.code === 11000 &&
      'keyPattern' in e &&
      typeof e.keyPattern === 'object' &&
      e.keyPattern !== null &&
      'pairKey' in e.keyPattern
    )
      return res.status(409).json({ error: 'A connection request is already pending.' });
    next(e);
  }
});
api.post('/connection-requests/:id/accept', auth, async (req, res, next) => {
  try {
    const request = await ConnectionRequest.findOneAndUpdate(
      { _id: req.params.id, receiverId: req.userId, status: 'pending' },
      { $set: { status: 'accepting' } },
      { new: true },
    );
    if (!request) return res.status(404).json({ error: 'Pending request not found.' });
    const occupiedRoom = await Room.findOne({
      participants: { $in: [request.senderId, request.receiverId] },
    }).select('_id');
    if (occupiedRoom) {
      await ConnectionRequest.updateOne({ _id: request._id }, { $set: { status: 'pending' } });
      return res.status(409).json({
        error: 'You or this person already has a partner. Disconnect before pairing again.',
      });
    }
    const room = await Room.create({ participants: [request.senderId, request.receiverId] });
    await room.populate('participants', 'username displayName avatarUrl userCode');
    await ConnectionRequest.updateOne({ _id: request._id }, { $set: { status: 'accepted' } });
    const io = req.app.get('io') as Server;
    const requestParticipants = [request.senderId, request.receiverId];
    const supersededRequests = await ConnectionRequest.find({
      _id: { $ne: request._id },
      status: 'pending',
      $or: [
        { senderId: { $in: requestParticipants } },
        { receiverId: { $in: requestParticipants } },
      ],
    }).select('senderId receiverId');
    if (supersededRequests.length) {
      await ConnectionRequest.updateMany(
        { _id: { $in: supersededRequests.map((item) => item._id) } },
        { $set: { status: 'cancelled' } },
      );
      const affectedUserIds = new Set(
        supersededRequests.flatMap((item) => [String(item.senderId), String(item.receiverId)]),
      );
      for (const userId of affectedUserIds)
        io.to(`user:${userId}`).emit('connection-request:updated');
    }
    for (const participantId of [request.senderId, request.receiverId])
      io.to(`user:${participantId}`).emit('connection:added', { roomId: String(room._id) });
    res.status(201).json(room);
  } catch (error) {
    next(error);
  }
});
api.post('/connection-requests/:id/decline', auth, async (req, res) => {
  const request = await ConnectionRequest.findOneAndUpdate(
    { _id: req.params.id, receiverId: req.userId, status: 'pending' },
    { $set: { status: 'declined' } },
    { new: true },
  );
  if (!request) return res.status(404).json({ error: 'Pending request not found.' });
  const io = req.app.get('io') as Server;
  io.to(`user:${request.senderId}`).emit('connection-request:updated');
  res.json({ ok: true });
});
api.delete('/connection-requests/:id', auth, async (req, res) => {
  const request = await ConnectionRequest.findOneAndUpdate(
    { _id: req.params.id, senderId: req.userId, status: 'pending' },
    { $set: { status: 'cancelled' } },
    { new: true },
  );
  if (!request) return res.status(404).json({ error: 'Pending request not found.' });
  const io = req.app.get('io') as Server;
  io.to(`user:${request.receiverId}`).emit('connection-request:updated');
  res.json({ ok: true });
});
api.get('/rooms', auth, async (req, res) => {
  const rooms = await Room.find({ participants: req.userId })
    .populate('participants', 'username displayName avatarUrl')
    .sort({ updatedAt: -1 });
  res.json(rooms);
});
api.get('/rooms/:id', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json(room);
});
api.delete('/rooms/:id', auth, async (req, res, next) => {
  try {
    const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const partnerId = room.participants.map(String).find((id) => id !== req.userId);
    const pairKey = room.participants.map(String).sort().join(':');
    await Promise.all([
      DrawingOperationModel.deleteMany({ roomId: room._id }),
      Message.deleteMany({ roomId: room._id }),
      ConnectionRequest.updateOne(
        { pairKey, status: 'accepted' },
        { $set: { status: 'cancelled' } },
      ),
    ]);
    await room.deleteOne();
    const io = req.app.get('io') as Server;
    io.to([`user:${req.userId}`, ...(partnerId ? [`user:${partnerId}`] : [])]).emit(
      'connection:removed',
      { roomId: req.params.id },
    );
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
api.get('/rooms/:id/drawing', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const operations = await DrawingOperationModel.find({ roomId: room._id })
    .where('seq')
    .gte(room.lastClearSeq || 0)
    .sort({ seq: 1 })
    .limit(5000);
  res.json({ roomId: String(room._id), version: room.version, operations });
});
api.get('/rooms/:id/history', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const before = req.query.before ? new Date(String(req.query.before)) : new Date();
  const ops = await DrawingOperationModel.find({
    roomId: room._id,
    seq: { $gte: room.lastClearSeq || 0 },
    createdAt: { $lt: before },
  })
    .sort({ createdAt: -1 })
    .limit(100);
  res.json(ops.reverse());
});
api.post('/rooms/:id/snapshot', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.status(501).json({
    error: 'Snapshot object storage is not configured; operation log remains authoritative',
  });
});
api.get('/rooms/:id/messages', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const messages = await Message.find({ roomId: room._id }).sort({ createdAt: -1 }).limit(50);
  res.json(messages.reverse());
});
api.delete('/rooms/:id/messages', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  await Message.deleteMany({ roomId: room._id });
  const io = req.app.get('io') as Server | undefined;
  io?.to(String(room._id)).emit('chat:cleared');
  res.json({ ok: true });
});
api.post('/rooms/:id/messages', auth, async (req, res, next) => {
  try {
    const body = z.string().trim().min(1).max(4000).parse(req.body.body);
    const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const msg = await Message.create({ roomId: room._id, senderId: req.userId, body });
    res.status(201).json(msg);
  } catch (e) {
    next(e);
  }
});
api.get('/health', (_req, res) => res.json({ ok: true, service: 'connectdraw-api' }));
