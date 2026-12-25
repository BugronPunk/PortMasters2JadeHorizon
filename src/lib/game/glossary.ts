// =====================================================================
// PortMasters 2: Jade Horizon: terminology glossary
// Short, plain language descriptions for anything a new captain might
// hover over and wonder about. Pulled in by the <Term> component
// (src/components/portmasters/Term.tsx) wherever that term is used as a
// label across the status panel, the phase screens, and the player
// detail popup.
// =====================================================================
import {
  BOONS,
  BURDENS,
  COMMODITIES,
  CURIOS,
  EDICTS,
  MODULES,
  ORIGINS,
  originSummary,
  PORTS_TIER0,
  PORTS_TIER1,
  PORTS_TIER2,
  TRADE_LINES,
} from "./constants";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "./difficulty";
import { SEALS, sealRoman } from "./seals";
import { CHART_TRAIT_INFO, STANDING_TRAITS } from "./types";

// The pirate and escort entries quote the spread across every tier, read from
// the tier table itself, since one fixed figure was only ever true on the
// calmest of them.
const pct = (n: number) => `${Math.round(n * 100)}%`;
const calmest = DIFFICULTIES[DIFFICULTY_ORDER[0]];
const roughest = DIFFICULTIES[DIFFICULTY_ORDER[DIFFICULTY_ORDER.length - 1]];
const roughestRaid = roughest.pirateChance[roughest.pirateChance.length - 1];

