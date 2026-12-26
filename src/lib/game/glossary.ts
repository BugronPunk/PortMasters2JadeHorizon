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
import { CHART_TRAIT_INFO, STANDING_TRAITS, WANDERING_TRAITS } from "./types";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const calmest = DIFFICULTIES[DIFFICULTY_ORDER[0]];
const roughest = DIFFICULTIES[DIFFICULTY_ORDER[DIFFICULTY_ORDER.length - 1]];
const roughestRaid = roughest.pirateChance[roughest.pirateChance.length - 1];

function soldAt(good: string): string {
  const names = COMMODITIES[good].ports.map((p) => p.replace(/ Port$/, ""));
  return names.length < 3
    ? names.join(" and ")
    : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export const GLOSSARY: Record<string, string> = {
  Hemp: "A cheap raw material, bought at port. Weavers turn it into Linen Clothes, or combine it with Silk for Cotton Clothes.",
  Silk: "A pricier raw material. Goes into Cotton Clothes, Brocade, and Sachets, plus Foreign Balm and Pearl String once the final tier of goods opens. Most of the high value recipes need it.",
  Tea: "A raw material used only in Sachets, alongside Silk.",
  "Porcelain Clay": `A raw material sold at a discount in ${soldAt("Porcelain Clay")} once the first new tier of goods opens. Potters fire 3 Porcelain Clay into Celadon Ware.`,
  "Copper Ore": `A raw material sold at a discount in ${soldAt("Copper Ore")} once the first new tier of goods opens. Coppersmiths cast 3 Copper Ore into a Bronze Mirror.`,
  Spices: `A southern raw material discounted in ${soldAt("Spices")} once the final tier of goods opens. Perfumers blend 2 Spices with 1 Silk into Foreign Balm.`,
  Pearls: `The costliest raw material, discounted in ${soldAt("Pearls")} once the final tier of goods opens. Jewelers pair 2 Pearls with 1 Silk into a Pearl String.`,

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

  Reputation:
    "Your score for this voyage. Each order adds its payout less freight, plus any Reputation bonus. Cargo purchases do not lower it. The eligible captain with the highest score on a completed multiplayer voyage wins.",
  Gold: "Spendable funds. An uncovered shortfall on wages or maintenance normally means bankruptcy. A Jade Cicada or Fleet Rescue can save you.",
  VAT: "Base tax per finished item is 5% of the positive margin after average material costs and the recipe’s base wage, rounded down. Raw goods, Mandates and Levies are exempt.",
  "Income Tax":
    "The base rate is 10% of positive round profit after the Shipyard. Customs House adds five percentage points. Other effects can change or waive the bill.",
  Freight:
    "Starts at 2 Gold per item, with a normal minimum of 5 Gold. Each ship level takes 5 Gold off down to that minimum. Some effects can lower it further.",
  Maintenance:
    "Ship upkeep due each round at Settlement. Check Dues for the amount after modifiers.",
  "Ship Level":
    "Raises your module slots and gives a flat discount on freight costs. Upgraded at the Shipyard.",
  Wages:
    "What your hired artisans cost per round, paid at Settlement whether they produced anything or not.",
  Boon: "A personal bonus drafted each round. Choose from up to three options, or four with the Incense Clock. The Ministry of Rites can cancel the draft. The Wind Keeper carries a Boon into the next round unless the Ministry forbids it. Instant Gold pays only once.",
  "Trade Line":
    "In Horizon, equipped modules, curios aboard and all active boons count toward their lines. Two pieces unlock the first bonus and three the capstone. The Silk Heiress needs one fewer for each Loom bonus.",
  Module:
    "A ship upgrade drafted at the Shipyard. When all slots are full, replace an equipped module to install it. Only equipped modules apply.",
  Barter:
    "A short window right after buying where captains trade directly with each other instead of through the market. Post what you have for what you want; the offered amount is set aside the moment you post it, and comes back to you if it's canceled or nobody takes it.",
  "Pirate Attack": `Pirates check before wages and maintenance. Base odds per roll range from ${pct(calmest.pirateChance[0])} on ${calmest.name} to ${pct(roughestRaid)} late in ${roughest.name}. A raid normally takes all your Gold. Check Settlement for your actual risk and loss.`,
  Escort: `Prevents a pirate raid this round. The base fee is a share of current Gold, rounded down, from ${pct(calmest.escortCostRate)} on ${calmest.name} to ${pct(roughest.escortCostRate)} on ${roughest.name}. Hire before the raid roll.`,
  "Financial Aid":
    "Borrow from another captain at Settlement if you cannot cover wages or maintenance. Repay from Dues. Remaining Gold goes toward unpaid loans when your voyage ends.",
  Debt: "Gold owed to another captain. If your remaining Gold cannot cover it at voyage end, you default. Bankruptcy and impoundment keep their original outcomes.",

  "Horizon Voyage":
    "A voyage in legs, each ending with an Imperial Assessment. Earlier passes may offer a Jade Curio. Passing the final Assessment earns a Reputation bonus.",
  "Captain Origin":
    "Your starting loadout and special rules for the voyage. Renown unlocks more Origins. Choose before sailing, except on a Daily Voyage where your Origin is assigned.",
  Leg: "One stretch of a Horizon Voyage. Every leg ends with an Imperial Assessment. Each leg after the first opens new goods, ports and artisans.",
  "Imperial Assessment":
    "A demand checked at the end of a Horizon leg, right after wages and maintenance. Tribute asks for Gold, a Levy asks for goods delivered to a named port, and a Feat asks for completed orders or Gold held. A failed Assessment either impounds the ship or leaves you Under Watch, depending on the waters. On Fair Winds, a failed final Assessment only forgoes the Emperor's commendation.",
  Tribute:
    "An Imperial Assessment that asks for a set amount of Gold. It is taken only if you can pay it in full.",
  Levy: "Deliver the designated order at the Assessment port, free of VAT. You must also cover any arrears and Dragon King toll.",
  Feat: "Complete the required orders this round or hold the required Gold. Both checks come after wages, maintenance, Tribute arrears and Dragon King tolls. You keep the Gold required for a holding Feat.",
  Edict:
    "A rule announced with an Imperial Assessment and held for that whole round. An Edict can double freight or VAT, shrink the market, forbid escorts, reduce payouts on orders for Silk, Cotton Clothes, Brocade or Sachet, or cancel the boon draft. No Edict binds the Uncrowned Emperor.",
  Burden:
    "A lasting drawback carried after a failed Assessment or a hard bargain at sea, until an Assessment, a Temple rite, or a Tiding lifts it. The three are Under Watch, Owed a Favor, and Ill Repute. No Assessment lifts one from the Exiled Minister.",
  "Jade Curios":
    "After an Assessment pass before the final leg, choose a curio from up to three remaining offers, or two at Seal VII or higher. The Fallen Prince gives up an active curio if available. The Ship tab marks spent curios.",
  "The Sea Chart":
    "The first screen of every Horizon round. It shows this leg's port cards in columns, one per round, and every card names the ports it can lead to next. Choose one port of call before setting sail; the final column holds the Assessment port alone. The Star Reader may choose any port in the next column.",
  Tiding:
    "A short story waiting at some chart stops. After choosing that port, pick one of its answers; the stakes and their odds are listed on the card, and the outcome is rolled once and recorded. Set Sail stays closed until the story is answered.",
  "Port of Call":
    "The port chosen from the Sea Chart for the current round. It holds the round's market, and its trait, if it has one, applies until the round ends.",

  Renown:
    "The account's permanent level. A classic voyage adds 3 starting Gold for each level above the first, up to +60. A Horizon Voyage adds no Gold; Renown opens Almanac pages and more Captain Origins instead. The Jade Seals open on their own ladder as you clear each one.",
  "Jade Seal":
    "A harder setting above a voyage's waters, chosen before Set Sail. Every seal below the chosen one is also in force, and each seal adds ten percent to the Renown the voyage pays. Completing a standard Horizon Voyage at a seal opens the next one on that tier.",
  "The Almanac":
    "The captain's account wide book of every curio, boon, module, port, Tiding, and origin, plus the last fifty voyages. Renown opens the pages, and each entry is marked Seen once offered and Used once chosen. Open it from the Captain's Legacy card in the Lobby.",
  "Daily Voyage":
    "One attempt per day with the same waters, origin, chart and Assessments for everyone. Markets depend on your route. Resume it, but never restart it. The board ranks captains by legs cleared, then Reputation, then Gold.",
  "Shared Sea Chart":
    "A Horizon harbor setting where every captain charts the same ports. Captains of equal Renown also meet the same Tidings, while a higher Renown opens more stories. Markets, orders, drafts, and Assessments stay personal to each captain.",
  "Emperor's Mandate":
    "A large imperial commission dealt to every captain on the same round of Open Waters or Monsoon Season. Exempt from VAT.",
  "Broker's Favor":
    "From Renown Level 5, once per voyage, summon a guaranteed buyer during Trade Transaction for any good in your hold. Calling the buyer spends the Favor. Pay the commission only when you fill the order.",
  Guaranteed:
    "An order backed by a Broker's Whisper you gathered earlier this round, guaranteed to appear on your board.",
};

for (const trait of WANDERING_TRAITS) {
  const info = CHART_TRAIT_INFO[trait];
  GLOSSARY[info.name] = info.desc;
}

for (const [port, trait] of Object.entries(STANDING_TRAITS)) {
  const info = CHART_TRAIT_INFO[trait];
  GLOSSARY[info.name] = `A port trait found only at ${port}. ${info.desc}`;
}
for (const effect of [...BOONS, ...MODULES, ...CURIOS, ...EDICTS, ...BURDENS])
  GLOSSARY[effect.name] = effect.desc;

for (const o of ORIGINS)
  GLOSSARY[o.name] = `${originSummary(o)} ${
    o.unlockLevel <= 1
      ? "Open to every captain."
      : `Unlocks at Renown ${o.unlockLevel}.`
  }`;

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
      ? `${PORT_TIER_DESCS[tier]}. Known for ${list}, which ${goods.length > 1 ? "trade" : "trades"} 1 Gold below base price here before other adjustments.${trait}`
      : `${PORT_TIER_DESCS[tier]}.${trait}`;
  }
}
