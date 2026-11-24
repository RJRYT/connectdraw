import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Brush, Eraser, Highlighter, Pencil, PenLine, Redo2, Trash2, Undo2, X, ZoomIn, ZoomOut, Grid3X3, Maximize2, Palette } from 'lucide-react';
import type { DrawingOperation, Point, ToolKind } from '@connectdraw/shared-types';
import { getAdaptiveGridScale } from './grid';
import { getScreenStrokeWidth, getStoredStrokeWidth } from './stroke-scale';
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

type HSV = { h: number; s: number; v: number };

function hexToHsv(hex: string): HSV {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

function hsvToHex({ h, s, v }: HSV): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rgb: [number, number, number];
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return `#${rgb.map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

function CustomColorPicker({ color, onChange }: { color: string; onChange: (color: string) => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverPosition, setPopoverPosition] = useState({ top: 8, left: 8 });
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(color));
  const hsvRef = useRef<HSV>(hsv);
  const onChangeRef = useRef(onChange);
  const dragging = useRef<'sv' | 'hue' | null>(null);
  const dragPointer = useRef<number | null>(null);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  onChangeRef.current = onChange;

  useEffect(() => {
    const next = hexToHsv(color);
    // Avoid resetting the live HSV cursor after our own rounded HEX update.
    if (hsvToHex(hsvRef.current).toLowerCase() !== color.toLowerCase()) {
      hsvRef.current = next;
      setHsv(next);
    }
  }, [color]);

  const commitHsv = (next: HSV) => {
    hsvRef.current = next;
    setHsv(next);
    onChangeRef.current(hsvToHex(next));
  };

  const applySV = (clientX: number, clientY: number) => {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    commitHsv({
      ...hsvRef.current,
      s: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      v: 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    });
  };

  const applyHue = (clientX: number) => {
    const rect = hueRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    commitHsv({
      ...hsvRef.current,
      h: Math.max(0, Math.min(359.999, ((clientX - rect.left) / rect.width) * 360)),
    });
  };

  const beginDrag = (kind: 'sv' | 'hue', event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragging.current = kind;
    dragPointer.current = event.pointerId;
    if (kind === 'sv') applySV(event.clientX, event.clientY);
    else applyHue(event.clientX);
  };

  // Track on window instead of relying on pointer capture. This is more reliable
  // when a finger/mouse leaves the small picker surface during a drag.
  useEffect(() => {
    if (!open) return;
    const handleMove = (event: PointerEvent) => {
      if (dragPointer.current !== event.pointerId || !dragging.current) return;
      event.preventDefault();
      if (dragging.current === 'sv') applySV(event.clientX, event.clientY);
      else applyHue(event.clientX);
    };
    const handleEnd = (event: PointerEvent) => {
      if (dragPointer.current !== event.pointerId) return;
      dragPointer.current = null;
      dragging.current = null;
    };
    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
      dragPointer.current = null;
      dragging.current = null;
    };
  }, [open]);

  // Render in document.body so canvas overflow/stacking contexts cannot cover it.
  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const trigger = triggerRef.current?.getBoundingClientRect();
      const popover = popoverRef.current?.getBoundingClientRect();
      if (!trigger || !popover) return;
      const margin = 8;
      const left = Math.max(margin, Math.min(trigger.left, window.innerWidth - popover.width - margin));
      const above = trigger.top - popover.height - 10;
      const top = above >= margin
        ? above
        : Math.max(margin, Math.min(trigger.bottom + 10, window.innerHeight - popover.height - margin));
      setPopoverPosition({ top, left });
    };
    const frame = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  return (
    <div className="custom-color-picker" ref={triggerRef}>
      <button
        type="button"
        className="color-picker-trigger"
        aria-label="Choose drawing color"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="color-picker-current" style={{ backgroundColor: color }} />
        <Palette size={16} />
        <span>Color</span>
      </button>
      {open && createPortal(
        <div
          ref={popoverRef}
          className="color-picker-popover"
          role="dialog"
          aria-label="Custom color picker"
          style={{ position: 'fixed', top: popoverPosition.top, left: popoverPosition.left, zIndex: 10000, height: 260, width: 220 }}
        >
          <div
            ref={svRef}
            className="color-picker-saturation"
            style={{ backgroundColor: `hsl(${hsv.h} 100% 50%)` }}
            onPointerDown={(event) => beginDrag('sv', event)}
          >
            <span className="color-picker-saturation-indicator" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
          </div>
          <div
            ref={hueRef}
            className="color-picker-hue"
            onPointerDown={(event) => beginDrag('hue', event)}
          >
            <span className="color-picker-hue-indicator" style={{ left: `${(hsv.h / 360) * 100}%` }} />
          </div>
          <div className="color-picker-footer">
            <span className="color-picker-preview" style={{ backgroundColor: color }} />
            <span className="color-picker-caption">Custom color</span>
            <button type="button" className="color-picker-done" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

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
  const undoHistory = useRef<Stroke[][]>([]);
  const redoHistory = useRef<Stroke[][]>([]);
  const lastPreviewAt = useRef(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(false);
  const pointers = useRef<Map<number, {x:number;y:number}>>(new Map());
  const gesture = useRef<{distance:number; zoom:number; pan:{x:number;y:number}; midpoint:{x:number;y:number}} | null>(null);
  const pointerMode = useRef<'draw' | 'pan' | 'pinch' | null>(null);
  const activePointerId = useRef<number | null>(null);
  const lastPanPoint = useRef<{x:number;y:number} | null>(null);
  const [tool, setTool] = useState<CanvasTool>('pen');
  const [color, setColor] = useState('#202333');
  const [width, setWidth] = useState(4);
  const [undoStack, setUndoStack] = useState<Stroke[][]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[][]>([]);
  const [hasCanvasContent, setHasCanvasContent] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [clearOverlay, setClearOverlay] = useState<string | null>(null);
  useEffect(() => {
    strokes.current = [];
    seenOperations.current = new Set();
    previews.current.clear();
    undoHistory.current = [];
    redoHistory.current = [];
    active.current = null;
    activePointerId.current = null;
    pointers.current.clear();
    pointerMode.current = null;
    setUndoStack([]);
    setRedoStack([]);
    setHasCanvasContent(false);
    setClearOverlay(null);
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
    // All drawing is clipped to the visible canvas viewport, even when the
    // world is panned or zoomed beyond its edges.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, rect.width, rect.height);
    ctx.clip();
    if (showGrid) {
      // Grid coordinates are viewport/world units. Keep major labels readable
      // at every zoom level using a 1-2-5 progression (1, 2, 5, 10, 20...).
      const { majorStep, minorStep, lineSpacing: spacing, majorSpacing } = getAdaptiveGridScale(zoom);
      const firstX = Math.floor((-pan.x) / spacing) - 1;
      const lastX = Math.ceil((rect.width - pan.x) / spacing) + 1;
      const firstY = Math.floor((-pan.y) / spacing) - 1;
      const lastY = Math.ceil((rect.height - pan.y) / spacing) + 1;

      ctx.save();
      ctx.lineWidth = 1;
      for (let i = firstX; i <= lastX; i++) {
        const x = pan.x + i * spacing;
        const isMajor = Math.abs((i * minorStep) / majorStep - Math.round((i * minorStep) / majorStep)) < 1e-6;
        ctx.strokeStyle = isMajor ? '#d5d9e5' : '#edf0f5';
        ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, rect.height); ctx.stroke();
      }
      for (let i = firstY; i <= lastY; i++) {
        const y = pan.y + i * spacing;
        const isMajor = Math.abs((i * minorStep) / majorStep - Math.round((i * minorStep) / majorStep)) < 1e-6;
        ctx.strokeStyle = isMajor ? '#d5d9e5' : '#edf0f5';
        ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(rect.width, Math.round(y) + 0.5); ctx.stroke();
      }

      // Label only major grid lines; values are actual canvas units, not
      // sequential line numbers. This avoids dense 1, 2, 3 labels when zoomed out.
      ctx.fillStyle = '#778096';
      ctx.font = '10px system-ui';
      ctx.textBaseline = 'top';
      const firstMajorX = Math.ceil((-pan.x) / majorSpacing);
      const lastMajorX = Math.floor((rect.width - pan.x) / majorSpacing);
      for (let i = firstMajorX; i <= lastMajorX; i++) {
        const x = pan.x + i * majorSpacing;
        const value = i * majorStep;
        const label = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
        ctx.fillText(label, x + 3, 3);
      }
      const firstMajorY = Math.ceil((-pan.y) / majorSpacing);
      const lastMajorY = Math.floor((rect.height - pan.y) / majorSpacing);
      for (let i = firstMajorY; i <= lastMajorY; i++) {
        const y = pan.y + i * majorSpacing;
        const value = i * majorStep;
        const label = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
        ctx.fillText(label, 3, y + 3);
      }
      ctx.restore();
    }
    ctx.save(); ctx.translate(pan.x, pan.y);
    const renderStroke = (s: Stroke) => {
      if (!s.points.length) return;
      ctx.save();
      ctx.globalAlpha = s.opacity;
      ctx.strokeStyle = s.tool === 'eraser' ? '#fff' : s.color;
      // Brush width is stored in world/canvas units. Convert it to screen pixels
      // at render time so strokes drawn at high zoom become thinner when zoomed out.
      ctx.lineWidth = getScreenStrokeWidth(s.width, zoom);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawPath = () => {
        ctx.beginPath();
        s.points.forEach((p, i) => {
          const x = p.x * rect.width * zoom,
            y = p.y * rect.height * zoom;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        if (s.points.length === 1) {
          const p = s.points[0];
          ctx.lineTo(p.x * rect.width * zoom + 0.1 * zoom, p.y * rect.height * zoom + 0.1 * zoom);
        }
        ctx.stroke();
      };
      if (s.tool === 'pencil') {
        ctx.globalAlpha *= 0.72;
        ctx.lineWidth *= 0.65;
        ctx.setLineDash([Math.max(0.5, getScreenStrokeWidth(s.width, zoom) * 0.2), Math.max(1, getScreenStrokeWidth(s.width, zoom) * 0.25)]);
        drawPath();
      } else if (s.tool === 'brush') {
        ctx.globalAlpha *= 0.2;
        ctx.lineWidth *= 1.8;
        drawPath();
        ctx.globalAlpha = s.opacity;
        ctx.lineWidth = getScreenStrokeWidth(s.width, zoom) * 1.25;
        drawPath();
      } else {
        drawPath();
      }
      ctx.restore();
    };
    for (const s of strokes.current) renderStroke(s);
    for (const s of previews.current.values()) renderStroke(s);
    ctx.restore();
    ctx.restore();
  }, [zoom, pan, showGrid]);
  const snapshot = () =>
    strokes.current.map((stroke) => ({ ...stroke, points: [...stroke.points] }));
  const updateHistory = () => {
    setUndoStack([...undoHistory.current]);
    setRedoStack([...redoHistory.current]);
  };
  const animateClear = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) setClearOverlay(canvas.toDataURL());
    strokes.current = [];
    previews.current.clear();
    undoHistory.current = [];
    redoHistory.current = [];
    active.current = null;
    activePointerId.current = null;
    updateHistory();
    setHasCanvasContent(false);
    redraw();
  }, [redraw]);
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
      if (op.roomId !== roomId || seenOperations.current.has(op.id)) continue;
      seenOperations.current.add(op.id);
      if (op.type === 'clear') {
        animateClear();
      } else if (op.type === 'stroke' && op.points && op.style) {
        undoHistory.current.push(snapshot());
        redoHistory.current = [];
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
        setHasCanvasContent(true);
        updateHistory();
      } else if (op.type === 'undo' && undoHistory.current.length) {
        redoHistory.current.push(snapshot());
        strokes.current = undoHistory.current.pop()!;
        setHasCanvasContent(strokes.current.length > 0);
        updateHistory();
        redraw();
      } else if (op.type === 'redo' && redoHistory.current.length) {
        undoHistory.current.push(snapshot());
        strokes.current = redoHistory.current.pop()!;
        setHasCanvasContent(strokes.current.length > 0);
        updateHistory();
        redraw();
      }
      if (op.type === 'stroke') redraw();
    }
  }, [remoteOps, roomId, animateClear, redraw]);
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
    setHasCanvasContent(strokes.current.length > 0 || previews.current.size > 0);
    redraw();
  }, [remotePreviews, roomId, userId, redraw]);
  const point = (e: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = e.clientX - r.left;
    const vy = e.clientY - r.top;
    // Do not clamp out-of-bounds input to an edge: ignore it instead. This
    // prevents strokes from being created outside the finite drawing viewport.
    if (vx < 0 || vy < 0 || vx > r.width || vy > r.height) return null;
    return {
      x: (vx - pan.x) / zoom / r.width,
      y: (vy - pan.y) / zoom / r.height,
      pressure: e.pressure > 0 ? e.pressure : 0.5,
    };
  };
  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    // Right mouse button is reserved for panning; left button draws.
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    const canvas = e.currentTarget;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* capture may be unavailable */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size >= 2) {
      // A second touch always transitions from drawing to canvas navigation.
      if (active.current) {
        const unfinished = active.current;
        strokes.current = strokes.current.filter((stroke) => stroke.id !== unfinished.id);
        undoHistory.current.pop();
        active.current = null;
        activePointerId.current = null;
        updateHistory();
        setHasCanvasContent(strokes.current.length > 0 || previews.current.size > 0);
      }
      pointerMode.current = 'pinch';
      const pts = [...pointers.current.values()];
      const dx = pts[0].x - pts[1].x;
      const dy = pts[0].y - pts[1].y;
      gesture.current = {
        distance: Math.max(1, Math.hypot(dx, dy)),
        zoom,
        pan: { ...pan },
        midpoint: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      };
      redraw();
      return;
    }

    if (e.pointerType === 'mouse' && e.button === 2) {
      pointerMode.current = 'pan';
      lastPanPoint.current = { x: e.clientX, y: e.clientY };
      return;
    }

    pointerMode.current = 'draw';
    activePointerId.current = e.pointerId;
    const initialPoint = point(e);
    if (!initialPoint) { pointerMode.current = null; activePointerId.current = null; return; }
    undoHistory.current.push(snapshot());
    redoHistory.current = [];
    updateHistory();
    active.current = {
      id: crypto.randomUUID(),
      points: [initialPoint],
      color,
      // The toolbar size is screen pixels at stroke creation. Store it in
      // world units so this stroke subsequently scales with the canvas.
      width: getStoredStrokeWidth(width, zoom),
      tool,
      opacity: tool === 'highlighter' ? 0.28 : 1,
      userId,
    };
    strokes.current.push(active.current);
    setHasCanvasContent(true);
    redraw();
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    if (pointers.current.has(e.pointerId)) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointerMode.current === 'pinch' && pointers.current.size >= 2 && gesture.current) {
      const pts = [...pointers.current.values()];
      const dx = pts[0].x - pts[1].x;
      const dy = pts[0].y - pts[1].y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const midpoint = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const nextZoom = Math.max(0.25, Math.min(8, gesture.current.zoom * (distance / gesture.current.distance)));
      setZoom(nextZoom);
      setPan({
        x: gesture.current.pan.x + midpoint.x - gesture.current.midpoint.x,
        y: gesture.current.pan.y + midpoint.y - gesture.current.midpoint.y,
      });
      return;
    }
    if (pointerMode.current === 'pan' && lastPanPoint.current) {
      const dx = e.clientX - lastPanPoint.current.x;
      const dy = e.clientY - lastPanPoint.current.y;
      lastPanPoint.current = { x: e.clientX, y: e.clientY };
      setPan((current) => ({ x: current.x + dx, y: current.y + dy }));
      return;
    }
    if (pointerMode.current !== 'draw' || !active.current || activePointerId.current !== e.pointerId) return;
    if (e.pointerType === 'mouse' && (e.buttons & 1) !== 1) return;
    const nextPoint = point(e);
    if (!nextPoint) return;
    active.current.points.push(nextPoint);
    const now = performance.now();
    if (now - lastPreviewAt.current >= 45) {
      lastPreviewAt.current = now;
      const stroke = active.current;
      onPreview({ strokeId: stroke.id, points: stroke.points, color: stroke.color, width: stroke.width, tool: stroke.tool, opacity: stroke.opacity });
    }
    redraw();
  };

  const end = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e?.pointerType === 'touch') return;
    if (e) {
      pointers.current.delete(e.pointerId);
      try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    if (pointerMode.current === 'pinch') {
      gesture.current = null;
      if (pointers.current.size === 1) {
        // Do not unexpectedly start drawing when one finger remains after a pinch.
        pointerMode.current = 'pan';
        const remaining = [...pointers.current.values()][0];
        lastPanPoint.current = remaining ?? null;
      } else if (!pointers.current.size) {
        pointerMode.current = null;
        lastPanPoint.current = null;
      }
      return;
    }
    if (pointerMode.current === 'pan') {
      if (!pointers.current.size) {
        pointerMode.current = null;
        lastPanPoint.current = null;
      }
      return;
    }
    if (!active.current || (e && activePointerId.current !== e.pointerId)) return;
    const stroke = active.current;
    if (e && e.type === 'pointerup') {
      const finalPoint = point(e);
      const last = stroke.points[stroke.points.length - 1];
      if (finalPoint && (!last || finalPoint.x !== last.x || finalPoint.y !== last.y)) stroke.points.push(finalPoint);
    }
    active.current = null;
    activePointerId.current = null;
    pointerMode.current = null;
    onPreview({ strokeId: stroke.id, points: stroke.points, color: stroke.color, width: stroke.width, tool: stroke.tool, opacity: stroke.opacity });
    const operation = {
      id: crypto.randomUUID(), roomId, userId, type: 'stroke' as const,
      strokeId: stroke.id, points: stroke.points,
      style: { color: stroke.color, width: stroke.width, tool: stroke.tool, opacity: stroke.opacity },
    };
    seenOperations.current.add(operation.id);
    onOperation(operation);
  };

  const pointAt = (clientX: number, clientY: number, pressure = 0.5): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    const vx = clientX - r.left;
    const vy = clientY - r.top;
    if (vx < 0 || vy < 0 || vx > r.width || vy > r.height) return null;
    return { x: (vx - pan.x) / zoom / r.width, y: (vy - pan.y) / zoom / r.height, pressure: pressure > 0 ? pressure : 0.5 };
  };
  const touchKey = (identifier: number) => identifier + 1000000;
  const touchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    for (const touch of Array.from(e.changedTouches)) {
      pointers.current.set(touchKey(touch.identifier), { x: touch.clientX, y: touch.clientY });
    }
    if (e.touches.length >= 2) {
      if (active.current) {
        const unfinished = active.current;
        strokes.current = strokes.current.filter((stroke) => stroke.id !== unfinished.id);
        undoHistory.current.pop();
        active.current = null;
        activePointerId.current = null;
        updateHistory();
        setHasCanvasContent(strokes.current.length > 0 || previews.current.size > 0);
      }
      const a = e.touches[0];
      const b = e.touches[1];
      const midpoint = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      gesture.current = { distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), zoom, pan: { ...pan }, midpoint };
      pointerMode.current = 'pinch';
      redraw();
      return;
    }
    if (pointerMode.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const id = touchKey(touch.identifier);
    const initialPoint = pointAt(touch.clientX, touch.clientY, 0.5);
    if (!initialPoint) return;
    pointerMode.current = 'draw';
    activePointerId.current = id;
    undoHistory.current.push(snapshot());
    redoHistory.current = [];
    updateHistory();
    active.current = { id: crypto.randomUUID(), points: [initialPoint], color, width: getStoredStrokeWidth(width, zoom), tool, opacity: tool === 'highlighter' ? 0.28 : 1, userId };
    strokes.current.push(active.current);
    setHasCanvasContent(true);
    redraw();
  };
  const touchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    for (const touch of Array.from(e.touches)) {
      pointers.current.set(touchKey(touch.identifier), { x: touch.clientX, y: touch.clientY });
    }
    if (pointerMode.current === 'pinch' && e.touches.length >= 2 && gesture.current) {
      const a = e.touches[0];
      const b = e.touches[1];
      const distance = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
      const midpoint = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      const nextZoom = Math.max(0.25, Math.min(8, gesture.current.zoom * distance / gesture.current.distance));
      setZoom(nextZoom);
      setPan({ x: gesture.current.pan.x + midpoint.x - gesture.current.midpoint.x, y: gesture.current.pan.y + midpoint.y - gesture.current.midpoint.y });
      return;
    }
    if (pointerMode.current === 'pan' && e.touches.length === 1 && lastPanPoint.current) {
      const touch = e.touches[0];
      const dx = touch.clientX - lastPanPoint.current.x;
      const dy = touch.clientY - lastPanPoint.current.y;
      setPan((current) => ({ x: current.x + dx, y: current.y + dy }));
      lastPanPoint.current = { x: touch.clientX, y: touch.clientY };
      return;
    }
    if (pointerMode.current !== 'draw' || !active.current || activePointerId.current === null) return;
    const touch = Array.from(e.changedTouches).find((item) => touchKey(item.identifier) === activePointerId.current);
    if (!touch) return;
    const nextPoint = pointAt(touch.clientX, touch.clientY, 0.5);
    if (!nextPoint) return;
    active.current.points.push(nextPoint);
    const now = performance.now();
    if (now - lastPreviewAt.current >= 45) {
      lastPreviewAt.current = now;
      const stroke = active.current;
      onPreview({ strokeId: stroke.id, points: stroke.points, color: stroke.color, width: stroke.width, tool: stroke.tool, opacity: stroke.opacity });
    }
    redraw();
  };
  const touchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    for (const touch of Array.from(e.changedTouches)) pointers.current.delete(touchKey(touch.identifier));
    if (pointerMode.current === 'pinch') {
      gesture.current = null;
      if (e.touches.length === 1) {
        pointerMode.current = 'pan';
        lastPanPoint.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      } else if (e.touches.length === 0) {
        pointerMode.current = null;
        lastPanPoint.current = null;
      }
      return;
    }
    if (pointerMode.current === 'pan') {
      if (e.touches.length === 0) { pointerMode.current = null; lastPanPoint.current = null; }
      return;
    }
    const endedActiveTouch = Array.from(e.changedTouches).some((touch) => touchKey(touch.identifier) === activePointerId.current);
    if (!endedActiveTouch || !active.current) return;
    const stroke = active.current;
    active.current = null;
    activePointerId.current = null;
    pointerMode.current = null;
    onPreview({ strokeId: stroke.id, points: stroke.points, color: stroke.color, width: stroke.width, tool: stroke.tool, opacity: stroke.opacity });
    const operation = { id: crypto.randomUUID(), roomId, userId, type: 'stroke' as const, strokeId: stroke.id, points: stroke.points, style: { color: stroke.color, width: stroke.width, tool: stroke.tool, opacity: stroke.opacity } };
    seenOperations.current.add(operation.id);
    onOperation(operation);
  };

  // Zoom changes the viewport transform only. Stroke points and operation data
  // remain in their original normalized canvas coordinate space.
  const zoomAt = (nextZoom: number, anchorX: number, anchorY: number) => {
    const boundedZoom = Math.max(0.25, Math.min(8, nextZoom));
    setPan((currentPan) => ({
      x: anchorX - ((anchorX - currentPan.x) / zoom) * boundedZoom,
      y: anchorY - ((anchorY - currentPan.y) / zoom) * boundedZoom,
    }));
    setZoom(boundedZoom);
  };
  const zoomFromCenter = (factor: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(zoom * factor, rect.width / 2, rect.height / 2);
  };
  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const factor = Math.exp(-e.deltaY * 0.0015);
    zoomAt(zoom * factor, cursor.x, cursor.y);
  };
  const undo = () => {
    if (!undoHistory.current.length) return;
    redoHistory.current.push(snapshot());
    strokes.current = undoHistory.current.pop()!;
    setHasCanvasContent(strokes.current.length > 0);
    updateHistory();
    redraw();
    const operation = { id: crypto.randomUUID(), roomId, userId, type: 'undo' as const };
    seenOperations.current.add(operation.id);
    onOperation(operation);
  };
  const redo = () => {
    if (!redoHistory.current.length) return;
    undoHistory.current.push(snapshot());
    strokes.current = redoHistory.current.pop()!;
    setHasCanvasContent(strokes.current.length > 0);
    updateHistory();
    redraw();
    const operation = { id: crypto.randomUUID(), roomId, userId, type: 'redo' as const };
    seenOperations.current.add(operation.id);
    onOperation(operation);
  };
  const clear = () => {
    if (!hasCanvasContent) return;
    animateClear();
    const operation = { id: crypto.randomUUID(), roomId, userId, type: 'clear' as const };
    seenOperations.current.add(operation.id);
    onOperation(operation);
    setIsClearConfirmOpen(false);
  };
  return (
    <div className="canvas-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="canvas-toolbar flex items-center gap-2 border-t border-slate-100 bg-white p-3">
        <div className="canvas-toolbar-group flex shrink-0 items-center gap-1"><button className={`tool ${showGrid ? 'tool-active' : ''}`} onClick={()=>setShowGrid(v=>!v)} aria-label="Toggle grid" title="Toggle grid"><Grid3X3 size={18}/></button><button className="tool" onClick={()=>{setZoom(1);setPan({x:0,y:0});}} aria-label="Reset view" title="Reset view"><Maximize2 size={18}/></button><button className="tool" onClick={()=>zoomFromCenter(1.2)} aria-label="Zoom in" title="Zoom in (mouse wheel also zooms)"><ZoomIn size={18}/></button><button className="tool" onClick={()=>zoomFromCenter(1/1.2)} aria-label="Zoom out" title="Zoom out"><ZoomOut size={18}/></button><span className="text-xs tabular-nums text-slate-500">{Math.round(zoom*100)}%</span></div>
        <div className="canvas-tools flex shrink-0 items-center gap-1">
          {(['pen', 'pencil', 'brush', 'highlighter', 'eraser'] as CanvasTool[]).map((t) => (
            <button
              key={t}
              onClick={() => setTool(t)}
              className={`tool ${tool === t ? 'tool-active' : ''}`}
              title={`${t[0].toUpperCase()}${t.slice(1)} tool`}
              aria-label={`${t[0].toUpperCase()}${t.slice(1)} tool`}
              aria-pressed={tool === t}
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
        <CustomColorPicker color={color} onChange={setColor} />
        <label className="canvas-toolbar-control flex shrink-0 items-center gap-2 text-xs text-slate-500">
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
        <button
          className="tool shrink-0"
          onClick={undo}
          disabled={!undoStack.length}
          aria-label="Undo"
          title="Undo"
        >
          <Undo2 size={18} />
        </button>
        <button
          className="tool shrink-0"
          aria-label="Redo"
          title="Redo"
          onClick={redo}
          disabled={!redoStack.length}
        >
          <Redo2 size={18} />
        </button>
        <button
          className="tool shrink-0 text-rose-600"
          onClick={() => setIsClearConfirmOpen(true)}
          aria-label="Clear canvas"
          title="Clear canvas"
          disabled={!hasCanvasContent}
        >
          <Trash2 size={18} />
        </button>
      </div>
      <div className="relative min-h-[280px] flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="canvas-surface absolute inset-0 block h-full min-h-0 w-full touch-none"
          onPointerDown={start}
          onPointerMove={move}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
          onPointerUp={end}
          onPointerCancel={end}
          onTouchStart={touchStart}
          onTouchMove={touchMove}
          onTouchEnd={touchEnd}
          onTouchCancel={touchEnd}
        />
        {clearOverlay && (
          <img
            src={clearOverlay}
            className="canvas-clear-overlay"
            alt=""
            aria-hidden="true"
            onAnimationEnd={() => setClearOverlay(null)}
          />
        )}
      </div>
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
                <p>
                  This permanently clears the canvas and its drawing history for both of you. It
                  cannot be undone.
                </p>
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
