// =====================================================================
// [HORIZON 06] Tidings: short stories at sea, each with a choice.
//
// Some chart stops carry a Tiding marker. Choosing the port opens a
// parchment card on the Sea Chart screen, before the round's Boon draft,
// and the captain picks one of two or three answers. Every outcome is
// written here as data: a weight, the line the ledger records, and the
// effects the engine applies (see resolveTiding in ./engine/horizon).
// The odds word on screen is derived from the weights, so a captain is
// never shown a chance the roll does not use.
//
// A story is authored for one leg, and its tier gates the goods it may
// name: a Fair Winds voyage never meets a story about pearls. The table
// is plain data with no engine imports, so both the engine and the screen
// can read it without a cycle.
// =====================================================================
import { ITEM_NAMES_ZH, burdenById, workerType } from "./constants";
// [BILINGUAL] The Chinese story text, keyed by the same ids.
import { TIDINGS_ZH } from "./tidings.zh";
import type {
  Tiding,
  TidingChoice,
  TidingEffect,
  TidingOutcome,
} from "./types";

// The odds words the card shows. Thresholds match the plan's plain
// language rule: a likely outcome is better than even, a possible one is
// a real chance, and a rare one is a long shot. [HORIZON 07] The Pilgrim
// has read these waters before and sees the exact share instead.
export function oddsWord(
  weight: number,
  total: number,
  locale: "en" | "zh" = "en",
): string {
  const share = total > 0 ? weight / total : 0;
  if (locale === "zh") {
    if (share >= 0.6) return "多半";
    if (share >= 0.25) return "也许";
    return "难得";
  }
  if (share >= 0.6) return "likely";
  if (share >= 0.25) return "possibly";
  return "rarely";
}

export function oddsPhrase(
  weight: number,
  total: number,
  exact: boolean,
  locale: "en" | "zh" = "en",
) {
  if (!exact) return oddsWord(weight, total, locale);
  const share = total > 0 ? weight / total : 0;
  return `${Math.round(share * 100)}%`;
}

// One plain phrase per effect, built from the same data the engine applies,
// so a card can never promise a stake the resolution does not pay.
export function describeTidingEffect(
  effect: TidingEffect,
  locale: "en" | "zh" = "en",
): string {
  const zh = locale === "zh";
  switch (effect.kind) {
    case "gold":
      return zh
        ? effect.amount >= 0
          ? `获得 ${effect.amount} 金币`
          : `失去 ${Math.abs(effect.amount)} 金币`
        : effect.amount >= 0
          ? `gain ${effect.amount} Gold`
          : `lose ${Math.abs(effect.amount)} Gold`;
    case "reputation":
      return zh
        ? effect.amount >= 0
          ? `获得 ${effect.amount} 声望`
          : `失去 ${Math.abs(effect.amount)} 声望`
        : effect.amount >= 0
          ? `gain ${effect.amount} Reputation`
          : `lose ${Math.abs(effect.amount)} Reputation`;
    case "goods": {
      const pool = effect.pool
        .map((g) => (zh ? (ITEM_NAMES_ZH[g] ?? g) : g))
        .join(zh ? "、" : " or ");
      return zh
        ? `${effect.qty} 件（${pool}之一）`
        : `${effect.qty} of ${pool}`;
    }
    case "lose_goods": {
      const pool = effect.pool
        .map((g) => (zh ? (ITEM_NAMES_ZH[g] ?? g) : g))
        .join(zh ? "、" : " or ");
      return zh
        ? `失去 ${effect.qty} 件（${pool}之一）`
        : `lose ${effect.qty} of ${pool}`;
    }
    case "burden": {
      const burden = burdenById(effect.burden);
      const name = zh
        ? (burden?.nameZh ?? burden?.name ?? effect.burden)
        : (burden?.name ?? effect.burden);
      return zh ? `落下负担「${name}」` : `take on the Burden ${name}`;
    }
    case "lift_one_burden":
      return zh ? "卸下一重负担" : "lift one Burden you carry";
    case "skilled_worker": {
      const worker = workerType(effect.worker);
      const name = zh
        ? (worker?.labelZh ?? worker?.label ?? effect.worker)
        : (worker?.label ?? effect.worker);
      return zh ? `一位熟练的${name}加入` : `a skilled ${name} joins`;
    }
    case "curio":
      return zh ? "一件玉制珍玩" : "a Jade Curio";
  }
}

