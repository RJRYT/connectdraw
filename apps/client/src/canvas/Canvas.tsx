import { useCallback, useEffect, useRef, useState } from 'react';
import { Brush, Eraser, Highlighter, Pencil, PenLine, Redo2, Trash2, Undo2, X } from 'lucide-react';
import type { DrawingOperation, Point, ToolKind } from '@connectdraw/shared-types';
export type CanvasTool = ToolKind;
type Props = {
  roomId: string;
  userId: string;
  token: string;
  onOperation: (op: Omit<DrawingOperation, 'seq' | 'canvasVersion' | 'createdAt'>) => void;
  onPreview: (preview: Omit<Stroke, 'id' | 'userId'> & { strokeId: string }) => void;
  remoteOps: DrawingOperation[];
  remotePreviews: RemotePreview[];
};
type Stroke = {
  id: string;
  points: Point[];
  color: string;
  width: number;
  tool: CanvasTool;
  opacity: number;
  userId: string;
};
type RemotePreview = Omit<Stroke, 'id'> & { strokeId: string; roomId: string };
export function Canvas({
  roomId,
  userId,
  onOperation,
  onPreview,
  remoteOps,
  remotePreviews,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const seenOperations = useRef<Set<string>>(new Set());
  const active = useRef<Stroke | null>(null);
  const previews = useRef<Map<string, Stroke>>(new Map());
  const lastPreviewAt = useRef(0);
  const [tool, setTool] = useState<CanvasTool>('pen');
  const [color, setColor] = useState('#202333');
  const [width, setWidth] = useState(4);
  const [undoStack, setUndoStack] = useState<Stroke[][]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[][]>([]);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  useEffect(() => {
    strokes.current = [];
    seenOperations.current = new Set();
    previews.current.clear();
    active.current = null;
    setUndoStack([]);
    setRedoStack([]);
  }, [roomId]);
  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = Math.max(1, Math.round(rect.width * dpr));
    c.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, rect.width, rect.height);
    const renderStroke = (s: Stroke) => {
      if (!s.points.length) return;
      ctx.save();
      ctx.globalAlpha = s.opacity;
      ctx.strokeStyle = s.tool === 'eraser' ? '#fff' : s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      s.points.forEach((p, i) => {
        const x = p.x * rect.width,
          y = p.y * rect.height;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      if (s.points.length === 1) {
        const p = s.points[0];
        ctx.lineTo(p.x * rect.width + 0.1, p.y * rect.height + 0.1);
      }
      ctx.stroke();
      ctx.restore();
    };
    for (const s of strokes.current) renderStroke(s);
    for (const s of previews.current.values()) renderStroke(s);
  }, []);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ro = new ResizeObserver(redraw);
    ro.observe(c);
    redraw();
    return () => ro.disconnect();
  }, [redraw]);
  useEffect(() => {
    for (const op of remoteOps) {
      if (op.roomId !== roomId || op.userId === userId || seenOperations.current.has(op.id))
        continue;
      seenOperations.current.add(op.id);
      if (op.type === 'clear') {
        strokes.current = [];
        previews.current.clear();
      } else if (op.type === 'stroke' && op.points && op.style) {
        previews.current.delete(op.strokeId || op.id);
        strokes.current.push({
          id: op.strokeId || op.id,
          points: op.points,
          color: op.style.color,
          width: op.style.width,
          tool: op.style.tool,
          opacity: op.style.opacity,
          userId: op.userId,
        });
      }
      redraw();
    }
  }, [remoteOps, roomId, userId, redraw]);
  useEffect(() => {
    for (const preview of remotePreviews) {
      if (preview.roomId !== roomId || preview.userId === userId) continue;
      previews.current.set(preview.strokeId, {
        id: preview.strokeId,
        userId: preview.userId,
        points: preview.points,
        color: preview.color,
        width: preview.width,
        tool: preview.tool,
        opacity: preview.opacity,
      });
    }
    redraw();
  }, [remotePreviews, roomId, userId, redraw]);
  const point = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      pressure: e.pressure || 0.5,
    };
  };
  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setUndoStack((v) => [...v, strokes.current.map((s) => ({ ...s, points: [...s.points] }))]);
    setRedoStack([]);
    active.current = {
      id: crypto.randomUUID(),
      points: [point(e)],
      color,
      width,
      tool,
      opacity: tool === 'highlighter' ? 0.28 : 1,
      userId,
    };
    strokes.current.push(active.current);
    redraw();
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active.current) return;
    active.current.points.push(point(e));
    const now = performance.now();
    if (now - lastPreviewAt.current >= 45) {
      lastPreviewAt.current = now;
      const stroke = active.current;
      onPreview({
        strokeId: stroke.id,
        points: stroke.points,
        color: stroke.color,
        width: stroke.width,
        tool: stroke.tool,
        opacity: stroke.opacity,
      });
    }
    redraw();
  };
  const end = () => {
    if (!active.current) return;
    const s = active.current;
    active.current = null;
    onPreview({
      strokeId: s.id,
      points: s.points,
      color: s.color,
      width: s.width,
      tool: s.tool,
      opacity: s.opacity,
    });
    onOperation({
      id: crypto.randomUUID(),
      roomId,
      userId,
      type: 'stroke',
      strokeId: s.id,
      points: s.points,
      style: { color: s.color, width: s.width, tool: s.tool, opacity: s.opacity },
    });
  };
  const undo = () => {
    if (!strokes.current.length) return;
    setUndoStack((v) => [...v, strokes.current.map((s) => ({ ...s, points: [...s.points] }))]);
    strokes.current.pop();
    redraw();
    onOperation({ id: crypto.randomUUID(), roomId, userId, type: 'undo' });
  };
  const clear = () => {
    setUndoStack((v) => [...v, strokes.current.map((s) => ({ ...s, points: [...s.points] }))]);
    strokes.current = [];
    redraw();
    onOperation({ id: crypto.randomUUID(), roomId, userId, type: 'clear' });
    setIsClearConfirmOpen(false);
  };
  return (
    <div className="canvas-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="canvas-toolbar flex flex-wrap items-center gap-2 border-t border-slate-100 bg-white p-3">
        <div className="canvas-tools flex flex-1 flex-wrap gap-1">
          {(['pen', 'pencil', 'brush', 'highlighter', 'eraser'] as CanvasTool[]).map((t) => (
            <button
              key={t}
              onClick={() => setTool(t)}
              className={`tool ${tool === t ? 'tool-active' : ''}`}
              title={t}
              aria-label={t}
            >
              {t === 'pen' ? (
                <PenLine size={18} />
              ) : t === 'pencil' ? (
                <Pencil size={18} />
              ) : t === 'brush' ? (
                <Brush size={18} />
              ) : t === 'highlighter' ? (
                <Highlighter size={18} />
              ) : (
                <Eraser size={18} />
              )}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-500">
          Color{' '}
          <input
            aria-label="Stroke color"
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-8 w-9 cursor-pointer rounded"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-500">
          Size{' '}
          <input
            aria-label="Brush size"
            type="range"
            min="1"
            max="32"
            value={width}
            onChange={(e) => setWidth(+e.target.value)}
          />
        </label>
        <button className="tool" onClick={undo} aria-label="Undo" title="Undo">
          <Undo2 size={18} />
        </button>
        <button
          className="tool"
          aria-label="Redo"
          title="Redo"
          onClick={() => {
            if (!undoStack.length) return;
            setRedoStack((v) => [
              ...v,
              strokes.current.map((s) => ({ ...s, points: [...s.points] })),
            ]);
            strokes.current = undoStack[undoStack.length - 1];
            setUndoStack((v) => v.slice(0, -1));
            redraw();
          }}
        >
          <Redo2 size={18} />
        </button>
        <button
          className="tool text-rose-600"
          onClick={() => setIsClearConfirmOpen(true)}
          aria-label="Clear canvas"
          title="Clear canvas"
        >
          <Trash2 size={18} />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        className="canvas-surface block min-h-[280px] w-full flex-1 touch-none"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={(e) => {
          if (e.buttons === 0) end();
        }}
      />
      {isClearConfirmOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setIsClearConfirmOpen(false)}
        >
          <section
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-canvas-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="clear-canvas-title">Clear the shared canvas?</h2>
                <p>This clears the canvas for both you and your partner.</p>
              </div>
              <button
                className="icon-btn"
                aria-label="Close"
                onClick={() => setIsClearConfirmOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="tool" onClick={() => setIsClearConfirmOpen(false)}>
                Cancel
              </button>
              <button className="primary bg-rose-600 hover:bg-rose-700" onClick={clear}>
                Clear canvas
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
