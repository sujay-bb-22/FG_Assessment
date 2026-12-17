import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setAccessToken, setUnauthorizedHandler } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    setUnauthorizedHandler(() => { setAccessToken(null); setSession(null); queryClient.clear(); });
    return () => setUnauthorizedHandler(() => {});
  }, [queryClient]);
  const value = useMemo(() => ({
    user: session?.user || null,
    isAuthenticated: Boolean(session?.token),
    async login(credentials) {
      const { data } = (await api.post('/auth/login', credentials)).data;
      queryClient.clear();
      setAccessToken(data.token);
      setSession(data);
      return data.user;
    },
    async register(details) {
      const { data } = (await api.post('/auth/register', details)).data;
      queryClient.clear();
      setAccessToken(data.token);
      setSession(data);
      return data.user;
    },
    logout() { setAccessToken(null); setSession(null); queryClient.clear(); },
  }), [session, queryClient]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}
