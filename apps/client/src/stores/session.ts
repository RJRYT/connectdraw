import { create } from 'zustand';
type Session = {
  token: string | null;
  user: {
    id: string;
    username: string;
    displayName: string;
    userCode?: string;
    avatarUrl?: string;
  } | null;
  setSession: (token: string, user: Session['user']) => void;
  clear: () => void;
};
export const useSession = create<Session>((set) => ({
  token: null,
  user: null,
  setSession: (token, user) => set({ token, user }),
  clear: () => set({ token: null, user: null }),
}));
