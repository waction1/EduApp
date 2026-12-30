import { useEffect, useRef } from "react";
import { api, BASE_URL, isWeb } from "./api";

/** Realtime events from the server; reconnects if the connection drops. */
export function useEvents(onEvent: (event: { type?: string }) => void, enabled = true) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    if (!enabled) return;
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let closed = false;
    const connect = () => {
      const origin = BASE_URL || globalThis.location?.origin;
      socket = new WebSocket(`${origin.replace(/^http/, "ws")}/api/ws/events`);
      socket.onopen = () => {
        if (!isWeb) socket?.send(JSON.stringify({ token: api.accessToken() }));
      };
      socket.onmessage = (message) => handler.current(JSON.parse(String(message.data)));
      socket.onclose = (event) => {
        if (closed) return;
        // 4401: the access token expired. Get a new one first, or every retry fails the same way.
        const ready = event.code === 4401 ? api.refresh().catch(() => false) : Promise.resolve(true);
        void ready.then(() => {
          if (!closed) timer = setTimeout(connect, 3000);
        });
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, [enabled]);
}
