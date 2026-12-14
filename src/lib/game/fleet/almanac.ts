// =====================================================================
// [FLEET 11] The Fleet pages of the Almanac (docs/FLEET_PLAN.md, section
// 11). Every named part of the mode in one place, in both tongues: the
// roles and their orders, the twelve Talents, the Fleet Tidings, the eight
// Ensigns and the five Fleet Merits.
//
// These pages are a reference rather than a discovery. What they describe
// belongs to the harbor and to the fleet, not to one captain's luck, so a
// captain who has never sailed does not have to find them first. The
// Almanac shows this tab only while Fleet is switched on.
// =====================================================================
import { MERITS } from "../merits";
import { FLEET_ENSIGN_RULES, fleetEnsignRoman } from "./ensigns";
import {
  FLEET_ENSIGNS,
  FLEET_ROLES,
  FLEET_TALENT_BRANCHES,
  type Bilingual,
} from "./names";
import { FLEET_ROLE_IDS, FLEET_ROLE_ORDER } from "./roles";
import { FLEET_TALENT_IDS, talentBranch } from "./talents";
import {
  FLEET_ORDER_HELP,
  FLEET_ROLE_PASSIVE,
  FLEET_TALENT_HELP,
} from "./text";
import { FLEET_TIDINGS, type FleetTidingId } from "./tidings";

export type FleetAlmanacGroupId =
  "roles" | "talents" | "tidings" | "ensigns" | "merits";

export type FleetAlmanacPage = {
  key: string;
  group: FleetAlmanacGroupId;
  icon: string;
  name: Bilingual;
  summary: Bilingual;
};

// The order the Fleet tab reads in.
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

// A role's page carries its always on effect and its one order, with the
// order's rule, so a captain reads both where they already look for the role.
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
    const level = Number(id.slice(id.lastIndexOf("_") + 1));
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
  return (Object.keys(FLEET_TIDINGS) as FleetTidingId[]).map((id) => {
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
      zh: `${fleetEnsignRoman(ensign.level)} · ${ensign.zh}`,
    },
    summary: FLEET_ENSIGN_RULES[ensign.level],
  }));
}

function meritPages(): FleetAlmanacPage[] {
  const ids = [
    "one_boat",
    "pillar_of_the_coffers",
    "four_seas_trader",
    "red_sails_struck",
    "lifeline",
  ] as const;
  return ids.flatMap((id) => {
    const merit = MERITS.find((m) => m.id === id);
    if (!merit) return [];
    return [
      {
        key: `fleet:merit:${id}`,
        group: "merits" as const,
        icon: "🎖️",
        name: { en: merit.name, zh: merit.nameZh ?? merit.name },
        summary: { en: merit.desc, zh: merit.descZh ?? merit.desc },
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