// One line for a choice: every outcome it can produce, each with its odds
// word, or a plain single line when the choice can only go one way. When
// exact is set (the Pilgrim), the share is written as a percentage.
export function describeTidingChoice(
  choice: TidingChoice,
  exact = false,
  locale: "en" | "zh" = "en",
): string {
  const zh = locale === "zh";
  const total = choice.outcomes.reduce((s, o) => s + o.weight, 0);
  return choice.outcomes
    .map((o) => {
      const stakes =
        o.effects.length > 0
          ? o.effects
              .map((e) => describeTidingEffect(e, locale))
              .join(zh ? "，" : ", ")
          : zh
            ? "无变化"
            : "no change";
      if (choice.outcomes.length === 1) return stakes;
      return zh
        ? `${oddsPhrase(o.weight, total, exact, locale)}，${stakes}`
        : `${oddsPhrase(o.weight, total, exact, locale)} ${stakes}`;
    })
    .join(zh ? "；" : "; ");
}

// What a priced choice asks for: the most Gold any of its outcomes charges,
// counted when an outcome pays something back besides Gold, or when the choice
// is marked priced because what it buys is not an effect. A gamble,
// with a cost on one branch and a reward on another, is not priced and can
// still be taken short; the engine's clamp covers that case. A priced choice
// must be covered in full, so a captain never buys a curio or a cargo for
// less than the card quotes.
export function tidingChoiceCost(choice: TidingChoice): number {
  const costOf = (o: TidingOutcome) =>
    o.effects.reduce(
      (sum, e) => sum + (e.kind === "gold" && e.amount < 0 ? -e.amount : 0),
      0,
    );
  const costs = choice.outcomes.map(costOf);
  const priced =
    choice.priced === true ||
    choice.outcomes.some((o, i) => costs[i] > 0 && paysBack(o));
  return priced ? Math.max(0, ...costs) : 0;
}

function paysBack(o: TidingOutcome): boolean {
  return o.effects.some(
    (e) =>
      (e.kind === "gold" && e.amount > 0) ||
      (e.kind === "reputation" && e.amount > 0) ||
      e.kind === "goods" ||
      e.kind === "curio" ||
      e.kind === "skilled_worker" ||
      e.kind === "lift_one_burden",
  );
}

// [BILINGUAL] Story text, choice labels and resolved outcome lines in the
// chosen tongue, falling back to English when a translation is missing.
export function tidingTitle(story: Tiding, locale: "en" | "zh" = "en"): string {
  return locale === "zh"
    ? (TIDINGS_ZH[story.id]?.title ?? story.titleZh ?? story.title)
    : story.title;
}

export function tidingText(story: Tiding, locale: "en" | "zh" = "en"): string {
  return locale === "zh"
    ? (TIDINGS_ZH[story.id]?.text ?? story.textZh ?? story.text)
    : story.text;
}

export function tidingChoiceLabel(
  story: Tiding,
  choice: TidingChoice,
  locale: "en" | "zh" = "en",
): string {
  return locale === "zh"
    ? (TIDINGS_ZH[story.id]?.choices[choice.id]?.label ??
        choice.labelZh ??
        choice.label)
    : choice.label;
}

export function tidingOutcomeText(
  storyId: string,
  choiceId: string,
  index: number,
  locale: "en" | "zh" = "en",
): string | undefined {
  if (locale !== "zh") return undefined;
  return TIDINGS_ZH[storyId]?.choices[choiceId]?.outcomes[index];
}

export function tidingById(id: string): Tiding | undefined {
  return TIDINGS.find((t) => t.id === id);
}

// The stories a chart on this leg may set out, given the voyage's tier.
export function tidingsFor(leg: number, tier: number): Tiding[] {
  return TIDINGS.filter((t) => t.legs.includes(leg) && t.tier <= tier);
}

