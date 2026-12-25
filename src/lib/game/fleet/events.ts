// =====================================================================
// [FLEET 01] Fleet events and their text (docs/FLEET_PLAN.md, section 12).
//
// Every Fleet rule returns structured events, a kind plus its values, rather
// than English log lines. The text is written here once in each language
// and chosen at display time, so Fleet never adds messages to the
// ledger catalog that Classic and Horizon rely on.
// =====================================================================
import { ITEM_NAMES_ZH, PORT_NAMES_ZH } from "../constants";
import { fleetEnsignName, fleetEnsignRule } from "./ensigns";
import { FLEET_ROLES, type FleetRoleId } from "./names";
import type { FleetOrderId } from "./roles";
import { talentName, type FleetTalentId } from "./talents";
import {
  FLEET_TIDINGS,
  type FleetTidingId,
  type FleetTidingOptionId,
} from "./tidings";

export type FleetEvent =
  | { kind: "deposit"; userId: string; amount: number; treasury: number }
  | {
      kind: "tribute_paid";
      amount: number;
      treasury: number;
      // [FLEET 08] The Fleet Honor after a pass, when it earns any.
      honor?: number;
    }
  | {
      kind: "pardon_used";
      due: number;
      treasury: number;
      pardonsLeft: number | "unlimited";
    }
  | { kind: "impounded"; due: number; treasury: number }
  | { kind: "voyage_complete"; due: number; treasury: number }
  | { kind: "triumph" }
  // [FLEET 11] The Ensign the host set, announced as the fleet forms.
  | { kind: "ensign_chosen"; ensign: number }
  | {
      kind: "rescued";
      userId: string;
      amount: number;
      // [FLEET 06] What the Treasury actually paid, after the Quartermaster's
      // quarter off. Never more than the amount the captain received.
      cost: number;
      treasury: number;
    }
  | { kind: "laid_up"; userId: string; rejoinLeg: number | null }
  | { kind: "rejoined"; userId: string; gold: number }
  | { kind: "lost_at_sea" }
  // [FLEET 06] Roles and Fleet Orders.
  | {
      kind: "order_used";
      userId: string;
      role: FleetRoleId;
      order: FleetOrderId;
      targetUserId?: string;
    }
  | { kind: "wages_paid"; userId: string; amount: number; treasury: number }
  | {
      kind: "treasury_interest";
      amount: number;
      treasury: number;
      // [FLEET 09] Which ledger earned it: the Quartermaster's, or the
      // Commerce IV Talent. Absent reads as the Quartermaster, as every row
      // from before the Talents does.
      source?: "quartermaster" | "wealth";
    }
  // [FLEET 09] The Fleet Council buys a Talent.
  | {
      kind: "talent_purchased";
      talent: FleetTalentId;
      cost: number;
      honor: number;
    }
  // [FLEET 07] The Red Sails.
  | { kind: "red_sails_rise"; amount: number; level: number }
  | {
      kind: "red_sails_fall";
      amount: number;
      level: number;
      cause: "leg_end" | "hunt" | "bounty" | "tiding";
    }
  | { kind: "red_sails_blockade"; port: string }
  // The Lord strikes: the Gold he takes, or 0 when a Warship drives him off.
  | { kind: "red_sails_lord"; userId: string; amount: number; level: number }
  | { kind: "escort_cover"; userId: string; port: string }
  // [FLEET 08] Grand Commissions.
  | {
      kind: "commission_new";
      commissionId: string;
      items: { item: string; units: number }[];
    }
  | {
      kind: "commission_delivered";
      commissionId: string;
      userId: string;
      item: string;
      units: number;
      delivered: number;
      wanted: number;
    }
  | {
      kind: "commission_completed";
      commissionId: string;
      reward: number;
      treasury: number;
      honor: number;
    }
  | {
      kind: "commission_expired";
      commissionId: string;
      refunds: Record<string, number>;
      treasury: number;
    }
  // [FLEET 10] Fleet Tidings.
  | { kind: "tiding_new"; tiding: FleetTidingId; leg: number }
  | {
      kind: "tiding_chosen";
      tiding: FleetTidingId;
      option: FleetTidingOptionId;
      // null for a certain answer, otherwise whether the gamble paid.
      succeeded: boolean | null;
      volunteer?: string;
      gold?: number;
      honor?: number;
      redSails?: number;
    }
  // [FLEET 10] The Imperial Audience.
  | {
      kind: "audience_new";
      items: { item: string; units: number }[];
      feat: number;
    }
  | {
      kind: "levy_delivered";
      userId: string;
      item: string;
      units: number;
      delivered: number;
      wanted: number;
    }
  | { kind: "levy_complete" }
  | { kind: "audience_passed"; feat: number; treasury: number }
  | {
      kind: "audience_failed";
      levy: boolean;
      feat: boolean;
      featWanted: number;
      treasury: number;
    }
  // [FLEET 05] The round's Formation, as the fleet sets sail.
  | { kind: "sail_together"; userIds: string[]; port: string }
  | { kind: "rendezvous"; port: string; ships: number }
  | { kind: "spread_wide"; ports: number }
  | { kind: "spread_out" };

