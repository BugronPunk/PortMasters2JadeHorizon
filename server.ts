// =====================================================================
// PortMasters 2: Jade Horizon: app entry point
// A custom server so the Next.js app and the Socket.IO realtime layer
// share one HTTP server, one port, and one process, locally and in
// production. Run via `npm run dev` (local) or `npm run start` (after
// `npm run build`).
// =====================================================================
import { createServer } from "http";
import next from "next";
import { attachRealtime } from "./src/server/realtime";

// One rejected socket event must never take every open voyage down with it.
// Handlers that can fail already report to their own client where they can;
// this is the last line of defense for anything that slips through. The
// process stays up and keeps serving the rooms it still holds.
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
});

// 2232 locally so the whole app (website + realtime) is reachable through one
// port, suitable for a single ngrok tunnel. Railway assigns PORT itself in
// production, which overrides this.
const port = Number(process.env.PORT) || 2232;
const dev = process.env.NODE_ENV !== "production";

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  const io = attachRealtime(httpServer);

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`> Received ${signal}, shutting down gracefully...`);
    io.close(() => {
      httpServer.close(() => {
        process.exit(0);
      });
    });
    // Force exit if lingering keepalive sockets refuse to close within 5s.
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  httpServer.listen(port, () => {
    console.log(
      `> PortMasters 2: Jade Horizon ready on http://localhost:${port}`,
    );
  });
});
