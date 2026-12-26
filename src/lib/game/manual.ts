import {
  HORIZON_LEGS,
  difficultyConfig,
  horizonAssessmentRounds,
  tierOpensOn,
  finalTierFor,
  type Difficulty,
  type DifficultyConfig,
  type VoyageMode,
} from "./difficulty";
import {
  APP_NAME,
  APP_NAME_ZH,
  BOONS_TIER0,
  BROKERS_FAVOR_UNLOCK_LEVEL,
  PORT_NAMES_ZH,
  RESOURCES_TIER0,
  RESOURCES_TIER1,
  RESOURCES_TIER2,
  PRODUCTS_TIER0,
  PRODUCTS_TIER1,
  PRODUCTS_TIER2,
  ITEM_NAMES_ZH,
  COMMODITIES,
  PRODUCT_PRICES,
  WORKER_TYPES,
  canCraft,
  originSummary,
  CONVOY_VENTURE_MIN_TARGET,
  CONVOY_VENTURE_MAX_TARGET,
  CONVOY_VENTURE_MIN_ROUNDS_AHEAD,
  CONVOY_VENTURE_MAX_ROUNDS_AHEAD,
  ORIGINS,
  EMERGENCY_LOAN_PURSE,
  helperReputationCapFor,
  burdenById,
  WORD_ON_THE_DOCKS_THRESHOLD,
  WORD_ON_THE_DOCKS_REWARD,
  TIDEWATCH_SURGE_THRESHOLD,
  CONVOY_VENTURE_PAYOUT_MULTIPLIER,
  CONVOY_VENTURE_FAILURE_REFUND_RATE,
  CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE,
} from "./constants";
import { PULSE_CAP } from "./harborPulse";
import { CHART_TRAIT_INFO, STANDING_TRAITS, WANDERING_TRAITS } from "./types";

function raidCopy(cfg: DifficultyConfig): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const [first, second] = cfg.pirateChance;
  return second === undefined || second === first
    ? pct(first)
    : `${pct(first)}, rising to ${pct(second)} past the midpoint`;
}

function escortPct(cfg: DifficultyConfig): string {
  return `${Math.round(cfg.escortCostRate * 100)}%`;
}

function brokerLeak(cfg: DifficultyConfig, locale: "en" | "zh"): string {
  const chance = Math.round(cfg.brokerCorruptionChance * 100);
  const points = Math.round(cfg.brokerCorruptionRisk * 100);
  return locale === "zh"
    ? `向牙行打听的每则密语都有 ${chance}% 的概率泄露你的方位，免费密语也一样。「千里慧眼」自动揭示的密语不会泄密。泄密使本回合的基础袭扰概率提高 ${points} 个百分点，每回合最多提高一次。日志会记下泄密，密语依然有效。`
    : `Each rumor you request from the Broker has a ${chance}% chance of leaking your position, even free rumors. Farsight’s automatic rumor never leaks. A leak raises base raid odds by ${points} percentage points, at most once per round. The ledger records the leak and the rumor still holds.`;
}

const LINE_PIECES = {
  en: "A module counts only while equipped. A curio with a Trade Line counts only while aboard, even after use. Replacing a module or surrendering a curio removes that piece immediately.",
  zh: "船只模块仅在装配期间计入商路。有商路归属的珍玩仅在船上时计入，用过后仍计入。换下模块或交出珍玩后，该件立即不再计入。",
};

const CURIO_OFFER = {
  en: "Pass an Assessment before the final leg to choose one Jade Curio from up to three, or up to two at Seal VII or higher, while supplies last. The Fallen Prince gives up an active curio instead if one is available.",
  zh: "通过最后一个航段之前的考核，可从剩余的玉制珍玩中择一。通常最多呈上三件，玉印 VII 及以上最多两件。落难王孙不获赠珍玩，若有仍生效的珍玩，须交出一件。",
};

function mandateRounds(cfg: DifficultyConfig): number[] {
  return Object.keys(cfg.mandates)
    .map(Number)
    .sort((a, b) => a - b);
}

function portTraits(locale: "en" | "zh", html = false): string {
  const zh = locale === "zh";
  const traits = [
    ...WANDERING_TRAITS.map((trait) => ({ port: "", trait })),
    ...Object.entries(STANDING_TRAITS).map(([port, trait]) => ({
      port,
      trait,
    })),
  ];
  return traits
    .map(({ port, trait }) => {
      const info = CHART_TRAIT_INFO[trait];
      const name = zh ? info.nameZh : info.name;
      const where = !port
        ? ""
        : zh
          ? `（${PORT_NAMES_ZH[port]}）`
          : ` (${port})`;
      const body = where + (zh ? `：${info.descZh}` : `: ${info.desc}`);
      return html
        ? `  <li>${info.icon} <strong>${name}</strong>${body}</li>`
        : `• ${name}${body}`;
    })
    .join("\n");
}

function voyageArtisans(difficulty: Difficulty, mode: VoyageMode) {
  const last = finalTierFor({ difficulty, mode });
  return WORKER_TYPES.filter((w) => w.tier <= last);
}

function wageBounds(
  difficulty: Difficulty,
  mode: VoyageMode,
): [number, number] {
  const wages = voyageArtisans(difficulty, mode).map((w) => w.wage);
  return [Math.min(...wages), Math.max(...wages)];
}

const GOODS_BY_TIER = [
  [...RESOURCES_TIER0, ...PRODUCTS_TIER0],
  [...RESOURCES_TIER1, ...PRODUCTS_TIER1],
  [...RESOURCES_TIER2, ...PRODUCTS_TIER2],
];

const englishList = new Intl.ListFormat("en");
const chineseList = new Intl.ListFormat("zh");

function tierOpenings(
  difficulty: Difficulty,
  mode: VoyageMode,
): { tier: number; round: number }[] {
  return [1, 2].flatMap((tier) => {
    const round = tierOpensOn({ difficulty, mode }, tier);
    return round === null ? [] : [{ tier, round }];
  });
}

function charterCopy(
  difficulty: Difficulty,
  mode: VoyageMode,
  zh = false,
): string {
  const opens = tierOpenings(difficulty, mode);
  if (!opens.length) return "";
  const lines = opens.map(({ tier, round }) => {
    const artisans = WORKER_TYPES.filter((w) => w.tier === tier);
    const goods = GOODS_BY_TIER[tier];
    return zh
      ? `• 第 ${round} 回合：${chineseList.format(goods.map((g) => ITEM_NAMES_ZH[g]))}进入市场，${chineseList.format(artisans.map((w) => w.pluralZh ?? w.labelZh ?? w.plural))}可供雇佣`
      : `• Round ${round}: ${englishList.format(goods)} reach the market, with ${englishList.format(artisans.map((w) => w.plural))} to hire`;
  });
  const title =
    mode === "horizon"
      ? zh
        ? "航路渐开"
        : "Opening the Road"
      : zh
        ? "丝路特许"
        : "Silk Road Charter";
  const note = zh
    ? "每次开放新档位都会增加市场货物批数和订单数，并为抽选增添新的福缘与船只模块。"
    : "Each tier adds cargo lots, orders, Boons and Ship Modules.";
  return `\n🗺️ ${title}\n${lines.join("\n")}\n• ${note}\n`;
}

function marketReference(
  difficulty: Difficulty,
  mode: VoyageMode,
  zh: boolean,
) {
  const goods = GOODS_BY_TIER.slice(
    0,
    finalTierFor({ difficulty, mode }) + 1,
  ).flat();
  const name = (good: string) => (zh ? ITEM_NAMES_ZH[good] : good);
  const prices = (raw: boolean) =>
    goods
      .filter((good) => Object.hasOwn(COMMODITIES, good) === raw)
      .map((good) => {
        const [low, high] = raw
          ? COMMODITIES[good].basePrice
          : PRODUCT_PRICES[good];
        return zh
          ? `${name(good)}（${low} 至 ${high}💰）`
          : `${good} (${low} to ${high}💰)`;
      })
      .join(zh ? "、" : ", ");
  const artisans = voyageArtisans(difficulty, mode).map((worker) => {
    const products = goods
      .filter((good) => canCraft(worker.id, good))
      .map(name);
    return zh
      ? `• ${worker.labelZh}（每回合 ${worker.wage} 金币）可制作${products.join("、")}`
      : `• ${worker.label} (${worker.wage} Gold per round) can make ${products.join(", ")}`;
  });
  const cap = Math.round(PULSE_CAP * 100);
  return zh
    ? `📦 货物体系：
原材料基础价：${prices(true)}
成品订单每件基础报酬：${prices(false)}
• 原材料在特产港每件减 1 金币，其他港口加 1 金币。市场波动根据上一回合的采购量再调整最多 ${cap}%，每件四舍五入。

👥 匠人体系：
${artisans.join("\n")}`
    : `📦 Goods System:
Raw material base prices: ${prices(true)}
Base order rewards per finished item: ${prices(false)}
• Raw materials cost 1 Gold less per unit at specialty ports and 1 more elsewhere. Harbor Pulse adjusts that price by up to ${cap}% based on the previous round's purchases. Each unit rounds to the nearest Gold.

👥 Artisan System:
${artisans.join("\n")}`;
}

function originCards(locale: "en" | "zh", html = false) {
  const zh = locale === "zh";
  return ORIGINS.map((o) => {
    const unlock =
      o.unlockLevel === 1
        ? ""
        : zh
          ? ` 名望 ${o.unlockLevel} 级解锁。`
          : ` Unlocks at Renown ${o.unlockLevel}.`;
    const name = zh ? o.nameZh : o.name;
    const title = html ? `<strong>${name}</strong>` : name;
    const text = `${o.icon} ${title}${zh ? "：" : ": "}${originSummary(o, locale)}${unlock}`;
    return html ? `<li>${text}</li>` : `• ${text}`;
  }).join("\n");
}

