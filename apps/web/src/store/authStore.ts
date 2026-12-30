import { create } from 'zustand';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'OPERATOR' | 'VIEWER';
}

interface AuthState {
  token: string | null;
  user: User | null;
  setAuth: (token: string, user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('webar_token'),
  user: (() => {
    const raw = localStorage.getItem('webar_user');
    return raw ? (JSON.parse(raw) as User) : null;
  })(),
  setAuth: (token, user) => {
    localStorage.setItem('webar_token', token);
    localStorage.setItem('webar_user', JSON.stringify(user));
    set({ token, user });
  },
  logout: () => {
    localStorage.removeItem('webar_token');
    localStorage.removeItem('webar_user');
    set({ token: null, user: null });
  },
}));
