// =====================================================================
// Orchestrates the E2E scenario suite: spins up one isolated instance of
// the app (see server.ts), runs every scenario against it with a real
// Chromium browser, then tears both down. Slower and heavier than the
// pure logic suites (unit/effects/integration/harbor/convoy/backing), so
// it's wired to its own `npm run test:e2e` rather than folded into the
// default `npm test`.
// Fleet needs a second instance with the switch on. Next's dev server
// allows only one per working directory, so the first instance is stopped
// before the second starts, rather than run alongside it.
// =====================================================================
import { startTestServer, type TestServer } from "./server";
import { closeBrowser } from "./browser";
import { summary } from "./harness";
import { run as quickStart } from "./scenarios/quickStart";
import { run as notificationCap } from "./scenarios/notificationCap";
import { run as multiplayerReadyGate } from "./scenarios/multiplayerReadyGate";
import { run as soloVoyage } from "./scenarios/soloVoyage";
import { run as origins } from "./scenarios/origins";
import { run as setupAndNews } from "./scenarios/setupAndNews";
import { run as reloadMidVoyage } from "./scenarios/reloadMidVoyage";
import { run as leaving } from "./scenarios/leaving";
import { run as rapidActions } from "./scenarios/rapidActions";
import { run as barterAndChat } from "./scenarios/barterAndChat";
import { run as fairDealing } from "./scenarios/fairDealing";
import { run as adminConsole } from "./scenarios/adminConsole";
import { run as almanac } from "./scenarios/almanac";
import { run as jadeSeals } from "./scenarios/jadeSeals";
import { run as dailyVoyage } from "./scenarios/dailyVoyage";
import { run as manuals } from "./scenarios/manuals";
import { run as icons } from "./scenarios/icons";
import { run as slips } from "./scenarios/slips";
import { run as layout } from "./scenarios/layout";
import { runOff as fleetOff, runOn as fleetOn } from "./scenarios/fleetVoyage";

async function main() {
  const fleetPort = (Number(process.env.E2E_PORT) || 2299) + 1;
  console.log("Starting an isolated app instance for the E2E suite...");
  // Fleet is set explicitly off here, so every other scenario runs against
  // exactly the harbor it always did. The switch is set explicitly again
  // for the Fleet instance, so neither depends on a developer's own .env.
  let server: TestServer | null = await startTestServer({ fleet: false });
  console.log(`Ready at ${server.baseUrl}`);
  let fleetServer: TestServer | null = null;

  try {
    // Quick Start runs first on the fresh database so no earlier scenario's
    // open public harbor is already waiting on the tide.
    await quickStart(server.baseUrl);
    await notificationCap(server.baseUrl);
    await multiplayerReadyGate(server.baseUrl);
    await soloVoyage(server.baseUrl);
    await origins(server.baseUrl);
    await setupAndNews(server.baseUrl);
    await reloadMidVoyage(server.baseUrl);
    await leaving(server.baseUrl);
    await rapidActions(server.baseUrl);
    await barterAndChat(server.baseUrl);
    await fairDealing(server.baseUrl);
    await adminConsole(server.baseUrl);
    await almanac(server.baseUrl);
    await jadeSeals(server.baseUrl);
    await dailyVoyage(server.baseUrl);
    await manuals(server.baseUrl);
    await icons(server.baseUrl);
    await slips(server.baseUrl);
    await layout(server.baseUrl);
    await fleetOff(server.baseUrl);

    // Next allows only one dev server per working directory, so the first
    // instance is fully stopped before the Fleet enabled one starts.
    await server.stop();
    server = null;
    console.log("Starting a second instance with Fleet Voyage switched on...");
    fleetServer = await startTestServer({ fleet: true, port: fleetPort });
    await fleetOn(fleetServer.baseUrl);
  } finally {
    await closeBrowser();
    await fleetServer?.stop();
    await server?.stop();
  }

  const ok = summary();
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("E2E suite crashed:", err);
  process.exit(1);
});
