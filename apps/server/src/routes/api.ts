import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import { User, Room, DrawingOperationModel, Message, RefreshToken } from '../models/index.js';
import { auth } from '../middleware/auth.js';
import { env } from '../config/env.js';
export const api = Router();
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
    const user = await User.create({ ...v, passwordHash });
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
      user: { id: String(user._id), username: user.username, displayName: user.displayName },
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
      user: { id: String(user._id), username: user.username, displayName: user.displayName },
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
  const u = await User.findById(req.userId).select('username displayName email avatarUrl');
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json({
    id: String(u._id),
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    avatarUrl: u.avatarUrl,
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
api.post('/rooms', auth, async (req, res, next) => {
  try {
    const participantIds = z.array(z.string()).min(1).max(1).parse(req.body.participantIds);
    if (participantIds[0] === req.userId)
      return res.status(400).json({ error: 'You cannot create a room with yourself' });
    const partner = await User.exists({ _id: participantIds[0] });
    if (!partner) return res.status(404).json({ error: 'That user was not found' });
    const existing = await Room.findOne({ participants: { $in: [req.userId, participantIds[0]] } });
    if (existing)
      return res.status(409).json({
        error: 'Each user can have only one partner. Disconnect first to pair with someone else.',
      });
    const room = await Room.create({ participants: [req.userId, ...participantIds] });
    await room.populate('participants', 'username displayName avatarUrl');
    const io = req.app.get('io') as Server;
    io.to(`user:${participantIds[0]}`).emit('connection:added', { roomId: String(room._id) });
    res.status(201).json(room);
  } catch (e) {
    next(e);
  }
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
api.delete('/rooms/:id', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const partnerId = room.participants.map(String).find((id) => id !== req.userId);
  await room.deleteOne();
  const io = req.app.get('io') as Server;
  if (partnerId) io.to(`user:${partnerId}`).emit('connection:removed', { roomId: req.params.id });
  res.json({ ok: true });
});
api.get('/rooms/:id/drawing', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const operations = await DrawingOperationModel.find({ roomId: room._id })
    .sort({ seq: 1 })
    .limit(5000);
  res.json({ roomId: String(room._id), version: room.version, operations });
});
api.get('/rooms/:id/history', auth, async (req, res) => {
  const room = await Room.findOne({ _id: req.params.id, participants: req.userId });
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const before = req.query.before ? new Date(String(req.query.before)) : new Date();
  const ops = await DrawingOperationModel.find({ roomId: room._id, createdAt: { $lt: before } })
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
