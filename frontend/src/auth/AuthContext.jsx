import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const TOKEN_KEY = 'invoiceguard.token';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState('');

  useEffect(() => {
    let active = true;
    const handleUnauthorized = () => {
      if (active) {
        setUser(null);
        setRestoreError('Your session expired. Sign in again.');
        setLoading(false);
      }
    };
    window.addEventListener('invoiceguard:unauthorized', handleUnauthorized);

    if (!sessionStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
    } else {
      api.get('/auth/me')
        .then((response) => {
          if (active) setUser(response.data.data);
        })
        .catch(() => {
          sessionStorage.removeItem(TOKEN_KEY);
          if (active) {
            setUser(null);
            setRestoreError('Unable to verify your session. Sign in again.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
      window.removeEventListener('invoiceguard:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    sessionStorage.setItem(TOKEN_KEY, response.data.data.token);
    setUser(response.data.data.user);
    setRestoreError('');
    return response.data.data.user;
  };

  const logout = async () => {
    try {
      if (sessionStorage.getItem(TOKEN_KEY)) await api.post('/auth/logout');
    } finally {
      sessionStorage.removeItem(TOKEN_KEY);
      setUser(null);
    }
  };

  const value = useMemo(() => ({ user, loading, restoreError, login, logout }), [user, loading, restoreError]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
