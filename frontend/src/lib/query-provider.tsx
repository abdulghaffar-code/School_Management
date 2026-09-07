"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { API_BASE_URL } from "@/lib/api-client";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  // One QueryClient per browser session (not per render) — created inside
  // useState's lazy initializer so it survives re-renders but never leaks
  // across users on the server (irrelevant here since this app is fully
  // client-rendered, but it's the correct pattern regardless).
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  // Site-wide live updates: the backend broadcasts one "data:changed" event
  // over Socket.IO after *any* create/update/delete anywhere (see
  // backend/src/config/prisma.js + realtime/socket.js) — no per-resource
  // wiring here, just wipe the whole cache so every screen currently on
  // display refetches with whatever filters it already has. A mutation
  // made in this same tab already invalidates its own specific keys for
  // an instant local update; this is what makes *other* tabs/users see it
  // too, without anyone hitting refresh.
  useEffect(() => {
    // Same-origin proxy (production): API_BASE_URL is "/api", so the
    // socket must connect to this origin and rely on next.config rewrites
    // to forward /api/socket.io to the backend — io() with no origin
    // defaults to the current location. Dev uses the absolute backend URL.
    const socket = io(API_BASE_URL.startsWith("/") ? undefined : API_BASE_URL.replace(/\/api\/?$/, ""), {
      path: "/api/socket.io",
      withCredentials: true,
    });
    socket.on("data:changed", () => client.invalidateQueries());
    // Expected before login (no accessToken cookie yet) and while logged
    // out — socket.io-client keeps retrying on its own, so once a session
    // starts the very next reconnect attempt picks up the fresh cookie.
    // Just needs a listener so it doesn't surface as an unhandled error.
    socket.on("connect_error", () => {});
    return () => {
      socket.close();
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
