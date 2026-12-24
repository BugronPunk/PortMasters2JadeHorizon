// =====================================================================
// What captains promise one another, over real sockets.
//
// The server never sees a purse or a hold: it records what a captain
// offers, and that captain's own client pays once it hears back. So the
// client must never send a promise it cannot keep, or the other side is
// paid from nothing. This drives a real browser into the two ways that
// could happen, typing in more Gold than the purse holds and pressing
// twice before the first press is answered, then checks that a voyage's
// end pays each captain once, with every late settlement counted.
// =====================================================================
import { io, type Socket } from "socket.io-client";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername } from "../api";
import { openAuthedPage } from "../browser";
import { SESSION_COOKIE_NAME } from "../../../../src/lib/auth";
import type {
  BarterOffer,
  ConvoyVentureSummary,
  OutstandingLoan,
  VoyageStanding,
} from "../../../../src/lib/realtimeTypes";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";

// A captain with no browser: the same session, straight onto the sockets.
async function aboard(
  baseUrl: string,
  client: TestClient,
  roomId: string,
): Promise<Socket> {
  const socket = io(baseUrl, {
    extraHeaders: { cookie: `${SESSION_COOKIE_NAME}=${client.sessionToken}` },
    forceNew: true,
  });
  await new Promise<void>((resolve, reject) => {
    socket.on("connect", () => {
      socket.emit("auth");
      socket.emit("room:join", { roomId });
    });
    socket.on("phase:ready_update", () => resolve());
    socket.on("connect_error", reject);
    setTimeout(() => reject(new Error("never came aboard")), 8000);
  });
  return socket;
}

