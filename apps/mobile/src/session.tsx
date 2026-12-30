import { ApiError, type User } from "@danesh/shared";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { forgetAll, recall, remember } from "./offline";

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
      const me = await api.request<User>("/auth/me");
      setUser(me);
      await remember("me", me);
    } catch (e) {
      // Only a missing network keeps the cached profile; the server still authorises every request.
      setUser(e instanceof ApiError && e.status === 0 ? await recall<User>("me") : null);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const signOut = async () => {
    await api.logout().catch(() => undefined);
    await forgetAll();
    setUser(null);
  };
  const clear = () => {
    void forgetAll();
    setUser(null);
  };
  return <Context.Provider value={{ user, ready, reload, signOut, clear }}>{children}</Context.Provider>;
}
export const useSession = () => useContext(Context);
