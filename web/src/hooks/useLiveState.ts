import { useEffect, useRef, useState } from "react";
import type { LiveSnapshot } from "../api/types";

export type ConnectionStatus = "connecting" | "live" | "reconnecting" | "offline";

export function useLiveState() {
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const retry = useRef(0);
  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
    let socket: WebSocket | null = null;
    let timer: number | undefined;

    const connect = () => {
      if (closed.current) return;
      setStatus(retry.current === 0 ? "connecting" : "reconnecting");
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${proto}://${window.location.host}/ws`);
      socket.onopen = () => {
        retry.current = 0;
        setStatus("live");
      };
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as LiveSnapshot;
          if (data.type === "snapshot") {
            setSnapshot(data);
          }
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = () => {
        if (closed.current) return;
        setStatus("reconnecting");
        const delay = Math.min(8000, 500 * 2 ** retry.current);
        retry.current += 1;
        timer = window.setTimeout(connect, delay);
      };
      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();
    return () => {
      closed.current = true;
      if (timer) window.clearTimeout(timer);
      socket?.close();
      setStatus("offline");
    };
  }, []);

  return { snapshot, status };
}
