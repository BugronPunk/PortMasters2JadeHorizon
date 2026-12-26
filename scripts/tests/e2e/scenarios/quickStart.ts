import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername, type RoomSummary } from "../api";
import { atMarket, lockInBoon, openAuthedPage } from "../browser";
import { aboard, heard } from "./fairDealing";
import {
  QUICK_START_ROOM_CAP,
  QUICK_START_ROOM_NAME,
} from "../../../../src/lib/game/quickStart";

type QuickStartResponse =
  | { status: "idle" }
  | { status: "waiting" }
  | { status: "matched"; room: RoomSummary };

async function leaveRoom(client: TestClient, roomId: string) {
  await client.post(`/api/rooms/${roomId}/leave`).catch(() => {});
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: Quick Start Match queues and seats solo captains");

  const a = new TestClient(baseUrl);
  await a.register(uniqueUsername("quickA"), "testpass123", "Queue Alpha");
  const b = new TestClient(baseUrl);
  await b.register(uniqueUsername("quickB"), "testpass123", "Queue Beta");
  const c = new TestClient(baseUrl);
  await c.register(uniqueUsername("quickC"), "testpass123", "Queue Gamma");
  const d = new TestClient(baseUrl);
  await d.register(uniqueUsername("quickD"), "testpass123", "Queue Delta");
  const e = new TestClient(baseUrl);
  await e.register(uniqueUsername("quickE"), "testpass123", "Queue Echo");

  let pairedRoomId = "";

  await test("one waiting captain waits, and a second captain pairs into a fresh public harbor", async () => {
    const first = await a.post<QuickStartResponse>("/api/quickstart");
    assertEqual(
      first.status,
      "waiting",
      "expected the first captain to wait when no public harbor is open",
    );
    const second = await b.post<QuickStartResponse>("/api/quickstart");
    assert(second.status === "matched", "expected the second captain to match");
    if (second.status !== "matched") return;
    const room = second.room;
    pairedRoomId = room.id;
    assertEqual(room.isPublic, true, "expected a public harbor");
    assertEqual(room.started, false, "expected an unstarted harbor");
    assertEqual(
      room.name,
      QUICK_START_ROOM_NAME,
      "expected the Quick Start Harbor name",
    );
    assertEqual(room.host.id, a.user!.id, "expected the first waiter to host");
    assertEqual(room.memberCount, 2, "expected both captains seated");
    assert(
      room.members.some((m) => m.id === b.user!.id),
      "expected the second captain in the roster",
    );
    const pollA = await a.get<QuickStartResponse>("/api/quickstart");
    assert(
      pollA.status === "matched",
      "expected the first captain to see the match",
    );
    if (pollA.status === "matched") {
      assertEqual(
        pollA.room.id,
        room.id,
        "expected both captains in the same harbor",
      );
    }
    const listed = await a.get<{ rooms: RoomSummary[] }>("/api/rooms");
    assert(
      listed.rooms.some((r) => r.id === room.id),
      "expected the fresh harbor to appear in the public list",
    );
  });

  await test("the queue fills an open harbor up to four captains and then waits", async () => {
    const third = await c.post<QuickStartResponse>("/api/quickstart");
    assert(third.status === "matched", "expected the third captain to match");
    if (third.status === "matched") {
      assertEqual(third.room.id, pairedRoomId, "expected the same open harbor");
      assertEqual(third.room.memberCount, 3, "expected three captains");
    }
    const fourth = await d.post<QuickStartResponse>("/api/quickstart");
    assert(fourth.status === "matched", "expected the fourth captain to match");
    if (fourth.status === "matched") {
      assertEqual(
        fourth.room.id,
        pairedRoomId,
        "expected the same open harbor",
      );
      assertEqual(
        fourth.room.memberCount,
        QUICK_START_ROOM_CAP,
        "expected the harbor at its cap",
      );
    }
    const fifth = await e.post<QuickStartResponse>("/api/quickstart");
    assertEqual(
      fifth.status,
      "waiting",
      "expected a fifth captain not to enter a full harbor",
    );
    await e.delete("/api/quickstart");
    const after = await e.get<QuickStartResponse>("/api/quickstart");
    assertEqual(
      after.status,
      "idle",
      "expected cancel to clear the queue spot",
    );
  });

  const waitingTab = await openAuthedPage(baseUrl, e);
  try {
    await test("the Lobby button shows waiting and cancels", async () => {
      const waitButton = waitingTab.page.getByRole("button", {
        name: /^Quick Start/,
      });
      await waitButton.waitFor({ state: "visible", timeout: 10_000 });
      await waitButton.click();
      await waitingTab.page
        .getByText("Searching for an open harbor or another waiting captain…", {
          exact: true,
        })
        .waitFor({ state: "visible", timeout: 10_000 });
      assertEqual(
        await waitingTab.page.locator('[data-quick-start="waiting"]').count(),
        1,
        "expected the queue panel in its waiting state",
      );
      const { page } = waitingTab;
      const cancel = page.getByRole("button", { name: "Cancel" });
      let release!: () => void;
      const hold = new Promise<void>((resolve) => (release = resolve));
      await page.route("**/api/quickstart", async (route) => {
        if (route.request().method() === "DELETE") await hold;
        await route.continue();
      });
      const pending = page.waitForRequest(
        (r) => r.url().endsWith("/api/quickstart") && r.method() === "DELETE",
      );
      try {
        await cancel.click();
        await pending;
        assert(
          await waitButton.isDisabled(),
          "cannot requeue during cancellation",
        );
        assertEqual(
          (await e.get<QuickStartResponse>("/api/quickstart")).status,
          "waiting",
          "cancel is still pending",
        );
      } finally {
        release();
      }
      await waitingTab.page
        .locator('[data-quick-start="idle"]')
        .waitFor({ state: "visible", timeout: 10_000 });
      assertEqual(
        (await e.get<QuickStartResponse>("/api/quickstart")).status,
        "idle",
        "server released the seat",
      );
    });
  } finally {
    await waitingTab.context.close().catch(() => {});
  }

  const host = new TestClient(baseUrl);
  await host.register(uniqueUsername("quickHost"), "testpass123", "Open Host");
  const { room: openRoom } = await host.createRoom({
    name: "Open Berth",
    isPublic: true,
    mode: "classic",
  });
  const h = new TestClient(baseUrl);
  await h.register(uniqueUsername("quickH"), "testpass123", "Queue Hotel");
  const browseTab = await openAuthedPage(baseUrl, h);
  try {
    await test("the Lobby button enters an existing open public harbor with room", async () => {
      const button = browseTab.page.getByRole("button", {
        name: /^Quick Start/,
      });
      await button.waitFor({ state: "visible", timeout: 10_000 });
      await button.click();
      await browseTab.page
        .getByText("Open Berth", { exact: true })
        .first()
        .waitFor({ state: "visible", timeout: 10_000 });
      const active = await h.get<{ room: RoomSummary | null }>(
        "/api/rooms/active",
      );
      assertEqual(
        active.room?.id,
        openRoom.id,
        "expected the matched captain to enter the open harbor",
      );
      assertEqual(
        active.room?.memberCount,
        2,
        "expected the captain seated in the harbor",
      );
    });
  } finally {
    await browseTab.context.close().catch(() => {});
  }

  // Leave every harbor so the rest of the suite sees a clean tide.
  await leaveRoom(a, pairedRoomId);
  await leaveRoom(b, pairedRoomId);
  await leaveRoom(c, pairedRoomId);
  await leaveRoom(d, pairedRoomId);
  await leaveRoom(h, openRoom.id);
  await leaveRoom(host, openRoom.id);

  await test("cancelling an unseen match lets the next host sail with a new captain", async () => {
    const waiting = await openAuthedPage(baseUrl, a);
    const tabs = [waiting];
    let roomId = "";
    try {
      // Hold the first captain at the Cancel button while the second joins.
      // The pairing and cancellation both go through the real queue.
      await waiting.page.route("**/api/quickstart", (route) =>
        route.request().method() === "GET" ? route.abort() : route.continue(),
      );
      await waiting.page.getByRole("button", { name: /^Quick Start/ }).click();
      const cancel = waiting.page.getByRole("button", { name: "Cancel" });
      await cancel.waitFor({ timeout: 8000 });
      const paired = await b.post<QuickStartResponse>("/api/quickstart");
      assert(paired.status === "matched", "second captain paired");
      roomId = paired.room.id;
      assertEqual(
        paired.room.host.id,
        a.user!.id,
        "first waiter owns the reservation",
      );
      const successor = await openAuthedPage(baseUrl, b);
      tabs.push(successor);
      await successor.page
        .getByRole("button", { name: /Waiting for the host/ })
        .waitFor({ timeout: 8000 });
      const cancelled = waiting.page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/quickstart") &&
          r.request().method() === "DELETE",
      );
      await cancel.click();
      assert((await cancelled).ok(), "cancel reached the queue");
      const active = await a.get<{ room: RoomSummary | null }>(
        "/api/rooms/active",
      );
      assertEqual(active.room, null, "cancelled captain no longer owns a seat");

      const joined = await c.post<QuickStartResponse>("/api/quickstart");
      assert(
        joined.status === "matched" && joined.room.id === roomId,
        "same harbor",
      );
      assertEqual(
        joined.room.host.id,
        b.user!.id,
        "remaining captain takes command",
      );
      const newcomer = await openAuthedPage(baseUrl, c);
      tabs.push(newcomer);
      // Both guests joined through sockets. A stale queue cancellation from
      // another tab must leave their live seats alone.
      await b.delete("/api/quickstart");
      await c.delete("/api/quickstart");
      await successor.page
        .getByRole("button", { name: /^Set sail with 2/ })
        .click({ timeout: 8000 });
      for (const { page } of [successor, newcomer]) await lockInBoon(page);
      for (const { page } of [successor, newcomer])
        await atMarket(page).waitFor({ timeout: 8000 });
    } finally {
      for (const tab of tabs) await tab.context.close();
      if (roomId)
        for (const captain of [a, b, c]) await leaveRoom(captain, roomId);
    }
  });

  await test("joining by code keeps the seat when the Lobby cancels an unseen match", async () => {
    // The GET reaches the queue, but its reply and the new room's socket
    // join are both delayed until after the Lobby's cleanup DELETE.
    let release!: () => void;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { page, context } = await openAuthedPage(
      baseUrl,
      b,
      undefined,
      async (p) => {
        await p.routeWebSocket(/\/socket\.io\//, (client) => {
          const server = client.connectToServer();
          client.onMessage(async (message) => {
            if (
              typeof message === "string" &&
              message.startsWith('42["room:join"')
            )
              await hold;
            server.send(message);
          });
        });
        await p.route("**/api/quickstart", async (route) => {
          if (route.request().method() !== "GET") return route.continue();
          const response = await route.fetch();
          await hold;
          await route.fulfill({ response });
        });
      },
    );
    let roomId = "";
    try {
      await page.getByRole("button", { name: /^Quick Start/ }).click();
      await page
        .getByRole("button", { name: "Cancel" })
        .waitFor({ timeout: 8000 });
      const { room } = await a.createRoom({
        name: "Manual entry",
        isPublic: true,
      });
      roomId = room.id;
      for (let n = 0; n < 60 && !(await b.getActiveRoom()).room; n++)
        await page.waitForTimeout(100);
      assertEqual(
        (await b.getActiveRoom()).room?.id,
        roomId,
        "poll reserved the same seat",
      );
      await page.getByRole("button", { name: "Join with a code" }).click();
      await page.getByPlaceholder("ABCDEF").fill(room.code);
      const cancelled = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/quickstart") &&
          r.request().method() === "DELETE",
      );
      await page.locator('button[type="submit"]').click();
      assert((await cancelled).ok(), "Lobby cancelled the pending search");
      assertEqual(
        (await b.getActiveRoom()).room?.id,
        roomId,
        "manual code entry kept its seat",
      );
      release();
      await page
        .getByRole("button", { name: /Waiting for the host/ })
        .waitFor({ timeout: 8000 });
    } finally {
      release();
      await context.close();
      if (roomId)
        for (const captain of [a, b]) await leaveRoom(captain, roomId);
    }
  });

  await test("a manual join by ID survives delayed queue cancellation after launch", async () => {
    const pending = await b.post<QuickStartResponse>("/api/quickstart");
    assertEqual(pending.status, "waiting", "captain queued");
    const { room } = await a.createRoom({
      name: "Late cancellation",
      isPublic: true,
    });
    const socket = await aboard(baseUrl, a, room.id);
    try {
      const match = await b.get<QuickStartResponse>("/api/quickstart");
      assert(
        match.status === "matched" && match.room.id === room.id,
        "poll reserved the same seat",
      );
      await b.post(`/api/rooms/${room.id}/join`);
      const begun = heard(socket, "room:started");
      socket.emit("room:start", { roomId: room.id });
      await begun;
      await b.delete("/api/quickstart");
      const active = await b.getActiveRoom();
      assertEqual(active.room?.id, room.id, "manual ID entry kept its seat");
      assert(
        active.room?.started === true && active.room.memberCount === 2,
        "both captains still sailing",
      );
    } finally {
      socket.disconnect();
      for (const captain of [a, b]) await leaveRoom(captain, room.id);
    }
  });

  await test("signing out while waiting clears the queue before the next captain arrives", async () => {
    const pending = await a.post<QuickStartResponse>("/api/quickstart");
    assertEqual(pending.status, "waiting", "first captain queued");
    await a.post("/api/auth/logout");
    try {
      const next = await b.post<QuickStartResponse>("/api/quickstart");
      assertEqual(
        next.status,
        "waiting",
        "signed-out captain cannot host a new match",
      );
      assertEqual((await b.getActiveRoom()).room, null, "no new seat created");
    } finally {
      await b.delete("/api/quickstart");
    }
  });
}
