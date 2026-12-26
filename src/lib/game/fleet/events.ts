import { countedGood, ITEM_NAMES_ZH, PORT_NAMES_ZH } from "../constants";
import {
  flag,
  good,
  list,
  port as isPort,
  shape,
  text,
  type Kind,
  type Shape,
  type Values,
} from "../logKinds";
import {
  fleetEnsignName,
  fleetEnsignRule,
  isFleetEnsignLevel,
} from "./ensigns";
import { FLEET_ROLES } from "./names";
import type { FleetState } from "./state";
import {
  FLEET_ROLE_ORDER,
  isFleetOrder,
  isFleetRole,
  type FleetOrderId,
} from "./roles";
import { isFleetTalentId, talentName } from "./talents";
import {
  FLEET_TIDINGS,
  isFleetTidingId,
  isFleetTidingOptionId,
} from "./tidings";

// Derive the event union from the same fields that validate saved log entries.
function withOptional<R extends Shape, O extends Shape>(
  required: R,
  optional: O,
): Kind<Values<R> & Partial<Values<O>>> {
  const valid = shape(required);
  const fields = Object.entries(optional);
  return (value): value is Values<R> & Partial<Values<O>> =>
    valid(value) &&
    fields.every(([key, fits]) => value[key] === undefined || fits(value[key]));
}

const count: Kind<number> = (v): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const refunds: Kind<Record<string, number>> = (
  v,
): v is Record<string, number> =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.values(v).every(count);
const commissionId: Kind<string> = (v): v is string =>
  text(v) && /^L[1-9]\d*C[1-9]\d*$/.test(v);
const items = list(shape({ item: good, units: count }));
const delivery = {
  userId: text,
  item: good,
  units: count,
  delivered: count,
  wanted: count,
};
const payment = shape({ userId: text, amount: count, treasury: count });
const failedTribute = shape({ due: count, treasury: count });
const empty = shape({});

const EVENTS = {
  deposit: payment,
  tribute_paid: withOptional(
    { amount: count, treasury: count },
    { honor: count },
  ),
  pardon_used: shape({
    due: count,
    treasury: count,
    pardonsLeft: (v): v is number | "unlimited" =>
      v === "unlimited" || count(v),
  }),
  impounded: failedTribute,
  voyage_complete: failedTribute,
  triumph: empty,
  ensign_chosen: shape({ ensign: isFleetEnsignLevel }),
  rescued: shape({ userId: text, amount: count, cost: count, treasury: count }),
  laid_up: shape({
    userId: text,
    rejoinLeg: (v): v is number | null => v === null || count(v),
  }),
  rejoined: shape({ userId: text, gold: count }),
  lost_at_sea: empty,
  order_used: withOptional(
    { userId: text, role: isFleetRole, order: isFleetOrder },
    { round: count, targetUserId: text, redSailsCut: count },
  ),
  wages_paid: payment,
  treasury_interest: withOptional(
    { amount: count, treasury: count },
    {
      source: (v): v is "quartermaster" | "wealth" =>
        v === "quartermaster" || v === "wealth",
    },
  ),
  talent_purchased: shape({
    talent: isFleetTalentId,
    cost: count,
    honor: count,
  }),
  red_sails_rise: shape({ amount: count, level: count }),
  red_sails_fall: shape({
    amount: count,
    level: count,
    cause: (v): v is "leg_end" | "hunt" | "bounty" | "tiding" =>
      v === "leg_end" || v === "hunt" || v === "bounty" || v === "tiding",
  }),
  red_sails_blockade: withOptional({ port: isPort }, { round: count }),
  red_sails_lord: shape({ userId: text, amount: count, level: count }),
  escort_cover: shape({ userId: text, port: isPort }),
  commission_new: shape({ commissionId, items }),
  commission_delivered: shape({ commissionId, ...delivery }),
  commission_completed: shape({
    commissionId,
    reward: count,
    treasury: count,
    honor: count,
  }),
  commission_expired: withOptional(
    { commissionId, refunds, treasury: count },
    { unpaid: refunds },
  ),
  tiding_new: shape({ tiding: isFleetTidingId, leg: count }),
  tiding_chosen: withOptional(
    {
      tiding: isFleetTidingId,
      option: isFleetTidingOptionId,
      succeeded: (v): v is boolean | null => v === null || flag(v),
    },
    { volunteer: text, gold: count, honor: count, redSails: count },
  ),
  audience_new: shape({ items, feat: count }),
  levy_delivered: shape(delivery),
  levy_complete: empty,
  audience_passed: shape({ feat: count, treasury: count }),
  audience_failed: shape({
    levy: flag,
    feat: flag,
    featWanted: count,
    treasury: count,
  }),
  sail_together: shape({ userIds: list(text), port: isPort }),
  rendezvous: shape({ port: isPort, ships: count }),
  spread_wide: shape({ ports: count }),
  spread_out: empty,
};