// The ports known for a good, in one phrase: "Quanzhou, Fuzhou, and Wenzhou".
function soldAt(good: string): string {
  const names = COMMODITIES[good].ports.map((p) => p.replace(/ Port$/, ""));
  return names.length < 3
    ? names.join(" and ")
    : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export const GLOSSARY: Record<string, string> = {
  // Raw materials
  Hemp: "A cheap raw material, bought at port. Weavers turn it into Linen Clothes, or combine it with Silk for Cotton Clothes.",
  Silk: "A pricier raw material. Goes into Cotton Clothes, Brocade, and Sachets, plus Foreign Balm and Pearl String once the final tier of goods opens. Most of the high value recipes need it.",
  Tea: "A raw material used only in Sachets, alongside Silk.",
  "Porcelain Clay": `A mid priced raw material found at ${soldAt("Porcelain Clay")} once the first new tier of goods opens. Potters fire 3 Porcelain Clay into Celadon Ware.`,
  "Copper Ore": `A mid priced raw material found at ${soldAt("Copper Ore")} once the first new tier of goods opens. Coppersmiths cast 3 Copper Ore into a Bronze Mirror.`,
  Spices: `A rare southern raw material from ${soldAt("Spices")} once the final tier of goods opens. Perfumers blend 2 Spices with 1 Silk into Foreign Balm.`,
  Pearls: `The costliest raw material, traded at ${soldAt("Pearls")} once the final tier of goods opens. Jewelers pair 2 Pearls with 1 Silk into a Pearl String.`,

  // Finished goods
  "Linen Clothes":
    "A Weaver's product: 2 Hemp in, one item out. The cheapest finished good to produce.",
  "Cotton Clothes":
    "A Weaver's product: 2 Hemp + 1 Silk in. Worth more than Linen Clothes, costs more to make.",
  Brocade:
    "A Master Weaver's product: 3 Silk in. One of the two most valuable finished goods at the start of a voyage.",
  Sachet:
    "A Sachet Maker's product: 1 Silk + 2 Tea in. The most valuable finished good at the start of a voyage, and the only one that needs Tea.",
  "Bronze Mirror":
    "A Coppersmith's product: 3 Copper Ore in, one mirror out. Unlocks with the first new tier of goods and trades above Cotton Clothes.",
  "Celadon Ware":
    "A Potter's product: 3 Porcelain Clay in, one vessel out. Unlocks with the first new tier of goods and surpasses Brocade in value.",
  "Foreign Balm":
    "A Perfumer's product: 2 Spices + 1 Silk in, one jar out. Unlocks with the final tier of goods and pays even more than a Sachet.",
  "Pearl String":
    "A Jeweler's product: 2 Pearls + 1 Silk in, one strand out. The highest value finished good on the Silk Road.",

  // Artisans
  Weaver:
    "Makes Linen Clothes or Cotton Clothes. Costs a wage every round, paid at Settlement, whether or not they're working.",
  "Master Weaver":
    "Makes Linen Clothes, Cotton Clothes, or Brocade. Pricier than a Weaver, and the only one who can make Brocade.",
  "Sachet Maker":
    "Makes Sachets. Carries the highest wage of any artisan before a new tier of goods opens, and Sachets pay the best of those early goods.",
  Coppersmith:
    "Casts Copper Ore into Bronze Mirrors once the first new tier of goods opens. Costs a wage every round at Settlement, whether working or idle.",
  Potter:
    "Fires Porcelain Clay into Celadon Ware once the first new tier of goods opens. Costs a wage every round at Settlement, whether working or idle.",
  Perfumer:
    "Blends Spices and Silk into Foreign Balm once the final tier of goods opens. Costs a wage every round at Settlement, whether working or idle.",
  Jeweler:
    "Crafts Pearls and Silk into Pearl Strings once the final tier of goods opens. Carries the highest wage, but makes the most valuable product.",

  // Core stats
  Reputation:
    "Your standing for the voyage, roughly your accumulated trading profit. The highest Reputation among captains whose voyage is completed wins; a defaulted loan or a ship impounded by a failed Assessment stays out of the running.",
  Gold: "Your spendable funds. If you cannot cover wages and maintenance when they come due, the voyage ends in bankruptcy.",
  VAT: "A 5% tax on the profit margin of finished good sales (selling price minus material cost minus wage). Raw material sales aren't taxed this way.",
  "Income Tax":
    "A 10% tax on your net profit for the round, charged as the round closes after the Shipyard, once everything else is paid. The Customs House port trait raises it by five points that round.",
  Freight:
    "What it costs to ship a trade order, based on how many items you're moving. Reduced by your ship level and certain boons or modules.",
  Maintenance:
    "A fixed per round upkeep fee for your ship, due at Settlement regardless of how the round went.",
  "Ship Level":
    "Raises your module slots and gives a flat discount on freight costs. Upgraded at the Shipyard.",
  Wages:
    "What your hired artisans cost per round, paid at Settlement whether they produced anything or not.",
  Boon: "A bonus you draft at the start of each round, lasting that round only. It's picked personally, so your three choices differ from everyone else's. The Wind Keeper's boons last a second round.",
  "Trade Line":
    "A family of boons, modules, and curios built around one trade. A Horizon captain counts every equipped module and every curio aboard that belongs to that line, plus the boon drafted this round: two pieces light the line's first bonus, and a third lights its capstone, unless an origin says otherwise.",
  Module:
    "A permanent ship upgrade, drafted from the Shipyard once you have a free slot. Stays equipped until you swap it out.",
  Barter:
    "A short window right after buying where captains trade directly with each other instead of through the market. Post what you have for what you want; the offered amount is set aside the moment you post it, and comes back to you if it's canceled or nobody takes it.",
  "Pirate Attack": `A chance, rolled at Settlement before wages and maintenance come due, of losing all the Gold you're carrying. The odds follow the voyage's tier: ${pct(calmest.pirateChance[0])} on ${calmest.name}, up to ${pct(roughestRaid)} late in ${roughest.name}. Hire an escort beforehand to guarantee safe passage instead of risking it.`,
  Escort: `Guarantees safe passage from that round's pirate attack, for a share of your current Gold: ${pct(calmest.escortCostRate)} on ${calmest.name}, up to ${pct(roughest.escortCostRate)} on ${roughest.name}. Once hired, the round's pirates are no longer a risk.`,
  "Financial Aid":
    "A loan from another captain when you can't cover this round's wages or maintenance on your own. The lender's Gold transfers to you immediately; you owe it back before the voyage ends, or it's deducted automatically and handed to them when the voyage ends.",
  Debt: "Gold you owe another captain after taking a loan. Repay it any time before the final round ends. If you still can't cover it by then, the amount still owed comes straight out of your funds and the voyage finishes with a defaulted loan instead of a completed one.",

  // [HORIZON 01, 03, 04] Horizon Voyage terms. The named curios, edicts, and
  // burdens below are generated from the content tables at the bottom of this
  // file, so their glossary text is always the same text shown in play.
  "Horizon Voyage":
    "A voyage cut into legs, each ending with an Imperial Assessment. Pass one and choose a Jade Curio. A shared harbor sets one mode for everyone there, so every captain sails the same kind of voyage.",
  "Captain Origin":
    "Who a captain is before the voyage begins: a starting loadout plus one lasting rule, chosen before Set Sail and kept for the whole voyage. Each captain picks their own, and some origins unlock as Renown grows.",
  Leg: "One stretch of a Horizon Voyage. Each leg ends on an Imperial Assessment, and most legs open new goods, ports, and artisans when they begin.",
  "Imperial Assessment":
    "A demand checked at the end of a Horizon leg, right after wages and maintenance. Tribute asks for Gold, a Levy asks for goods delivered to a named port, and a Feat asks for completed orders or Gold held. A failed Assessment either impounds the ship or leaves you Under Watch, depending on the waters. On Fair Winds, a failed final Assessment only forgoes the Emperor's commendation.",
  Tribute:
    "An Imperial Assessment that asks for a set amount of Gold. It is taken only if you can pay it in full.",
  Levy: "An Imperial Assessment that places an order on your trade board for goods delivered to a named port. Clearing that order clears the Levy, and it is exempt from VAT.",
  Feat: "An Imperial Assessment of the round itself: complete a set number of trade orders, or hold a set amount of Gold once the wages and maintenance for the round are paid.",
  Edict:
    "A rule announced with an Imperial Assessment and held for that whole round. An Edict can double freight or VAT, shrink the market, forbid escorts, thin Silk orders, or cancel the boon draft. No Edict binds the Uncrowned Emperor.",
  Burden:
    "A lasting drawback carried after a failed Assessment or a hard bargain at sea, until an Assessment, a Temple rite, or a Tiding lifts it. The three are Under Watch, Owed a Favor, and Ill Repute. No Assessment lifts one from the Exiled Minister.",
  "Jade Curios":
    "A personal reward for passing an Imperial Assessment: choose one of three, or two under Seal VII, and it stays aboard for the rest of the voyage. The Ship tab lists the curios you carry and marks any already spent. The Fallen Prince hands one over instead.",
  "The Sea Chart":
    "The first screen of every Horizon round. It shows this leg's port cards in columns, one per round, and every card names the ports it can lead to next. Choose one port of call before setting sail; the final column holds the Assessment port alone. The Star Reader may choose any port in the next column.",
  Tiding:
    "A short story waiting at some chart stops. After choosing that port, pick one of its answers; the stakes and their odds are listed on the card, and the outcome is rolled once and recorded. Set Sail stays closed until the story is answered.",
  "Port of Call":
    "The port chosen from the Sea Chart for the current round. It holds the round's market, and its trait, if it has one, applies until the round ends.",
  "Market Day":
    "A port trait: two extra cargo lots are offered at this port's market.",
  Shipyard:
    "A port trait: upgrades cost a quarter less that round, and the module draft offers four choices. The Shipyard phase itself works the same on every voyage.",
  "Guild Hall":
    "A port trait: artisans hired while this is your port of call arrive already skilled.",
  "Customs House":
    "A port trait: Broker rumors are free this round, and income tax is five points higher, so a busy round costs more at settlement.",
  "Pirate Waters":
    "A port trait: orders pay twenty percent more this round, but the pirate raid roll is ten points higher before other raid reductions at settlement.",
  Temple:
    "A port trait: pay to lift one Burden, buy one Jade Curio from a choice of two, or do both. Both prices climb with each leg.",

  // [HORIZON 08, 09, 10] The Wave Three terms.
  Renown:
    "The account's permanent level. A classic voyage adds 3 starting Gold for each level above the first, up to +60. A Horizon Voyage adds no Gold; Renown opens Almanac pages and more Captain Origins instead. The Jade Seals open on their own ladder as you clear each one.",
  "Jade Seal":
    "A harder setting above a voyage's waters, chosen before Set Sail. Every seal below the chosen one is also in force, and each seal adds ten percent to the Renown the voyage pays. Completing a voyage at a seal opens the next one on that tier.",
  "The Almanac":
    "The captain's account wide book of every curio, boon, module, port, Tiding, and origin, plus the last fifty voyages. Renown opens the pages, and each entry is marked Seen once offered and Used once chosen. Open it from the Captain's Legacy card in the Lobby.",
  "Daily Voyage":
    "One seeded voyage a day, the same waters, origin, chart, markets, and Assessments for every captain. It can be resumed but never restarted. Its board ranks the captains you have sailed with by legs cleared, then Reputation, then Gold.",
  "Shared Sea Chart":
    "A Horizon harbor setting where every captain charts the same ports and meets the same Tidings. Markets, orders, drafts, and Assessments stay personal to each captain.",
  "Emperor's Mandate":
    "A large imperial commission dealt to every captain on the same round of Open Waters or Monsoon Season. Exempt from VAT.",
  "Broker's Favor":
    "From Renown Level 5, once per voyage, summon a guaranteed buyer during Trade Transaction for any good in your hold. The Broker takes a commission that grows with the ask.",
  Guaranteed:
    "An order backed by a Broker's Whisper you gathered earlier this round, guaranteed to appear on your board.",
};

// [HORIZON 02] The three traits that belong to one port each.
for (const [port, trait] of Object.entries(STANDING_TRAITS)) {
  const info = CHART_TRAIT_INFO[trait];
  GLOSSARY[info.name] = `A port trait found only at ${port}. ${info.desc}`;
}
for (const b of BOONS) GLOSSARY[b.name] = b.desc;
for (const m of MODULES) GLOSSARY[m.name] = m.desc;
for (const c of CURIOS) GLOSSARY[c.name] = c.desc;
for (const e of EDICTS) GLOSSARY[e.name] = e.desc;
for (const b of BURDENS) GLOSSARY[b.name] = b.desc;
// [HORIZON 07] Each origin card reads its loadout and rule from the table, so
// the hover text and the card itself can never disagree.
for (const o of ORIGINS)
  GLOSSARY[o.name] = `${originSummary(o)} ${
    o.unlockLevel <= 1
      ? "Open to every captain."
      : `Unlocks at Renown ${o.unlockLevel}.`
  }`;
// [HORIZON 08] Each seal card reads its rule from the table, and its glossary
// entry spells out where it sits in the stack.
for (const s of SEALS)
  GLOSSARY[s.name] =
    `Jade Seal ${sealRoman(s.level)}. ${s.rule} It is in force on every voyage at Seal ${sealRoman(s.level)} or above, and each seal adds ten percent to the Renown the voyage pays.`;

for (const l of TRADE_LINES)
  GLOSSARY[`${l.name} line`] =
    `${l.name} Trade Line. 2 pieces: ${l.light} 3 pieces: ${l.capstone}`;

const PORT_TIER_DESCS = [
  "Home waters port",
  "Outer islands port, opened with the first new tier of goods",
  "Far waters port, opened with the final tier of goods",
];
for (const [tier, ports] of [PORTS_TIER0, PORTS_TIER1, PORTS_TIER2].entries()) {
  for (const port of ports) {
    const goods = Object.entries(COMMODITIES)
      .filter(([, c]) => c.ports.includes(port))
      .map(([g]) => g);
    const list =
      goods.length > 2
        ? `${goods.slice(0, -1).join(", ")}, and ${goods[goods.length - 1]}`
        : goods.join(" and ");
    const standing = STANDING_TRAITS[port];
    const trait = standing
      ? ` On the Sea Chart it is always ${CHART_TRAIT_INFO[standing].name}: ${CHART_TRAIT_INFO[standing].desc}`
      : "";
    GLOSSARY[port] = goods.length
      ? `${PORT_TIER_DESCS[tier]}. Known for ${list}, which ${goods.length > 1 ? "trade" : "trades"} 1 Gold under base price here.${trait}`
      : `${PORT_TIER_DESCS[tier]}.${trait}`;
  }
}
