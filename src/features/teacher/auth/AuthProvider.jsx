import { createContext, useContext, useSyncExternalStore } from 'react';
import { getSession, subscribeSession, login, logout } from './session';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const session = useSyncExternalStore(subscribeSession, getSession, getSession);
  return <AuthContext.Provider value={{ ...session, login, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider is required');
  return auth;
}
