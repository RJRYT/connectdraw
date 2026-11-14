import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  MessageCircle,
  Users,
  LogOut,
  Send,
  Wifi,
  WifiOff,
  Paintbrush,
  Link2,
  X,
  Check,
  HeartHandshake,
} from 'lucide-react';
import { api } from './services/api';
import { useSession } from './stores/session';
import { Canvas } from './canvas/Canvas';
import type { DrawingOperation } from '@connectdraw/shared-types';
import { InstallPwaButton } from './components/InstallPwaButton';

type RestoredSession = {
  token: string;
  user: { id: string; username: string; displayName: string };
};
let sessionRestorePromise: Promise<RestoredSession> | null = null;

export default function App() {
  const { token, user, setSession, clear } = useSession();
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [rooms, setRooms] = useState<any[]>([]);
  const [partnerId, setPartnerId] = useState('');
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [copied, setCopied] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  const [ops, setOps] = useState<DrawingOperation[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'canvas' | 'chat' | 'connections'>('canvas');
  useEffect(() => {
    if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
    else delete api.defaults.headers.common.Authorization;
  }, [token]);
  useEffect(() => {
    if (token) {
      setIsRestoringSession(false);
      return;
    }
    if (!sessionRestorePromise) {
      sessionRestorePromise = api.post('/auth/refresh').then(async (response) => {
        const accessToken = response.data.accessToken as string;
        const me = await api.get('/auth/me', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        return {
          token: accessToken,
          user: { id: me.data.id, username: me.data.username, displayName: me.data.displayName },
        } as RestoredSession;
      });
    }
    const currentRestore = sessionRestorePromise;
    let active = true;
    currentRestore
      .then((restored) => {
        if (active) setSession(restored.token, restored.user);
      })
      .catch(() => {})
      .finally(() => {
        if (sessionRestorePromise === currentRestore) sessionRestorePromise = null;
        if (active) setIsRestoringSession(false);
      });
    return () => {
      active = false;
    };
  }, [token, setSession]);
  useEffect(() => {
    if (!token) return;
    api
      .get('/rooms')
      .then((r) => setRooms(r.data))
      .catch(() => {});
  }, [token]);
  useEffect(() => {
    if (!token || !roomId) return;
    const s = io(window.location.origin, { auth: { token }, transports: ['websocket', 'polling'] });
    setSocket(s);
    s.on('connect', () => {
      setConnected(true);
      s.emit('room:join', { roomId });
      api.get(`/rooms/${roomId}/drawing`).then((r) => setOps(r.data.operations || []));
      api.get(`/rooms/${roomId}/messages`).then((r) => setMessages(r.data || []));
    });
    s.on('disconnect', () => setConnected(false));
    s.on('drawing:operation', (op: DrawingOperation) => setOps((v) => [...v, op]));
    s.on('chat:new-message', (m) => setMessages((v) => [...v, m]));
    s.on('room:error', (e) => setError(e.message));
    return () => {
      s.emit('room:leave', { roomId });
      s.disconnect();
      setSocket(null);
    };
  }, [token, roomId]);
  useEffect(() => {
    setOps([]);
    setMessages([]);
  }, [roomId]);
  const authenticate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login' ? { email, password } : { email, password, username, displayName };
      const r = await api.post(path, body);
      setSession(r.data.accessToken, r.data.user);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Unable to authenticate');
    }
  };
  const createRoom = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const id = partnerId.trim();
    if (!id) {
      setError("Enter the other person's user ID to create a room.");
      return;
    }
    try {
      const r = await api.post('/rooms', { participantIds: [id] });
      setRooms((v) => [r.data, ...v]);
      setRoomId(r.data._id);
      setTab('canvas');
      setPartnerId('');
      setIsCreatingRoom(false);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Could not create room');
    }
  };
  const sendMessage = () => {
    if (!message.trim() || !socket) return;
    const body = message.trim();
    setMessage('');
    socket.emit('chat:message', { roomId, body }, (r: any) => {
      if (!r?.ok) setError(r?.error || 'Message failed');
    });
  };
  const sendOp = (op: any) =>
    socket?.emit('drawing:operation', op, (r: any) => {
      if (!r?.ok) setError(r?.error || 'Drawing sync failed');
    });
  const copyUserId = async () => {
    try {
      await navigator.clipboard.writeText(user?.id || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy your user ID. Select it manually instead.');
    }
  };
  const selectRoom = (id: string) => {
    setRoomId(id);
    setTab('canvas');
    setError('');
  };
  if (!token && isRestoringSession)
    return (
      <main className="auth-shell">
        <section className="auth-card text-center">
          <div className="font-bold text-xl">ConnectDraw</div>
          <p className="mt-3 text-sm text-slate-500">Restoring your session…</p>
        </section>
      </main>
    );
  if (!token)
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="mb-7 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-white">
              <Paintbrush />
            </div>
            <div>
              <h1 className="text-2xl font-bold">ConnectDraw</h1>
              <p className="text-sm text-slate-500">A little closer, one stroke at a time.</p>
            </div>
          </div>
          <h2 className="mb-1 text-xl font-semibold">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mb-6 text-sm text-slate-500">Draw and chat together in real time.</p>
          <form onSubmit={authenticate} className="space-y-3">
            {mode === 'register' && (
              <>
                <input
                  required
                  minLength={3}
                  className="field"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                <input
                  required
                  className="field"
                  placeholder="Display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </>
            )}
            <input
              required
              type="email"
              className="field"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              required
              minLength={8}
              type="password"
              className="field"
              placeholder="Password (8+ characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button className="primary w-full">
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>
          <div className="mt-5 flex flex-col items-center gap-3">
            <p className="text-center text-sm text-slate-500">
              {mode === 'login' ? 'New to ConnectDraw?' : 'Already have an account?'}{' '}
              <button
                className="font-semibold text-brand"
                onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              >
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
            <InstallPwaButton />
          </div>
        </section>
      </main>
    );
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white">
            <Paintbrush size={20} />
          </div>
          <div>
            <div className="font-bold">ConnectDraw</div>
            <div className="text-xs text-slate-500">Shared space</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <InstallPwaButton compact />
          <span
            className={`flex items-center gap-1.5 text-xs ${connected ? 'text-emerald-600' : 'text-amber-600'}`}
          >
            {connected ? <Wifi size={15} /> : <WifiOff size={15} />}{' '}
            {connected ? 'Connected' : 'Offline'}
          </span>
          <span className="hidden text-sm font-medium sm:block">{user?.displayName}</span>
          <button
            title="Sign out"
            className="icon-btn"
            onClick={async () => {
              try {
                await api.post('/auth/logout');
              } catch {
              } finally {
                clear();
                setRoomId('');
              }
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <div className="main-layout">
        <aside className="sidebar">
          <button
            className={`nav-item ${tab === 'canvas' ? 'nav-active' : ''}`}
            onClick={() => setTab('canvas')}
          >
            <Paintbrush size={18} /> Drawing rooms
          </button>
          <button className="nav-item" onClick={() => setTab('connections')}>
            <Users size={18} /> Connections
          </button>
          <button className="nav-item" onClick={() => setTab('chat')}>
            <MessageCircle size={18} /> Messages
          </button>
          <div className="mt-6 flex items-center justify-between px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Your rooms{' '}
            <button
              onClick={() => setIsCreatingRoom(true)}
              title="Create room"
              aria-label="Create room"
            >
              <Link2 size={15} />
            </button>
          </div>
          <div className="mt-2 space-y-1">
            {rooms.map((r) => (
              <button
                key={r._id}
                onClick={() => selectRoom(r._id)}
                className={`room-item ${roomId === r._id ? 'room-active' : ''}`}
              >
                {r.title || 'Shared canvas'}
                <span className="block text-[11px] text-slate-400">
                  {new Date(r.updatedAt).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-auto rounded-xl bg-slate-100 p-3 text-xs leading-relaxed text-slate-500">
            <HeartHandshake size={18} className="mb-2 text-brand" />
            Invite someone you trust and create a private space to draw together.
          </div>
        </aside>
        <main className="workspace">
          {tab === 'connections' ? (
            <section className="empty-state">
              <Users size={36} />
              <h2>Connections</h2>
              <p>Connect with someone by sharing your account ID.</p>
              <p className="select-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs">
                Your user ID: {user?.id}
              </p>
              <button className="primary" onClick={copyUserId}>
                {copied ? (
                  <>
                    <Check size={16} /> Copied
                  </>
                ) : (
                  'Copy user ID'
                )}
              </button>
              <button className="text-sm text-brand" onClick={() => setTab('canvas')}>
                Back to rooms
              </button>
            </section>
          ) : !roomId ? (
            <section className="empty-state">
              <div className="grid h-16 w-16 place-items-center rounded-3xl bg-violet-100 text-brand">
                <Paintbrush size={30} />
              </div>
              <h2>Your shared canvas is waiting</h2>
              <p>Create a private room with a connection to start drawing and chatting.</p>
              <button className="primary" onClick={() => setIsCreatingRoom(true)}>
                Create a drawing room
              </button>
              <span className="text-xs text-slate-400">
                You need the other user's account ID to create a room.
              </span>
            </section>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold">Shared canvas</h1>
                  <p className="text-xs text-slate-500">
                    Room {roomId.slice(-8)} · Both people can draw
                  </p>
                </div>
                <div className="flex rounded-xl bg-slate-100 p-1">
                  <button
                    onClick={() => setTab('canvas')}
                    className={`tab-btn ${tab === 'canvas' ? 'tab-selected' : ''}`}
                  >
                    Canvas
                  </button>
                  <button
                    onClick={() => setTab('chat')}
                    className={`tab-btn ${tab === 'chat' ? 'tab-selected' : ''}`}
                  >
                    Chat
                  </button>
                </div>
              </div>
              {error && (
                <div className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                  {error}
                  <button className="ml-3 underline" onClick={() => setError('')}>
                    Dismiss
                  </button>
                </div>
              )}
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {tab === 'canvas' ? (
                  <Canvas
                    key={roomId}
                    roomId={roomId}
                    userId={user?.id || ''}
                    token={token}
                    onOperation={sendOp}
                    remoteOps={ops}
                  />
                ) : (
                  <section className="flex min-h-[60vh] flex-1 flex-col rounded-2xl border border-slate-200 bg-white">
                    <div className="flex-1 space-y-3 overflow-y-auto p-4">
                      {messages.map((m, i) => (
                        <div
                          key={m._id || m.id || i}
                          className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${m.senderId === user?.id ? 'ml-auto bg-brand text-white' : 'bg-slate-100 text-slate-800'}`}
                        >
                          <p>{m.body}</p>
                          <span
                            className={`mt-1 block text-[10px] ${m.senderId === user?.id ? 'text-violet-100' : 'text-slate-400'}`}
                          >
                            {new Date(m.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <form
                      className="flex gap-2 border-t border-slate-100 p-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendMessage();
                      }}
                    >
                      <input
                        className="field"
                        placeholder="Write a message…"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                      />
                      <button className="primary !px-4" aria-label="Send message">
                        <Send size={18} />
                      </button>
                    </form>
                  </section>
                )}
              </div>
            </>
          )}
        </main>
      </div>
      <footer className="mobile-nav">
        <button
          className={tab === 'canvas' ? 'mobile-nav-active' : ''}
          onClick={() => setTab('canvas')}
        >
          <Paintbrush size={18} />
          Draw
        </button>
        <button
          className={tab === 'chat' ? 'mobile-nav-active' : ''}
          onClick={() => setTab('chat')}
        >
          <MessageCircle size={18} />
          Chat
        </button>
        <button
          className={tab === 'connections' ? 'mobile-nav-active' : ''}
          onClick={() => setTab('connections')}
        >
          <Users size={18} />
          People
        </button>
        <button onClick={() => setIsCreatingRoom(true)}>
          <Link2 size={18} />
          New room
        </button>
      </footer>
      {isCreatingRoom && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setIsCreatingRoom(false)}
        >
          <section
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-room-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-room-title">Create a drawing room</h2>
                <p>Paste the user ID of the person you want to draw with.</p>
              </div>
              <button
                className="icon-btn"
                aria-label="Close"
                onClick={() => setIsCreatingRoom(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form className="mt-5 space-y-3" onSubmit={createRoom}>
              <label className="block text-sm font-medium text-slate-700" htmlFor="partner-id">
                Partner user ID
              </label>
              <input
                id="partner-id"
                className="field"
                autoFocus
                placeholder="Paste their user ID"
                value={partnerId}
                onChange={(event) => setPartnerId(event.target.value)}
              />
              <button className="primary w-full">Create private room</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
