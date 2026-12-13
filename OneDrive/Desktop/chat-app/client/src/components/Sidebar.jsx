import { useMemo, useState } from 'react';
import Avatar from './Avatar.jsx';

const preview = (m) => (m ? `${m.sender.username}: ${m.text || '📷 Photo'}` : 'No messages yet');

export default function Sidebar({
  user, rooms, discover, activeId, online, typing, connected,
  onOpen, onCreate, onJoin, onRefreshDiscover, onLogout,
}) {
  const [tab, setTab] = useState('mine');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const sorted = useMemo(
    () =>
      [...rooms].sort(
        (a, b) => new Date(b.lastMessage?.createdAt || b.createdAt) - new Date(a.lastMessage?.createdAt || a.createdAt)
      ),
    [rooms]
  );

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try { await onCreate(name); setName(''); setError(''); } catch (err) { setError(err.message); }
  };

  const join = async (id) => {
    try { await onJoin(id); setTab('mine'); } catch (err) { setError(err.message); }
  };

  return (
    <aside className="sidebar">
      <header className="me">
        <Avatar name={user.username} online={connected} />
        <div>
          <strong>{user.username}</strong>
          <small>{connected ? 'Connected' : 'Reconnecting…'}</small>
        </div>
        <button className="ghost" onClick={onLogout}>Log out</button>
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>My rooms</button>
        <button role="tab" aria-selected={tab === 'find'} onClick={() => { setTab('find'); onRefreshDiscover(); }}>
          Find rooms
        </button>
      </div>

      <div className="room-list">
        {tab === 'mine' &&
          sorted.map((room) => {
            const typers = Object.values(typing[room._id] || {});
            return (
              <button
                key={room._id}
                className={`room ${room._id === activeId ? 'active' : ''}`}
                onClick={() => onOpen(room._id)}
              >
                <Avatar name={room.name} />
                <span className="room-text">
                  <strong># {room.name}</strong>
                  <small className={typers.length ? 'typing-text' : ''}>
                    {typers.length ? `${typers[0]} is typing…` : preview(room.lastMessage)}
                  </small>
                </span>
                {room.unread > 0 && <span className="badge" aria-label={`${room.unread} unread`}>{room.unread > 99 ? '99+' : room.unread}</span>}
              </button>
            );
          })}

        {tab === 'find' && (
          <>
            {discover.length === 0 && <p className="empty">You’re in every room. Create a new one below.</p>}
            {discover.map((room) => (
              <div key={room._id} className="room">
                <Avatar name={room.name} />
                <span className="room-text">
                  <strong># {room.name}</strong>
                  <small>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</small>
                </span>
                <button className="primary small" onClick={() => join(room._id)}>Join</button>
              </div>
            ))}
          </>
        )}
      </div>

      <form className="new-room" onSubmit={create}>
        {error && <p className="error" role="alert">{error}</p>}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New room name" maxLength={40} />
        <button className="primary small" disabled={!name.trim()}>Create room</button>
      </form>
    </aside>
  );
}
