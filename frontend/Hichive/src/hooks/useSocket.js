import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { BASE_URL, tokenKey } from "../lib/api";

// Live updates for one role. `handlers` maps event names to functions; the special
// "connect" handler also runs after every reconnect, to catch up on missed updates.
const useSocket = (role, handlers) => {
  const latest = useRef(handlers);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const socket = io(BASE_URL, { auth: { token: localStorage.getItem(tokenKey[role]), role } });
    socket.on("connect", () => {
      setConnected(true);
      latest.current.connect?.();
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));
    socket.onAny((event, data) => latest.current[event]?.(data));
    return () => socket.disconnect();
  }, [role]);

  return connected;
};

export default useSocket;
