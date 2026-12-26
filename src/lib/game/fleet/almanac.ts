import { MERITS } from "../merits";
import { FLEET_ENSIGN_RULES, fleetEnsignRoman } from "./ensigns";
import { FLEET_MERIT_IDS } from "./merits";
import {
  FLEET_ENSIGNS,
  FLEET_ROLES,
  FLEET_TALENT_BRANCHES,
  type Bilingual,
} from "./names";
import { FLEET_ROLE_IDS, FLEET_ROLE_ORDER } from "./roles";
import { FLEET_TALENT_IDS, talentBranch, talentLevel } from "./talents";
import {
  FLEET_ORDER_HELP,
  FLEET_ROLE_PASSIVE,
  FLEET_TALENT_HELP,
} from "./text";
import { FLEET_TIDINGS, FLEET_TIDING_IDS } from "./tidings";

type FleetAlmanacGroupId =
  "roles" | "talents" | "tidings" | "ensigns" | "merits";

export type FleetAlmanacPage = {
  key: string;
  group: FleetAlmanacGroupId;
  icon: string;
  name: Bilingual;
  summary: Bilingual;
};

export const FLEET_ALMANAC_GROUPS: readonly {
  id: FleetAlmanacGroupId;
  name: Bilingual;
}[] = [
  { id: "roles", name: { en: "Roles and Orders", zh: "分工号令" } },
  { id: "talents", name: { en: "Fleet Talents", zh: "船队天赋" } },
  { id: "tidings", name: { en: "Fleet Tidings", zh: "船队见闻" } },
  { id: "ensigns", name: { en: "Fleet Ensigns", zh: "船旗" } },
  { id: "merits", name: { en: "Fleet Merits", zh: "船队功绩" } },
];

function rolePages(): FleetAlmanacPage[] {
  return FLEET_ROLE_IDS.map((id) => {
    const role = FLEET_ROLES[id];
    const passive = FLEET_ROLE_PASSIVE[id];
    const order = FLEET_ORDER_HELP[FLEET_ROLE_ORDER[id]];
    return {
      key: `fleet:role:${id}`,
      group: "roles" as const,
      icon: "🧭",
      name: { en: role.en, zh: role.zh },
      summary: {
        en: `${passive.en} ${role.order.en}: ${order.en}`,
        zh: `${passive.zh}${role.order.zh}：${order.zh}`,
      },
    };
  });
}

function talentPages(): FleetAlmanacPage[] {
  return FLEET_TALENT_IDS.map((id) => {
    const branch = FLEET_TALENT_BRANCHES[talentBranch(id)];
    const help = FLEET_TALENT_HELP[id];
    const level = talentLevel(id);
    return {
      key: `fleet:talent:${id}`,
      group: "talents" as const,
      icon: "🏛️",
      name: branch.talents[level - 1],
      summary: {
        en: `${branch.en}: ${help.en}`,
        zh: `${branch.zh}：${help.zh}`,
      },
    };
  });
}

function tidingPages(): FleetAlmanacPage[] {
  return FLEET_TIDING_IDS.map((id) => {
    const tiding = FLEET_TIDINGS[id];
    return {
      key: `fleet:tiding:${id}`,
      group: "tidings" as const,
      icon: "📖",
      name: tiding.name,
      summary: tiding.story,
    };
  });
}

function ensignPages(): FleetAlmanacPage[] {
  return FLEET_ENSIGNS.map((ensign) => ({
    key: `fleet:ensign:${ensign.level}`,
    group: "ensigns" as const,
    icon: "🚩",
    name: {
      en: `${fleetEnsignRoman(ensign.level)} · ${ensign.en}`,
      zh: `${ensign.level} · ${ensign.zh}`,
    },
    summary: FLEET_ENSIGN_RULES[ensign.level],
  }));
}

function meritPages(): FleetAlmanacPage[] {
  return FLEET_MERIT_IDS.flatMap((id) => {
    const merit = MERITS.find((m) => m.id === id);
    if (!merit) return [];
    return [
      {
        key: `fleet:merit:${id}`,
        group: "merits" as const,
        icon: "🎖️",
        name: { en: merit.name, zh: merit.nameZh ?? "未知功绩" },
        summary: { en: merit.desc, zh: merit.descZh ?? "暂无说明" },
      },
    ];
  });
}

export const FLEET_ALMANAC_PAGES: readonly FleetAlmanacPage[] = [
  ...rolePages(),
  ...talentPages(),
  ...tidingPages(),
  ...ensignPages(),
  ...meritPages(),
];
