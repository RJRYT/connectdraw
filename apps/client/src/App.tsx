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
  X,
  Check,
  BellRing,
  Moon,
  Monitor,
  Sun,
  UserRound,
  Pencil,
  Settings,
} from 'lucide-react';
import { api } from './services/api';
import { useSession } from './stores/session';
import { Canvas } from './canvas/Canvas';
import type { DrawingOperation } from '@connectdraw/shared-types';
import { InstallPwaButton, usePwaInstall } from './components/InstallPwaButton';

type RestoredSession = {
  token: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    userCode?: string;
    avatarUrl?: string;
  };
};
let sessionRestorePromise: Promise<RestoredSession> | null = null;
type ThemePreference = 'system' | 'light' | 'dark';

function getThemePreference(): ThemePreference {
  const savedPreference = localStorage.getItem('connectdraw-theme-preference');
  if (savedPreference === 'system' || savedPreference === 'light' || savedPreference === 'dark')
    return savedPreference;
  return localStorage.getItem('connectdraw-theme') === 'dark' ? 'dark' : 'system';
}

function AlertStack({
  notice,
  error,
  onDismissNotice,
  onDismissError,
}: {
  notice: string;
  error: string;
  onDismissNotice: () => void;
  onDismissError: () => void;
}) {
  if (!notice && !error) return null;
  return (
    <div className="alert-stack">
      {notice && (
        <div className="alert-popup alert-popup-notice" role="status">
          <BellRing size={17} />
          <span>{notice}</span>
          <button aria-label="Dismiss notification" onClick={onDismissNotice}>
            <X size={16} />
          </button>
        </div>
      )}
      {error && (
        <div className="alert-popup alert-popup-error" role="alert">
          <WifiOff size={17} />
          <span>{error}</span>
          <button aria-label="Dismiss error" onClick={onDismissError}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const { token, user, setSession, clear } = useSession();
  const pwaInstall = usePwaInstall();
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [rooms, setRooms] = useState<any[]>([]);
  const [isApplicationLoading, setIsApplicationLoading] = useState(true);
  const [isDrawingLoading, setIsDrawingLoading] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [partnerId, setPartnerId] = useState('');
  const [incomingRequests, setIncomingRequests] = useState<any[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<any[]>([]);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [disconnectRoomId, setDisconnectRoomId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [presence, setPresence] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');
  const [theme, setTheme] = useState<ThemePreference>(getThemePreference);
  const [profileName, setProfileName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [chatPreview, setChatPreview] = useState<any | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  const [ops, setOps] = useState<DrawingOperation[]>([]);
  const [previews, setPreviews] = useState<any[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'canvas' | 'chat' | 'connections' | 'settings'>('connections');
  useEffect(() => {
    if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
    else delete api.defaults.headers.common.Authorization;
  }, [token]);
  useEffect(() => {
    if (rooms.length === 1 && !roomId) {
      setRoomId(rooms[0]._id);
      setTab('canvas');
    }
    if (!rooms.length) setTab('connections');
  }, [rooms, roomId]);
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
          user: {
            id: me.data.id,
            username: me.data.username,
            displayName: me.data.displayName,
            userCode: me.data.userCode,
            avatarUrl: me.data.avatarUrl,
          },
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
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (systemTheme.matches ? 'dark' : 'light') : theme;
      document.documentElement.style.colorScheme = document.documentElement.dataset.theme;
    };

    applyTheme();
    localStorage.setItem('connectdraw-theme-preference', theme);

    if (theme === 'system') systemTheme.addEventListener('change', applyTheme);
    return () => systemTheme.removeEventListener('change', applyTheme);
  }, [theme]);
  useEffect(() => {
    if (!user) return;
    setProfileName(user.displayName);
    setAvatarUrl(user.avatarUrl || '');
  }, [user]);
  useEffect(() => {
    if (!token) return;
    setIsApplicationLoading(true);
    api
      .get('/rooms')
      .then((r) => setRooms(r.data))
      .catch((e) => setError(e.response?.data?.error || 'Could not load rooms.'))
      .finally(() => setIsApplicationLoading(false));
    api
      .get('/connection-requests')
      .then((r) => {
        setIncomingRequests(r.data.incoming || []);
        setOutgoingRequests(r.data.outgoing || []);
      })
      .catch((e) => setError(e.response?.data?.error || 'Could not load connection requests.'));
  }, [token]);
  useEffect(() => {
    if (!token) return;
    const s = io(window.location.origin, { auth: { token }, transports: ['websocket', 'polling'] });
    setSocket(s);
    s.on('connect', () => {
      setConnected(true);
      rooms.forEach((room) => s.emit('room:join', { roomId: room._id }));
      if (roomId) {
        setIsDrawingLoading(true); setIsChatLoading(true);
        api
          .get(`/rooms/${roomId}/drawing`)
          .then((r) =>
            setOps((current) =>
              [
                ...new Map(
                  [...(r.data.operations || []), ...current].map((op) => [op.id, op]),
                ).values(),
              ].sort((a, b) => a.seq - b.seq),
            ),
          ).catch((e) => setError(e.response?.data?.error || 'Could not load drawing.')).finally(() => setIsDrawingLoading(false));
        api.get(`/rooms/${roomId}/messages`).then((r) => setMessages(r.data || [])).catch((e) => setError(e.response?.data?.error || 'Could not load chat.')).finally(() => setIsChatLoading(false));
      }
    });
    s.on('disconnect', () => {
      setConnected(false);
      setPresence({});
    });
    s.on('drawing:operation', (op: DrawingOperation) => {
      setOps((v) =>
        [...v.filter((current) => current.id !== op.id), op].sort((a, b) => a.seq - b.seq),
      );
      if (op.type === 'clear' && op.userId !== user?.id)
        setNotice('Your partner cleared the shared canvas. This cannot be undone.');
      if (op.type === 'stroke')
        setPreviews((current) =>
          current.filter((preview) => preview.strokeId !== (op.strokeId || op.id)),
        );
      if (op.type === 'clear') setPreviews([]);
    });
    s.on('drawing:preview', (preview) => {
      if (!preview.style) return;
      const next = { ...preview, ...preview.style };
      setPreviews((current) => [
        ...current.filter((item) => item.strokeId !== next.strokeId),
        next,
      ]);
    });
    s.on('chat:cleared', () => { setMessages([]); setNotice('The shared chat history was cleared.'); });
    s.on('chat:new-message', (m) => {
      setMessages((v) => [...v, m]);
      if (m.senderId !== user?.id && tab !== 'chat') {
        setUnreadChats((count) => count + 1);
        const sender = rooms
          .flatMap((room) => room.participants || [])
          .find((person: any) => String(person._id || person) === String(m.senderId));
        setChatPreview({
          id: m._id || m.id || `${m.senderId}-${m.createdAt}`,
          sender: sender?.displayName || 'Your partner',
          body: m.body,
        });
      }
    });
    s.on('room:error', (e) => setError(e.message));
    s.on('room:joined', (event) => {
      setPresence((current) => ({
        ...current,
        ...Object.fromEntries((event.onlineUserIds || []).map((id: string) => [id, true])),
      }));
    });
    s.on('presence:updated', ({ userId, status }) =>
      setPresence((current) => ({ ...current, [userId]: status === 'online' })),
    );
    s.on('nudge:received', ({ fromUserId }) => {
      const sender = rooms
        .flatMap((room) => room.participants || [])
        .find((person: any) => String(person._id) === fromUserId);
      setNotice(`${sender?.displayName || 'Your partner'} nudged you to draw together.`);
    });
    const refreshRequests = () =>
      api
        .get('/connection-requests')
        .then((response) => {
          setIncomingRequests(response.data.incoming || []);
          setOutgoingRequests(response.data.outgoing || []);
        })
        .catch((e) =>
          setError(e.response?.data?.error || 'Could not refresh connection requests.'),
        );
    s.on('connection-request:new', () => {
      refreshRequests();
      setNotice('You have a new connection request.');
    });
    s.on('connection-request:updated', refreshRequests);
    s.on('connection:added', () => {
      api.get('/rooms').then((response) => setRooms(response.data));
      refreshRequests();
      setNotice('You have been paired with a new drawing partner.');
    });
    s.on('connection:removed', ({ roomId: removedRoomId }) => {
      setRooms((current) => current.filter((room) => room._id !== removedRoomId));
      if (roomId === removedRoomId) {
        setRoomId('');
        setTab('connections');
      }
      setNotice('Your partner disconnected the shared room.');
    });
    s.on('partner:profile-updated', ({ userId, displayName, avatarUrl }) => {
      setRooms((current) =>
        current.map((room) => ({
          ...room,
          participants: (room.participants || []).map((person: any) =>
            String(person._id) === userId ? { ...person, displayName, avatarUrl } : person,
          ),
        })),
      );
    });
    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [token, roomId, rooms, tab, user?.id]);
  useEffect(() => {
    if (!chatPreview || tab === 'chat') return;
    const timeout = window.setTimeout(() => setChatPreview(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [chatPreview, tab]);
  useEffect(() => {
    setOps([]);
    setPreviews([]);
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
  const sendConnectionRequest = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const userCode = partnerId.trim().toUpperCase();
    if (!userCode) {
      setError('Enter the six-character connection code.');
      return;
    }
    try {
      await api.post('/connection-requests', { userCode });
      await refreshConnectionRequests();
      setNotice('Connection request sent. They must accept before you can draw together.');
      setPartnerId('');
      setIsCreatingRoom(false);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Could not send connection request.');
    }
  };
  const refreshConnectionRequests = async () => {
    try {
      const response = await api.get('/connection-requests');
      setIncomingRequests(response.data.incoming || []);
      setOutgoingRequests(response.data.outgoing || []);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Could not refresh connection requests.');
    }
  };
  const acceptConnectionRequest = async (requestId: string) => {
    try {
      const response = await api.post(`/connection-requests/${requestId}/accept`);
      setRooms((current) => [response.data, ...current]);
      setRoomId(response.data._id);
      setTab('canvas');
      await refreshConnectionRequests();
      setNotice('Connection accepted. Your shared room is ready.');
    } catch (e: any) {
      setError(e.response?.data?.error || 'Could not accept connection request.');
    }
  };
  const declineConnectionRequest = async (requestId: string) => {
    try {
      await api.post(`/connection-requests/${requestId}/decline`);
      await refreshConnectionRequests();
    } catch (e: any) {
      setError(e.response?.data?.error || 'Could not decline connection request.');
    }
  };
  const cancelConnectionRequest = async (requestId: string) => {
    try {
      await api.delete(`/connection-requests/${requestId}`);
      await refreshConnectionRequests();
    } catch (e: any) {
      setError(e.response?.data?.error || 'Could not cancel connection request.');
    }
  };
  const clearChat = async () => {
    if (!roomId || !window.confirm('Clear the shared chat for both participants? This cannot be undone.')) return;
    try { await api.delete(`/rooms/${roomId}/messages`); setMessages([]); setNotice('Chat history cleared for both participants.'); }
    catch (e:any) { setError(e.response?.data?.error || 'Could not clear chat.'); }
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
  const sendPreview = (preview: any) =>
    socket?.emit('drawing:preview', {
      roomId,
      strokeId: preview.strokeId,
      points: preview.points,
      style: {
        color: preview.color,
        width: preview.width,
        tool: preview.tool,
        opacity: preview.opacity,
      },
    });
  const copyUserCode = async () => {
    try {
      await navigator.clipboard.writeText(user?.userCode || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy your connection code. Select it manually instead.');
    }
  };
  const selectRoom = (id: string) => {
    setRoomId(id);
    setTab('canvas');
    setError('');
  };
  const nudge = (id: string) =>
    socket?.emit('nudge:send', { roomId: id }, (result: any) => {
      if (result?.ok) setNotice('Nudge sent — your partner will see it in the app.');
      else setError(result?.error || 'Could not send the nudge.');
    });
  const disconnectPartner = async () => {
    if (!disconnectRoomId) return;
    try {
      await api.delete(`/rooms/${disconnectRoomId}`);
      setRooms((current) => current.filter((room) => room._id !== disconnectRoomId));
      if (roomId === disconnectRoomId) setRoomId('');
      setTab('connections');
      setNotice('Partner disconnected. You can now pair with someone else.');
    } catch (error: any) {
      setError(error.response?.data?.error || 'Could not disconnect this partner.');
    } finally {
      setDisconnectRoomId(null);
    }
  };
  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const response = await api.patch('/users/me', {
        displayName: profileName,
        ...(avatarUrl.trim() ? { avatarUrl: avatarUrl.trim() } : {}),
      });
      setSession(token!, {
        id: user!.id,
        username: user!.username,
        displayName: response.data.displayName,
        userCode: user!.userCode,
        avatarUrl: response.data.avatarUrl,
      });
      setNotice('Profile saved.');
    } catch (error: any) {
      setError(error.response?.data?.error || 'Could not update your profile.');
    } finally {
      setSavingProfile(false);
    }
  };
  const partnerForRoom = (room: any) =>
    (room.participants || []).find((person: any) => String(person._id || person) !== user?.id);
  const activeRoom = rooms[0];
  const partner = activeRoom ? partnerForRoom(activeRoom) : null;
  const connectedPartnerId = String(partner?._id || partner || '');
  const isPartnerOnline = !!partner && !!presence[connectedPartnerId];
  if (!token && isRestoringSession)
    return (
      <main className="auth-shell">
        <section className="auth-card text-center">
          <div className="font-bold text-xl">ConnectDraw</div>
          <div className="loading-spinner mx-auto mt-4"/><p className="mt-3 text-sm text-slate-500">Restoring your session…</p>
        </section>
      </main>
    );
  if (token && isApplicationLoading) return <main className="auth-shell"><section className="auth-card text-center"><div className="font-bold text-xl">ConnectDraw</div><div className="loading-spinner mx-auto mt-5"/><p className="mt-3 text-sm text-slate-500">Loading your workspace…</p></section></main>;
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
          </div>
        </section>
        <AlertStack
          notice={notice}
          error={error}
          onDismissNotice={() => setNotice('')}
          onDismissError={() => setError('')}
        />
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
          <button
            className={`partner-status ${partner ? (isPartnerOnline ? 'partner-status-online' : 'partner-status-offline') : 'partner-status-empty'}`}
            title={
              partner
                ? `${partner.displayName} is ${isPartnerOnline ? 'online' : 'offline'}`
                : 'No partner connected'
            }
            aria-label={
              partner
                ? `${partner.displayName}, ${isPartnerOnline ? 'online' : 'offline'}`
                : 'No partner connected'
            }
            onClick={() => setTab('connections')}
          >
            {partner ? (
              <>
                <span className={`status-dot ${isPartnerOnline ? 'online' : ''}`} />
                <span className="partner-status-name">{partner.displayName}</span>
                <span className="partner-status-label">
                  {isPartnerOnline ? 'Online' : 'Offline'}
                </span>
              </>
            ) : (
              <>
                <WifiOff size={15} />
                <span className="partner-status-label">No partner</span>
              </>
            )}
          </button>
          <button
            title="Profile and settings"
            className="profile-trigger"
            onClick={() => setProfileOpen((open) => !open)}
          >
            {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : <UserRound size={19} />}
          </button>
        </div>
      </header>
      <div className="main-layout">
        <main className="workspace">
          {tab === 'connections' || !rooms.length ? (
            <section className="empty-state connections-page">
              <Users size={36} />
              <h2>ConnectDraw</h2>
              <div className="w-full max-w-xl rounded-xl bg-slate-100 p-4 text-left">
                <p className="text-sm text-slate-500">Your connection code</p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <strong className="font-mono text-2xl tracking-[0.3em]">{user?.userCode}</strong>
                  <button className="tool" onClick={copyUserCode}>
                    {copied ? 'Copied' : 'Copy code'}
                  </button>
                </div>
              </div>
              {!rooms.length && (
                <button className="primary" onClick={() => setIsCreatingRoom(true)}>
                  Send connection request
                </button>
              )}
              {incomingRequests.length > 0 && (
                <div className="w-full max-w-xl space-y-2 text-left">
                  <h3 className="font-semibold">Incoming requests</h3>
                  {incomingRequests.map((request) => (
                    <div className="partner-card" key={request._id}>
                      <div className="min-w-0 flex-1">
                        <strong>{request.senderId?.displayName || 'ConnectDraw user'}</strong>
                        <span className="block text-xs text-slate-500">
                          Code: {request.senderId?.userCode}
                        </span>
                      </div>
                      {rooms.length ? (
                        <span className="text-xs text-slate-500">
                          Disconnect your current partner before accepting.
                        </span>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            className="primary"
                            onClick={() => acceptConnectionRequest(request._id)}
                          >
                            Accept
                          </button>
                          <button
                            className="tool"
                            onClick={() => declineConnectionRequest(request._id)}
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {outgoingRequests.length > 0 && (
                <div className="w-full max-w-xl space-y-2 text-left">
                  <h3 className="font-semibold">Sent requests</h3>
                  {outgoingRequests.map((request) => (
                    <div className="partner-card" key={request._id}>
                      <div className="min-w-0 flex-1">
                        <strong>{request.receiverId?.displayName || 'ConnectDraw user'}</strong>
                        <span className="block text-xs text-slate-500">Waiting for acceptance</span>
                      </div>
                      <button className="tool" onClick={() => cancelConnectionRequest(request._id)}>
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {rooms.length ? (
                rooms.map((room) => {
                  const partner = partnerForRoom(room);
                  const partnerId = String(partner?._id || partner || '');
                  return (
                    <div className="partner-card" key={room._id}>
                      <div className="partner-avatar">
                        {partner?.avatarUrl ? (
                          <img src={partner.avatarUrl} alt="" />
                        ) : (
                          (partner?.displayName || '?').slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-left">
                        <strong>{partner?.displayName || 'Shared partner'}</strong>
                        <span
                          className={`presence ${presence[partnerId] ? 'presence-online' : ''}`}
                        >
                          {presence[partnerId] ? 'Online now' : 'Offline'}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button className="tool" onClick={() => selectRoom(room._id)}>
                          Open room
                        </button>
                        <button className="primary" onClick={() => nudge(room._id)}>
                          <BellRing size={16} />
                        </button>
                        <button
                          className="tool text-rose-600"
                          onClick={() => setDisconnectRoomId(room._id)}
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p>Share your code or enter another person’s code to request a connection.</p>
              )}
            </section>
          ) : tab === 'settings' ? (
            <section className="settings-panel">
              <div className="settings-heading">
                <UserRound size={26} />
                <div>
                  <h1>Profile & settings</h1>
                  <p>Update how your partner sees you and choose your preferred appearance.</p>
                </div>
              </div>
              <form onSubmit={saveProfile} className="settings-form">
                <label>
                  Display name
                  <input
                    className="field"
                    value={profileName}
                    onChange={(event) => setProfileName(event.target.value)}
                    maxLength={60}
                    required
                  />
                </label>
                <label>
                  Avatar image URL <span>(optional)</span>
                  <input
                    className="field"
                    value={avatarUrl}
                    onChange={(event) => setAvatarUrl(event.target.value)}
                    placeholder="https://example.com/avatar.png"
                    type="url"
                  />
                </label>
                <button className="primary" disabled={savingProfile}>
                  {savingProfile ? (
                    'Saving…'
                  ) : (
                    <>
                      <Pencil size={16} /> Save profile
                    </>
                  )}
                </button>
              </form>
              <div className="theme-choice">
                <div>
                  <h2>Appearance</h2>
                  <p>Use your device setting or choose a theme.</p>
                </div>
                <div className="theme-toggle">
                  <button
                    type="button"
                    className={theme === 'system' ? 'selected' : ''}
                    onClick={() => setTheme('system')}
                    aria-label="Use system theme"
                    title="Use system theme"
                  >
                    <Monitor size={16} /> System
                  </button>
                  <button
                    type="button"
                    className={theme === 'light' ? 'selected' : ''}
                    onClick={() => setTheme('light')}
                  >
                    <Sun size={16} /> Light
                  </button>
                  <button
                    type="button"
                    className={theme === 'dark' ? 'selected' : ''}
                    onClick={() => setTheme('dark')}
                  >
                    <Moon size={16} /> Dark
                  </button>
                </div>
              </div>
              <InstallPwaButton install={pwaInstall} />
            </section>
          ) : !roomId ? (
            <section className="empty-state">
              <div className="grid h-16 w-16 place-items-center rounded-3xl bg-violet-100 text-brand">
                <Paintbrush size={30} />
              </div>
              <h2>Your shared canvas is waiting</h2>
              <p>
                Share your connection code. The other person must accept your request before you can
                draw and chat together.
              </p>
              <p className="select-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs">
                {user?.userCode}
              </p>
              <div className="flex gap-2">
                <button className="tool" onClick={copyUserCode}>
                  {copied ? 'Copied' : 'Copy my code'}
                </button>
                <button className="primary" onClick={() => setIsCreatingRoom(true)}>
                  Request connection
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold">{partner?.displayName || 'Shared'} canvas</h1>
                  <p className="text-xs text-slate-500">
                    {presence[connectedPartnerId]
                      ? 'Drawing together now'
                      : 'Your partner is offline'}
                  </p>
                </div>
                <button className="tool" onClick={() => nudge(roomId)}>
                  <BellRing size={16} />
                </button>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {isDrawingLoading && <div className="loading-strip" role="status">Loading shared drawing…</div>}
                <Canvas
                  key={roomId}
                  roomId={roomId}
                  userId={user?.id || ''}
                  token={token}
                  onOperation={sendOp}
                  onPreview={sendPreview}
                  remoteOps={ops}
                  remotePreviews={previews}
                />
                {tab === 'chat' && (
                  <section className="chat-popover flex min-h-[60vh] flex-1 flex-col rounded-2xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2"><span className="text-sm font-semibold">Chat</span><button className="tool" onClick={clearChat} disabled={!messages.length}>Clear chat</button></div>
                    <div className="flex-1 space-y-3 overflow-y-auto p-4">
                      {isChatLoading ? <div className="loading-strip">Loading messages…</div> : messages.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">No messages yet. Say hello!</p> : messages.map((m, i) => (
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
      {roomId && (
        <>
          {chatPreview && tab !== 'chat' && (
            <button
              className="chat-message-preview"
              onClick={() => {
                setTab('chat');
                setUnreadChats(0);
                setChatPreview(null);
              }}
              aria-label={`Open chat. ${chatPreview.sender} says: ${chatPreview.body}`}
            >
              <span className="chat-message-preview-sender">{chatPreview.sender}</span>
              <span className="chat-message-preview-body">{chatPreview.body}</span>
            </button>
          )}
          <button
            className="chat-fab"
            aria-label="Open chat"
            onClick={() => {
              setTab((current) => (current === 'chat' ? 'canvas' : 'chat'));
              setUnreadChats(0);
              setChatPreview(null);
            }}
          >
            <MessageCircle size={22} />
            {unreadChats > 0 && <span>{unreadChats > 9 ? '9+' : unreadChats}</span>}
          </button>
        </>
      )}
      {profileOpen && (
        <section className="profile-popover" role="dialog" aria-label="Profile and settings">
          <div className="flex items-center justify-between">
            <strong>{user?.displayName}</strong>
            <button className="icon-btn" onClick={() => setProfileOpen(false)} aria-label="Close">
              <X size={17} />
            </button>
          </div>
          <form onSubmit={saveProfile} className="settings-form">
            <label>
              Display name
              <input
                className="field"
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
                maxLength={60}
                required
              />
            </label>
            <label>
              Avatar image URL <span>(optional)</span>
              <input
                className="field"
                value={avatarUrl}
                onChange={(event) => setAvatarUrl(event.target.value)}
                type="url"
              />
            </label>
            <button className="primary" disabled={savingProfile}>
              {savingProfile ? 'Saving…' : 'Save profile'}
            </button>
          </form>
          <div className="theme-toggle profile-theme">
            <button
              type="button"
              className={theme === 'system' ? 'selected' : ''}
              onClick={() => setTheme('system')}
              aria-label="Use system theme"
              title="Use system theme"
            >
              <Monitor size={16} /> System
            </button>
            <button
              type="button"
              className={theme === 'light' ? 'selected' : ''}
              onClick={() => setTheme('light')}
            >
              <Sun size={16} /> Light
            </button>
            <button
              type="button"
              className={theme === 'dark' ? 'selected' : ''}
              onClick={() => setTheme('dark')}
            >
              <Moon size={16} /> Dark
            </button>
          </div>
          <InstallPwaButton install={pwaInstall} compact />
          {activeRoom && (
            <button
              className="profile-action text-rose-600"
              onClick={() => {
                setProfileOpen(false);
                setDisconnectRoomId(activeRoom._id);
              }}
            >
              Disconnect partner
            </button>
          )}
          <button
            className="profile-action"
            onClick={async () => {
              try {
                await api.post('/auth/logout');
              } finally {
                clear();
                setRoomId('');
              }
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </section>
      )}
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
                <p>Enter their six-character code. They will need to accept your request.</p>
              </div>
              <button
                className="icon-btn"
                aria-label="Close"
                onClick={() => setIsCreatingRoom(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form className="mt-5 space-y-3" onSubmit={sendConnectionRequest}>
              <label className="block text-sm font-medium text-slate-700" htmlFor="partner-code">
                Partner connection code
              </label>
              <input
                id="partner-code"
                className="field"
                autoFocus
                placeholder="e.g. 7K2M9Q"
                maxLength={6}
                minLength={6}
                autoCapitalize="characters"
                value={partnerId}
                onChange={(event) => setPartnerId(event.target.value.toUpperCase())}
              />
              <button className="primary w-full">Send request</button>
            </form>
          </section>
        </div>
      )}
      {disconnectRoomId && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setDisconnectRoomId(null)}
        >
          <section
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="disconnect-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="disconnect-title">Disconnect partner?</h2>
                <p>
                  This removes the shared room, its drawing history, and chat access for both of
                  you. You can pair with someone else afterwards.
                </p>
              </div>
              <button
                className="icon-btn"
                aria-label="Close"
                onClick={() => setDisconnectRoomId(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="tool" onClick={() => setDisconnectRoomId(null)}>
                Cancel
              </button>
              <button className="primary bg-rose-600 hover:bg-rose-700" onClick={disconnectPartner}>
                Disconnect
              </button>
            </div>
          </section>
        </div>
      )}
      <AlertStack
        notice={notice}
        error={error}
        onDismissNotice={() => setNotice('')}
        onDismissError={() => setError('')}
      />
    </div>
  );
}