// Every kind the fleet's rules can return, for reading a stored log back
// defensively. The union above is the authority; this list only has to name
// each member once, and `satisfies` keeps every entry a real kind.
export const FLEET_EVENT_KINDS = [
  "deposit",
  "tribute_paid",
  "pardon_used",
  "impounded",
  "voyage_complete",
  "triumph",
  "ensign_chosen",
  "rescued",
  "laid_up",
  "rejoined",
  "lost_at_sea",
  "order_used",
  "wages_paid",
  "treasury_interest",
  "talent_purchased",
  "red_sails_rise",
  "red_sails_fall",
  "red_sails_blockade",
  "red_sails_lord",
  "escort_cover",
  "commission_new",
  "commission_delivered",
  "commission_completed",
  "commission_expired",
  "tiding_new",
  "tiding_chosen",
  "audience_new",
  "levy_delivered",
  "levy_complete",
  "audience_passed",
  "audience_failed",
  "sail_together",
  "rendezvous",
  "spread_wide",
  "spread_out",
] as const satisfies readonly FleetEvent["kind"][];

export function isFleetEventKind(kind: unknown): kind is FleetEvent["kind"] {
  return (
    typeof kind === "string" &&
    (FLEET_EVENT_KINDS as readonly string[]).includes(kind)
  );
}

// A port's name in the reader's language.
export function fleetPortName(port: string, locale: "en" | "zh"): string {
  return locale === "zh" ? (PORT_NAMES_ZH[port] ?? port) : port;
}

// A good's name in the reader's language.
export function fleetItemName(item: string, locale: "en" | "zh"): string {
  return locale === "zh" ? (ITEM_NAMES_ZH[item] ?? item) : item;
}

// A commission's name in the reader's language. Its id is L<leg>C<number>,
// which nobody aboard should ever have to read.
export function fleetCommissionName(id: string, locale: "en" | "zh"): string {
  const m = /^L(\d+)C(\d+)$/.exec(id);
  if (!m) return id;
  return locale === "zh"
    ? `第${m[1]}航段第${m[2]}份订单`
    : `Leg ${m[1]}, Commission ${m[2]}`;
}

