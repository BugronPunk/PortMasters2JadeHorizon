// =====================================================================
// [MANIFEST 17: Quick Start Match] The live queue, end to end.
//
// Runs first against a fresh instance so no other scenario's open public
// room is sitting on the tide. Proves the queue waits alone, pairs two
// waiting captains into a fresh public harbor through the ordinary join
// flow, prefers an existing open harbor with room, stops at four captains,
// cancels cleanly, and that the Lobby's button drives both the waiting
// state and entering a matched harbor.
// =====================================================================
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername, type RoomSummary } from "../api";
import { openAuthedPage } from "../browser";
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
        name: "Quick Start Match",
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
      await waitingTab.page.getByRole("button", { name: "Cancel" }).click();
      await waitingTab.page
        .locator('[data-quick-start="idle"]')
        .waitFor({ state: "visible", timeout: 10_000 });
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
        name: "Quick Start Match",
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
}
