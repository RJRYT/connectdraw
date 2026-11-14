import mongoose, { Schema } from 'mongoose';
const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, index: true },
    userCode: { type: String, unique: true, sparse: true },
    displayName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true },
    avatarUrl: String,
    blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);
const roomSchema = new Schema(
  {
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    title: { type: String, default: 'Shared canvas' },
    version: { type: Number, default: 0 },
    lastClearSeq: { type: Number, default: 0 },
    lastSnapshotUrl: String,
  },
  { timestamps: true },
);
const operationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    seq: { type: Number, required: true },
    type: { type: String, enum: ['stroke', 'undo', 'redo', 'clear'], required: true },
    strokeId: String,
    points: [{ x: Number, y: Number, pressure: Number }],
    style: Schema.Types.Mixed,
    createdAt: { type: Date, default: Date.now },
    canvasVersion: Number,
  },
  { versionKey: false },
);
operationSchema.index({ roomId: 1, seq: 1 }, { unique: true });
const messageSchema = new Schema(
  {
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, maxlength: 4000 },
    status: { type: String, enum: ['sent', 'delivered', 'read'], default: 'sent' },
  },
  { timestamps: true },
);
messageSchema.index({ roomId: 1, createdAt: -1 });
const refreshSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true },
);
const connectionRequestSchema = new Schema(
  {
    pairKey: { type: String, required: true, unique: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    receiverId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['pending', 'accepting', 'accepted', 'declined', 'cancelled'],
      default: 'pending',
      required: true,
    },
  },
  { timestamps: true },
);
export const User = mongoose.model('User', userSchema);
export const Room = mongoose.model('Room', roomSchema);
export const DrawingOperationModel = mongoose.model('DrawingOperation', operationSchema);
export const Message = mongoose.model('Message', messageSchema);
export const RefreshToken = mongoose.model('RefreshToken', refreshSchema);
export const ConnectionRequest = mongoose.model('ConnectionRequest', connectionRequestSchema);