function heard<T>(
  socket: Socket,
  event: string,
  wanted: (data: T) => boolean = () => true,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`never heard ${event}`)),
      8000,
    );
    const on = (data: T) => {
      if (!wanted(data)) return;
      clearTimeout(timer);
      socket.off(event, on);
      resolve(data);
    };
    socket.on(event, on);
  });
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function run(baseUrl: string): Promise<void> {
  suite("E2E: every promise between captains is paid for, once");

  const [alice, bob, cara] = await Promise.all(
    ["Alice", "Bob", "Cara"].map(async (name) => {
      const c = new TestClient(baseUrl);
      await c.register(uniqueUsername("fair"), "testpass123", `Fair ${name}`);
      return c;
    }),
  );
  const { room } = await alice.createRoom({
    name: "Fair Dealing",
    difficulty: "open_waters",
  });
  await bob.joinRoomByCode(room.code);
  await cara.joinRoomByCode(room.code);

  const bobSocket = await aboard(baseUrl, bob, room.id);
  const caraSocket = await aboard(baseUrl, cara, room.id);
  const aliceSocket = await aboard(baseUrl, alice, room.id);
  try {
    const begun = heard(bobSocket, "room:started");
    aliceSocket.emit("room:start", { roomId: room.id });
    await begun;
    aliceSocket.disconnect();

    const g = createInitialGameState(0, 1, 0, "open_waters");
    g.phase = "barter";
    g.money = 60;
    g.inventory.Hemp = 1;
    await alice.putGameState(room.id, g);
    const { context, page } = await openAuthedPage(baseUrl, alice);
    try {
      await page
        .locator("header")
        .getByText("Live", { exact: true })
        .waitFor({ timeout: 8000 });
      let ventures: ConvoyVentureSummary[] = [];
      bobSocket.on("venture:update", (d) => (ventures = d.ventures));
      let offers: BarterOffer[] = [];
      bobSocket.on("barter:update", (d) => (offers = d.offers));

      await test("a Convoy takes no more Gold than the purse holds", async () => {
        bobSocket.emit("venture:post", {
          roomId: room.id,
          targetGold: 400,
          deadlineRound: 4,
        });
        await page.getByRole("tab", { name: "Dues" }).click();
        const box = page.getByLabel("Gold to back it with");
        await box.waitFor({ timeout: 8000 });
        const back = page.getByRole("button", { name: "Back it" });
        await box.fill("200");
        await page.getByText("You only have 60 Gold.").waitFor();
        assert(await back.isDisabled(), "the button is off");
        await box.press("Enter");
        await pause(300);
        assertEqual(ventures[0].total, 0, "nothing was promised");

        await box.fill("25");
        await back.click();
        for (let i = 0; i < 40 && !ventures[0].total; i++) await pause(50);
        assertEqual(ventures[0].total, 25, "what the purse holds is taken");
      });

      await test("two presses in one instant post one offer, not one that was never paid for", async () => {
        // The founding hold is down to a single Hemp, which one offer takes.
        await page
          .getByRole("button", { name: /Post Offer/i })
          .evaluate((button: HTMLButtonElement) => {
            button.click();
            button.click();
          });
        await pause(1200);
        assertEqual(offers.length, 1, "one Hemp, one offer");
        await pause(900);
        const saved = JSON.parse(
          (await alice.getGameState(room.id)).state!,
        ) as GameState;
        assertEqual(saved.inventory.Hemp, 0, "and it left the hold");
        assertEqual(saved.money, 35, "as the Convoy's Gold left the purse");
      });
    } finally {
      await context.close();
    }

    await test("a voyage's end waits for the last loan, and pays every captain once", async () => {
      const alone = await aboard(baseUrl, alice, room.id);
      const sockets = [alone, bobSocket, caraSocket];
      const report = (socket: Socket, reputation: number) =>
        socket.emit("game:status", {
          roomId: room.id,
          round: 12,
          phase: "endgame",
          phaseLabel: "",
          gold: 100,
          reputation,
          shipLevel: 0,
          gameOver: true,
          outcome: "completed",
        });
      // Bob lends to Alice, and Cara backs the loan.
      const asked = heard<{ requests: { id: string }[] }>(
        bobSocket,
        "aid:update",
        (d) => d.requests.length > 0,
      );
      alone.emit("aid:post", { roomId: room.id, amount: 100 });
      const requestId = (await asked).requests[0].id;
      const lent = heard<{ loans: OutstandingLoan[] }>(
        caraSocket,
        "loans:update",
        (d) => d.loans.length > 0,
      );
      bobSocket.emit("aid:help", { roomId: room.id, requestId });
      const { debtId } = (await lent).loans[0];
      const accepted = heard(caraSocket, "backing:accepted");
      caraSocket.emit("backing:offer", {
        roomId: room.id,
        debtId,
        amount: 100,
      });
      await accepted;

      const endings: { winnerId: string; standings: VoyageStanding[] }[] = [];
      bobSocket.on("room:voyage_complete", (d) => endings.push(d));
      // Cara hears her pledge came back, and answers from a slow link.
      caraSocket.on("backing:resolved", () =>
        setTimeout(() => report(caraSocket, 205), 500),
      );
      alone.emit("aid:repay", {
        roomId: room.id,
        lenderId: bob.user!.id,
        amount: 100,
        debtId,
      });
      await pause(20);
      for (const socket of sockets)
        report(socket, socket === caraSocket ? 200 : 100);
      for (let i = 0; i < 100 && !endings.length; i++) await pause(50);
      await pause(700);

      assertEqual(endings.length, 1, "the voyage ended once");
      const of = (c: TestClient) =>
        endings[0].standings.find((s) => s.userId === c.user!.id)!;
      assertEqual(of(cara).reputation, 205, "the backer's last Reputation");
      assertEqual(of(cara).xpGained, 256, "205 at the Open Waters rate");
      assertEqual(of(alice).xpGained, 125, "100 at the Open Waters rate");
      const { legacy } = await alice.get<{
        legacy: { renownXP: number; voyagesCompleted: number };
      }>("/api/legacy");
      assertEqual(legacy.renownXP, 125, "banked once");
      assertEqual(legacy.voyagesCompleted, 1, "one voyage");
      alone.disconnect();
    });
  } finally {
    bobSocket.disconnect();
    caraSocket.disconnect();
    aliceSocket.disconnect();
  }
  await test("a Horizon vote never overtakes the save it is judged by", async () => {
    const { room: horizon } = await alice.createRoom({
      name: "Fair Horizon",
      difficulty: "open_waters",
      mode: "horizon",
      sharedChart: true,
    });
    await bob.joinRoomByCode(horizon.code);
    const { context, page } = await openAuthedPage(baseUrl, alice);
    const socket = await aboard(baseUrl, bob, horizon.id);
    try {
      await page
        .locator("header")
        .getByText("Live", { exact: true })
        .waitFor({ timeout: 8000 });
      const host = await aboard(baseUrl, alice, horizon.id);
      host.emit("room:start", { roomId: horizon.id });
      await page
        .getByRole("button", { name: /Sail Here/ })
        .first()
        .waitFor({ timeout: 8000 });
      host.disconnect();
      // Long enough for the opening's own save to land first.
      await pause(1500);

      const voted = heard<{ readyUserIds: string[] }>(
        socket,
        "phase:ready_update",
        (d) => d.readyUserIds.includes(alice.user!.id),
      ).then(() => alice.getGameState(horizon.id));
      // Clicked inside the page, so the two land well within one autosave.
      const press = (el: HTMLElement) => el.click();
      const sail = page.locator("button:enabled", { hasText: "Set Sail" });
      await page
        .getByRole("button", { name: /Sail Here/ })
        .first()
        .evaluate(press);
      // A port may hold a Tiding, which has to be answered before sailing.
      const answer = page.locator("[data-tiding-choice]:enabled").first();
      await sail.or(answer).first().waitFor();
      if (await answer.isVisible()) await answer.evaluate(press);
      await sail.evaluate(press);
      const saved = JSON.parse((await voted).state!) as GameState;
      assert(!!saved.portOfCall, "the course was saved before the vote");
    } finally {
      socket.disconnect();
      await context.close();
    }
  });
}