// Shorthand for the table below, so every outcome reads as one line of
// story rather than a nested literal.
const out = (
  weight: number,
  text: string,
  ...effects: TidingEffect[]
): TidingOutcome => ({ weight, text, effects });

const choice = (
  id: string,
  label: string,
  ...outcomes: TidingOutcome[]
): TidingChoice => ({ id, label, outcomes });

const tiding = (
  id: string,
  title: string,
  leg: number,
  tier: number,
  text: string,
  ...choices: TidingChoice[]
): Tiding => ({ id, title, text, legs: [leg], tier, choices });

// The launch set: eight stories per leg, larger stakes as the voyage goes
// on. A choice may carry a Burden, which is the price of power at sea.
export const TIDINGS: Tiding[] = [
  // ========== Leg one: the home coast ==========
  tiding(
    "drifted_junk",
    "The Drifted Junk",
    1,
    0,
    "A junk drifts with her sails gone and her deck stacked with waxed crates. No crew answers your hail.",
    choice(
      "board_her",
      "Board her",
      out(70, "The crates hold a merchant's stock.", {
        kind: "goods",
        pool: ["Hemp", "Silk", "Tea"],
        qty: 3,
      }),
      out(30, "Armed men were waiting below. They take their toll and go.", {
        kind: "gold",
        amount: -15,
      }),
    ),
    choice(
      "sail_past",
      "Sail past",
      out(100, "You leave the junk to the current."),
    ),
  ),
  tiding(
    "shipwrecked_weaver",
    "The Shipwrecked Weaver",
    1,
    0,
    "A woman clings to a broken mast, her loom pins still in her sash. She begs passage to the next port.",
    choice(
      "take_aboard",
      "Take her aboard",
      out(100, "She takes a place at your loom, already skilled.", {
        kind: "skilled_worker",
        worker: "weaver",
      }),
    ),
    choice(
      "pay_passage",
      "Pay her passage home",
      out(
        100,
        "She will speak well of you in every port.",
        {
          kind: "gold",
          amount: -10,
        },
        {
          kind: "reputation",
          amount: 5,
        },
      ),
    ),
  ),
  tiding(
    "censor_offer",
    "The Censor's Offer",
    1,
    0,
    "An imperial censor in a quiet skiff offers to forget what his clerks saw in your manifest.",
    choice(
      "accept",
      "Accept",
      out(
        100,
        "His purse is heavy, and his favor is a debt.",
        {
          kind: "gold",
          amount: 25,
        },
        {
          kind: "burden",
          burden: "owed_favor",
        },
      ),
    ),
    choice(
      "refuse",
      "Refuse",
      out(100, "You keep your books clean.", {
        kind: "reputation",
        amount: 5,
      }),
    ),
  ),
  tiding(
    "grounded_rival",
    "The Grounded Rival",
    1,
    0,
    "A rival captain's junk lies keel deep in the mud. Her crew is already offloading what they can.",
    choice(
      "tow_her_off",
      "Tow her off",
      out(
        100,
        "It costs you rope and a day, and earns her thanks.",
        {
          kind: "gold",
          amount: -10,
        },
        {
          kind: "reputation",
          amount: 10,
        },
      ),
    ),
    choice(
      "strip_cargo",
      "Strip her cargo",
      out(
        100,
        "Her hold yields two lots. Word of it will travel.",
        {
          kind: "goods",
          pool: ["Hemp", "Silk", "Tea", "Linen Clothes", "Cotton Clothes"],
          qty: 2,
        },
        {
          kind: "burden",
          burden: "ill_repute",
        },
      ),
    ),
  ),
  tiding(
    "fishers_chest",
    "The Fisher's Chest",
    1,
    0,
    "A fisher hauls up a chest in his net, its lock green with salt, and asks you to open it.",
    choice(
      "pry_open",
      "Pry it open",
      out(
        65,
        "The chest holds a merchant's purse and a bolt of silk.",
        {
          kind: "gold",
          amount: 15,
        },
        {
          kind: "goods",
          pool: ["Silk"],
          qty: 1,
        },
      ),
      out(35, "A gust of brine and rot. The chest holds nothing but crabs."),
    ),
    choice(
      "leave_it",
      "Leave it",
      out(100, "The fisher keeps his burden and you keep your hull clean.", {
        kind: "reputation",
        amount: 2,
      }),
    ),
  ),
  tiding(
    "clerks_passage",
    "The Clerk's Passage",
    1,
    0,
    "A young clerk begs passage on your ship. His master wants him back in the next port, and pays little.",
    choice(
      "take_him",
      "Take him",
      out(
        100,
        "You deliver the boy safe, and his master pays the fee.",
        {
          kind: "gold",
          amount: 5,
        },
        {
          kind: "reputation",
          amount: 6,
        },
      ),
    ),
    choice("refuse", "Refuse", out(100, "He finds another ship.")),
  ),
  tiding(
    "squall_line",
    "The Squall Line",
    1,
    0,
    "A black squall crosses your course. A cove to leeward offers shelter.",
    choice(
      "shelter",
      "Shelter in the cove",
      out(100, "You lose a day and some stores, but the hull is safe.", {
        kind: "gold",
        amount: -5,
      }),
    ),
    choice(
      "run_through",
      "Run through it",
      out(60, "You hold your course and outrun the worst of it."),
      out(40, "The deck is swept, and cargo goes over the side.", {
        kind: "lose_goods",
        pool: ["Hemp", "Silk", "Tea"],
        qty: 2,
      }),
    ),
  ),
  tiding(
    "temple_skiff",
    "The Temple Skiff",
    1,
    0,
    "A temple skiff passes with its bell tolling for alms. The monks ask for a gift, however small.",
    choice(
      "give_alms",
      "Give alms",
      out(
        100,
        "The monks bless your ship.",
        {
          kind: "gold",
          amount: -5,
        },
        {
          kind: "reputation",
          amount: 4,
        },
      ),
    ),
    choice("pass_by", "Pass by", out(100, "The bell fades behind you.")),
  ),

  // ========== Leg two: the kiln coast ==========
  tiding(
    "kiln_barge",
    "The Kiln Barge",
    2,
    1,
    "A barge of porcelain clay has run aground outside the channel. The master offers a share for a tow.",
    choice(
      "tow_her",
      "Tow her free",
      out(
        100,
        "You pull her clear and take your share.",
        {
          kind: "gold",
          amount: 15,
        },
        {
          kind: "reputation",
          amount: 12,
        },
      ),
    ),
    choice(
      "take_clay",
      "Take her clay",
      out(
        100,
        "You help yourself while she sits.",
        {
          kind: "goods",
          pool: ["Porcelain Clay"],
          qty: 3,
        },
        {
          kind: "burden",
          burden: "ill_repute",
        },
      ),
    ),
  ),
  tiding(
    "blind_potter",
    "The Blind Potter",
    2,
    1,
    "An old potter, blind from the kiln smoke, asks for passage to a port where her son waits.",
    choice(
      "take_aboard",
      "Take her aboard",
      out(100, "She offers to work your kiln, already skilled.", {
        kind: "skilled_worker",
        worker: "potter",
      }),
    ),
    choice(
      "buy_wares",
      "Buy her last wares",
      out(
        100,
        "You buy the last of her stock.",
        {
          kind: "gold",
          amount: -20,
        },
        {
          kind: "goods",
          pool: ["Celadon Ware"],
          qty: 2,
        },
        {
          kind: "reputation",
          amount: 3,
        },
      ),
    ),
  ),
  tiding(
    "customs_launch",
    "The Customs Launch",
    2,
    1,
    "A customs launch cuts across your bow, its officer already writing.",
    choice(
      "submit",
      "Submit to inspection",
      out(
        100,
        "You pay the duty and keep your papers clean.",
        {
          kind: "gold",
          amount: -10,
        },
        {
          kind: "reputation",
          amount: 4,
        },
      ),
    ),
    choice(
      "outrun",
      "Outrun her",
      out(60, "Your ship is faster than her launch."),
      out(40, "She fires a warning shot. The fine is heavy.", {
        kind: "gold",
        amount: -25,
      }),
    ),
  ),
  tiding(
    "reaver_offer",
    "The Reaver's Offer",
    2,
    1,
    "A reaver captain pulls alongside and offers protection through these waters, at a price.",
    {
      ...choice(
        "pay",
        "Pay the reaver",
        out(100, "The reaver takes your Gold and leaves you be.", {
          kind: "gold",
          amount: -20,
        }),
      ),
      // Paying is what keeps Ill Repute off, so an empty purse cannot pay.
      priced: true,
    },
    choice(
      "refuse",
      "Refuse",
      out(
        100,
        "The reaver curses you and pulls away. Word spreads that your word is weak.",
        {
          kind: "burden",
          burden: "ill_repute",
        },
      ),
    ),
  ),
  tiding(
    "drowned_scholar",
    "The Drowned Scholar",
    2,
    1,
    "A scholar's satchel drifts in the wake of a wreck, a jade piece glinting through its strap.",
    choice(
      "recover",
      "Recover the satchel",
      out(60, "The satchel holds a jade piece.", { kind: "curio" }),
      out(40, "The strap tears. The satchel goes down."),
    ),
    choice(
      "leave",
      "Leave it",
      out(100, "You let the sea keep its secrets.", {
        kind: "reputation",
        amount: 2,
      }),
    ),
  ),
  tiding(
    "tea_wager",
    "The Tea House Wager",
    2,
    1,
    "A matron of the tea house offers a wager on her own dice.",
    choice(
      "bet",
      "Take the wager",
      out(45, "The dice favor you. The purse is yours.", {
        kind: "gold",
        amount: 40,
      }),
      out(55, "The dice favor her.", { kind: "gold", amount: -15 }),
    ),
    choice(
      "decline",
      "Decline",
      out(100, "You keep your Gold and drink your tea.", {
        kind: "reputation",
        amount: 2,
      }),
    ),
  ),
  tiding(
    "storm_courier",
    "The Courier in the Storm",
    2,
    1,
    "A courier's boat wallows in heavy seas, her crew fighting a fouled line.",
    choice(
      "help",
      "Lend a line",
      out(
        100,
        "You lose some rigging and gain a grateful friend.",
        {
          kind: "gold",
          amount: -5,
        },
        {
          kind: "reputation",
          amount: 8,
        },
      ),
    ),
    choice("sail_on", "Sail on", out(100, "You cannot risk your own ship.")),
  ),
  tiding(
    "old_friend",
    "The Old Friend",
    2,
    1,
    "A captain you once sailed with asks for a loan, her hull bare of paint and her purse empty.",
    choice(
      "lend",
      "Lend her the Gold",
      out(
        100,
        "She takes your Gold with both hands.",
        {
          kind: "gold",
          amount: -20,
        },
        {
          kind: "reputation",
          amount: 15,
        },
      ),
    ),
    choice("refuse", "Refuse", out(100, "She says she understands.")),
  ),

  // ========== Leg three: the far waters ==========
  tiding(
    "pearl_wreck",
    "The Pearl Diver's Wreck",
    3,
    2,
    "A pearl diver's wreck swings at anchor, her hold half open and the water thick with jade light.",
    choice(
      "board",
      "Board the wreck",
      out(60, "The hold yields a fortune in pearls.", {
        kind: "goods",
        pool: ["Pearls"],
        qty: 4,
      }),
      out(40, "The wreck shifts as you board. Gold is lost to the sea.", {
        kind: "gold",
        amount: -30,
      }),
    ),
    choice(
      "sail_past",
      "Sail past",
      out(100, "You mark the wreck for the pilots' guild.", {
        kind: "reputation",
        amount: 5,
      }),
    ),
  ),
  tiding(
    "spice_caravan",
    "The Spice Caravan",
    3,
    2,
    "A spice caravan's boats ask for an escort through pirate water. Their master offers a share of the cargo.",
    choice(
      "escort",
      "Escort them",
      out(
        100,
        "The crossing is quiet and the share is generous.",
        {
          kind: "gold",
          amount: -15,
        },
        {
          kind: "goods",
          pool: ["Spices"],
          qty: 3,
        },
      ),
    ),
    choice(
      "seize",
      "Seize the cargo",
      out(
        100,
        "You take the cargo and leave the convoy astern.",
        {
          kind: "goods",
          pool: ["Spices"],
          qty: 4,
        },
        {
          kind: "burden",
          burden: "ill_repute",
        },
      ),
    ),
  ),
  tiding(
    "jade_broker",
    "The Jade Broker",
    3,
    2,
    "A broker offers a sealed lot: one jade piece, sight unseen, for 40 Gold.",
    choice(
      "buy",
      "Buy the sealed lot",
      out(
        55,
        "The jade is real and old.",
        {
          kind: "gold",
          amount: -40,
        },
        {
          kind: "curio",
        },
      ),
      out(45, "The box is empty but for a common stone.", {
        kind: "gold",
        amount: -40,
      }),
    ),
    choice(
      "decline",
      "Decline",
      out(100, "The broker shrugs and pockets the box."),
    ),
  ),
  tiding(
    "straits_censor",
    "The Censor at the Straits",
    3,
    2,
    "A high censor offers to smooth your passage through the straits.",
    choice(
      "accept",
      "Accept",
      out(
        100,
        "The censor's clerks look away, and the ledger remembers your name.",
        {
          kind: "gold",
          amount: 60,
        },
        {
          kind: "burden",
          burden: "owed_favor",
        },
      ),
    ),
    choice(
      "refuse",
      "Refuse",
      out(100, "You will take the straits as they come.", {
        kind: "reputation",
        amount: 10,
      }),
    ),
  ),
  tiding(
    "dying_captain",
    "The Dying Captain",
    3,
    2,
    "A wrecked captain, pinned beneath a spar, presses her manifest into your hand.",
    choice(
      "honor_it",
      "Honor the manifest",
      out(
        100,
        "You deliver it, and her family pays the fee.",
        {
          kind: "gold",
          amount: 20,
        },
        {
          kind: "reputation",
          amount: 10,
        },
      ),
    ),
    choice(
      "keep_it",
      "Sell its secrets",
      out(
        100,
        "The manifest's secrets fetch a price.",
        {
          kind: "goods",
          pool: ["Pearls"],
          qty: 2,
        },
        {
          kind: "burden",
          burden: "ill_repute",
        },
      ),
    ),
  ),
  tiding(
    "the_leak",
    "The Leak",
    3,
    2,
    "A storm opens a seam below the waterline, and the pump is losing.",
    choice(
      "jettison",
      "Jettison cargo",
      out(100, "The ship rides higher and the cargo is gone.", {
        kind: "lose_goods",
        pool: ["Spices", "Pearls", "Foreign Balm", "Pearl String"],
        qty: 2,
      }),
    ),
    choice(
      "patch",
      "Patch the seam",
      out(50, "You patch it in time."),
      out(50, "The patch fails, and the repair costs you.", {
        kind: "gold",
        amount: -20,
      }),
    ),
  ),
  tiding(
    "temple_procession",
    "The Procession",
    3,
    2,
    "A temple procession crosses the water in painted boats, asking alms and offering blessings.",
    choice(
      "give",
      "Give generously",
      out(
        100,
        "The monks bless you, and the smoke lifts a weight from your shoulders.",
        {
          kind: "gold",
          amount: -25,
        },
        {
          kind: "reputation",
          amount: 20,
        },
        {
          kind: "lift_one_burden",
        },
      ),
    ),
    choice(
      "decline",
      "Stand aside",
      out(100, "You stand aside as the bells pass."),
    ),
  ),
  tiding(
    "rival_challenge",
    "The Rival's Challenge",
    3,
    2,
    "A rival captain hails you for a race to the next buoy, with a purse on the line.",
    choice(
      "race",
      "Take the race",
      out(
        55,
        "Your crew pulls ahead and takes the purse.",
        {
          kind: "gold",
          amount: 30,
        },
        {
          kind: "reputation",
          amount: 10,
        },
      ),
      out(45, "You lose the race and the stake.", {
        kind: "gold",
        amount: -20,
      }),
    ),
    choice("decline", "Decline", out(100, "You leave the rival to the race.")),
  ),
];