// Captains' names joined the way each language lists them.
export function fleetNameList(names: readonly string[], zh: boolean): string {
  if (zh) return names.join("、");
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// A commission's goods, listed the way each language lists them.
function commissionGoodsText(
  items: readonly { item: string; units: number }[],
  zh: boolean,
): string {
  const parts = items.map((g) =>
    zh
      ? `${fleetItemName(g.item, "zh")} ×${g.units}`
      : `${g.units} ${fleetItemName(g.item, "en")}`,
  );
  return fleetNameList(parts, zh);
}

function pardonsLeftText(left: number | "unlimited", zh: boolean): string {
  if (left === "unlimited")
    return zh
      ? "此等海域宽限不限次数。"
      : "Pardons are unlimited on these waters.";
  if (left === 0) return zh ? "宽限已经用完。" : "No Pardon is left.";
  if (zh) return `还剩 ${left} 次宽限。`;
  return left === 1 ? "1 Pardon is left." : `${left} Pardons are left.`;
}

// [FLEET 06] What a Fleet Order does, in the reader's language, for the one
// line the Fleet log keeps.
function orderEffectText(
  order: FleetOrderId,
  target: string,
  zh: boolean,
): string {
  switch (order) {
    case "signal_flags":
      return zh
        ? "本回合每位船长都能免费换一批福缘。"
        : "Every captain may swap this round's boon choices once, free.";
    case "open_market":
      return zh
        ? "本回合市场多三批货物。"
        : "This ship's market has three extra cargo lots this round.";
    case "broadside":
      return zh ? "赤帆降低 4 级。" : "The Red Sails fall by 4.";
    case "sound_shoals":
      return zh
        ? "海图上的一处港口重新抽取。"
        : "One port on the chart is rolled anew.";
    case "open_stores":
      return zh
        ? `本回合由船队金库以所有为限，支付 ${target} 的工钱。`
        : `The Fleet Treasury pays ${target}'s wages this round, as far as it can.`;
  }
}

export function fleetEventText(
  event: FleetEvent,
  locale: "en" | "zh",
  nameOf: (userId: string) => string,
): string {
  const zh = locale === "zh";
  switch (event.kind) {
    case "deposit":
      return zh
        ? `🏦 ${nameOf(event.userId)} 存入 ${event.amount} 金币，船队金库现有 ${event.treasury} 金币。`
        : `🏦 ${nameOf(event.userId)} deposits ${event.amount} Gold. The Fleet Treasury holds ${event.treasury} Gold.`;
    case "tribute_paid":
      if (event.honor !== undefined)
        return zh
          ? `⚖️ 船队金库缴清 ${event.amount} 金币贡金，还剩 ${event.treasury} 金币。船队荣誉现为 ${event.honor}。`
          : `⚖️ The Fleet Treasury pays the ${event.amount} Gold Tribute, leaving ${event.treasury} Gold. Fleet Honor is now ${event.honor}.`;
      return zh
        ? `⚖️ 船队金库缴清 ${event.amount} 金币贡金，还剩 ${event.treasury} 金币。`
        : `⚖️ The Fleet Treasury pays the ${event.amount} Gold Tribute, leaving ${event.treasury} Gold.`;
    case "pardon_used":
      return zh
        ? `🕊️ 贡金要 ${event.due} 金币，船队金库只有 ${event.treasury} 金币。朝廷宽限一次：船队受到朝廷监视，这 ${event.due} 金币并入下次考核。${pardonsLeftText(event.pardonsLeft, true)}`
        : `🕊️ The Fleet Treasury holds ${event.treasury} of the ${event.due} Gold Tribute. A Pardon is granted: the fleet sails Under Watch, and the ${event.due} Gold is carried to the next Assessment. ${pardonsLeftText(event.pardonsLeft, false)}`;
    case "impounded":
      return zh
        ? `⛓️ 贡金要 ${event.due} 金币，船队金库只有 ${event.treasury} 金币，宽限已经用完，船队被扣押。`
        : `⛓️ The Fleet Treasury holds ${event.treasury} of the ${event.due} Gold Tribute, and no Pardon is left. The fleet is impounded.`;
    case "voyage_complete":
      return zh
        ? `🌤️ 最后一次贡金要 ${event.due} 金币，船队金库只有 ${event.treasury} 金币。航程结束，未获朝廷嘉奖。`
        : `🌤️ The Fleet Treasury holds ${event.treasury} of the final ${event.due} Gold Tribute. The voyage ends without the Emperor's commendation.`;
    case "triumph":
      return zh
        ? "🏆 最后一次贡金已缴清，船队凯旋。"
        : "🏆 The final Tribute is paid. The fleet sails home in triumph.";
    case "ensign_chosen": {
      const name = fleetEnsignName(event.ensign);
      const rule = fleetEnsignRule(event.ensign);
      if (!name)
        return zh
          ? "🚩 船队不挂船旗。"
          : "🚩 The fleet sails without an Ensign.";
      return zh
        ? `🚩 船队挂起「${name.zh}」船旗：${rule?.zh ?? ""}`
        : `🚩 The fleet sails under the ${name.en} Ensign: ${rule?.en ?? ""}`;
    }
    case "rescued": {
      const waived = event.amount - event.cost;
      if (waived > 0)
        return zh
          ? `🛟 船队金库救援 ${nameOf(event.userId)}：船长拿到 ${event.amount} 金币，金库实际付出 ${event.cost} 金币，补给粮船免去 ${waived} 金币，还剩 ${event.treasury} 金币。`
          : `🛟 The Fleet Treasury rescues ${nameOf(event.userId)} with ${event.amount} Gold: it pays ${event.cost}, the Quartermaster waives ${waived}, and it is left with ${event.treasury} Gold.`;
      return zh
        ? `🛟 船队金库拿出 ${event.amount} 金币救援 ${nameOf(event.userId)}，还剩 ${event.treasury} 金币。`
        : `🛟 The Fleet Treasury rescues ${nameOf(event.userId)} with ${event.amount} Gold, leaving ${event.treasury} Gold.`;
    }
    case "laid_up":
      if (event.rejoinLeg === null)
        return zh
          ? `⚓ ${nameOf(event.userId)} 靠港休整，直到航程结束。`
          : `⚓ ${nameOf(event.userId)} is laid up for the rest of the voyage.`;
      return zh
        ? `⚓ ${nameOf(event.userId)} 靠港休整，第 ${event.rejoinLeg} 航段再归队。`
        : `⚓ ${nameOf(event.userId)} is laid up and rejoins the fleet at leg ${event.rejoinLeg}.`;
    case "rejoined":
      return zh
        ? `⛵ ${nameOf(event.userId)} 带着 ${event.gold} 金币重新归队。`
        : `⛵ ${nameOf(event.userId)} rejoins the fleet with ${event.gold} Gold.`;
    case "lost_at_sea":
      return zh
        ? "🌊 所有船只都已靠港休整，全船覆没。"
        : "🌊 Every ship is laid up at once. The fleet is lost at sea.";
    case "order_used": {
      const role = FLEET_ROLES[event.role];
      const target = event.targetUserId
        ? nameOf(event.targetUserId)
        : zh
          ? "一位船长"
          : "a captain";
      return zh
        ? `🚩 ${nameOf(event.userId)}（${role.zh}）发出号令「${role.order.zh}」：${orderEffectText(event.order, target, true)}`
        : `🚩 ${nameOf(event.userId)}, the ${role.en}, gives the Fleet Order ${role.order.en}: ${orderEffectText(event.order, target, false)}`;
    }
    case "wages_paid":
      return zh
        ? `🏦 船队金库为 ${nameOf(event.userId)} 支付 ${event.amount} 金币工钱，还剩 ${event.treasury} 金币。`
        : `🏦 The Fleet Treasury pays ${event.amount} Gold of ${nameOf(event.userId)}'s wages, leaving ${event.treasury} Gold.`;
    case "treasury_interest":
      if (event.source === "wealth")
        return zh
          ? `💰 财源广进：船队金库生息，多出 ${event.amount} 金币，现有 ${event.treasury} 金币。`
          : `💰 Wealth Pours In: the Fleet Treasury earns ${event.amount} Gold. It holds ${event.treasury} Gold.`;
      return zh
        ? `📈 补给粮船打理账目，金库多出 ${event.amount} 金币，现有 ${event.treasury} 金币。`
        : `📈 The Quartermaster's ledgers earn ${event.amount} Gold. The Treasury holds ${event.treasury} Gold.`;
    case "talent_purchased": {
      const name = talentName(event.talent);
      return zh
        ? `🏛️ 船队会议以 ${event.cost} 点船队荣誉买下「${name.zh}」，船队荣誉还剩 ${event.honor} 点。`
        : `🏛️ The Fleet Council buys ${name.en} for ${event.cost} Fleet Honor. Fleet Honor is now ${event.honor}.`;
    }
    case "red_sails_rise":
      return zh
        ? `🏴 赤帆升 ${event.amount} 级，现为 ${event.level} 级。`
        : `🏴 The Red Sails rise ${event.amount}, now at level ${event.level}.`;
    case "red_sails_fall":
      if (event.cause === "leg_end")
        return zh
          ? `🌊 航段结束，赤帆降 ${event.amount} 级，现为 ${event.level} 级。`
          : `🌊 The leg ends and the Red Sails fall ${event.amount}, now at level ${event.level}.`;
      if (event.cause === "tiding")
        return zh
          ? `📣 船队见闻带来转机，赤帆降 ${event.amount} 级，现为 ${event.level} 级。`
          : `📣 A Tiding turns the fleet's luck: the Red Sails fall ${event.amount}, now at level ${event.level}.`;
      if (event.cause === "hunt")
        return zh
          ? `⚔️ 护航战船出海猎杀，赤帆降 ${event.amount} 级，现为 ${event.level} 级。`
          : `⚔️ The Warship's hunt drives the Red Sails down ${event.amount}, now at level ${event.level}.`;
      return zh
        ? `💰 船队金库出赏金，赤帆降 ${event.amount} 级，现为 ${event.level} 级。`
        : `💰 The fleet pays a bounty and the Red Sails fall ${event.amount}, now at level ${event.level}.`;
    case "red_sails_blockade":
      return zh
        ? `⛔ 封锁港口：${fleetPortName(event.port, "zh")}关闭，本回合不能前往。`
        : `⛔ The Blockade closes ${fleetPortName(event.port, "en")} for the round.`;
    case "red_sails_lord":
      if (event.amount > 0)
        return zh
          ? `👑 赤帆首领从 ${nameOf(event.userId)} 手中夺走 ${event.amount} 金币。`
          : `👑 The Lord of the Red Sails takes ${event.amount} Gold from ${nameOf(event.userId)}.`;
      return zh
        ? `⚔️ 护航战船护住同港船只，击退赤帆首领，赤帆降到 ${event.level} 级。`
        : `⚔️ The Warship guards its port and drives the Lord of the Red Sails off. The Red Sails fall to level ${event.level}.`;
    case "escort_cover":
      return zh
        ? `🛡️ ${nameOf(event.userId)} 的护航覆盖 ${fleetPortName(event.port, "zh")}，同港船只本回合免受袭扰。`
        : `🛡️ ${nameOf(event.userId)}'s escort covers ${fleetPortName(event.port, "en")}: every ship at the port is safe from raids this round.`;
    case "commission_new":
      return zh
        ? `📜 新的订单：${fleetCommissionName(event.commissionId, "zh")}，${commissionGoodsText(event.items, true)}。所有船长都可分批交付。`
        : `📜 ${fleetCommissionName(event.commissionId, "en")} opens: ${commissionGoodsText(event.items, false)}. Every captain may deliver in part.`;
    case "commission_delivered":
      return zh
        ? `📦 ${nameOf(event.userId)} 向${fleetCommissionName(event.commissionId, "zh")}交付 ${event.units} ${fleetItemName(event.item, "zh")}（${event.delivered}/${event.wanted}）。`
        : `📦 ${nameOf(event.userId)} delivers ${event.units} ${fleetItemName(event.item, "en")} to ${fleetCommissionName(event.commissionId, "en")} (${event.delivered}/${event.wanted}).`;
    case "commission_completed":
      return zh
        ? `✨ ${fleetCommissionName(event.commissionId, "zh")}完成，船队金库收到 ${event.reward} 金币，现有 ${event.treasury} 金币；船队荣誉现为 ${event.honor}。`
        : `✨ ${fleetCommissionName(event.commissionId, "en")} is complete. The Fleet Treasury receives ${event.reward} Gold and holds ${event.treasury}. Fleet Honor is now ${event.honor}.`;
    case "commission_expired": {
      const name = fleetCommissionName(event.commissionId, locale);
      const entries = Object.entries(event.refunds);
      if (entries.length === 0)
        return zh
          ? `📜 ${name}到期，无人交付，就此作罢。`
          : `📜 Commission ${name} expires with no goods delivered.`;
      const paid = entries.map(([userId, gold]) =>
        zh
          ? `${nameOf(userId)} ${gold} 金币`
          : `${nameOf(userId)} ${gold} Gold`,
      );
      return zh
        ? `📜 ${name}到期未完成，船队金库按原价退还${fleetNameList(paid, true)}，还剩 ${event.treasury} 金币。`
        : `📜 Commission ${name} expires unfinished. The Treasury refunds ${fleetNameList(paid, false)} at base price, leaving ${event.treasury} Gold.`;
    }
    case "tiding_new": {
      const name = FLEET_TIDINGS[event.tiding].name;
      return zh
        ? `📣 船队见闻：「${name.zh}」。本航段第一回合，海图阶段结束前全队投票决定如何应对。`
        : `📣 Fleet Tidings: ${name.en}. The fleet votes on how to answer before it sets sail this leg.`;
    }
    case "tiding_chosen": {
      const name = FLEET_TIDINGS[event.tiding].options[event.option].name;
      const parts: string[] = [];
      if (event.volunteer)
        parts.push(
          zh
            ? `${nameOf(event.volunteer)}留守港口，本回合不进港进货`
            : `${nameOf(event.volunteer)} sits out this round's Port Purchase`,
        );
      if (event.gold)
        parts.push(
          zh
            ? `金库进账 ${event.gold} 金币`
            : `the Treasury gains ${event.gold} Gold`,
        );
      if (event.honor)
        parts.push(
          zh
            ? `船队荣誉加 ${event.honor} 点`
            : `Fleet Honor rises by ${event.honor}`,
        );
      if (event.redSails)
        parts.push(
          zh
            ? `赤帆降 ${event.redSails} 级`
            : `the Red Sails fall ${event.redSails}`,
        );
      const failed = event.succeeded === false;
      if (parts.length === 0)
        return failed
          ? zh
            ? `📣 船队选择「${name.zh}」：运气不佳，什么也没得到。`
            : `📣 The fleet chooses ${name.en}: the gamble does not pay.`
          : zh
            ? `📣 船队选择「${name.zh}」，此行别无变化。`
            : `📣 The fleet chooses ${name.en}, and nothing else comes of it.`;
      const lead = failed
        ? zh
          ? "运气不佳，"
          : "The gamble does not pay: "
        : "";
      return zh
        ? `📣 船队选择「${name.zh}」：${lead}${parts.join("，")}。`
        : `📣 The fleet chooses ${name.en}: ${lead}${fleetNameList(parts, false)}.`;
    }
    case "audience_new":
      return zh
        ? `👑 朝廷传旨，进宫面圣。最后考核要看三件事：缴清贡金，交付 ${commissionGoodsText(event.items, true)}，而且缴清贡金后金库仍要留下 ${event.feat} 金币。`
        : `👑 The Imperial Audience is called. The final test asks for the Tribute, ${commissionGoodsText(event.items, false)}, and ${event.feat} Gold still in the Treasury after the Tribute is paid.`;
    case "levy_delivered":
      return zh
        ? `📦 ${nameOf(event.userId)} 向朝廷交付征课 ${event.units} ${fleetItemName(event.item, "zh")}（${event.delivered}/${event.wanted}）。`
        : `📦 ${nameOf(event.userId)} delivers ${event.units} ${fleetItemName(event.item, "en")} for the Imperial Levy (${event.delivered}/${event.wanted}).`;
    case "levy_complete":
      return zh
        ? "👑 朝廷征课已经交齐，只等最后考核。"
        : "👑 The Imperial Levy is complete. The Audience awaits the final Assessment.";
    case "audience_passed":
      return zh
        ? `👑 贡金缴清，征课交齐，金库还剩 ${event.treasury} 金币。皇上准了船队的觐见，同舟凯旋。`
        : `👑 The Tribute is paid, the Levy is complete and the Treasury holds ${event.treasury} Gold. The Emperor receives the fleet: a Fleet Triumph.`;
    case "audience_failed": {
      const parts: string[] = [];
      if (!event.levy)
        parts.push(zh ? "朝廷征课没有交齐" : "the Imperial Levy is incomplete");
      if (!event.feat)
        parts.push(
          zh
            ? `缴清贡金后金库不足 ${event.featWanted} 金币`
            : `the Treasury holds less than ${event.featWanted} Gold after the Tribute`,
        );
      return zh
        ? `👑 皇上没有准船队觐见：${fleetNameList(parts, true)}。船队被扣押。`
        : `👑 The Emperor turns the fleet away: ${fleetNameList(parts, false)}. The fleet is impounded.`;
    }
    case "sail_together": {
      const names = fleetNameList(event.userIds.map(nameOf), zh);
      const port = fleetPortName(event.port, locale);
      return zh
        ? `⛵ ${names}结伴同行，同赴${port}：共用一次海盗判定，袭扰概率更低，每艘船的市场少一批货物。`
        : `⛵ ${names} sail together to ${port}: one shared raid roll at lower odds, and one fewer cargo lot each.`;
    }
    case "rendezvous": {
      const port = fleetPortName(event.port, locale);
      return zh
        ? `🤝 船队在${port}会合，迎接考核：${event.ships} 艘船结伴同行。`
        : `🤝 The fleet meets at ${port} for the Assessment: ${event.ships} ships sail together.`;
    }
    case "spread_wide":
      return zh
        ? `🧭 船队分散到 ${event.ports} 个港口：各自货源充足，下回合每艘船的海图多一个港口可选。`
        : `🧭 The fleet spreads wide across ${event.ports} ports: full markets, and one more port on every ship's chart next round.`;
    case "spread_out":
      return zh
        ? "🧭 船队分头出航：每艘船各自停靠，货源充足。"
        : "🧭 The fleet spreads out: every ship has a port to itself and a full market.";
  }
}
