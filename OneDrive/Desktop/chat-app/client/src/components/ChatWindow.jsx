import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SERVER } from '../api';
import Avatar from './Avatar.jsx';

const time = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function Receipt({ msg, room, userId }) {
  const others = room.members.filter((m) => m._id !== userId);
  const readers = msg.readBy.filter((r) => r.user !== userId);
  const everyone = others.length > 0 && others.every((o) => readers.some((r) => r.user === o._id));
  const names = readers.map((r) => room.members.find((m) => m._id === r.user)?.username).filter(Boolean);
  return (
    <span
      className={`receipt ${everyone ? 'all' : ''}`}
      title={readers.length ? `Seen by ${names.join(', ')}` : 'Sent'}
      aria-label={readers.length ? `Seen by ${names.join(', ')}` : 'Sent'}
    >
      {readers.length ? '✓✓' : '✓'}
    </span>
  );
}

function typingLabel(names) {
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return 'Several people are typing';
}

export default function ChatWindow({ room, user, data, typing = {}, online, onBack, onLoadOlder, onSend, onTyping, onUpload }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const typingTimer = useRef(null);
  const isTyping = useRef(false);

  const items = data?.items || [];
  const lastId = items[items.length - 1]?._id;
  const typers = Object.values(typing);

  // Stick to the newest message (not when older history is prepended)
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId, typers.length]);

  // Leaving a room mid-sentence shouldn't leave a stuck "typing" indicator
  useEffect(() => () => {
    clearTimeout(typingTimer.current);
    if (isTyping.current) onTyping(false);
  }, []);

  if (!room) {
    return (
      <section className="window empty-window">
        <h2>Pick a room to start talking</h2>
        <p className="muted">Choose one from the list, or create a new room.</p>
      </section>
    );
  }

  const stopTyping = () => {
    clearTimeout(typingTimer.current);
    if (isTyping.current) { isTyping.current = false; onTyping(false); }
  };

  const onChange = (e) => {
    setText(e.target.value);
    if (!isTyping.current) { isTyping.current = true; onTyping(true); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, 1500);
  };

  const send = async (e, image = '') => {
    e?.preventDefault();
    if (!text.trim() && !image) return;
    stopTyping();
    try {
      await onSend({ text, image });
      setText('');
      setError('');
    } catch (err) { setError(err.message); }
  };

  const pickImage = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      await send(null, await onUpload(file));
    } catch (err) { setError(err.message); }
    finally { setUploading(false); }
  };

  const onlineCount = room.members.filter((m) => online.has(m._id)).length;
  const isGroup = room.members.length > 2;

  return (
    <section className="window">
      <header className="window-head">
        <button className="ghost back" onClick={onBack} aria-label="Back to rooms">←</button>
        <div>
          <h2># {room.name}</h2>
          <small>{room.members.length} members, {onlineCount} online</small>
        </div>
        <div className="member-strip">
          {room.members.slice(0, 6).map((m) => (
            <Avatar key={m._id} name={m.username} online={online.has(m._id)} size={30} />
          ))}
        </div>
      </header>

      <div className="messages" ref={listRef}>
        {data?.hasMore && <button className="ghost older" onClick={onLoadOlder}>Load earlier messages</button>}
        {data && items.length === 0 && <p className="empty">No messages yet. Say hello.</p>}

        {items.map((m) => {
          const mine = m.sender._id === user.id;
          return (
            <article key={m._id} className={`msg ${mine ? 'mine' : ''}`}>
              {!mine && <Avatar name={m.sender.username} size={30} />}
              <div className="bubble">
                {!mine && isGroup && <b className="who">{m.sender.username}</b>}
                {m.image && (
                  <a href={SERVER + m.image} target="_blank" rel="noreferrer">
                    <img src={SERVER + m.image} alt={`Shared by ${m.sender.username}`} loading="lazy" />
                  </a>
                )}
                {m.text && <p>{m.text}</p>}
                <footer>
                  <time>{time(m.createdAt)}</time>
                  {mine && <Receipt msg={m} room={room} userId={user.id} />}
                </footer>
              </div>
            </article>
          );
        })}
      </div>

      <div className="typing-line" aria-live="polite">
        {typers.length > 0 && (
          <>
            <span className="dots"><i /><i /><i /></span> {typingLabel(typers)}
          </>
        )}
      </div>

      <form className="composer" onSubmit={send}>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={pickImage} />
        <button type="button" className="ghost attach" onClick={() => fileRef.current.click()} disabled={uploading} aria-label="Attach image">
          {uploading ? '…' : '📎'}
        </button>
        <input value={text} onChange={onChange} placeholder={`Message #${room.name}`} maxLength={2000} />
        <button className="primary" disabled={!text.trim()}>Send</button>
        {error && <p className="error composer-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