type EventFields = Values<typeof EVENTS>;
type EventKind = keyof EventFields;
export type FleetEvent = {
  [K in EventKind]: { kind: K } & EventFields[K];
}[EventKind];

export const FLEET_EVENT_KINDS = Object.keys(EVENTS) as EventKind[];

export function isFleetEvent(value: unknown): value is FleetEvent {
  if (!value || typeof value !== "object") return false;
  const { kind } = value as { kind?: unknown };
  if (typeof kind !== "string" || !Object.hasOwn(EVENTS, kind)) return false;
  if (!EVENTS[kind as EventKind](value)) return false;
  const event = value as FleetEvent;
  return (
    event.kind !== "order_used" || FLEET_ROLE_ORDER[event.role] === event.order
  );
}

export function fleetCaptainName(
  state: FleetState,
  userId: string,
  locale: "en" | "zh",
): string {
  return (
    state.captains.find((c) => c.userId === userId)?.name ||
    (locale === "zh" ? "未知船长" : "Unknown captain")
  );
}

export function fleetPortName(port: string, locale: "en" | "zh"): string {
  return isPort(port)
    ? locale === "zh"
      ? PORT_NAMES_ZH[port]
      : port
    : locale === "zh"
      ? "未知港口"
      : "Unknown port";
}

export function fleetItemName(item: string, locale: "en" | "zh"): string {
  return good(item)
    ? locale === "zh"
      ? ITEM_NAMES_ZH[item]
      : item
    : locale === "zh"
      ? "未知货物"
      : "Unknown good";
}

export function fleetCommissionName(id: string, locale: "en" | "zh"): string {
  const m = /^L(\d+)C(\d+)$/.exec(id);
  if (!m) return locale === "zh" ? "大宗订单" : "Grand Commission";
  return locale === "zh"
    ? `第${m[1]}航段第${m[2]}份订单`
    : `Leg ${m[1]}, Commission ${m[2]}`;
}

