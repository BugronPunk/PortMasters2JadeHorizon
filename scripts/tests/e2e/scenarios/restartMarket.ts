// Lose both browsers and the server between buying and the next draft.
// A pulse already attached to a phase receipt cannot exercise this gap.
import { startPhase1 } from "../../../../src/lib/game/engine";
import {
  createInitialGameState,
  type GameState,
} from "../../../../src/lib/game/types";
import { TestClient, uniqueUsername } from "../api";
import { atMarket, lockInBoon, openAuthedPage } from "../browser";
import { assert, assertEqual, suite, test } from "../harness";
import type { TestServer } from "../server";
import { aboard, heard } from "./fairDealing";

export async function run(server: TestServer) {
  suite("E2E: market and votes across a server restart");
  await test("two captains resume Barter and receive the same Pulse on their personal boards", async () => {
    const { baseUrl } = server;
    const crew = await Promise.all(
      ["Lin", "Shen"].map(async (name) => {
        const client = new TestClient(baseUrl);
        await client.register(uniqueUsername("pulse"), "testpass123", name);
        return client;
      }),
    );
    const { room } = await crew[0].createRoom({
      name: "Returning Tide",
      difficulty: "fair_winds",
    });
    await crew[1].joinRoomByCode(room.code);
    const socket = await aboard(baseUrl, crew[0], room.id);
    try {
      const started = heard(socket, "room:started");
      socket.emit("room:start", { roomId: room.id });
      await started;
    } finally {
      socket.disconnect();
    }
    // Pin the first deal only. No backfilled purchases, votes or reports.
    const deals = [
      { seedBase: "pulse0", slot: 1, type: "Hemp", price: 12 },
      { seedBase: "pulse5", slot: 3, type: "Silk", price: 15 },
    ];
    for (const [i, deal] of deals.entries()) {
      const game = createInitialGameState();
      startPhase1(game, deal, []);
      await crew[i].putGameState(room.id, game);
    }
    // Let Shen advance while Lin still sees a Cancel button. Deliver the
    // committed market receipt only after Lin tries to withdraw the vote.
    let delay = false;
    const delayed: (() => void)[] = [];
    const sessions = await Promise.all(
      crew.map((c, i) =>
        openAuthedPage(baseUrl, c, undefined, async (page) => {
          if (i !== 0) return;
          await page.routeWebSocket(/\/socket\.io\//, (client) => {
            const upstream = client.connectToServer();
            upstream.onMessage((message) => {
              if (
                delay &&
                typeof message === "string" &&
                message.startsWith('42["phase:')
              ) {
                delayed.push(() => client.send(message));
              } else client.send(message);
            });
          });
        }),
      ),
    );
    const pages = sessions.map((s) => s.page);
    const saved = async (
      i: number,
      phase: GameState["phase"],
      round = 1,
      waiting = false,
    ) => {
      for (let attempt = 0; attempt < 60; attempt++) {
        const json = (await crew[i].getGameState(room.id)).state;
        const state: GameState = JSON.parse(json!);
        if (
          state.phase === phase &&
          state.currentRound === round &&
          !!state.pendingReady === waiting
        )
          return state;
        await pages[i].waitForTimeout(100);
      }
      throw new Error(
        `missing save for ${i} at ${phase} round ${round}, waiting=${waiting}`,
      );
    };
    const forward = async (i: number) =>
      pages[i].locator(".pm-quay-act button.pm-forward").click();
    const bothAt = async (step: string) =>
      Promise.all(
        pages.map((p) =>
          p.locator(`[data-step="${step}"]`).waitFor({ timeout: 12_000 }),
        ),
      );
    try {
      for (const [i, page] of pages.entries()) {
        page.setDefaultTimeout(12_000);
        await atMarket(page).waitFor();
        const { slot, price } = deals[i];
        await page.locator(".pm-lot").nth(slot).locator(".pm-lot-what").click();
        await page
          .getByRole("button", { name: `Buy 1 lot, ${price} Gold` })
          .click();
        if (i === 0) {
          await page.getByText("1/2 ready", { exact: true }).first().waitFor();
          await page.getByRole("button", { name: "Not ready yet" }).click();
          await page.locator('.pm-lot[data-state="bought"]').waitFor();
          await saved(0, 1);
          await forward(0);
          await page.getByText("1/2 ready", { exact: true }).first().waitFor();
          delay = true;
        }
      }
      await pages[1].locator('[data-step="barter:1"]').waitFor();
      assert(delayed.length > 0, "the first tab missed the live advance");
      await pages[0].getByRole("button", { name: "Not ready yet" }).click();
      delay = false;
      for (const deliver of delayed) deliver();
      await bothAt("barter:1");
      await forward(0);
      const snapshots = await Promise.all([
        saved(0, "barter", 1, true),
        saved(1, "barter"),
      ]);
      for (const [i, { type, price }] of deals.entries()) {
        assertEqual(
          snapshots[i].money,
          100 - price,
          "market charged only the marked lot",
        );
        assertEqual(
          snapshots[i].inventory[type],
          (i === 0 ? 8 : 5) + 3,
          "three raw goods added",
        );
      }
      await Promise.all(pages.map((page) => page.goto("about:blank")));
      await server.restart();
      await Promise.all(
        pages.map((page) => page.goto(baseUrl, { waitUntil: "networkidle" })),
      );
      await bothAt("barter:1");
      await pages[0].getByText("1/2 ready", { exact: true }).first().waitFor();
      for (const [i, snapshot] of snapshots.entries()) {
        const restored = await saved(i, "barter", 1, i === 0);
        assertEqual(restored.money, snapshot.money, "no duplicate debit");
        assertEqual(
          JSON.stringify(restored.inventory),
          JSON.stringify(snapshot.inventory),
          "no duplicate cargo",
        );
      }
      await forward(1);
      for (const step of ["worker_mgmt:1", "2:1", "3:1", "4:1"]) {
        await bothAt(step);
        if (step === "3:1") {
          for (const [i, page] of pages.entries()) {
            await page.locator('[data-raid="escort"]').click();
            await forward(i);
            await page.locator(".pm-settle").waitFor();
          }
        }
        await Promise.all(pages.map((_, i) => forward(i)));
      }
      await bothAt("5:2");
      await Promise.all(pages.map(lockInBoon));
      await bothAt("1:2");
      for (const [i, client] of crew.entries()) {
        const next = await saved(i, 1, 2);
        // Each purchased good has half the volume vs a 1/3 baseline.
        // Untouched Tea would fall 20%, limited to 12%.
        for (const good of ["Hemp", "Silk"])
          assert(
            Math.abs(next.harborPulse[good] - 0.1) < 1e-10,
            `missing +10% on ${good}`,
          );
        assertEqual(next.harborPulse.Tea, -0.12, "unbought Tea softens");
        const neutral = structuredClone(next);
        neutral.harborPulse = {};
        startPhase1(neutral, { seedBase: room.id + ":" + client.user!.id }, []);
        for (const [k, lot] of neutral.resourceCards.entries()) {
          let total = 0;
          for (const [j, r] of lot.resources.entries()) {
            const unit = lot.isProductCard
              ? r.price!
              : Math.floor(
                  (r.price! * (r.type === "Tea" ? 88 : 110) + 50) / 100,
                );
            const actual = next.resourceCards[k].resources[j];
            assertEqual(actual.type, r.type, "pulse never rerolls a good");
            assertEqual(actual.quantity, r.quantity, "quantity retained");
            assertEqual(
              actual.price,
              unit,
              "round each adjusted unit before quantity",
            );
            total += unit * r.quantity!;
          }
          assertEqual(
            next.resourceCards[k].totalCost,
            total,
            "committed price of the lot",
          );
        }
      }
    } finally {
      await Promise.all(sessions.map((s) => s.context.close()));
    }
  });
}
