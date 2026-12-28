import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setCsrfToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkSession = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data?.data?.user || null);
      if (res.data?.data?.csrfToken) {
        setCsrfToken(res.data.data.csrfToken);
      }
    } catch {
      setUser(null);
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setCsrfToken(null);
    };
    window.addEventListener('envsync:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('envsync:unauthorized', handleUnauthorized);
  }, []);

  const login = async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    setUser(res.data?.data?.user || null);
    setCsrfToken(res.data?.data?.csrfToken || null);
    return res.data?.data?.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    setUser(res.data?.data?.user || null);
    setCsrfToken(res.data?.data?.csrfToken || null);
    return res.data?.data?.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setCsrfToken(null);
    }
  };

  const updateUser = (nextUser) => setUser(nextUser);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        updateUser,
        refreshSession: checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