export function fleetNameList(names: readonly string[], zh: boolean): string {
  if (zh) return names.join("、");
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function commissionGoodsText(
  items: readonly { item: string; units: number }[],
  zh: boolean,
): string {
  const parts = items.map((g) =>
    zh
      ? `${fleetItemName(g.item, "zh")} ×${g.units}`
      : `${g.units} ${countedGood(g.item, g.units)}`,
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

function orderEffectText(
  order: FleetOrderId,
  target: string,
  zh: boolean,
  redSailsCut?: number,
): string {
  switch (order) {
    case "signal_flags":
      return zh
        ? "本回合能抽取福缘的船长都能免费换一批。"
        : "Each captain drafting Boons this round can swap their choices once for free.";
    case "open_market":
      return zh
        ? "本回合这艘船的市场多三批货物。"
        : "This ship's market has three extra cargo lots this round.";
    case "broadside":
      if (redSailsCut === undefined)
        return zh ? "赤帆最多降低 4 级。" : "The Red Sails fall by up to 4.";
      return zh
        ? `赤帆降低 ${redSailsCut} 级。`
        : `The Red Sails fall by ${redSailsCut}.`;
    case "sound_shoals":
      return zh
        ? "探路快船在本回合海图上重抽一处开放港口。"
        : "The Scout rerolls one open port on this round's chart.";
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
        ? `⛓️ 贡金要 ${event.due} 金币，船队金库只有 ${event.treasury} 金币，本次考核无法宽限，船队被扣押。`
        : `⛓️ The Fleet Treasury holds ${event.treasury} of the ${event.due} Gold Tribute, and no Pardon applies. The fleet is impounded.`;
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
      if (waived < 0)
        return zh
          ? `🛟 受「金库空虚」影响，船队金库花费 ${event.cost} 金币救援 ${nameOf(event.userId)}，船长拿到 ${event.amount} 金币，金库还剩 ${event.treasury} 金币。`
          : `🛟 With Empty Coffers, the Fleet Treasury pays ${event.cost} Gold to rescue ${nameOf(event.userId)}. The captain receives ${event.amount} Gold and the Treasury has ${event.treasury} Gold left.`;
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
      const when = event.round
        ? zh
          ? `第 ${event.round} 回合 · `
          : `Round ${event.round} · `
        : "";
      const target = event.targetUserId
        ? nameOf(event.targetUserId)
        : zh
          ? "一位船长"
          : "a captain";
      return zh
        ? `🚩 ${when}${nameOf(event.userId)}（${role.zh}）发出号令「${role.order.zh}」：${orderEffectText(event.order, target, true, event.redSailsCut)}`
        : `🚩 ${when}${nameOf(event.userId)}, the ${role.en}, gives the Fleet Order ${role.order.en}: ${orderEffectText(event.order, target, false, event.redSailsCut)}`;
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
        ? `⛔ ${fleetPortName(event.port, "zh")}${event.round ? `第 ${event.round} 回合` : "下回合"}将被封锁。`
        : `⛔ The Blockade closes ${fleetPortName(event.port, "en")} ${event.round ? `in round ${event.round}` : "next round"}.`;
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
        ? `🛡️ ${nameOf(event.userId)} 在${fleetPortName(event.port, "zh")}雇下护航，尚未出航的同港船只本回合免受袭扰。`
        : `🛡️ ${nameOf(event.userId)} hired an escort at ${fleetPortName(event.port, "en")}. It protects ships still in port from raids this round.`;
    case "commission_new":
      return zh
        ? `📜 新的订单：${fleetCommissionName(event.commissionId, "zh")}，${commissionGoodsText(event.items, true)}。所有船长都可分批交付。`
        : `📜 ${fleetCommissionName(event.commissionId, "en")} opens: ${commissionGoodsText(event.items, false)}. Every captain may deliver in part.`;
    case "commission_delivered":
      return zh
        ? `📦 ${nameOf(event.userId)} 向${fleetCommissionName(event.commissionId, "zh")}交付 ${event.units} ${fleetItemName(event.item, "zh")}（${event.delivered}/${event.wanted}）。`
        : `📦 ${nameOf(event.userId)} delivers ${event.units} ${countedGood(event.item, event.units)} to ${fleetCommissionName(event.commissionId, "en")} (${event.delivered}/${event.wanted}).`;
    case "commission_completed":
      return zh
        ? `✨ ${fleetCommissionName(event.commissionId, "zh")}完成，船队金库收到 ${event.reward} 金币，现有 ${event.treasury} 金币；船队荣誉现为 ${event.honor}。`
        : `✨ ${fleetCommissionName(event.commissionId, "en")} is complete. The Fleet Treasury receives ${event.reward} Gold and holds ${event.treasury}. Fleet Honor is now ${event.honor}.`;
    case "commission_expired": {
      const name = fleetCommissionName(event.commissionId, locale);
      const amounts = (entries: Record<string, number>) =>
        fleetNameList(
          Object.entries(entries).map(([userId, gold]) =>
            zh
              ? `${nameOf(userId)} ${gold} 金币`
              : `${nameOf(userId)} ${gold} Gold`,
          ),
          zh,
        );
      const paid = amounts(event.refunds);
      if (event.unpaid) {
        const unpaid = amounts(event.unpaid);
        return zh
          ? `📜 ${name}到期。${paid ? `金库退还${paid}。` : ""}金库已空，无法退还${unpaid}。`
          : `📜 ${name} expires.${paid ? ` The Treasury refunds ${paid}.` : ""} The Treasury is empty and cannot refund ${unpaid}.`;
      }
      if (!paid)
        return zh
          ? `📜 ${name}到期，未发放退款。`
          : `📜 ${name} expires with no refunds paid.`;
      return zh
        ? `📜 ${name}到期未完成，船队金库按原价退还${paid}，还剩 ${event.treasury} 金币。`
        : `📜 ${name} expires unfinished. The Treasury refunds ${paid} at base price, leaving ${event.treasury} Gold.`;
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
        : `📦 ${nameOf(event.userId)} delivers ${event.units} ${countedGood(event.item, event.units)} for the Imperial Levy (${event.delivered}/${event.wanted}).`;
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
        ? `⛵ ${names}结伴同行，同赴${port}。每次海盗搜寻共用一次掷骰，各船的袭扰概率降低，市场少一批货物。`
        : `⛵ ${names} sail together to ${port}. They share each raid roll at lower odds and get one fewer cargo lot each.`;
    }
    case "rendezvous": {
      const port = fleetPortName(event.port, locale);
      return zh
        ? `🤝 船队在${port}会合，迎接考核：${event.ships} 艘船结伴同行。`
        : `🤝 The fleet meets at ${port} for the Assessment: ${event.ships} ships sail together.`;
    }
    case "spread_wide":
      return zh
        ? `🧭 船队分散到 ${event.ports} 个港口。下回合每艘船的海图最多增加一个可选港口。`
        : `🧭 The fleet spreads wide across ${event.ports} ports. Each ship can reach up to one extra port on next round's chart.`;
    case "spread_out":
      return zh
        ? "🧭 船队分头出航：每艘船各自停靠，货源充足。"
        : "🧭 The fleet spreads out: every ship has a port to itself and a full market.";
  }
}
