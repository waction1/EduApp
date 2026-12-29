import type { User } from "@danesh/shared";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";

interface Session {
  user: User | null;
  ready: boolean;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
  clear: () => void;
}
const Context = createContext<Session>(null as unknown as Session);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const reload = useCallback(async () => {
    try {
      setUser(await api.request<User>("/auth/me"));
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const signOut = async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
  };
  return <Context.Provider value={{ user, ready, reload, signOut, clear: () => setUser(null) }}>{children}</Context.Provider>;
}
export const useSession = () => useContext(Context);
