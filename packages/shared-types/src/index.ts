export type ToolKind =
  | 'pen'
  | 'pencil'
  | 'brush'
  | 'highlighter'
  | 'eraser'
  | 'line'
  | 'rectangle'
  | 'circle'
  | 'arrow'
  | 'text';
export interface Point {
  x: number;
  y: number;
  pressure?: number;
}
export interface StrokeStyle {
  color: string;
  width: number;
  opacity: number;
  tool: ToolKind;
}
export interface DrawingOperation {
  id: string;
  roomId: string;
  userId: string;
  seq: number;
  type: 'stroke' | 'undo' | 'redo' | 'clear';
  strokeId?: string;
  points?: Point[];
  style?: StrokeStyle;
  createdAt: string;
  canvasVersion: number;
}
export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  body: string;
  createdAt: string;
  status: 'sent' | 'delivered' | 'read';
}
export interface RoomSnapshot {
  roomId: string;
  version: number;
  operations: DrawingOperation[];
  updatedAt: string;
}
export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  userCode?: string;
  avatarUrl?: string;
}
