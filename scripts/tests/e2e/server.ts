import { spawn, type ChildProcess } from "child_process";
import { existsSync, unlinkSync, writeFileSync } from "fs";
import { join } from "path";

const ROOT = join(import.meta.dirname, "..", "..", "..");

export type TestServer = {
  baseUrl: string;
  dbPath: string;
  restart: () => Promise<void>;
  stop: () => Promise<void>;
};

export const E2E_ADMIN_KEY = "e2e harbor master key";

type TestServerOptions = {
  // Whether Fleet Voyage is switched on for this instance. Always set
  // explicitly (never inherited) so a developer's own .env cannot change
  // which build the scenarios run against.
  fleet?: boolean;
  // Defaults to E2E_PORT or 2299, so a second instance can be brought up
  // alongside the first.
  port?: number;
};

function waitForServer(
  url: string,
  startupLog: string[],
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tick = async () => {
      // A busy port can already serve a perfectly healthy, unrelated app.
      // Probe only after this child confirms that it bound its own listener.
      const output = startupLog.join("");
      if (output.includes("EADDRINUSE")) {
        reject(new Error(`Test server address already in use at ${url}`));
        return;
      }
      if (output.includes(`ready on ${url}`)) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            resolve();
            return;
          }
        } catch {
          // Not up yet.
        }
      }
      if (Date.now() > deadline) {
        reject(new Error(`Server at ${url} did not become ready in time`));
        return;
      }
      setTimeout(tick, 300);
    };
    tick();
  });
}

export async function startTestServer(
  options: TestServerOptions = {},
): Promise<TestServer> {
  const port = options.port ?? (Number(process.env.E2E_PORT) || 2299);
  const dbPath = join(
    ROOT,
    "prisma",
    `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`,
  );
  const databaseUrl = `file:${dbPath}`;
  // Every way out removes the file, a failed start included. Cleaning up only
  // in stop() left a stray database under prisma/ whenever the schema push
  // failed or the server never came up, since stop() is never handed back in
  // either case.
  const removeDatabase = () => {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) {
      const p = dbPath + suffix;
      if (existsSync(p)) unlinkSync(p);
    }
  };

  // Prisma's SQLite schema engine can fail to open a missing file. Reserve
  // it exclusively so schema push only ever runs against our empty database.
  writeFileSync(dbPath, "", { flag: "wx" });
  // Fresh schema on the fresh file. --url overrides prisma.config.ts's own
  // DATABASE_URL read directly, rather than relying on env var precedence
  // over whatever prisma.config.ts's process.loadEnvFile() picks up.
  await new Promise<void>((resolve, reject) => {
    const push = spawn(
      "npx",
      ["prisma", "db", "push", "--accept-data-loss", "--url", databaseUrl],
      {
        cwd: ROOT,
        env: { ...process.env, DATABASE_URL: databaseUrl },
        stdio: "pipe",
      },
    );
    let stderr = "";
    push.stderr.on("data", (d) => (stderr += d.toString()));
    push.on("exit", (code) => {
      if (code === 0) resolve();
      else {
        removeDatabase();
        reject(new Error(`prisma db push failed (${code}): ${stderr}`));
      }
    });
  });

  // Own the actual server process, so a restart cannot leave an npm or
  // tsx grandchild listening on the old port with its memory intact.
  const baseUrl = `http://localhost:${port}`;
  let child: ChildProcess;
  async function halt() {
    if (child.exitCode !== null || child.signalCode !== null) return;
    await new Promise<void>((resolve) => {
      const force = setTimeout(() => child.kill("SIGKILL"), 6000);
      child.once("exit", () => {
        clearTimeout(force);
        resolve();
      });
      child.kill();
    });
  }

  async function launch() {
    child = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
      cwd: ROOT,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        PORT: String(port),
        NODE_ENV: "development",
        ADMIN_KEY: E2E_ADMIN_KEY,
        FLEET_ENABLED: options.fleet ? "1" : "0",
      },
      stdio: "pipe",
    });
    const startupLog: string[] = [];
    child.stdout?.on("data", (d) => startupLog.push(d.toString()));
    child.stderr?.on("data", (d) => startupLog.push(d.toString()));
    try {
      await waitForServer(baseUrl, startupLog, 30_000);
    } catch (err) {
      await halt();
      removeDatabase();
      throw new Error(
        `${(err as Error).message}\n=== server output ===\n${startupLog.join("")}`,
      );
    }
  }

  await launch();
  return {
    baseUrl,
    dbPath,
    async restart() {
      await halt();
      await launch();
    },
    async stop() {
      await halt();
      removeDatabase();
    },
  };
}