export function tutorialSteps(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
  locale: "en" | "zh" = "en",
): { title: string; content: string }[] {
  if (locale === "zh") return tutorialStepsZh(difficulty, mode, solo);
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const watch = burdenById("under_watch");
  return [
    {
      title: "⚓ Welcome aboard",
      content: `<p>${APP_NAME} puts you on the ancient Silk Road. ${cfg.rounds} rounds, limited Gold, and a lot of merchants trying to outmaneuver you at every port.</p>
<p>These waters are <strong>${cfg.name}</strong>: ${cfg.tagline}</p>
${horizon ? `<p>This is a <strong>Horizon Voyage</strong>. The ${cfg.rounds} rounds are cut into ${legs.legs.length} legs (${legs.legs.join(" then ")} rounds), and every leg ends with an <strong>Imperial Assessment</strong>. ${legs.impoundOnFail ? "Fail one and the assessor impounds your ship, ending the voyage on the spot." : "On these gentler waters a failed Assessment leaves you Under Watch, raising the next demand by a quarter, except on the final leg, where a failed Assessment still completes the voyage without the Emperor's commendation."}</p>` : ""}
${solo ? "<p>You sail alone. There are no other captains, no bartering, and nobody to lend you Gold. The port market, your trade board, and your own planning are the whole of it.</p>" : ""}
<p>The rules are easy to pick up, but money is tight early on and a string of bad calls compounds quickly. This walks through the rules that catch new captains out most.</p>
<p class="pm-tut-fine">Check the Guide with F1 whenever you need a reminder.</p>`,
    },
    {
      title: "🏆 What you're playing for",
      content: `<p>${solo ? "A solo voyage crowns no one. Your Reputation and Renown are recorded all the same." : `After ${cfg.rounds} rounds, the eligible captain with the highest Reputation among those who complete the voyage wins the title of <strong>Sea Master</strong>.`} Orders add their payout less freight to Reputation. Buying the cargo does not reduce your score.</p>
${horizon ? `<p>Each leg also closes with an <strong>Imperial Assessment</strong>, on ${assessmentRounds.length === 1 ? "round" : "rounds"} ${assessmentRounds.join(", ")} on these waters. ${legs.impoundOnFail ? "Each one must be passed to sail on, and the last" : "The last one"} earns the Emperor's commendation.</p>` : ""}
<p>Set aside Gold for wages and maintenance to <strong>avoid bankruptcy</strong>. ${horizon ? `A Jade Cicada covers one shortfall and leaves you with 0 Gold.${solo ? " Otherwise an unpaid bill ends your voyage." : " On a Fleet Voyage, the Cicada takes effect before Fleet Rescue. If neither covers the shortfall, the ship is laid up. Outside the fleet, an unpaid bill ends your voyage."}` : "An unpaid bill ends your voyage."}</p>
${horizon ? `<p>Base starting Gold is <strong>${cfg.startingGold}</strong> before your Origin and Jade Seals apply. Your Renown adds no Gold in a Horizon Voyage; it opens Almanac pages and more Captain Origins instead. Jade Seals are a separate ladder: Seal I is open from the start, and completing a standard Horizon Voyage at a seal opens the next. A seal can add its own hardship, and Seal VI takes another 20 Gold off the purse.</p>` : `<p>Starting Gold is <strong>${cfg.startingGold}</strong>, plus a small bonus as your Renown grows. That is enough to get going, but not enough to be careless with.</p>`}`,
    },
    {
      title: "🔄 How a round works",
      content: `<p>Each of the ${cfg.rounds} rounds runs through these steps in order${solo ? "" : ", with a quick bartering window right after buying"}:</p>
<div class="pm-tut-steps">
  ${horizon ? `<div class="pm-tut-step" data-tone="teal"><strong>🧭 Chart</strong><br><span>Pick the round's port of call</span></div>` : ""}
  <div class="pm-tut-step" data-tone="violet"><strong>🌿 Boon Draft</strong><br><span>Choose a boon for the round</span></div>
  <div class="pm-tut-step" data-tone="jade"><strong>① Buy</strong><br><span>Stock up at port markets</span></div>
  ${solo ? "" : `<div class="pm-tut-step" data-tone="amber"><strong>🤝 Barter</strong><br><span>Swap goods with other captains</span></div>`}
  <div class="pm-tut-step" data-tone="indigo"><strong>👥 Artisans</strong><br><span>Hire &amp; assign craft work</span></div>
  <div class="pm-tut-step" data-tone="sky"><strong>② Trade</strong><br><span>Sell to waiting buyers</span></div>
  <div class="pm-tut-step" data-tone="gold"><strong>③ Settle</strong><br><span>Production lands, bills come due</span></div>
  <div class="pm-tut-step" data-tone="rose"><strong>④ Shipyard</strong><br><span>Improve your ship</span></div>
</div>
${horizon ? "<p>A Horizon round opens on the <strong>Sea Chart</strong>: choose a port of call, then the Boon draft follows. The port holds that round's market, and its trait, if it has one, applies until the round ends.</p>" : ""}
${horizon ? "<p>On a round that closes a leg, the <strong>Imperial Assessment</strong> is checked right after the bills at Settlement.</p>" : ""}
<p class="pm-tut-fine"><kbd>Ctrl+Enter</kbd> moves you between phases without clicking.</p>`,
    },
    {
      title: "🏪 Port Purchase",
      content: `<p>The port market can offer Hemp, Silk, and Tea. Prices change each round. Buy now${solo ? "" : ", barter if you need to"}, then sell at Trade Transaction.</p>
${horizon ? "<p>Horizon Voyages open new goods, ports, and artisans as the legs go by. The Guide lists each new tier of goods and artisans by round.</p>" : ""}
<p>The <strong>Broker</strong> reveals a random good and a port. A matching order is <em>guaranteed</em> when Trade Transaction opens. That is when you learn the quantity and reward.</p>
<div class="pm-tut-tip">
  💡 You can sell raw materials the same round you buy them if you can fill a matching order. Unsold goods stay in your hold.
</div>`,
    },
    ...(solo
      ? []
      : [
          {
            title: "🤝 Barter",
            content: `<p>After buying, offer goods or Gold to the harbor or to a specific captain. For example, offer spare Hemp for Silk. Only the selected captain can see and accept a private offer.</p>
<p>The order board opens later. If the Broker has named Silk and you have plenty of Tea, try swapping some Tea for Silk now.</p>
<div class="pm-tut-tip">
  Both amounts must be positive whole numbers. You cannot trade an item for itself or offer more than you hold. The moment you post an offer, that amount is set aside until someone takes it, you cancel it or Barter ends.
</div>
<p>Nobody has to barter. If nothing on the board interests you, or nobody is offering anything, just move on to the next phase.</p>`,
          },
        ]),
    {
      title: "📋 Trade Transaction",
      content: `<p>Trade orders appear and you match your cargo to them. Each one shows the goods needed, the reward, and the freight. Your take is whatever is left after fees and tax.</p>
<p>You can fill as many orders as your cargo allows in a single phase.</p>
<div class="pm-tut-note">
  📌 <strong>Finished goods</strong> (Linen Clothes, Cotton Clothes, Brocade, Sachet) can earn more than raw materials. If you make them aboard, your artisans finish after trade closes.
</div>
${mandates.length ? `<p>📜 On round${mandates.length === 1 ? "" : "s"} ${mandates.join(", ")} the Emperor commissions a <strong>mandate</strong>: one large order at a fixed reward, with no VAT to pay even when it asks for finished goods. It often asks for more than one round's buying brings in, so start gathering early${solo ? "" : " and barter for what is missing"}.</p>` : ""}
${horizon ? `<p>⚖️ On a leg whose Assessment is a <strong>Levy</strong>, the Emperor's order appears on your trade board. Deliver it and cover any arrears or Dragon King toll at Assessment. The order is exempt from VAT.</p>` : ""}`,
    },
    {
      title: "⚠️ The artisan trap",
      content: `<p>Artisans turn raw materials into high value finished goods and collect wages at each Settlement. Plan around the timing of production.</p>
<div class="pm-tut-alert">
  Materials are used when you assign the task.<br>The goods arrive at this round's Settlement, too late for this round's orders.
</div>
<p>${voyageArtisans(difficulty, mode)
        .map((w) => `${w.plural} (${w.wage} Gold)`)
        .join(
          ", ",
        )} all charge wages <strong>every round</strong>, even when idle. Only hire once you have enough Gold to cover at least two rounds of wages alongside your other bills.</p>`,
    },
    {
      title: "🏴‍☠️ Pirates at Settlement",
      content: `<p>At Settlement, pirates may strike before you pay wages and maintenance. The base raid probability is ${raidCopy(cfg)}. A raid normally takes all your Gold.</p>
<p>You get one choice before that roll happens: hire an escort for a base fee of ${escortPct(cfg)} of your current Gold and sail through guaranteed safe, or set sail anyway and keep the Gold if the pirates don't show.</p>
${cfg.brokerCorruption ? `<p>${brokerLeak(cfg, "en")}</p>` : ""}
${horizon ? "<p>One Edict, the Admiralty Envoy, closes the harbor to escorts for its round. Other protection, such as Divine Wind, still applies.</p>" : ""}
<div class="pm-tut-tip">
  💡 Check the actual raid odds, potential loss and escort fee before deciding. Borrowed Arrows turns a raid into a gain.
</div>`,
    },
    {
      title: "💸 Settlement",
      content: `<p>Once the pirates are dealt with, two bills come due:</p>
<div class="pm-tut-steps pm-tut-wide">
  <div class="pm-tut-step pm-tut-bill" data-tone="sky">
    <div class="pm-tut-bill-icon">🔧</div>
    <div><strong>Ship Maintenance</strong><br>
    <span>${cfg.maintenance} Gold per round before modifiers</span></div>
  </div>
  <div class="pm-tut-step pm-tut-bill" data-tone="rose">
    <div class="pm-tut-bill-icon">👥</div>
    <div><strong>Artisan Wages</strong><br>
    <span>${wageBounds(difficulty, mode).join(" to ")} Gold per artisan per round before modifiers</span></div>
  </div>
</div>
<p>The <strong>Dues</strong> tab shows your current bills. Check it before spending anything.</p>
${solo ? `<p>There is no harbor to borrow from on a solo voyage. Keep a cushion bigger than the bills.</p>` : `<p>Short on Gold? Ask another captain for a loan on the settlement screen. Repay it from Dues before your voyage ends. Even if it ends early, your remaining Gold goes toward any unpaid loans.</p>`}
${horizon ? `<p>If this round closes a leg, the <strong>Imperial Assessment</strong> is checked right after these bills. The settlement screen names the demand and any Edict before you commit, so read it while you can still change course.</p>` : ""}`,
    },
    ...(horizon
      ? [
          {
            title: "⚓ Captain Origins",
            content: `<p>Before the voyage begins, choose a <strong>Captain Origin</strong>: your starting loadout and special rules for the voyage.</p>
<p>In a harbor, every captain picks their own origin on the Welcome screen, and the picker previews the Gold you will actually open with. For a solo voyage, choose it in Sail Alone. A Daily Voyage assigns your origin.</p>
<ul>
  ${originCards("en", true)}
</ul>
<p>Some origins unlock as your Renown grows. A locked card stays visible and names the Renown level it opens at, so a captain always knows what is ahead.</p>`,
          },
          {
            title: "🧭 The Sea Chart",
            content: `<p>Every Horizon round opens on the <strong>Sea Chart</strong>. It lays the leg out as columns, one column per round. Each port card names the ports it leads to next round, so the whole leg is visible from the first choice, ending on the leg's Assessment port in the last column.</p>
<div class="pm-tut-note">
  <strong>🧭 Charting, round by round</strong><br>
  Pick one port of call, then Set Sail. The port holds that round's market, and if it carries a trait, the trait applies until the round closes. The Boon draft follows the chart. A card marked with a Tiding holds a short story at that stop, answered after the port is chosen and before the helm is free.
</div>
<p>Some ports change traits each leg. A trait listed with a port name always applies there.</p>
<ul>
${portTraits("en", true)}
</ul>
<p>The waters ahead line under the cards previews the coming rounds, so a trait worth a detour is worth planning for now.</p>`,
          },
          {
            title: "⚖️ Imperial Assessments",
            content: `<p>Each leg ends with an <strong>Imperial Assessment</strong>, checked right after wages and maintenance at Settlement. The assessor asks one of three things:</p>
<ul>
  <li><strong>Tribute</strong>: pay a fixed amount of Gold.</li>
  <li><strong>Levy</strong>: fill the order for the Assessment port on your trade board.</li>
  <li><strong>Feat</strong>: complete the required orders this round or keep the required Gold after all bills are paid.</li>
</ul>
<p>Every Assessment also carries an <strong>Edict</strong> for the whole round, announced in advance. Edicts cover doubled freight, doubled VAT, two fewer cargo lots, no escorts, lower payouts on Silk, Cotton Clothes, Brocade and Sachet orders, or a round with no boon at all.</p>
<p>${legs.impoundOnFail ? "On these waters a failed Assessment <strong>impounds your ship</strong> and ends the voyage immediately, with no crown. Plan the leg around the demand, not just the round." : `On these waters a failed Assessment does not end the voyage. You sail on <strong>Under Watch</strong> instead: ${watch?.desc ?? ""} A Tribute you could not pay is not forgiven either: it falls due in full at your next Assessment, on top of that demand. On the final leg, a failed Assessment still completes the voyage without the Emperor's commendation.`}</p>
<p>Every Assessment also requires payment of any unpaid Tribute and Dragon King tolls. The Dragon King's Debtor owes another 50 Gold each time. Only Gold left after these payments counts toward a Feat.</p>
<p>The Imperial Clerk reduces demands by 15%. The Uncrowned Emperor chooses between two demands raised by 25% and ignores Edicts. The Exiled Minister keeps all Burdens after an Assessment.</p>
<p>Check the status panel or the settlement screen any time. Both read the same demand the assessor will check, every adjustment included.</p>`,
          },
          {
            title: "🏺 Jade Curios and Burdens",
            content: `<p>${CURIO_OFFER.en}</p>
<p>All offered curios leave the Assessment deck once you choose.</p>
<p><strong>Burdens</strong> are the other side of the ledger. Under Watch is one: ${watch?.desc ?? ""}</p>
<p>Your Ship tab lists the curios aboard, and marks any that have already been spent.</p>`,
          },
          {
            title: "🧵 Trade Lines",
            content: `<p>Every boon and module belongs to one of seven <strong>Trade Lines</strong>: Loom, Kiln, Freight, Broker, Southern Seas, Crew, or Ledger. Every curio does as well, except the Jade Cicada and the Imperial Writ, which owe no line.</p>
<ul>
  <li>${LINE_PIECES.en}</li>
  <li>A Boon counts this round. For the Wind Keeper it also counts next round unless the Ministry of Rites forbids Boons.</li>
  <li>Two pieces of a line light its first bonus; a third lights its capstone, unless an origin lowers them.</li>
  <li>Horizon drafts lean toward lines you are one piece short of.</li>
  <li>Calculate each bonus or penalty on the current payout. Round the amount down before adding or subtracting it. A 20% gain then a 20% cut takes 100 Gold to 120 and then 96.</li>
</ul>
<p>The Ship tab lists your pieces and active bonuses for each line.</p>`,
          },
          {
            title: "📜 Tidings at Sea",
            content: `<p>Some chart cards carry a <strong>Tiding</strong>: a short story waiting at that stop. The card is marked before you commit, and the story opens after the port of call is chosen.</p>
<p>Read each answer's possible outcomes and odds before choosing. The Pilgrim sees exact probabilities.</p>
<ul>
  <li>An outcome can pay Gold or cargo, or cost you either.</li>
  <li>It can hire a skilled artisan, or grant a Jade Curio.</li>
  <li>It can lay a Burden, such as Owed a Favor or Ill Repute, or lift the first Burden you carry.</li>
  <li>A few stories keep one more answer for a single Captain Origin, and only that captain is shown it.</li>
</ul>
<p>The outcome is rolled once and recorded. The resolved card stays on the chart screen for the round, and a reload shows the same result rather than rolling again. Set Sail stays closed until the Tiding is answered.</p>`,
          },
          {
            title: "🪙 Seals, the Almanac, and the Daily Voyage",
            content: `<p><strong>Jade Seals</strong> are a harder ladder above each tier. Seal I is open from the start, and completing a standard Horizon Voyage at a seal opens the next one on that same tier. Every lower seal stays in force, and each seal adds ten percent to the Renown the voyage pays. Choose a seal in Chart a Harbor or Sail Alone. A seal above your record is locked and names the one to clear first.</p>
<p><strong>The Almanac</strong> is your account wide book. Renown opens its pages, and each curio, boon, module, port, Tiding, and origin fills in once it is offered, then gains a Used mark once it is chosen. The Voyages tab keeps your last fifty voyages. Open it from the Captain's Legacy card in the Lobby.</p>
<p><strong>The Daily Voyage</strong> gives every captain the same waters, origin, chart, and Assessments each day. The market still depends on your route. It is solo, carries no seal, and is one attempt. You can resume it, but you can never restart it. Its board ranks the captains you have sailed with by legs cleared, then Reputation, then Gold.</p>`,
          },
        ]
      : []),
    {
      title: "🚢 You are ready",
      content: `<p>Keep these points in mind as you play:</p>
<ul>
  <li>Raw material orders can bring in Gold quickly. Compare the payout with freight and purchase costs.</li>
  <li>Always keep at least <strong>30 Gold above</strong> what Settlement will cost you.</li>
  <li>Hire artisans only when you can cover <strong>two full rounds of wages</strong>.</li>
  <li>Upgrade when another module slot or a freight discount is worth the cost.</li>
  ${solo ? "<li>No loans and no bartering on a solo voyage. Hold a bigger cash cushion than you would in a harbor, and keep a way to raise Gold quickly before each settlement.</li>" : "<li>Caught short by pirates or a bad round? Ask the harbor for a loan before you assume the voyage is over.</li>"}
  ${horizon ? "<li>The next Imperial Assessment and its Edict are always on the status panel. Read them before you buy for the round.</li>" : ""}
  ${horizon ? "<li>A card that completes a Trade Line is often worth more than a stronger standalone card. Check the Ship tab before drafting.</li>" : ""}
  ${horizon ? "<li>Your origin's rule lasts the whole voyage. Play to it: build the line it favors, and read every Tiding if you are the Pilgrim.</li>" : ""}
  ${horizon ? "<li>A Jade Seal stacks every lower seal, so read the whole detail card before choosing one. The Almanac remembers every page you meet, and the Daily Voyage is one attempt a day, resumable but never restartable.</li>" : ""}
  <li>Your final Reputation earns Renown XP. Check your Captain’s Legacy in the Lobby.</li>
  <li><kbd>Ctrl+S</kbd> saves your voyage &nbsp;·&nbsp; <kbd>F1</kbd> opens the full guide.</li>
</ul>
<div class="pm-tut-finale">
  <strong>Good winds and good margins, Captain. ⚓</strong>
</div>`,
    },
  ];
}

function raidCopyZh(cfg: DifficultyConfig): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const [first, second] = cfg.pirateChance;
  return second === undefined || second === first
    ? pct(first)
    : `${pct(first)}，航程过半后升至 ${pct(second)}`;
}

function tutorialStepsZh(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): { title: string; content: string }[] {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const watch = burdenById("under_watch");
  return [
    {
      title: "⚓ 登船",
      content: `<p>${APP_NAME_ZH} 带你回到古老的丝绸之路。${cfg.rounds} 个回合，有限的资金，港口里还有一众商人处处与你周旋。</p>
<p>眼前这片水域为 <strong>${cfg.nameZh ?? cfg.name}</strong>：${cfg.taglineZh ?? cfg.tagline}</p>
${horizon ? `<p>这是一段<strong>远洋航程</strong>。${cfg.rounds} 个回合被分为 ${legs.legs.length} 个航段（每段依次为 ${legs.legs.join("、")} 个回合），每个航段都以一场<strong>朝廷考核</strong>收尾。${legs.impoundOnFail ? "一旦失败，考核使将扣押你的船只，航程当场结束。" : "在这片温和的水域，考核失败会让你处于朝廷监视之下，下一次要求提高四分之一；只有最后一个航段例外，考核失败仍会完成航程，但得不到皇帝的嘉奖。"}</p>` : ""}
${solo ? "<p>你将独自航行。没有其他船长，没有以物易物，也没有人借钱给你。港口市场、交易板与自己的谋划，便是全部。</p>" : ""}
<p>规则不难上手，但起步时银钱吃紧，一连串错误的决定会迅速累积。下面说说最容易让新船长翻船的几条规矩。</p>
<p class="pm-tut-fine">随时按 F1 查看航海指南。</p>`,
    },
    {
      title: "🏆 你在争什么",
      content: `<p>${solo ? "独自航行无人称霸。你的声望与名望仍会如实记录。" : `${cfg.rounds} 个回合之后，在顺利完成航程且有资格获封的船长中，声望最高者将赢得<strong>海上霸主</strong>的称号。`}订单按实际收入扣除运费后计入声望，进货成本不扣声望。</p>
${horizon ? `<p>每个航段还会以一场<strong>朝廷考核</strong>收尾，在这片水域落于第 ${assessmentRounds.join("、")} 回合。${legs.impoundOnFail ? "每一场都须通过，航程方能继续；通过最后一场，" : "通过最后一场，"}还将赢得皇帝的嘉奖。</p>` : ""}
<p>请预留工钱与维护费，<strong>避免破产</strong>。${horizon ? `翠玉金蝉可补足一次缺口，用后金币归零。${solo ? "若仍付不起账单，航程就此结束。" : "在同舟航程中，先用金蝉，再检查船队救援。两者都无法补足时，船只靠港休整。非同舟航程若仍付不起账单，航程就此结束。"}` : "若付不起账单，航程就此结束。"}</p>
${horizon ? `<p>基础启航资金为 <strong>${cfg.startingGold}</strong> 金币，实际金额取决于出身与玉印。在远洋航程中，名望不会带来额外资金，而是开启航海宝鉴的书页与更多船长出身。玉印是另行攀登的阶梯：玉印 I 一开始便可选择，在某个玉印下完成一段普通远洋航程，便开启同一档的下一枚。每枚玉印都可能附有自己的艰难，而玉印 VI 会再从钱袋中减去 20 金币。</p>` : `<p>启航资金为 <strong>${cfg.startingGold}</strong> 金币，名望渐长还会带来些许加成。这笔钱足够起步，却经不起挥霍。</p>`}`,
    },
    {
      title: "🔄 一回合的流程",
      content: `<p>${cfg.rounds} 个回合，每回合依次走过以下步骤${solo ? "" : "，采购之后还有一小段以物易物的窗口"}：</p>
<div class="pm-tut-steps">
  ${horizon ? `<div class="pm-tut-step" data-tone="teal"><strong>🧭 海图</strong><br><span>选定本回合的停靠港</span></div>` : ""}
  <div class="pm-tut-step" data-tone="violet"><strong>🌿 福缘抽取</strong><br><span>为本回合挑选一项福缘</span></div>
  <div class="pm-tut-step" data-tone="jade"><strong>① 采购</strong><br><span>在港口市场备货</span></div>
  ${solo ? "" : `<div class="pm-tut-step" data-tone="amber"><strong>🤝 易物</strong><br><span>与其他船长交换货物</span></div>`}
  <div class="pm-tut-step" data-tone="indigo"><strong>👥 匠人</strong><br><span>雇佣与指派制造</span></div>
  <div class="pm-tut-step" data-tone="sky"><strong>② 交易</strong><br><span>向等候的买家售货</span></div>
  <div class="pm-tut-step" data-tone="gold"><strong>③ 结算</strong><br><span>产出到位，账单到期</span></div>
  <div class="pm-tut-step" data-tone="rose"><strong>④ 船坞</strong><br><span>改装你的船只</span></div>
</div>
${horizon ? "<p>远洋回合以<strong>海图</strong>开场：先选一处停靠港，随后抽取福缘。停靠港坐拥本回合的市场；若它带有特质，特质会一直生效到回合结束。</p>" : ""}
${horizon ? "<p>在航段收尾的回合，<strong>朝廷考核</strong>会在结算的账单之后立即核对。</p>" : ""}
<p class="pm-tut-fine"><kbd>Ctrl+Enter</kbd> 可不点鼠标切换阶段。</p>`,
    },
    {
      title: "🏪 港口采购",
      content: `<p>港口市场可能出售麻布、丝绸、茶叶，价格每回合浮动。此时买入${solo ? "" : "，需要的话再去易物"}，交易阶段卖出。</p>
${horizon ? "<p>远洋航程会随着航段推进，逐步开放新的货物、港口与匠人。航海指南按回合列出新开放的货物和匠人。</p>" : ""}
<p><strong>牙行</strong>会随机透露一种货物及求购的港口。交易阶段开始时，匹配的订单<em>必定</em>出现，届时便能看到需求数量和报酬。</p>
<div class="pm-tut-tip">
  💡 只要有匹配的订单且能备齐所需货物，原材料买入当回合就能卖出。未售出的货物会留在货舱里。
</div>`,
    },
    ...(solo
      ? []
      : [
          {
            title: "🤝 易物",
            content: `<p>采购后可用货物或金币向全港或指定船长报价，例如用多余的麻布换丝绸。私下报价仅限指定船长查看和接受。</p>
<p>此时交易板尚未开放。如果牙行密语提到有人求购丝绸，而你有多余的茶叶，不妨趁现在用茶叶换些丝绸。</p>
<div class="pm-tut-tip">
  两边的数量都须为正整数，不得用同一种物品互换，也不得超出现有库存。报价一经挂出，那份货物便被预留，直到有人接下、你撤回报价或易物结束。
</div>
<p>易物并非必须。若板上没有合心意的买卖，或无人开口，径直进入下一阶段便是。</p>`,
          },
        ]),
    {
      title: "📋 交易阶段",
      content: `<p>交易订单纷至沓来，你要以船上的货物一一对应。每笔订单都写明所需货物、报酬与运费，扣去费用与税之后剩下的，才归你所有。</p>
<p>一个阶段之内，只要货舱承受得起，你想交多少笔订单都可以。</p>
<div class="pm-tut-note">
  📌 <strong>成品</strong>（麻衣、布衣、绫罗绸缎、香囊）的售价可能高于原材料。若让船上的匠人制作，交易结束后才会完工。
</div>
${mandates.length ? `<p>📜 在第 ${mandates.join("、")} 回合，皇上会下<strong>旨意</strong>：一笔报酬固定的大订单，即便要的是成品也免征增值税。它要的货常常多过一回合所能备齐，不妨及早囤货${solo ? "" : "，缺的再靠易物补上"}。</p>` : ""}
${horizon ? `<p>⚖️ 若某航段的考核为<strong>征课</strong>，皇上的订单便会出现在你的交易板上。须交付这笔订单并在考核时付清欠款与龙王另收的金币。此单免征增值税。</p>` : ""}`,
    },
    {
      title: "⚠️ 匠人的陷阱",
      content: `<p>匠人把原材料制成高价值的成品，并在每次结算时领取工钱。请按成品入舱的时间安排生产。</p>
<div class="pm-tut-alert">
  指派任务时立即消耗材料。<br>成品在本回合结算时入舱，赶不上本回合的交易订单。
</div>
<p>${voyageArtisans(difficulty, mode)
        .map((w) => `${w.pluralZh}（${w.wage} 金币）`)
        .join(
          "、",
        )}<strong>每回合</strong>都要开工钱，闲时也一样。等你手头的金币足以在支付其他账单之外，还够垫付至少两回合的工钱，再考虑雇人。</p>`,
    },
    {
      title: "🏴‍☠️ 结算时的海盗",
      content: `<p>每回合结算时先判定海盗袭扰，基础概率为 ${raidCopyZh(cfg)}。遭袭时通常会失去全部金币。</p>
<p>在那次掷骰发生之前，你有一次选择：按现有金币的 ${escortPct(cfg)} 计基础费用雇佣护航，确保平安通过；或者照常启航，海盗若未现身，金币便仍归你。</p>
${cfg.brokerCorruption ? `<p>${brokerLeak(cfg, "zh")}</p>` : ""}
${horizon ? "<p>有一道敕令「水师钦差」，会在其回合内关闭港口的护航。神风等其他保护仍然有效。</p>" : ""}
<div class="pm-tut-tip">
  💡 先看清实际袭扰概率、可能的损失和护航费。「草船借箭」能让你在遇袭时获利。
</div>`,
    },
    {
      title: "💸 结算",
      content: `<p>打发走海盗之后，两份账单到期：</p>
<div class="pm-tut-steps pm-tut-wide">
  <div class="pm-tut-step pm-tut-bill" data-tone="sky">
    <div class="pm-tut-bill-icon">🔧</div>
    <div><strong>船只维护</strong><br>
    <span>${cfg.maintenance} 金币，每回合按此基础费用调整</span></div>
  </div>
  <div class="pm-tut-step pm-tut-bill" data-tone="rose">
    <div class="pm-tut-bill-icon">👥</div>
    <div><strong>匠人工钱</strong><br>
    <span>每人每回合基础工钱 ${wageBounds(difficulty, mode).join(" 至 ")} 金币</span></div>
  </div>
</div>
<p>侧栏中的<strong>「费用」</strong>页会列出当前账单。花任何一笔钱之前，先看一眼。</p>
${solo ? `<p>独自航行时无法借款，请预留足够的金币支付账单。</p>` : `<p>金币不够时，可在结算界面向其他船长借款。请在航程结束前通过「费用」页还款。即使航程提前结束，也会自动用剩余金币偿还未清借款。</p>`}
${horizon ? `<p>若本回合为航段收尾，<strong>朝廷考核</strong>会在这些账单之后立即核对。结算界面会在你确认之前写明要求与相关敕令，趁还能改弦更张，务必细读。</p>` : ""}`,
    },
    ...(horizon
      ? [
          {
            title: "⚓ 船长出身",
            content: `<p><strong>船长出身</strong>决定本次航程的初始配置与特殊规则。</p>
<p>在港口中，每位船长在启航画面各自选择出身，选择器会预览你实际启航时的金币。独自航行则在「独自启航」对话框中选择。每日航程会指定出身。</p>
<ul>
  ${originCards("zh", true)}
</ul>
<p>部分出身会随名望增长而解锁。锁住的卡片依然可见，并写明解锁所需的名望等级，船长总能看清前路。</p>`,
          },
          {
            title: "🧭 海图",
            content: `<p>每个远洋回合都以<strong>海图</strong>开场。海图将整个航段铺成纵列，每回合为一列。每张港口卡片都写明下一回合通往哪些港口，因此从第一次落笔起，整段航程便一目了然，最后一列是航段的考核港。</p>
<div class="pm-tut-note">
  <strong>🧭 逐回合绘图</strong><br>
  选定一处停靠港，然后扬帆。港口坐拥本回合的市场；若它带有特质，特质会持续到本回合结束。绘图之后便是福缘抽取。带见闻标记的卡片在该站藏着一则短故事，选港之后、掌舵之前作答。
</div>
<p>部分港口的特质随航段改变。标明港名的是该港固定的特质。</p>
<ul>
${portTraits("zh", true)}
</ul>
<p>卡片下方的「前方水域」会预告接下来的回合，值得绕道的特质，值得现在就纳入盘算。</p>`,
          },
          {
            title: "⚖️ 朝廷考核",
            content: `<p>每个航段都以一场<strong>朝廷考核</strong>收尾，在结算的匠人工钱与船只维护之后核对。考核使只问三件事之一：</p>
<ul>
  <li><strong>贡金</strong>：缴纳一笔固定数额的金币。</li>
  <li><strong>征课</strong>：在交易板上完成送往考核港的征课订单。</li>
  <li><strong>功业</strong>：在本回合完成指定数量的交易订单，或在付清账单后仍持有指定数额的金币。</li>
</ul>
<p>每场考核还会附上一道贯穿全回合的<strong>敕令</strong>，提前昭告。敕令的内容包括运费翻倍、增值税翻倍、市场少两批货物、禁止护航、丝绸、布衣、绫罗绸缎和香囊订单报酬下降，或整整一回合没有福缘。</p>
<p>${legs.impoundOnFail ? "在这片水域，考核失败会<strong>扣押你的船只</strong>，航程就此终结，无缘称霸。请围绕考核的要求来规划航段，而不只是规划单个回合。" : `在这片水域，考核失败并不会终结航程。你会以<strong>朝廷监视</strong>之身继续航行：${watch?.descZh ?? watch?.desc ?? ""} 无力缴纳的贡金也不会一笔勾销，它会在下一场考核时连同那次的要求一并追缴。最后一个航段例外：考核失败仍会完成航程，只是得不到皇帝的嘉奖。`}</p>
<p>每场考核都须付清拖欠的贡金与龙王欠款。龙王债客每次还须另付 50 金币。只有付清这些款项后剩余的金币才计入功业。</p>
<p>朝廷书吏的考核要求降低 15%。无冕之君可从两项要求中任选一项，两项均提高 25%，敕令对其无效。贬谪重臣的负担不会因考核而解除。</p>
<p>随时查看状态面板或结算界面，二者读的是考核使将要核对的同一份要求，所有调整早已计入。</p>`,
          },
          {
            title: "🏺 玉制珍玩与负担",
            content: `<p>${CURIO_OFFER.zh}</p>
<p>选定后，所有呈上的珍玩都会移出考核赠礼牌堆。</p>
<p><strong>负担</strong>是账簿的另一面。朝廷监视便是其一：${watch?.descZh ?? watch?.desc ?? ""}</p>
<p>你的「船只」页会列明随船的珍玩，并标出已经用去的那几件。</p>`,
          },
          {
            title: "🧵 商路",
            content: `<p>每一份福缘与船只模块，都归于七条<strong>商路</strong>之一：织造、窑火、航运、牙行、南洋、匠坊、账房。珍玩也是如此，唯有翠玉金蝉与皇命恩诏不属于任何商路。</p>
<ul>
  <li>${LINE_PIECES.zh}</li>
  <li>福缘计入当回合。守风人的福缘还会计入下一回合，除非遇到「礼部传旨」。</li>
  <li>一条商路集齐两件，点亮第一重加成；集齐三件，点亮压轴加成，除非某位出身将其提前。</li>
  <li>远洋抽取会倾向于你只差一件便能点亮的商路。</li>
  <li>每次按当前报酬计算加成或扣款，先将增减额向下取整，再加上或扣除。100 金币先加 20% 再减 20%，先变为 120 金币，最后剩 96 金币。</li>
</ul>
<p>「船只」页会列出每条商路的件数与生效中的加成。</p>`,
          },
          {
            title: "📜 见闻",
            content: `<p>有些海图卡片带着一则<strong>见闻</strong>：一段在你停靠之处等候的小故事。落笔之前卡片便有标记，选定停靠港之后，故事方才展开。</p>
<p>选择前先查看每个答案的可能结果和概率。朝圣香客能看到精确概率。</p>
<ul>
  <li>结局可能奉上金币或货物，也可能让你失去其中一样。</li>
  <li>可能雇得一位熟练匠人，或赠你一件玉制珍玩。</li>
  <li>可能落下一重负担，如「欠下人情」或「名声不佳」，也可能卸下你身上的第一重负担。</li>
  <li>有几则故事另藏着一个答案，只留给某一种船长出身，也只有那位船长看得到。</li>
</ul>
<p>结局只掷一次，并会记录在案。尘埃落定的卡片会在海图上留到本回合结束，刷新之后仍是同一结果，不会重掷。见闻未作答之前，扬帆按钮不会开启。</p>`,
          },
          {
            title: "🪙 玉印、航海宝鉴与每日航程",
            content: `<p><strong>玉印</strong>是每一档水域之上更险峻的阶梯。玉印 I 一开始便可选择；在同一档下以某枚玉印完成普通远洋航程，便开启下一枚。所有更低的玉印依然生效，且每枚玉印都会让航程所得名望增加一成。在「开设港口」或「独自启航」对话框中选择玉印；超出你纪录的玉印会被锁住，并写明须先通过的是哪一枚。</p>
<p><strong>航海宝鉴</strong>是伴随你账号的书卷。名望开启书页，每一件珍玩、福缘、船只模块、港口、见闻与出身，初次呈上时充盈书页，被选用后再添一枚「已用」的印记。「航程」页会记住你最近五十段远航。从大厅的船长传承卡片打开它。</p>
<p><strong>每日航程</strong>是每天一次的航程，所有船长的水域、出身、海图和考核相同。市场仍受航线影响。它独自进行，不附玉印，只有一次机会。你可以续上，却不能重新开始。它的榜单按通过的航段、再按声望、再按金币，为与你同行过的船长排位。</p>`,
          },
        ]
      : []),
    {
      title: "🚢 万事俱备",
      content: `<p>航行之时，请把这些记在心上：</p>
<ul>
  <li>原材料订单可快速回笼资金。记得对比报酬、运费与进货成本。</li>
  <li>永远在结算的开销之上，留出至少 <strong>30 金币</strong>。</li>
  <li>只有当你能垫付<strong>整整两回合的工钱</strong>时，才雇匠人。</li>
  <li>衡量新槽位和运费折扣的价值，再决定是否升级。</li>
  ${solo ? "<li>独自航程没有借款，也没有易物。钱袋要比在港口时更厚实，并在每次结算之前想好临时筹钱的法子。</li>" : "<li>被海盗或一个糟糕的回合逼到墙角？在断定航程终结之前，先向港内开口借款。</li>"}
  ${horizon ? "<li>下一场朝廷考核与它的敕令，始终写在状态面板上。为本回合采购之前，先读一遍。</li>" : ""}
  ${horizon ? "<li>一张能凑齐商路的卡片，往往胜过一张单看更强的卡片。抽取之前，看看「船只」页。</li>" : ""}
  ${horizon ? "<li>出身的规矩贯穿整个航程。顺势而为：为它偏爱的那条商路添砖加瓦；若你是朝圣香客，就把每一则见闻都读遍。</li>" : ""}
  ${horizon ? "<li>一枚玉印会叠加所有更低的玉印，选择之前请把详情卡片读完。航海宝鉴记得你遇见的每一页，而每日航程每天只有一次，可以续上，不能重新开始。</li>" : ""}
  <li>最终声望会折算为名望经验。可在大厅查看船长传承。</li>
  <li><kbd>Ctrl+S</kbd> 保存航程 &nbsp;·&nbsp; <kbd>F1</kbd> 打开完整指南。</li>
</ul>
<div class="pm-tut-finale">
  <strong>愿风向顺遂，愿利市三倍，船长。 ⚓</strong>
</div>`,
    },
  ];
}

export function guideText(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
  locale: "en" | "zh" = "en",
): string {
  if (locale === "zh") return guideTextZh(difficulty, mode, solo);
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const laterTierRounds = tierOpenings(difficulty, mode).map((o) => o.round);
  const laterTierNote = laterTierRounds.length
    ? `the later tiers open on round${laterTierRounds.length === 1 ? "" : "s"} ${laterTierRounds.join(" and ")}`
    : "no later tier ever opens in these waters";
  const watch = burdenById("under_watch");
  const owed = burdenById("owed_favor");
  const ill = burdenById("ill_repute");
  return `⚓ ${APP_NAME}: Rules

🌊 These Waters: ${cfg.icon} ${cfg.name}
${horizon ? cfg.tagline : cfg.summary}
${
  horizon
    ? `
🏛️ Horizon Voyage:
• The ${cfg.rounds} rounds are cut into ${legs.legs.length} legs: ${legs.legs.map((n, i) => `leg ${i + 1} runs ${n} rounds`).join(", ")}
• Every round opens on the Sea Chart: choose a port of call before the boon draft
• The port of call holds that round's market, and some ports carry a trait, listed under Port Traits below
• Each card on the chart names the ports it leads to next round, and the leg's last column is the Assessment port alone
• Some cards carry a Tiding: a short story at that stop, answered after choosing the port and before Set Sail
• An Imperial Assessment falls on ${assessmentRounds.length === 1 ? "round" : "rounds"} ${assessmentRounds.join(", ")}
• Base Tribute by leg before modifiers: ${legs.tribute.map((g, i) => `Leg ${i + 1}: ${g} Gold`).join(", ")}
• Each Assessment is a Tribute, a Levy, or a Feat, always with an Edict for the whole round
• ${legs.impoundOnFail ? "A failed Assessment impounds your ship and ends the voyage" : "On any leg but the last, a failed Assessment leaves you Under Watch instead of ending the voyage; a failed final Assessment still completes the voyage, without the Emperor's commendation"}
• Pass the final Assessment to earn the Emperor’s commendation and 25 Reputation
• Boons, modules and all but two curios belong to seven Trade Lines; two pieces light a line and a third lights its capstone, unless an origin lowers them
• Jade Seals sit above the waters: each seal stacks every lower one and adds ten percent to the Renown payout, and completing a standard Horizon Voyage under a seal opens the next on that tier
• Renown adds no starting Gold here: it opens Almanac pages and more Captain Origins
• The Almanac in the Lobby records every curio, boon, module, port, Tiding, and origin you meet, plus your last fifty voyages
• The Daily Voyage is one seeded run a day, with a fixed origin and chart. You can resume it but never restart it
• A Horizon harbor may share its Sea Chart, so every captain charts the same ports, with the same Tidings for captains of equal Renown, while markets and orders stay personal
• Horizon Voyages use Imperial Assessments in place of Emperor’s Mandates

⚓ Captain Origins:
• In a harbor every captain picks their own on the Welcome screen; choose it in Sail Alone for a solo voyage. A Daily Voyage assigns your origin
${originCards("en")}
`
    : ""
}
🚢 Objective:
Sail ${cfg.rounds} rounds, accumulate wealth and Reputation!
${horizon ? "Weather each leg's Imperial Assessment, and finish the voyage.\n" : ""}${solo ? "You sail alone: no bartering, no loans, and no crown at the end, only your own record.\n" : ""}
${marketReference(difficulty, mode, false)}
• Hiring requires enough Gold for the quoted wage. Pay at Settlement, even for idle artisans. Dismissal costs one base wage immediately
• Artisans normally become skilled after producing two items. A skilled artisan makes two per batch before bonuses
${charterCopy(difficulty, mode)}
🧾 Tax System:
• Base VAT per finished item is 5% of the positive margin after average material costs and the recipe’s base wage, rounded down
• Income Tax starts at 10% of positive round profit, charged after the Shipyard

🔮 Broker's Whisper:
• At Port Purchase: click "Broker's Whisper" to open the window
• The base price is 5 Gold per rumor. Check the offer for the current price and number of rumors
• Every revealed rumor guarantees a matching order
• At Renown ${BROKERS_FAVOR_UNLOCK_LEVEL}, Broker’s Favor lets you request one buyer per voyage during Trade Transaction. Calling it spends the Favor immediately. Deliver the new order to sell the goods and pay the commission${cfg.brokerCorruption ? `\n• ${brokerLeak(cfg, "en")}` : ""}
${
  solo
    ? ""
    : `
🤝 Barter:
• Right after Port Purchase, before Trade Transaction opens: trade directly with the other captains in your harbor
• Select "Anyone" to let any other captain in the harbor accept your offer
• An offer can't be an item for itself, and both amounts must be whole numbers of at least 1
• You can never offer more than you currently own, it's set aside the moment you post, and returned to you if you cancel or nobody takes it
• For a private offer, select a captain under "Offer it to". Only you and that captain can see it
`
}
🔧 Ship Modules:
• At the Shipyard: upgrade your ship to unlock Module Slots
• With a full ship, choose which module to replace. The old module stops working as soon as you confirm the replacement
• A draft uses unlocked modules, and ${laterTierNote}
• Installed modules never return to a draft while equipped${horizon ? ", and Renown fences some off until its pages open" : ""}
• You can refresh the choices for free once per round. The draft shows new choices first

🧭 Boon Draft:
• Choose one boon for this round from the tiers this voyage has opened
• The founding tier holds ${BOONS_TIER0.length} boons, and ${laterTierNote}
• Artisan's Inspiration requires an artisan on your roster. Emergency Loan is common only while you hold under ${EMERGENCY_LOAN_PURSE} Gold
• A swap costs 10 Gold${horizon ? " unless an Origin or Jade Seal changes the price" : ""}. Swap once per round for boons you were not just offered${horizon && !solo ? "\n• In a Fleet, Signal Flags makes a permitted swap free even at Seal IV or higher. It does not use the Free Trader’s allowance for the leg." : ""}

🏴‍☠️ Pirates and Escorts:
• Before wages and maintenance, the base raid probability is ${raidCopy(cfg)}. A raid normally takes all your Gold
• An escort prevents a raid. Its base fee is ${escortPct(cfg)} of your current Gold, rounded down
• The choice has to be made before that round's pirates are rolled for
${horizon ? "• The Admiralty Envoy Edict closes the harbor to escorts for its round\n" : ""}${mandates.length ? `\n📜 Emperor's Mandates:\n• On round${mandates.length === 1 ? "" : "s"} ${mandates.join(", ")} the Emperor commissions one large order at a fixed reward\n• No VAT is charged on a mandate, even when it asks for finished goods\n${solo ? "" : "• Every captain in the harbor is dealt the same mandate, and each fills their own\n"}` : ""}${
    solo
      ? ""
      : `
📣 Word on the Docks:
• Whichever captain is first in the harbor to complete ${WORD_ON_THE_DOCKS_THRESHOLD} trade orders total this voyage wins ${WORD_ON_THE_DOCKS_REWARD} Gold on the spot
• It's a race against the rest of the harbor, not a scheduled event: it can land on any round, for any captain
• Announced to the whole harbor the moment it's won, same as any other harbor wide milestone

🌊 Tidewatch Alerts:
• Tidewatch triggers when the harbor’s combined Reputation reaches ${TIDEWATCH_SURGE_THRESHOLD}
• From the next Port Purchase onward, every captain's board gets one extra cargo lot, for the rest of the voyage
• This never changes your voyage length or which tier's goods you see, only how busy the market gets
`
  }${
    solo
      ? ""
      : `
⚓ Convoy Ventures:
• Open Dues in the Hold to post a venture with a target of ${CONVOY_VENTURE_MIN_TARGET} to ${CONVOY_VENTURE_MAX_TARGET} Gold
• Any captain still sailing, including the poster, can contribute through the end of the deadline round
• Reach the target and each contributor earns ${Math.round((CONVOY_VENTURE_PAYOUT_MULTIPLIER - 1) * 100)}% on top of their stake. If the deadline or voyage ends first, each gets back ${Math.round(CONVOY_VENTURE_FAILURE_REFUND_RATE * 100)}% of their stake
• Each captain's payout or refund rounds to the nearest Gold. Exactly half a Gold rounds up
• Your whole harbor only ever gets one filled venture per voyage: the moment any venture fills, every other open venture is canceled and fully refunded, and posting a new one is disabled until the next voyage
• Set the deadline ${CONVOY_VENTURE_MIN_ROUNDS_AHEAD} to ${CONVOY_VENTURE_MAX_ROUNDS_AHEAD} rounds ahead. It must fall before the final round
• Each captain can contribute up to ${Math.round(CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE * 100)}% of the target rounded up to the next whole Gold. At least two captains must contribute to fill it

🆘 Financial Aid:
• Can't cover this round's wages or maintenance? Ask the harbor for a loan, right on the settlement screen
• Any captain with enough Gold can lend it to you on the spot; it's in your hands immediately
• Repay from Dues before your voyage ends. Any unpaid loans settle automatically from your remaining Gold, even if you go bankrupt${horizon ? " or your ship is impounded" : ""}
• Any shortfall counts as a default. A voyage that ends in bankruptcy${horizon ? " or impoundment" : ""} keeps that outcome
• Lending and backing share a cap of ${helperReputationCapFor(difficulty)} Reputation per voyage. Each loan earns 1 point per 5 Gold lent, rounded down with a minimum of 1 while below the cap

🛡️ Backing:
• Settlement lists outstanding loans you can still back
• A third captain can back one: pledge some of their own Gold as a safety net for the lender, escrowed the instant they pledge it
• Only spent if the loan actually defaults, and only up to whatever was pledged; the lender still eats any shortfall past that
• If the pledge is untouched, you get it all back and earn 1 point per 10 Gold pledged, rounded down with a minimum of 1 while below the shared cap
• One backer per loan; you can't back a loan you're the lender or borrower on yourself
`
  }${
    horizon
      ? `
🧭 Port Traits:
${portTraits("en")}

⚖️ Imperial Assessments:
• Each leg ends with one, checked after wages and maintenance at Settlement
• Tribute: pay a set amount of Gold
• Levy: fill the order for the Assessment port on your trade board
• Feat: complete the required orders this round or keep the required Gold after wages, maintenance, arrears and any Dragon King toll
• Every Assessment brings one Edict for the whole round. It can double freight or VAT, remove two cargo lots, block escorts or boons, or cut payouts on Silk, Cotton Clothes, Brocade and Sachet orders
• ${legs.impoundOnFail ? "On these waters a failed Assessment impounds your ship and ends the voyage on the spot" : `On these waters a failed Assessment leaves you Under Watch instead of ending the voyage: ${watch?.desc ?? ""} A Tribute you could not pay falls due in full at your next Assessment, on top of that demand. On the final leg, a failed Assessment still completes the voyage without the Emperor's commendation.`}
• Pay any Tribute arrears and Dragon King tolls at every Assessment, including order Feats
• Demand modifiers multiply. Round Gold up and order counts or total Levy quantities to the nearest whole number. A change of at least 10% moves the count by at least one, down to a minimum of one order or one unit of each good
• The status panel and Settlement show the adjusted demand. The Uncrowned Emperor is exempt from Edicts

🏺 Jade Curios:
• ${CURIO_OFFER.en}
• All offered curios leave the Assessment deck once you choose
• Your Ship tab lists the curios aboard and marks any that have been spent

🧵 Trade Lines:
• Seven lines: Loom, Kiln, Freight, Broker, Southern Seas, Crew, and Ledger
• ${LINE_PIECES.en}
• A boon counts for as long as it lasts
• Two pieces light the line's first bonus, and a third lights its capstone, unless an origin lowers them
• The Ship tab lists every line, its piece count, and the bonus each lit threshold is applying
• Horizon boon and module drafts lean toward lines you are one piece short of
• Calculate each bonus or penalty on the current payout. Round the amount down before adding or subtracting it. Check the order for the final amount

👁️ Burdens:
• ${watch?.name ?? ""}: ${watch?.desc ?? ""}
• ${owed?.name ?? ""}: ${owed?.desc ?? ""} It comes from accepting a censor's help at sea.
• ${ill?.name ?? ""}: ${ill?.desc ?? ""} It comes from a story gone badly at sea.

📜 Tidings:
• Choosing a port marked with a Tiding opens a short story. Pick one response before setting sail
• Read the possible outcomes and odds before choosing. The Pilgrim sees exact probabilities
• Set Sail stays closed until the Tiding is answered, and the resolved card stays on the chart for the rest of the round
• An outcome can pay Gold or cargo, cost you either, hire a skilled artisan, grant a Jade Curio, lay a Burden, or lift one
• Some stories offer an extra answer to one Captain Origin
`
      : ""
  }
🎖️ Captain's Legacy:
• Final Reputation earns Renown XP when the voyage concludes. The base multiplier for these waters is ×${cfg.renownXpMultiplier}
• Renown is permanent: it survives a restart and carries into every future voyage, in any harbor, unlike Gold, cargo, and ship level
• ${horizon ? "In a Horizon Voyage, Renown adds no starting Gold: it opens Almanac pages and more Captain Origins. Jade Seals open by clearing each seal in turn" : "Each Renown level above the first adds 3 starting Gold on a new Classic voyage, up to +60"}
• ${solo ? "A solo voyage crowns no one, but your Reputation and Renown are recorded all the same" : "The eligible captain with the highest Reputation among those who finish is crowned Sea Master"}
• Check your current Renown level, title, and Sea Master crowns any time from the Lobby

🌊 Round Phases:
${horizon ? "0. Sea Chart: choose this round's port of call; its trait applies all round, and any Tiding is answered before Set Sail\n" : ""}Boon Draft: choose this round's boon
1. Port Purchase: buy goods at ports (plus Broker rumors)
${solo ? "" : "   ↳ Barter window opens right after, before Artisan Management\n"}Artisan Management: hire artisans and assign work. Goods arrive at this round's Settlement, after trade.
2. Trade Transaction: complete orders
3. Settlement: pirates may strike first, then wages and maintenance come due${solo ? "" : " (ask for a loan if you're short)"}${horizon ? "\n   ↳ On the last round of a leg, the Imperial Assessment is checked right after" : ""}
4. Shipyard: upgrade your ship and rig modules

⌨️ Shortcuts:
• Ctrl+S: Save Voyage
• Ctrl+Enter: Next Phase
• Ctrl+R: Restart as host${horizon ? " (unavailable on a Daily Voyage)" : ""}
• F1: Navigation Guide

⚓ Fair winds and calm seas, Captain!`;
}

function guideTextZh(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): string {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  const mandates = horizon ? [] : mandateRounds(cfg);
  const legs = HORIZON_LEGS[cfg.key];
  const assessmentRounds = horizon ? horizonAssessmentRounds(cfg.key) : [];
  const laterTierRounds = tierOpenings(difficulty, mode).map((o) => o.round);
  const laterTierNote = laterTierRounds.length
    ? `后续档位在第 ${laterTierRounds.join("、")} 回合开放`
    : "这片水域不会开放后续档位";
  const watch = burdenById("under_watch");
  const owed = burdenById("owed_favor");
  const ill = burdenById("ill_repute");
  return `⚓ ${APP_NAME_ZH}：规则

🌊 这片水域：${cfg.icon} ${cfg.nameZh ?? cfg.name}
${horizon ? (cfg.taglineZh ?? cfg.tagline) : (cfg.summaryZh ?? cfg.summary)}
${
  horizon
    ? `
🏛️ 远洋航程：
• ${cfg.rounds} 个回合分为 ${legs.legs.length} 个航段：${legs.legs.map((n, i) => `第 ${i + 1} 段跑 ${n} 个回合`).join("，")}
• 每回合都从海图开始：抽取福缘之前，先选定一处停靠港
• 停靠港坐拥该回合的市场，部分港口还带着特质，见下文「港口特质」
• 海图上每张卡片都写明下一回合通往哪些港口，航段的最后一列只有考核港
• 部分卡片带着见闻：那是停靠此站的一段短故事，选港之后、扬帆之前作答
• 朝廷考核落在第 ${assessmentRounds.join("、")} 回合
• 各航段未经调整的基础贡金为 ${legs.tribute.map((g, i) => `第 ${i + 1} 段：${g} 金币`).join("，")}
• 每场考核是一份贡金、一次征课或一桩功业，且始终附带一道贯穿全回合的敕令
• ${legs.impoundOnFail ? "考核失败会扣押你的船只，航程就此终结" : "除最后一个航段外，考核失败只会让你处于朝廷监视之下，不会终结航程；最后一个航段失败仍会完成航程，只是得不到皇帝的嘉奖"}
• 通过最后一次考核可获皇帝嘉奖与 25 点声望
• 福缘、船只模块与除两件之外的珍玩分属七条商路；集齐两件点亮商路的第一重加成，集齐三件点亮压轴加成，除非某位出身将其提前
• 玉印高悬于水域之上：每枚玉印叠加所有更低的玉印，并让名望所得增加一成；在同一档以某枚玉印完成普通远洋航程，便开启下一枚玉印
• 名望在此不带来启航资金：它开启航海宝鉴的书页与更多船长出身
• 大厅中的航海宝鉴记录你遇见的每一件珍玩、福缘、船只模块、港口、见闻与出身，以及最近五十段航程
• 每日航程每天一次，出身与海图固定，可以继续，不能重新开始
• 远洋港口可以共用一张海图：每位船长绘出同样的港口，名望相同者见闻也相同，而市场与订单各自独立
• 远洋航程以朝廷考核取代朝廷旨意

⚓ 船长出身：
• 在港口中，每位船长在启航画面各自选择；独自航行则在「独自启航」对话框中选择。每日航程会指定出身
${originCards("zh")}
`
    : ""
}
🚢 目标：
航行 ${cfg.rounds} 个回合，积累财富与声望！
${horizon ? "闯过各航段收尾的朝廷考核，走完全程。\n" : ""}${solo ? "你独自航行：没有易物，没有借款，终点也没有冠冕，只有你自己的纪录。\n" : ""}
${marketReference(difficulty, mode, true)}
• 雇佣时须持有足够支付所示工钱的金币。结算时支付工钱，闲置匠人也不例外。解雇时立即支付一回合的基础工钱
• 匠人通常累计产出两件后成为熟练匠人。熟练匠人的基础产量为每批两件
${charterCopy(difficulty, mode, true)}
🧾 税制：
• 增值税：每件成品售价减去平均材料成本和配方基础工钱后，按正差额的 5% 计算基础税额，向下取整
• 所得税：只对当回合的正利润征税，基础税率为 10%，船坞阶段结束后计征

🔮 牙行密语：
• 港口采购时：点击「牙行密语」打开窗口
• 每则密语的基础价格为 5 金币，实际价格与数量以报价为准
• 每条已探明的密语都会带来一笔对应的订单
• 名望达到 ${BROKERS_FAVOR_UNLOCK_LEVEL} 级后，每次航程可在交易阶段使用一次「牙行恩惠」，为舱中货物召来买家。召来即消耗次数，交付新订单时支付佣金${cfg.brokerCorruption ? `\n• ${brokerLeak(cfg, "zh")}` : ""}
${
  solo
    ? ""
    : `
🤝 易物：
• 港口采购刚结束、交易阶段尚未开启：与港内其他船长直接交易
• 选择「所有人」，港内其他船长都可以接受你的报价
• 报价不能拿同一种物品换它自己，两边数量都必须是至少一件的整数
• 报出的数量永远不能超过你现有的库存；挂出即被预留，撤回或无人问津时原样奉还
• 若要私下报价，在「报价给」下选择一位船长，只有你们二人能看到报价
`
}
🔧 船只模块：
• 船坞：升级你的船只，开启船只模块槽位
• 槽位已满时须选择要替换的船只模块。确认更换后，旧模块立即失效
• 抽取只会来自本航程已开放的档位；${laterTierNote}
• 已装备的船只模块不会再出现在抽选中，换下后可重新抽到${horizon ? "，部分船只模块还要等名望翻到相应书页" : ""}
• 换一批免费，每回合限一次：只要还有没见过的船只模块，就优先给出刚才没有出现过的选择

🧭 福缘抽取：
• 从本航程已开放的档位中，为本回合挑选一项福缘
• 初始档有 ${BOONS_TIER0.length} 种福缘；${laterTierNote}
• 「匠人灵感」要等你雇到匠人才会出现；「紧急钱庄」只有在你手头不足 ${EMERGENCY_LOAN_PURSE} 金币时才算常见
• 换一批要花 10 金币${horizon ? "，除非出身或玉印另有规定" : ""}，每回合限一次，只会给出刚才没有出现过的福缘${horizon && !solo ? "\n• 若本回合可抽取福缘，船队的「旗语传令」使换福缘免费，即使在玉印 IV 及以上也有效。自由商人本航段的免费次数不会因此扣除。" : ""}

🏴‍☠️ 海盗与护航：
• 结算时，支付工钱与维护费前先判定海盗袭扰，基础概率为 ${raidCopyZh(cfg)}。遇袭通常会失去全部金币
• 雇佣护航可避免遇袭，基础费用为现有金币的 ${escortPct(cfg)}，向下取整
• 这一选择必须在该回合的袭扰判定之前做出
${horizon ? "• 敕令「水师钦差」会在其回合内关闭港口的护航\n" : ""}${mandates.length ? `\n📜 朝廷旨意：\n• 在第 ${mandates.join("、")} 回合，皇上钦点一笔报酬固定的大订单\n• 旨意订单免征增值税，即便要的是成品\n${solo ? "" : "• 港内每位船长分到同样的旨意，各自完成各自的一份\n"}` : ""}${
    solo
      ? ""
      : `
📣 码头传闻：
• 本段航程中，港内最先累计完成 ${WORD_ON_THE_DOCKS_THRESHOLD} 笔交易订单的船长，当场赢得 ${WORD_ON_THE_DOCKS_REWARD} 金币
• 这是与其他船长的竞逐，而非排定的事件：任何回合、任何船长都可能触发
• 一旦有人赢得，全港即刻知晓，与其他全港里程碑无异

🌊 潮讯：
• 港内船长的声望总和达到 ${TIDEWATCH_SURGE_THRESHOLD} 时触发潮讯
• 从下一次港口采购起，每位船长的采购板各多出一批货物，直至航程结束
• 这不会改变航程长短，也不会改变你见到的货物档次，只是市场更热闹一些
`
  }${
    solo
      ? ""
      : `
⚓ 同舟投资：
• 在货舱的「费用」页发起同舟投资，目标为 ${CONVOY_VENTURE_MIN_TARGET} 至 ${CONVOY_VENTURE_MAX_TARGET} 金币
• 仍在航行的船长，包括发起者，均可在截止回合结束前投入金币
• 达成目标后，每位出资人收回本金并赚取本金的 ${Math.round((CONVOY_VENTURE_PAYOUT_MULTIPLIER - 1) * 100)}%。若到期或航程结束时仍未达标，则各自收回本金的 ${Math.round(CONVOY_VENTURE_FAILURE_REFUND_RATE * 100)}%
• 每位船长的回款或退款单独四舍五入到整枚金币，恰好半枚金币向上取整
• 一座港口每次航程只会成就一桩同舟投资：任何一桩成立的瞬间，其余开放的投资全部取消并如数退还，且直到下次航程之前不得再发起新的投资
• 截止回合须在 ${CONVOY_VENTURE_MIN_ROUNDS_AHEAD} 至 ${CONVOY_VENTURE_MAX_ROUNDS_AHEAD} 回合后，且必须早于航程的最后一回合
• 每位船长的出资上限为目标金额的 ${Math.round(CONVOY_VENTURE_MAX_CONTRIBUTOR_SHARE * 100)}% 向上取整至整枚金币。至少需要两位船长共同出资才能达标

🆘 救急：
• 付不出本回合的工钱或维护费？就在结算界面上向港口开口借款
• 任何金币足够的船长都能当场相借；钱立刻到你手里
• 航程结束前可在「费用」页还款。航程结束时，即使提前破产${horizon ? "或船只被扣押" : ""}，也会自动用剩余金币偿还未清借款
• 未还清的部分视为违约。若因破产${horizon ? "或扣押" : ""}而结束航程，则保留原结局
• 每次航程放贷与担保的共同上限为 ${helperReputationCapFor(difficulty)} 点声望。每笔借款每借出 5 金币得 1 点，向下取整，未达上限时至少得 1 点

🛡️ 担保：
• 结算界面会列出你仍可担保的未清借款
• 第三位船长可以为其担保：以自己的部分金币作保，为贷方兜底，落笔即入托管
• 只有借款真的违约时才会动用，且以所保数额为限；超出部分仍由贷方自行承担
• 若整笔保金都未动用，则全额退回，每 10 金币得 1 点声望，向下取整，未达共同上限时至少得 1 点
• 每笔借款只有一位担保人；你不能为自己身为借方或贷方的借款担保
`
  }${
    horizon
      ? `
🧭 港口特质：
${portTraits("zh")}

⚖️ 朝廷考核：
• 每个航段收尾一场，在结算的工钱与维护之后核对
• 贡金：缴纳一定数额的金币
• 征课：在交易板上完成送往考核港的征课订单
• 功业：本回合内完成指定数量的交易订单，或在支付工钱、维护费、欠款与龙王另收的金币后仍持有指定数额的金币
• 每场考核附有一道贯穿全回合的敕令，可能让运费或增值税翻倍、市场少两批货物、禁止护航或抽取福缘，也可能降低丝绸、布衣、绫罗绸缎和香囊订单的报酬
• ${legs.impoundOnFail ? "在这片水域，考核失败会扣押你的船只，航程当场终结" : `在这片水域，考核失败只会让你处于朝廷监视之下，不会终结航程：${watch?.descZh ?? watch?.desc ?? ""} 无力缴纳的贡金会在下一场考核时连同那次的要求一并追缴。最后一个航段例外：考核失败仍会完成航程，只是得不到皇帝的嘉奖。`}
• 每场考核都须付清拖欠的贡金与龙王欠款，完成订单的功业也不例外
• 考核要求的调整系数相乘。金币向上取整，订单数或征课总件数四舍五入。增减幅度达到 10% 时至少增减一笔或一件，但至少要有一笔订单或每种货物各一件
• 状态面板与结算界面显示调整后的要求。敕令对无冕之君无效

🏺 玉制珍玩：
• ${CURIO_OFFER.zh}
• 选定后，所有呈上的珍玩都会移出考核赠礼牌堆
• 你的「船只」页会列出随船的珍玩，并标出已经用去的那几件

🧵 商路：
• 共七条：织造、窑火、航运、牙行、南洋、匠坊、账房
• ${LINE_PIECES.zh}
• 福缘在生效期间计入
• 集齐两件点亮第一重加成，集齐三件点亮压轴加成，除非某位出身将其提前
• 「船只」页会列出每条商路、件数，以及每个已点亮的门槛正在生效的加成
• 远洋的福缘与船只模块抽取，会倾向于你只差一件便能点亮的商路
• 每次按当前报酬计算加成或扣款，先将增减额向下取整，再加上或扣除。最终金额可在订单中查看

👁️ 负担：
• ${watch?.nameZh ?? ""}：${watch?.descZh ?? watch?.desc ?? ""}
• ${owed?.nameZh ?? ""}：${owed?.descZh ?? owed?.desc ?? ""}它来自在海上接受巡察使的援手。
• ${ill?.nameZh ?? ""}：${ill?.descZh ?? ill?.desc ?? ""}它来自海上一段收场惨淡的故事。

📜 见闻：
• 选择带见闻标记的港口会展开一段短故事。扬帆前须选择一种回应
• 选择前查看可能的结果与概率。朝圣香客能看到精确概率
• 见闻未作答之前，扬帆按钮不会开启；尘埃落定的卡片会在海图上留到本回合结束
• 结局可能奉上金币或货物，也可能让你失去其中一样；可能雇得熟练匠人，赠你玉制珍玩，落下一重负担，或卸下一重负担
• 有几则故事另藏着一个答案，只留给某一种船长出身，也只有那位船长看得到
`
      : ""
  }
🎖️ 船长传承：
• 航程结算时，最终声望折算为名望经验。这片水域的基础倍率为 ×${cfg.renownXpMultiplier}
• 名望是永久的：它经得起重新开始，并伴你走进此后在任何港口出发的每一段航程，不像金币、货物与船只等级
• ${horizon ? "在远洋航程中，名望不带来启航资金：它开启航海宝鉴的书页与更多船长出身。玉印须逐枚通过方能开启" : "名望每升一级，新开经典航程时多得 3 金币，至多 +60"}
• ${solo ? "独自航行无人称霸，但你的声望与名望仍会如实记录" : "在顺利完成航程且有资格获封的船长中，声望最高者加冕海上霸主"}
• 随时可从大厅查看你当前的名望等级、称号与海上霸主的冠冕数

🌊 回合阶段：
${horizon ? "0. 海图：选定本回合的停靠港；其特质贯穿全回合，若有见闻，须在扬帆之前作答\n" : ""}福缘抽取：为本回合挑选一项福缘
1. 港口采购：在港口购买货物（以及牙行密语）
${solo ? "" : "   ↳ 随后开启易物窗口，在匠人管理之前\n"}匠人管理：雇佣匠人并指派生产任务。交易结束后，成品在本回合结算时入舱。
2. 交易阶段：完成订单
3. 结算：海盗可能先行出手，随后工钱与维护到期${solo ? "" : "（不够就开口借款）"}${horizon ? "\n   ↳ 航段收尾的回合，朝廷考核紧随其后核对" : ""}
4. 船坞：改良船只并装配船只模块

⌨️ 快捷键：
• Ctrl+S：保存航程
• Ctrl+Enter：下一阶段
• Ctrl+R：重新开始（仅限房主${horizon ? "，每日航程除外" : ""}）
• F1：航海指南

⚓ 一路顺风，利市百倍！`;
}

export function tipsText(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
  locale: "en" | "zh" = "en",
): string {
  if (locale === "zh") return tipsTextZh(difficulty, mode, solo);
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  return `⚓ Avoiding Bankruptcy Strategies:

💰 Financial Management:
1. Always maintain reserve funds for expenses
2. Check current maintenance and wages in Dues
3. Calculate total expenditure before buying

👥 Artisan Management:
${voyageArtisans(difficulty, mode)
  .map((w, i) => `${i + 1}. ${w.label} Wage: ${w.wage} Gold / Round`)
  .join("\n")}
• These are base wages. Check the current wage before hiring

🔮 Broker's Whisper Strategy:
1. Buy rumors early if you have spare Gold
2. A rumor guarantees a buyer. Compare the order's net payout with your purchase cost to see if the trade is profitable
3. Balance rumors with your other spending

🛒 Buying Strategy:
1. Reserve funds for maintenance + wages first
2. Select goods with high value for money
3. Prioritize port specialties and revealed rumors
${
  horizon
    ? `
🧭 Sea Chart Strategy:
1. Read the whole leg first: every card names its next ports, so a round's market can be planned two rounds ahead
2. Market Day is best on a round where you have Gold to spend, Shipyard on a round where an upgrade is due
3. Guild Hall makes a new hire arrive skilled at the usual wage, so bring a new artisan aboard on that round
4. The Customs House raises Income Tax after the Shipyard. Collect its free rumors and reserve Gold for tax
5. A Temple can clear a Burden before an Assessment. Its prices climb each leg, so visit early if needed
6. Pirate Waters cuts both ways: never sail it holding Gold a raid would wipe out if the orders go unfilled
7. Check the odds on a Tiding before choosing. Owed a Favor raises your next Assessment demand
8. A Tiding can clear a Burden when the Temple is out of reach. Ill Repute quietly cuts every order until one or the other lifts it
9. A Jade Seal lasts the whole voyage and every lower seal stays in force, so weigh the full stack against the Renown bonus before you choose one
10. The Daily Voyage is one attempt. Read its first Assessment and Edict on the Lobby card before you spend a coin
11. The Almanac marks discoveries Seen when offered and Used when chosen. Try a new route to discover more pages

⚖️ Assessment Strategy:
1. The next Assessment and its Edict are on the status panel. Read them before you buy for the round
2. Keep the Tribute in reserve from the start of a leg's last round, rather than spending it on one last cargo
3. A Feat of orders asks for fills in the round itself, so line up enough cargo before it opens. A Feat of holding Gold asks you to keep the sum, not pay it
4. A Levy is a real order on your board: treat it as the round's first fill, and remember it is exempt from VAT
5. Larger orders can spread the minimum freight charge over more goods. VAT still applies per finished item
6. Under Watch is survivable, but the next demand comes heavier. Clear it with a margin, not with your last coin
`
    : ""
}${
    solo
      ? `
🧭 Solo Voyage Strategy:
1. There is no harbor to borrow from, so keep at least 30 Gold above what the coming bills will cost
2. Orders appear after Port Purchase. Use the Broker's Whisper to plan purchases because you cannot barter later
3. Renown and Reputation are recorded even though a solo voyage crowns no one
`
      : ""
  }
${
  solo
    ? ""
    : `🔄 Barter Strategy:
1. Trade away surplus raw materials for the one you're actually short on
2. A modest Gold offer can secure a needed item faster than waiting on next round's market
3. Cancel an offer that's sitting unclaimed if you'd rather keep the material yourself

`
}🤝 Trading Strategy:
1. Prioritize highest profit orders
2. Consider freight impact on margins
3. Check VAT on finished goods and compare your payout with the cost of the cargo

⚠️ Risk Control:
1. Check how an upgrade or new hire changes your bills before spending Gold
2. Keep enough Gold to cover those costs even if a sale falls through

🏴‍☠️ Pirates and Escorts:
1. The escort fee scales with your own Gold, so it's relatively cheap exactly when you're poor and the stakes are also low
2. Hire one when you're carrying enough Gold that losing it would actually hurt
3. Sailing without one is a fair bet when you have little to lose anyway
${
  solo
    ? ""
    : `
🆘 Borrowing and Lending:
1. Repay a loan as soon as you can afford it. Automatic repayment comes at the end of Round ${cfg.rounds} or whenever your voyage ends early
2. Lending can earn Reputation until you reach the shared cap for lending and backing
3. Do not budget for repayments until the Gold comes back

🛡️ Backing Strategy:
1. Compare the pledge with your next bill. Only an untouched pledge earns Reputation
2. Only pledge what you can afford to lose outright, the same rule as lending directly
3. A loan to a captain who's clearly about to turn a profit is a safer backing bet than one taken late in the voyage with little runway left to repay it
`
}
💾 Save game progress frequently with Ctrl+S!`;
}

function tipsTextZh(
  difficulty: Difficulty,
  mode: VoyageMode = "classic",
  solo = false,
): string {
  const cfg = difficultyConfig(difficulty);
  const horizon = mode === "horizon";
  return `⚓ 免于破产的要诀：

💰 银钱打理：
1. 始终为开销留一笔预备金
2. 在「费用」页查看本回合的维护费和工钱
3. 采购之前，先把总开销算清

👥 匠人打理：
${voyageArtisans(difficulty, mode)
  .map((w, i) => `${i + 1}. ${w.labelZh}工钱：每回合 ${w.wage} 金币`)
  .join("\n")}
• 以上为基础工钱，雇佣前请查看实际工钱

🔮 牙行密语之策：
1. 手头有余钱时，早些买下密语
2. 密语保证有买家。对比订单净收入与进货成本，看看这笔生意是否赚钱
3. 在打探消息与其他投资之间留有余地

🛒 采购之策：
1. 先为维护费与工钱留足本钱
2. 挑选物有所值的货物
3. 优先考虑港口特产与已探明的密语
${
  horizon
    ? `
🧭 海图之策：
1. 先把整个航段读完：每张卡片都写明下一站，本回合的市场能提前两回合筹划
2. 集市日最适合手头有钱可花的回合，船坞最适合正该升级的回合
3. 会馆让一次寻常的雇佣直接得到熟练匠人，不妨在那一回合添一位新匠人
4. 税关会提高船坞阶段之后的所得税，趁早打听免费密语，并为多出的税留好余钱
5. 庙宇是难关当前卸下负担最稳妥的途径；它的价格随航段上涨，需要就趁早
6. 海盗水域利害兼有：船舱带着金币时，若订单没有着落，切勿驶入
7. 选择见闻答案前先查看概率。「欠下人情」会提高下次考核要求
8. 当庙宇路远，或香火钱超出钱袋时，一则能卸下负担的见闻就值得一停。「名声不佳」会悄悄压薄每一笔订单，直到庙宇或见闻将它卸下为止
9. 一枚玉印会贯穿整个航程，所有更低的玉印也一直生效，选择之前请把整套叠加与名望加成放在一起掂量
10. 每日航程只有一次机会。花出第一枚金币之前，先在大厅卡片上读一读它的首场考核与敕令
11. 航海宝鉴将首次遇到的内容标为「已见」，选用后标为「已用」。尝试新航线可发现更多书页

⚖️ 考核之策：
1. 下一场考核与它的敕令始终写在状态面板上。为本回合采购之前，先读一遍
2. 从航段最后一回合起就备好贡金，而不是把它花在最后一船货上
3. 完成订单的功业要求在本回合内交付，所以在它开场之前就要备好足够的货。持有金币的功业要求你把钱留住，而不是交出去
4. 征课是交易板上的一笔真订单：把它当作本回合的第一笔交付，并记住它免征增值税
5. 大订单能让更多货物分摊最低运费，但增值税仍按每件成品单独计算
6. 朝廷监视之下仍可航行，但下一次要求会更重。请留有余地地过关，不要押上最后一枚金币
`
    : ""
}${
    solo
      ? `
🧭 独自航行之策：
1. 独自航行无法借款，建议在账单金额之外再留 30 金币
2. 港口采购结束后才会出现订单。独自航行无法易物，可先听牙行密语再决定采购什么
3. 独自航行无人称霸，但声望与名望仍会如实记录
`
      : ""
  }
${
  solo
    ? ""
    : `🔄 易物之策：
1. 用多余的原材料换你真正短缺的那一种
2. 一笔薄利的金币报价，往往比等下一回合的市场更快拿到想要的货
3. 若你更想自己留住那份材料，就撤回久无人接的报价

`
}🤝 交易之策：
1. 优先完成利润最高的订单
2. 把运费对利润的影响计入盘算
3. 留意成品订单的增值税，对比实际收入与进货成本

⚠️ 风险控制：
1. 升级或雇佣匠人之前，先算清新增的开销
2. 即便有订单未能交付，也要留够支付账单的金币

🏴‍☠️ 海盗与护航：
1. 护航费随你身上的金币上涨，所以恰在你最拮据、风险也最小的时候，它最便宜
2. 当你携带的金币足够多，一旦失去便伤筋动骨时，雇一支护航
3. 本就没什么可失的时候，不雇护航也是合理的赌注
${
  solo
    ? ""
    : `
🆘 借款与放贷：
1. 还得起就尽早还。第 ${cfg.rounds} 回合结束或航程提前结束时，会自动扣款
2. 在放贷与担保的共同上限内，放贷可获得声望
3. 借出的金币在收回前不能用于支付账单

🛡️ 担保之策：
1. 担保前先看下一笔账单。只有未被动用的保金才能赚取声望
2. 只押上你赔得起的数额，与直接放贷是同一道理
3. 为一位显然就要翻身的船长担保，比为航程将尽、回天乏术的一笔晚贷担保更稳妥
`
}
💾 常按 Ctrl+S 保存航程！`;
}
