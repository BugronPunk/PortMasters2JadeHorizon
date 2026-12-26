// A room's durable seats and the screens that depend on them must agree.
import { io } from "socket.io-client";
import { suite, test, assertEqual, assert } from "../harness";
import { TestClient, uniqueUsername, statusOf, type RoomSummary } from "../api";
import { openAuthedPage, fromMenu } from "../browser";
import { aboard, heard } from "./fairDealing";

export async function run(baseUrl: string) {
  suite("E2E: joining, restoring and leaving a harbor");
  const [host, guest, other] = await Promise.all(
    ["Host", "Guest", "Other"].map(async (name) => {
      const client = new TestClient(baseUrl);
      await client.register(uniqueUsername("seat"), "testpass123", name);
      return client;
    }),
  );
  const { room } = await host.createRoom({
    name: "Lantern Harbor",
    isPublic: false,
    difficulty: "fair_winds",
  });
  const roomId = room.id;
  const byId = `/api/rooms/${roomId}/join`;
  const leave = `/api/rooms/${roomId}/leave`;
  const crew = async () =>
    (await host.get<{ room: RoomSummary }>(`/api/rooms/${roomId}`)).room;

  await test("a new captain boards a private harbor by code, returning members keep their seats", async () => {
    assertEqual(await statusOf(guest.post(byId)), 403, "code required");
    assertEqual((await crew()).memberCount, 1, "no seat added");
    await guest.joinRoomByCode(room.code);
    assertEqual(await statusOf(guest.post(byId)), 200, "returning member");
    assertEqual((await crew()).memberCount, 2, "no duplicate seat");
  });

  const hostSocket = await aboard(baseUrl, host, roomId);
  try {
    await test("the Lobby sends the online roster only after sign-in", async () => {
      const visitor = io(baseUrl, { forceNew: true, autoConnect: false });
      let updates = 0;
      visitor.on("presence:update", () => {
        updates++;
      });
      try {
        const signedOut = heard(visitor, "auth:fail");
        visitor.connect();
        await signedOut;
        const updated = heard<{ users: { id: string }[] }>(
          hostSocket,
          "presence:update",
        );
        hostSocket.emit("auth");
        assert(
          (await updated).users.some((u) => u.id === host.user!.id),
          "host receives the roster",
        );
        const stillOut = heard(visitor, "auth:fail");
        visitor.emit("auth");
        await stillOut;
        assertEqual(updates, 0, "no roster before sign-in");
      } finally {
        visitor.disconnect();
      }
    });
    await test("only an actual departure announces a captain leaving", async () => {
      const departures: string[] = [];
      hostSocket.on("room:system", ({ content }: { content: string }) => {
        if (content.includes("left the harbor")) departures.push(content);
      });
      await other.post(leave);
      await guest.post(leave);
      await guest.post(leave);
      // A new message on the same connection follows all three departure calls.
      const marker = heard(hostSocket, "chat:room");
      hostSocket.emit("chat:room", {
        roomId,
        content: "Ready to welcome the guest back",
      });
      await marker;
      assertEqual(
        departures.join("|"),
        "Guest left the harbor",
        "only one departure",
      );
      assertEqual((await crew()).memberCount, 1, "one remaining captain");
    });
    await guest.joinRoomByCode(room.code);
    await test("a delayed leave from the old seat cannot silence the returning captain", async () => {
      const socket = await aboard(baseUrl, guest, roomId);
      try {
        socket.emit("room:leave", { roomId });
        const marker = heard(hostSocket, "chat:room");
        hostSocket.emit("chat:room", { roomId, content: "Welcome back" });
        await marker;
        const reply = heard<{ requiredUserIds: string[] }>(
          socket,
          "phase:ready_update",
        );
        socket.emit("phase:state:request", { roomId });
        assert(
          (await reply).requiredUserIds.includes(guest.user!.id),
          "rejoined captain still required",
        );
      } finally {
        socket.disconnect();
      }
    });

    await test("a room lookup outage offers retry and resumes the same seat", async () => {
      const { page, context } = await openAuthedPage(
        baseUrl,
        guest,
        {},
        async (p) => {
          // The development client may mount twice. Hold the outage until the
          // player can see the retry control, then restore the real endpoint.
          await p.route("**/api/rooms/active", (route) =>
            route.fulfill({ status: 503, json: {} }),
          );
        },
      );
      try {
        const retry = page.getByRole("button", {
          name: "Try again",
          exact: true,
        });
        await retry.waitFor({ timeout: 5000 });
        await page.unroute("**/api/rooms/active");
        await retry.click({ timeout: 5000 });
        await page
          .getByRole("button", { name: "Skip tutorial" })
          .click({ timeout: 8000 });
        await page
          .getByRole("button", { name: /Waiting for the host/ })
          .waitFor({ timeout: 5000 });
        assertEqual(
          (await guest.getActiveRoom()).room?.id,
          roomId,
          "same seat",
        );
      } finally {
        await context.close();
      }
    });

    await test("leaving in one tab returns both to the Lobby and a failed sign-out can be retried", async () => {
      const { page, context } = await openAuthedPage(baseUrl, guest);
      try {
        const second = await context.newPage();
        await second.goto(baseUrl, { waitUntil: "networkidle" });
        await second
          .getByRole("button", { name: /Waiting for the host/ })
          .waitFor({ timeout: 5000 });
        await fromMenu(page, "Leave");
        for (const p of [page, second])
          await p
            .getByRole("button", { name: /^Quick Start/ })
            .waitFor({ timeout: 5000 });
        assertEqual((await crew()).memberCount, 1, "only host remains");
        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();
        const signOut = page.getByRole("button", {
          name: "Sign out",
          exact: true,
        });
        await page.route(
          "**/api/auth/logout",
          (route) => route.fulfill({ status: 503, json: {} }),
          { times: 1 },
        );
        await signOut.click();
        await page
          .getByText("Could not sign out. Please try again.", { exact: true })
          .waitFor({ timeout: 5000 });
        assertEqual(
          (await guest.me()).user?.id,
          guest.user!.id,
          "session still active",
        );
        await signOut.click();
        for (const p of [page, second])
          await p
            .getByRole("heading", { name: "Welcome back, Captain" })
            .waitFor({ timeout: 5000 });
      } finally {
        await context.close();
      }
    });
  } finally {
    hostSocket.disconnect();
  }
}
