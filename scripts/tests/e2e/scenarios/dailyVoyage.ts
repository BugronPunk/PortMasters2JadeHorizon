// =====================================================================
// [HORIZON 10] The Daily Voyage: one seeded voyage a day, one attempt.
//
// The pure suite proves the day's rotation, rank order, and reproducibility.
// This scenario drives the same day through the real API, a real socket, and
// a real browser: the lobby card, the attempt row, the refused second start,
// the refused restart, live progress on the board, the completion write, and
// the endgame panel that replaces the restart button.
// =====================================================================
import { io, type Socket } from "socket.io-client";
import type { Page } from "playwright";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername, statusOf } from "../api";
import { atStep, openAuthedPage } from "../browser";
import { SESSION_COOKIE_NAME } from "../../../../src/lib/auth";
import type { OriginId } from "../../../../src/lib/game/constants";
import { utcDayKey } from "../../../../src/lib/game/checkin";
import { dailyDateLabel, dailyVoyageFor } from "../../../../src/lib/game/daily";
import { createInitialGameState } from "../../../../src/lib/game/types";
import type { DailyResponse } from "../../../../src/lib/api";

// The day's Captain Origin can be the Pilgrim, whose voyage opens on a curio
// draft before the first Sea Chart. Waits for whichever opening the day has
// and, on a Pilgrim day, takes the first curio (or passes an empty tray), so
// the chart opens just as it does for every other origin.
async function reachSeaChart(page: Page) {
  const chart = atStep(page, "The Sea Chart");
  const take = page.getByRole("button", { name: /Take this Curio/i }).first();
  const pass = page.getByRole("button", { name: /Continue to the Sea Chart/i });
  await chart.or(take).or(pass).first().waitFor({ timeout: 30_000 });
  if (await take.isVisible()) await take.click();
  else if (await pass.isVisible()) await pass.click();
  await chart.waitFor({ timeout: 30_000 });
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  timeoutMs = 5_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload: T) => {
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

async function openSocket(
  baseUrl: string,
  client: TestClient,
): Promise<Socket> {
  const socket = io(baseUrl, {
    transports: ["websocket"],
    reconnection: false,
    extraHeaders: {
      Cookie: `${SESSION_COOKIE_NAME}=${client.sessionToken}`,
    },
  });
  await waitForEvent(socket, "auth:ok");
  return socket;
}

async function waitForDaily(
  client: TestClient,
  done: (daily: DailyResponse) => boolean,
  timeoutMs = 10_000,
): Promise<DailyResponse> {
  const deadline = Date.now() + timeoutMs;
  let last = await client.getDaily();
  while (!done(last)) {
    if (Date.now() > deadline) {
      throw new Error("Timed out waiting for the daily result to settle");
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
    last = await client.getDaily();
  }
  return last;
}

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: the Daily Voyage is one seeded attempt a day");

  const captain = new TestClient(baseUrl);
  const displayName = "Daily Captain";
  await captain.register(uniqueUsername("daily"), "testpass123", displayName);
  const dayKey = utcDayKey();
  const voyage = dailyVoyageFor(dayKey);

  await test("a fresh captain sees the day, its waters, and its first Assessment", async () => {
    const daily = await captain.getDaily();
    assertEqual(daily.dayKey, dayKey, "expected the server's UTC day key");
    assertEqual(
      daily.label,
      dailyDateLabel(dayKey),
      "expected the day's label",
    );
    assertEqual(
      daily.difficulty,
      voyage.difficulty,
      "expected the day's waters",
    );
    assertEqual(daily.origin.id, voyage.origin, "expected the day's origin");
    assertEqual(daily.seedBase, voyage.seedBase, "expected the day's seed");
    assertEqual(daily.canStart, true, "expected the day to be open");
    assertEqual(daily.canResume, false, "expected nothing to resume yet");
    assertEqual(daily.attemptUsed, false, "expected no attempt yet");
    assertEqual(daily.completed, false, "expected no finished attempt");
    assertEqual(daily.roomId, null, "expected no daily room yet");
    assertEqual(daily.progress, null, "expected no progress yet");
    assertEqual(daily.board.length, 0, "expected an empty board");
    assert(daily.firstAssessment !== null, "expected the first Assessment");
    assert(
      daily.firstAssessment.description.startsWith("Tribute:") ||
        daily.firstAssessment.description.startsWith("Levy:") ||
        daily.firstAssessment.description.startsWith("Feat:"),
      "expected a readable demand",
    );
    assert(
      daily.firstAssessment.edict.name.length > 0,
      "expected the first Assessment's edict",
    );
  });

  let roomId = "";
  await test("starting the day creates one private Horizon Voyage", async () => {
    const { room } = await captain.startDaily();
    roomId = room.id;
    assertEqual(room.mode, "horizon", "expected a Horizon Voyage");
    assertEqual(room.solo, true, "expected a solo voyage");
    assertEqual(room.isPublic, false, "expected a private voyage");
    assertEqual(room.dailyKey, dayKey, "expected the room to carry the day");
    assertEqual(room.seal, 0, "expected no seal on a daily");
    assertEqual(room.sharedChart, false, "expected a personal chart");
    assertEqual(
      room.difficulty,
      voyage.difficulty,
      "expected the day's waters",
    );
    assertEqual(room.origin, voyage.origin, "expected the day's origin");
    assertEqual(
      room.name,
      voyage.name,
      "expected the room to be named for the day",
    );

    const daily = await captain.getDaily();
    assertEqual(daily.attemptUsed, true, "expected the attempt row");
    assertEqual(daily.canStart, false, "expected the day to be closed");
    assertEqual(daily.canResume, true, "expected the room to be resumable");
    assertEqual(daily.roomId, room.id, "expected the created room");
    assertEqual(daily.progress?.legsCleared, 0, "expected no legs yet");
    assertEqual(daily.progress?.reputation, 0, "expected no Reputation yet");
    assertEqual(daily.progress?.gold, 0, "expected no Gold yet");
    assertEqual(daily.progress?.completed, false, "expected an open attempt");
    assertEqual(daily.board.length, 1, "expected the captain's own row");
    assertEqual(daily.board[0].isMe, true, "expected the row to be mine");
    assertEqual(daily.board[0].rank, 1, "expected rank one");
    assertEqual(
      daily.board[0].displayName,
      displayName,
      "expected the captain's name on the board",
    );
  });

  await test("a second start is refused and points back at the attempt", async () => {
    let message = "";
    try {
      await captain.startDaily();
    } catch (err) {
      message = (err as Error).message;
    }
    assert(message.includes("409"), `expected a 409, got ${message}`);
    assert(
      message.includes("under way"),
      `expected the attempt to be named, got ${message}`,
    );
    assertEqual(
      await statusOf(captain.startDaily()),
      409,
      "expected every later start to be refused",
    );
    const daily = await captain.getDaily();
    assertEqual(
      daily.canResume,
      true,
      "expected the attempt to stay resumable",
    );
    assertEqual(daily.canStart, false, "expected the day to stay closed");
  });

  suite("E2E: the Lobby card starts and resumes the day");
  const visitor = new TestClient(baseUrl);
  await visitor.register(
    uniqueUsername("dailyvisit"),
    "testpass123",
    "Daily Visitor",
  );
  let session = await openAuthedPage(baseUrl, visitor);
  try {
    await test("a captain with no voyage sees the day's card and board", async () => {
      const card = session.page.locator("[data-daily-card]");
      await card.waitFor({ timeout: 15_000 });
      const text = await card.textContent();
      assert(
        !!text && text.includes(dailyDateLabel(dayKey)),
        "expected the card to name the day",
      );
      assert(
        !!text && text.includes("one attempt"),
        "expected the card to note the one attempt",
      );
      assert(
        !!text && text.includes("Daily Voyage"),
        "expected the card to name the day's voyage",
      );
      await session.page.getByRole("button", { name: /Board/i }).click();
      await session.page
        .getByText("The Daily Board", { exact: true })
        .waitFor({ timeout: 5_000 });
      const boardText = await session.page.textContent("body");
      assert(
        !!boardText &&
          boardText.includes(
            "No captains you have sailed with have posted a result today.",
          ),
        "expected an empty board on a fresh day",
      );
      await session.page.keyboard.press("Escape");
    });

    await test("the card's start button sails the day through the real client", async () => {
      await session.page
        .getByRole("button", { name: /Sail Today's Voyage/i })
        .click();
      await reachSeaChart(session.page);
      const daily = await visitor.getDaily();
      assertEqual(
        daily.attemptUsed,
        true,
        "expected the client to use the day",
      );
      assertEqual(daily.canStart, false, "expected the day to close");
      assertEqual(daily.canResume, true, "expected the room to be resumable");
      const active = await visitor.getActiveRoom();
      assertEqual(
        active.room?.id,
        daily.roomId,
        "expected the daily to be active",
      );
      const body = await session.page.textContent("body");
      assert(
        !!body && body.includes(voyage.name),
        "expected the day's voyage name on screen",
      );
    });
  } finally {
    await session.context.close().catch(() => {});
  }

  // A second room, joined after the daily, is what the root page restores
  // first (see /api/rooms/active). Leaving it is the ordinary way back to the
  // Lobby while the day's seat stays put, so the daily card's resume path is
  // exercised exactly as a captain would reach it.
  const rest = await captain.createRoom({
    name: "Tide Rest Harbor",
    difficulty: "open_waters",
    mode: "classic",
  });
  session = await openAuthedPage(baseUrl, captain);
  try {
    await test("leaving another harbor returns to a resumable daily card", async () => {
      const body = await session.page.textContent("body");
      assert(
        !!body && body.includes("Tide Rest Harbor"),
        "expected the new room to be restored first",
      );
      await session.page
        .getByRole("button", { name: "Leave", exact: true })
        .click();
      const card = session.page.locator("[data-daily-card]");
      await card.waitFor({ timeout: 15_000 });
      await session.page
        .getByRole("button", { name: /Resume today's voyage/i })
        .click();
      await reachSeaChart(session.page);
      const after = await captain.getDaily();
      assertEqual(after.roomId, roomId, "expected the day's own room");
      assertEqual(rest.room.id !== roomId, true, "expected two distinct rooms");
    });
  } finally {
    await session.context.close().catch(() => {});
  }

  await test("the server refuses to restart a Daily Voyage", async () => {
    const socket = await openSocket(baseUrl, captain);
    try {
      const joined = waitForEvent(socket, "room:members");
      socket.emit("room:join", { roomId });
      await joined;
      let restarted = false;
      socket.once("room:restarted", () => {
        restarted = true;
      });
      const error = waitForEvent<{ error: string }>(socket, "room:error");
      socket.emit("room:restart", { roomId });
      const refused = await error;
      assert(
        refused.error.includes("one attempt"),
        `expected a one attempt refusal, got ${refused.error}`,
      );
      assert(
        refused.error.includes("resumed"),
        `expected the refusal to offer a resume, got ${refused.error}`,
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert(!restarted, "expected no restart event");
      const daily = await captain.getDaily();
      assertEqual(daily.roomId, roomId, "expected the same room to remain");
    } finally {
      socket.close();
    }
  });

  await test("a saved daily reports progress on its own board", async () => {
    const daily = await captain.getDaily();
    const state = createInitialGameState(0, 1, 0, daily.difficulty, {
      mode: "horizon",
      solo: true,
      origin: daily.origin.id as OriginId,
      seedBase: daily.seedBase,
      dailyKey: daily.dayKey,
    });
    state.currentRound = 3;
    state.money = 123;
    state.score = 77;
    state.assessments = [
      {
        leg: 1,
        round: 1,
        final: false,
        demand: { kind: "tribute", gold: 10 },
        edict: "ministry_of_rites",
        result: "passed",
      },
      {
        leg: 2,
        round: 4,
        final: false,
        demand: { kind: "tribute", gold: 10 },
        edict: "ministry_of_rites",
        result: "passed",
      },
      {
        leg: 3,
        round: 8,
        final: true,
        demand: { kind: "tribute", gold: 10 },
        edict: "ministry_of_rites",
        result: "failed",
      },
    ];
    state.phase = "endgame";
    state.gameOver = true;
    state.outcome = "completed";
    await captain.putGameState(roomId, state);

    const updated = await captain.getDaily();
    assertEqual(updated.progress?.legsCleared, 2, "expected two cleared legs");
    assertEqual(
      updated.progress?.reputation,
      77,
      "expected the saved Reputation",
    );
    assertEqual(updated.progress?.gold, 123, "expected the saved Gold");
    assertEqual(updated.progress?.completed, false, "expected it still open");
    assertEqual(
      updated.board[0].legsCleared,
      2,
      "expected the board to follow",
    );
    assertEqual(
      updated.board[0].reputation,
      77,
      "expected the board Reputation",
    );
    assertEqual(updated.board[0].gold, 123, "expected the board Gold");
    assertEqual(
      updated.board[0].completed,
      false,
      "expected the row still open",
    );
  });

  await test("the conclusion finishes the attempt and fixes the board", async () => {
    const socket = await openSocket(baseUrl, captain);
    try {
      const joined = waitForEvent(socket, "room:members");
      socket.emit("room:join", { roomId });
      await joined;
      socket.emit("game:status", {
        roomId,
        round: 3,
        phase: "endgame",
        phaseLabel: "Endgame",
        gold: 123,
        reputation: 77,
        shipLevel: 0,
        gameOver: true,
        outcome: "completed",
      });
      const day = await waitForDaily(captain, (d) => d.completed);
      assertEqual(day.completed, true, "expected the attempt to be completed");
      assertEqual(day.progress?.completed, true, "expected progress to close");
      assertEqual(
        day.progress?.legsCleared,
        2,
        "expected two legs on the record",
      );
      assertEqual(day.canResume, true, "expected the ending to be reviewable");
      assertEqual(
        day.board[0].completed,
        true,
        "expected a completed board row",
      );
      assertEqual(day.board[0].rank, 1, "expected the captain to stay ranked");
    } finally {
      socket.close();
    }
  });

  suite("E2E: a completed Daily Voyage shows its ending and no restart");
  session = await openAuthedPage(baseUrl, captain);
  try {
    await test("the daily endgame shows the board in place of the restart", async () => {
      await session.page
        .locator("[data-daily-results]")
        .waitFor({ timeout: 30_000 });
      const results = session.page.locator("[data-daily-results]");
      const text = await results.textContent();
      assert(
        !!text && text.includes("Daily Voyage"),
        "expected the daily ending card",
      );
      assert(
        !!text && text.includes("One attempt a day"),
        "expected the one attempt note",
      );
      assertEqual(
        await results.locator("[data-daily-row]").count(),
        1,
        "expected the board on the ending card",
      );
      assertEqual(
        await session.page
          .getByRole("button", { name: "Restart", exact: true })
          .count(),
        0,
        "expected no restart on a Daily Voyage",
      );
      await session.page
        .getByRole("button", { name: "Settings", exact: true })
        .click();
      const commandRestart = session.page.getByRole("button", {
        name: "Restart",
        exact: true,
      });
      assertEqual(
        await commandRestart.count(),
        1,
        "expected Settings to list the restart",
      );
      assert(
        await commandRestart.isDisabled(),
        "expected the restart in Settings to be disabled on a daily",
      );
      const body = await session.page.textContent("body");
      assert(
        !!body && body.includes("A Daily Voyage is one attempt"),
        "expected the endgame to say the day cannot be replayed",
      );
    });
  } finally {
    await session.context.close().catch(() => {});
  }
}
