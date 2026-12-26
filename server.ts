import { createServer } from "http";
import next from "next";
import { attachRealtime } from "./src/server/realtime";

process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
});

const port = Number(process.env.PORT) || 2232;
const dev = process.env.NODE_ENV !== "production";

const app = next({ dev });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const httpServer = createServer((req, res) => handle(req, res));
    const io = attachRealtime(httpServer);

    let shuttingDown = false;
    const shutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`> Received ${signal}, shutting down gracefully...`);
      io.close(() => process.exit(0));
      // Force exit if lingering keepalive sockets refuse to close within 5s.
      setTimeout(() => process.exit(0), 5000).unref();
    };
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));

    httpServer.once("error", (error) => {
      console.error(error);
      process.exit(1);
    });
    httpServer.listen(port, () => {
      console.log(
        `> PortMasters 2: Jade Horizon ready on http://localhost:${port}`,
      );
    });
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
