import { io, type Socket } from "socket.io-client";
import { suite, test, assert, assertEqual } from "../harness";
import { TestClient, uniqueUsername, statusOf } from "../api";
import { fromMenu, openAuthedPage } from "../browser";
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
export async function aboard(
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

export function heard<T>(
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
    // A reconnect can race the first heartbeat. Delay room membership
    // until that packet has gone by, so the server is still on the Boon
    // Draft while the loaded captain has reached Barter.
    let lateJoin = false;
    const { context, page } = await openAuthedPage(
      baseUrl,
      alice,
      undefined,
      async (page) => {
        await page.routeWebSocket(/\/socket\.io\//, (client) => {
          const server = client.connectToServer();
          let join: string | undefined;
          let reported = false;
          client.onMessage((message) => {
            if (
              !reported &&
              typeof message === "string" &&
              message.startsWith('42["room:join"')
            ) {
              join = message;
              return;
            }
            server.send(message);
            if (
              !reported &&
              typeof message === "string" &&
              message.startsWith('42["game:status"')
            ) {
              reported = true;
              lateJoin = true;
              if (join) server.send(join);
            }
          });
        });
      },
    );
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
        await fromMenu(page, "Hold");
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
        await page.getByRole("button", { name: "Back to Barter" }).click();
        // The founding hold is down to a single Hemp, which one offer takes.
        await page
          .getByRole("button", { name: /Post Offer/i })
          .evaluate((button: HTMLButtonElement) => {
            button.click();
            button.click();
          });
        await pause(1200);
        assert(lateJoin, "first status preceded room membership");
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
      // Loan requests are available only during Settlement.
      const settlement = heard<{ phase: string }>(
        alone,
        "phase:ready_update",
        (d) => d.phase === "3",
      );
      for (const socket of sockets)
        socket.emit("game:status", {
          roomId: room.id,
          round: 12,
          phase: 3,
          gold: 100,
        });
      await settlement;
      // Bob lends to Alice, and Cara backs the loan.
      const asked = heard<{ requests: { id: string }[] }>(
        bobSocket,
        "aid:update",
        (d) => d.requests.length > 0,
      );
      alone.emit("aid:post", {
        roomId: room.id,
        amount: 100,
        round: 12,
        voyageEpoch: 0,
      });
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
  await test("a missed loan payment reaches a returning lender before the results are posted", async () => {
    const lender = new TestClient(baseUrl);
    const borrower = new TestClient(baseUrl);
    await lender.register(uniqueUsername("late"), "testpass123", "Late lender");
    await borrower.register(uniqueUsername("debt"), "testpass123", "Borrower");
    const {
      room: { id: roomId, code },
    } = await lender.createRoom({
      name: "Last payment",
      difficulty: "open_waters",
    });
    await borrower.joinRoomByCode(code);
    const a = await aboard(baseUrl, lender, roomId);
    const b = await aboard(baseUrl, borrower, roomId);
    try {
      const started = heard(a, "room:started");
      a.emit("room:start", { roomId });
      await started;
      const checkpoint = { roomId, round: 12, voyageEpoch: 0 };
      const ready = heard<{ phase: string }>(
        b,
        "phase:ready_update",
        (d) => d.phase === "3",
      );
      for (const socket of [a, b])
        socket.emit("game:status", {
          ...checkpoint,
          phase: 3,
          tradeReceipts: [],
        });
      await ready;
      const post = heard<{ requests: { id: string }[] }>(
        a,
        "aid:update",
        (d) => !!d.requests.length,
      );
      b.emit("aid:post", { ...checkpoint, amount: 25 });
      const debtId = (await post).requests[0].id;
      const grant = heard(b, "aid:granted");
      a.emit("aid:help", { roomId, requestId: debtId });
      await grant;
      const tradeReceipts = [`loan:${debtId}`];
      const final = {
        ...checkpoint,
        round: 13,
        gameOver: true,
        outcome: "completed" as const,
        phase: "endgame" as const,
        saveRevision: 1,
        reputation: 20,
        tradeReceipts,
      };
      for (const [captain, gold] of [
        [lender, 55],
        [borrower, 20],
      ] as const) {
        const state = createInitialGameState(0, 1, 0, "open_waters");
        Object.assign(state, {
          currentRound: 13,
          gameOver: true,
          outcome: "completed",
          phase: "endgame",
          saveRevision: 1,
          money: gold,
          score: 20,
          tradeReceipts,
        });
        if (captain === lender)
          state.loansGiven.push({
            id: debtId,
            counterpartyId: borrower.user!.id,
            counterpartyName: "Borrower",
            amount: 25,
          });
        await captain.putGameState(roomId, state);
      }
      const ack = heard(b, "aid:repay:ack");
      b.emit("aid:repay", {
        roomId,
        debtId,
        lenderId: lender.user!.id,
        amount: 25,
      });
      await ack;
      // The outgoing tab misses both the initial payment and the replay.
      // Remain on this stale terminal status beyond the slow-link timer.
      const results: VoyageStanding[][] = [];
      b.on("room:voyage_complete", (d) => results.push(d.standings));
      a.emit("game:status", { ...final, gold: 55 });
      b.emit("game:status", { ...final, gold: 20 });
      await pause(2000);
      assertEqual(results.length, 0, "no result from the stale tab");
      a.disconnect();
      const { page, context } = await openAuthedPage(baseUrl, lender);
      try {
        await page
          .locator(".pm-standings li")
          .first()
          .waitFor({ timeout: 12_000 });
        assertEqual(results.length, 1, "one shared result");
        assertEqual(
          results[0].find((r) => r.userId === lender.user!.id)?.gold,
          80,
          "paid standings",
        );
        const saved = JSON.parse(
          (await lender.getGameState(roomId)).state!,
        ) as GameState;
        assertEqual(saved.money, 80, "saved balance");
        assertEqual(saved.loansGiven.length, 0, "loan closed");
        assert(
          saved.tradeReceipts?.includes(`repayment:${debtId}`) === true,
          "payment acknowledged",
        );
      } finally {
        await context.close();
      }
    } finally {
      a.disconnect();
      b.disconnect();
    }
  });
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
      try {
        host.emit("room:start", { roomId: horizon.id });
        await page.locator(".pm-port").first().waitFor({ timeout: 8000 });
      } finally {
        host.disconnect();
      }
      // Long enough for the opening's own save to land first.
      await pause(1500);

      const voted = heard<{ readyUserIds: string[] }>(
        socket,
        "phase:ready_update",
        (d) => d.readyUserIds.includes(alice.user!.id),
      ).then(() => alice.getGameState(horizon.id));
      // Clicked inside the page, so the two land well within one autosave.
      const press = (el: HTMLElement) => el.click();
      const sail = page.locator("button:enabled", { hasText: "Set sail for" });
      await page.locator(".pm-port").first().evaluate(press);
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
  await test("a delayed save and status cannot undo a host restart", async () => {
    const host = await aboard(baseUrl, alice, room.id);
    try {
      const restarted = heard<{ voyageEpoch: number }>(host, "room:restarted");
      host.emit("room:restart", { roomId: room.id });
      const { voyageEpoch } = await restarted;
      assertEqual(voyageEpoch, 1, "new voyage");
      const fresh = createInitialGameState(0, 1, voyageEpoch, "open_waters");
      fresh.saveRevision = 3;
      await alice.putGameState(room.id, fresh);
      await alice.putGameState(room.id, fresh);
      for (const revision of [2, 3]) {
        const stale = { ...fresh, saveRevision: revision, money: 11 };
        assertEqual(
          await statusOf(alice.putGameState(room.id, stale)),
          409,
          "late save",
        );
      }
      const previous = createInitialGameState(0, 1, 0, "open_waters");
      previous.currentRound = 10;
      previous.phase = 3;
      assertEqual(
        await statusOf(alice.putGameState(room.id, previous)),
        409,
        "old save",
      );
      const saved = await alice.getGameState(room.id);
      assertEqual(JSON.parse(saved.state!).voyageEpoch, 1, "new save survived");
      assertEqual(
        JSON.parse(saved.state!).money,
        fresh.money,
        "delayed save lost no Gold",
      );
      const started = heard(host, "room:started");
      host.emit("room:start", { roomId: room.id, voyageEpoch });
      await started;
      const answer = heard<{ round: number }>(host, "game:status");
      for (const epoch of [0, 1]) {
        host.emit("game:status", {
          roomId: room.id,
          voyageEpoch: epoch,
          round: epoch ? 1 : 10,
          phase: epoch ? 5 : 3,
        });
      }
      assertEqual((await answer).round, 1, "crew saw only the new voyage");
      const vote = { roomId: room.id, round: 1, phase: 5, voyageEpoch };
      const nextRoster = () =>
        heard<{ readyUserIds: string[] }>(host, "phase:ready_update");
      const staleVote = nextRoster();
      host.emit("phase:ready", { ...vote, voyageEpoch: 0 });
      assertEqual(
        (await staleVote).readyUserIds.length,
        0,
        "old epoch vote rejected",
      );
      const accepted = heard<{ readyUserIds: string[] }>(
        host,
        "phase:ready_update",
        (d) => d.readyUserIds.includes(alice.user!.id),
      );
      host.emit("phase:ready", vote);
      await accepted;
      const staleCancel = nextRoster();
      host.emit("phase:unready", { ...vote, round: 9 });
      assert(
        (await staleCancel).readyUserIds.includes(alice.user!.id),
        "stale cancel rejected",
      );
    } finally {
      host.disconnect();
    }
  });
  await test("a delayed endgame ledger cannot replace Partial Sight after a restart", async () => {
    const { room } = await alice.createRoom({ name: "A fresh hold" });
    await bob.joinRoomByCode(room.code);
    const host = await aboard(baseUrl, alice, room.id);
    const { page, context } = await openAuthedPage(baseUrl, bob);
    try {
      const card = page.locator('.pm-crew-captain[title="Fair Alice"]');
      const ask = async () => {
        const [request] = await Promise.all([
          heard<object>(host, "player:detail:request"),
          card.click({ timeout: 8000 }),
        ]);
        return request;
      };
      const old = await ask();
      const dialog = page.getByRole("dialog");
      await dialog
        .getByText("Asking the harbor master…")
        .waitFor({ timeout: 8000 });
      const restarted = heard(host, "room:restarted");
      host.emit("room:restart", { roomId: room.id });
      await restarted;
      // The host's acknowledgement can precede the viewer's restart.
      // Keep the old request open until the viewer actually clears it.
      await dialog
        .getByText("Not available right now")
        .waitFor({ timeout: 5000 });
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden", timeout: 8000 });
      const current = await ask();
      const detail = {
        round: 1,
        phase: 2,
        gameOver: false,
        money: 100,
        score: 25,
        shipLevel: 1,
        inventory: { Hemp: 4 },
        workers: {},
        equippedModules: [],
        logs: [],
      };
      host.emit("player:detail:response", { ...current, data: detail });
      await dialog
        .getByText("3 to 5", { exact: true })
        .waitFor({ timeout: 8000 });
      host.emit("player:detail:response", {
        ...old,
        data: {
          ...detail,
          phase: "endgame",
          gameOver: true,
          round: 8,
          inventory: { Hemp: 22 },
          logs: ["Previous voyage"],
        },
      });
      // The following update on the same socket confirms the browser has
      // received the delayed reply before inspecting the still-open card.
      host.emit("game:status", {
        roomId: room.id,
        voyageEpoch: 1,
        round: 1,
        phase: 0,
        gold: 777,
      });
      await card
        .getByText("777", { exact: false })
        .first()
        .waitFor({ state: "attached", timeout: 8000 });
      assertEqual(
        await dialog.locator("[data-partial-sight]").count(),
        1,
        "live cargo stays banded",
      );
      assertEqual(
        await dialog.getByText("3 to 5", { exact: true }).count(),
        1,
        "current Hemp",
      );
      assertEqual(
        await dialog.getByText("Previous voyage").count(),
        0,
        "no previous ledger",
      );
    } finally {
      await context.close();
      host.disconnect();
    }
  });
}
