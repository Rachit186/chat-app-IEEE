import { useEffect, useState } from 'react';
import { api } from './api';
import Login from './components/Login.jsx';
import Chat from './components/Chat.jsx';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!!token);

  const logout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  };

  const onAuth = ({ token, user }) => {
    localStorage.setItem('token', token);
    setToken(token);
    setUser(user);
  };

  // Validate a stored token on first load
  useEffect(() => {
    if (!token || user) return setChecking(false);
    api('/auth/me', { token })
      .then((d) => setUser(d.user))
      .catch(logout)
      .finally(() => setChecking(false));
  }, [token]);

  if (checking) return <div className="splash">Connecting…</div>;
  if (!token || !user) return <Login onAuth={onAuth} />;
  return <Chat token={token} user={user} onLogout={logout} />;
}
