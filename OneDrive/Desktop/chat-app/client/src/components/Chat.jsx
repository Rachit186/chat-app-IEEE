import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, SERVER } from '../api';
import Sidebar from './Sidebar.jsx';
import ChatWindow from './ChatWindow.jsx';

const PAGE_SIZE = 40;

export default function Chat({ token, user, onLogout }) {
  const [rooms, setRooms] = useState([]);
  const [discover, setDiscover] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState({}); // roomId -> { items, hasMore }
  const [typing, setTyping] = useState({}); //   roomId -> { userId: username }
  const [online, setOnline] = useState(new Set());
  const [connected, setConnected] = useState(false);

  const socketRef = useRef(null);
  const activeRef = useRef(null);
  const messagesRef = useRef({});
  activeRef.current = activeId;
  messagesRef.current = messages;

  const handleError = useCallback((err) => { if (err.status === 401) onLogout(); }, [onLogout]);

  const markRead = useCallback((roomId) => {
    setRooms((rs) => rs.map((r) => (r._id === roomId ? { ...r, unread: 0 } : r)));
    socketRef.current?.emit('messages:read', { roomId });
  }, []);

  const refreshDiscover = useCallback(
    () => api('/rooms/discover', { token }).then(setDiscover).catch(handleError),
    [token, handleError]
  );

  // ---- socket wiring ----
  useEffect(() => {
    Promise.all([api('/rooms', { token }), api('/rooms/discover', { token })])
      .then(([mine, others]) => { setRooms(mine); setDiscover(others); })
      .catch(handleError);

    const s = io(SERVER, { auth: { token } });
    socketRef.current = s;

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (e) => { if (e.message === 'unauthorized') onLogout(); });

    s.on('presence:list', (ids) => setOnline(new Set(ids)));
    s.on('presence:update', ({ userId, online: isOn }) =>
      setOnline((prev) => {
        const next = new Set(prev);
        isOn ? next.add(userId) : next.delete(userId);
        return next;
      })
    );

    s.on('message:new', (msg) => {
      const rid = msg.room;
      const mine = msg.sender._id === user.id;
      const viewing = activeRef.current === rid && document.visibilityState === 'visible';

      setMessages((m) => (m[rid] ? { ...m, [rid]: { ...m[rid], items: [...m[rid].items, msg] } } : m));
      setTyping((t) => {
        if (!t[rid]?.[msg.sender._id]) return t;
        const { [msg.sender._id]: _gone, ...rest } = t[rid];
        return { ...t, [rid]: rest };
      });
      setRooms((rs) =>
        rs.map((r) =>
          r._id === rid ? { ...r, lastMessage: msg, unread: mine || viewing ? r.unread : r.unread + 1 } : r
        )
      );
      if (!mine && viewing) s.emit('messages:read', { roomId: rid });
    });

    s.on('typing', ({ roomId, userId, username, isTyping }) => {
      if (userId === user.id) return;
      setTyping((t) => {
        const room = { ...(t[roomId] || {}) };
        if (isTyping) room[userId] = username;
        else delete room[userId];
        return { ...t, [roomId]: room };
      });
    });

    s.on('messages:read', ({ roomId, userId, messageIds, at }) => {
      const ids = new Set(messageIds);
      if (ids.size) {
        setMessages((m) =>
          m[roomId]
            ? {
                ...m,
                [roomId]: {
                  ...m[roomId],
                  items: m[roomId].items.map((x) =>
                    ids.has(x._id) ? { ...x, readBy: [...x.readBy, { user: userId, at }] } : x
                  ),
                },
              }
            : m
        );
      }
      if (userId === user.id) setRooms((rs) => rs.map((r) => (r._id === roomId ? { ...r, unread: 0 } : r)));
    });

    s.on('room:updated', ({ _id, members }) =>
      setRooms((rs) => rs.map((r) => (r._id === _id ? { ...r, members } : r)))
    );

    // Coming back to the tab counts as reading the open room
    const onFocus = () => activeRef.current && markRead(activeRef.current);
    window.addEventListener('focus', onFocus);

    return () => {
      window.removeEventListener('focus', onFocus);
      s.disconnect();
    };
  }, [token]);

  // ---- actions ----
  const openRoom = useCallback(
    async (roomId) => {
      setActiveId(roomId);
      if (!messagesRef.current[roomId]) {
        try {
          const items = await api(`/rooms/${roomId}/messages`, { token });
          setMessages((m) => ({ ...m, [roomId]: { items, hasMore: items.length >= PAGE_SIZE } }));
        } catch (e) { return handleError(e); }
      }
      markRead(roomId);
    },
    [token, markRead, handleError]
  );

  const loadOlder = async (roomId) => {
    const first = messages[roomId]?.items[0];
    if (!first) return;
    const older = await api(`/rooms/${roomId}/messages?before=${encodeURIComponent(first.createdAt)}`, { token });
    setMessages((m) => ({
      ...m,
      [roomId]: { items: [...older, ...m[roomId].items], hasMore: older.length >= PAGE_SIZE },
    }));
  };

  const createRoom = async (name) => {
    const room = await api('/rooms', { method: 'POST', token, body: { name } });
    setRooms((rs) => [{ ...room, unread: 0, lastMessage: null }, ...rs]);
    openRoom(room._id);
  };

  const joinRoom = async (id) => {
    const room = await api(`/rooms/${id}/join`, { method: 'POST', token });
    setRooms((rs) => (rs.some((r) => r._id === id) ? rs : [{ ...room, unread: 0, lastMessage: null }, ...rs]));
    setDiscover((d) => d.filter((r) => r._id !== id));
    openRoom(id);
  };

  const sendMessage = (roomId, payload) =>
    new Promise((resolve, reject) =>
      socketRef.current.emit('message:send', { roomId, ...payload }, (res) =>
        res?.ok ? resolve() : reject(new Error(res?.error || 'Message not sent.'))
      )
    );

  const sendTyping = (roomId, isTyping) => socketRef.current?.emit('typing', { roomId, isTyping });

  const uploadImage = async (file) => {
    const form = new FormData();
    form.append('image', file);
    return (await api('/upload', { method: 'POST', token, form })).url;
  };

  const active = rooms.find((r) => r._id === activeId);

  return (
    <div className={`app ${active ? 'has-active' : ''}`}>
      <Sidebar
        user={user}
        rooms={rooms}
        discover={discover}
        activeId={activeId}
        online={online}
        typing={typing}
        connected={connected}
        onOpen={openRoom}
        onCreate={createRoom}
        onJoin={joinRoom}
        onRefreshDiscover={refreshDiscover}
        onLogout={onLogout}
      />
      <ChatWindow
        key={activeId}
        room={active}
        user={user}
        data={messages[activeId]}
        typing={typing[activeId]}
        online={online}
        onBack={() => setActiveId(null)}
        onLoadOlder={() => loadOlder(activeId)}
        onSend={(payload) => sendMessage(activeId, payload)}
        onTyping={(isTyping) => sendTyping(activeId, isTyping)}
        onUpload={uploadImage}
      />
    </div>
  );
}
