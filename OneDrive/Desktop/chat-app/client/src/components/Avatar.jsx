const COLORS = ['#2F6F73', '#8A5A9E', '#B4643C', '#3E6FB0', '#7A8B2E', '#B04A6A', '#5B6670'];

export default function Avatar({ name = '?', online, size = 38 }) {
  const color = COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span className="avatar" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}>
      {name[0]?.toUpperCase()}
      {online !== undefined && <i className={`dot ${online ? 'on' : ''}`} aria-label={online ? 'online' : 'offline'} />}
    </span>
  );
}
