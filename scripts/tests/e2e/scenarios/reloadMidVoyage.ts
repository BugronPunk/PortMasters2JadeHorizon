import type { LogLine } from "../../../../src/lib/game/logEntry";
import { suite, test, assert } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { atStep, openAuthedPage } from "../browser";
import { aboard, heard } from "./fairDealing";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";
import { hireWorker } from "../../../../src/lib/game/engine";

const DISTINCTIVE_GOLD = 73311;

function buildMidVoyageState(): GameState {
  const logs: LogLine[] = [];
  const g = createInitialGameState(0, 1, 0, "open_waters");
  g.currentRound = 6;
  g.phase = "worker_mgmt";
  g.money = DISTINCTIVE_GOLD;
  g.score = 42;
  hireWorker(g, "weaver", logs);
  return g;
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: mid voyage state survives a full page reload");

  const client = new TestClient(baseUrl);
  await client.register(
    uniqueUsername("reload"),
    "testpass123",
    "Reload Captain",
  );
  const { room } = await client.createRoom({
    name: "Reload Room",
    difficulty: "open_waters",
  });
  await client.putGameState(room.id, buildMidVoyageState());

  const { context, page } = await openAuthedPage(baseUrl, client);
  try {
    await test("initial load renders the saved round and funds", async () => {
      const body = await page.textContent("body");
      assert(
        !!body && body.includes("6 of 12"),
        "expected round 6 of 12 (open_waters) to render on first load",
      );
      assert(
        !!body && body.includes(String(DISTINCTIVE_GOLD)),
        "expected the saved Gold figure to render on first load",
      );
    });

    await test("reloading the tab preserves the same state rather than resetting", async () => {
      await page.reload({ waitUntil: "networkidle" });
      await page.waitForTimeout(1000);
      const body = await page.textContent("body");
      assert(
        !!body && body.includes("6 of 12"),
        "expected round 6 of 12 to survive a reload instead of resetting to a fresh voyage",
      );
      assert(
        !!body && body.includes(String(DISTINCTIVE_GOLD)),
        "expected Gold to survive a reload instead of resetting to the starting amount",
      );
      assert(
        await atStep(page, "The workshops").isVisible(),
        "expected the worker_mgmt phase to survive a reload",
      );
    });
  } finally {
    await context.close();
  }

  await test("a restart while loading supersedes the previous voyage's delayed response", async () => {
    const host = new TestClient(baseUrl);
    const guest = new TestClient(baseUrl);
    await host.register(uniqueUsername("restart"), "testpass123");
    await guest.register(uniqueUsername("reload"), "testpass123");
    const { room } = await host.createRoom({
      name: "Restart during reload",
      mode: "classic",
    });
    const roomId = room.id;
    await guest.joinRoomByCode(room.code);
    const socket = await aboard(baseUrl, host, roomId);
    try {
      const started = heard(socket, "room:started");
      socket.emit("room:start", { roomId });
      await started;
      const prior = createInitialGameState();
      prior.phase = 3;
      prior.currentRound = 3;
      prior.pirateAttackResolved = true;
      prior.saveRevision = 13;
      await guest.putGameState(roomId, prior);
      const { context, page } = await openAuthedPage(baseUrl, guest);
      let release!: () => void;
      const hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      try {
        await page.locator('[data-step="3:3"]').waitFor({ timeout: 8000 });
        let captured = false;
        const events = new Set<string>();
        page.on("websocket", (ws) =>
          ws.on("framereceived", ({ payload }) => {
            const event = /^42\["([^"]+)"/.exec(String(payload));
            if (event) events.add(event[1]);
          }),
        );
        await page.route("**/api/game/state**", async (route) => {
          if (
            route.request().method() !== "GET" ||
            events.has("room:restarted")
          )
            return route.continue();
          const response = await route.fetch();
          captured = true;
          await hold;
          await route.fulfill({ response });
        });
        await page.reload({ waitUntil: "domcontentloaded" });
        for (
          let i = 0;
          i < 160 && !(captured && events.has("phase:ready_update"));
          i++
        )
          await page.waitForTimeout(50);
        assert(
          captured && events.has("phase:ready_update"),
          "guest joined with the prior save still in flight",
        );
        const restarted = heard(socket, "room:restarted");
        socket.emit("room:restart", { roomId, voyageEpoch: 0 });
        await restarted;
        const again = heard(socket, "room:started");
        socket.emit("room:start", { roomId, voyageEpoch: 1 });
        await again;
        for (let i = 0; i < 160 && !events.has("room:started"); i++)
          await page.waitForTimeout(50);
        assert(
          events.has("room:restarted") && events.has("room:started"),
          "guest heard both events before the delayed response",
        );
        const saved = page.waitForResponse(
          (r) =>
            r.url().endsWith("/api/game/state") &&
            r.request().method() === "PUT" &&
            r.request().postDataJSON().data.voyageEpoch === 1 &&
            r.ok(),
          { timeout: 8000 },
        );
        release();
        await saved;
        await page.locator('[data-step="5:1"]').waitFor({ timeout: 8000 });
      } finally {
        release();
        await context.close();
      }
    } finally {
      socket.disconnect();
    }
  });
}
