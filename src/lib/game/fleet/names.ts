// =====================================================================
// [FLEET 01] Every Fleet Voyage name, in English and Chinese
// (docs/FLEET_PLAN.md, section 2).
//
// Chinese names follow the game's existing standard: systems are two or
// four characters, and every named item is exactly four. New names use
// everyday words and common idioms rather than rare characters, and
// unit.fleet.ts checks the lengths and that no name repeats one already in
// the game. Only names live here; each rule's description arrives with the
// wave that implements it.
// =====================================================================

export type Bilingual = { en: string; zh: string };

export const FLEET_MODE_NAME: Bilingual = {
  en: "Fleet Voyage",
  zh: "同舟航程",
};

// Systems: two or four characters, like 海图, 玉印, 朝廷考核.
export const FLEET_TERMS = {
  treasury: { en: "Fleet Treasury", zh: "船队金库" },
  pardon: { en: "Pardon", zh: "宽限" },
  rescue: { en: "Rescue", zh: "救援" },
  laidUp: { en: "Laid Up", zh: "靠港休整" },
  formation: { en: "Formation", zh: "编队" },
  roles: { en: "Fleet Roles", zh: "船队分工" },
  fleetOrder: { en: "Fleet Order", zh: "号令" },
  redSails: { en: "Red Sails", zh: "赤帆" },
  talents: { en: "Fleet Talents", zh: "船队天赋" },
  honor: { en: "Fleet Honor", zh: "船队荣誉" },
  council: { en: "Fleet Council", zh: "船队会议" },
  commissions: { en: "Grand Commissions", zh: "大宗订单" },
  tidings: { en: "Fleet Tidings", zh: "船队见闻" },
  audience: { en: "Imperial Audience", zh: "进宫面圣" },
  ensigns: { en: "Fleet Ensigns", zh: "船旗" },
  gift: { en: "Gift", zh: "赠送" },
} as const satisfies Record<string, Bilingual>;

// Named items: exactly four characters, like every boon, curio and seal.
export type FleetFormationId = "together" | "spread" | "rendezvous";
export const FLEET_FORMATIONS: Record<FleetFormationId, Bilingual> = {
  together: { en: "Sail Together", zh: "结伴同行" },
  spread: { en: "Spread Out", zh: "分头出航" },
  rendezvous: { en: "Rendezvous", zh: "港口会合" },
};

export type FleetRoleId =
  "flagship" | "merchantman" | "warship" | "scout" | "quartermaster";
export const FLEET_ROLES: Record<
  FleetRoleId,
  Bilingual & { order: Bilingual }
> = {
  flagship: {
    en: "Flagship",
    zh: "领航旗舰",
    order: { en: "Signal Flags", zh: "旗语传令" },
  },
  merchantman: {
    en: "Merchantman",
    zh: "贸易商船",
    order: { en: "Open the Market", zh: "大开集市" },
  },
  warship: {
    en: "Warship",
    zh: "护航战船",
    order: { en: "Broadside", zh: "火炮齐发" },
  },
  scout: {
    en: "Scout",
    zh: "探路快船",
    order: { en: "Sound the Shoals", zh: "另寻航路" },
  },
  quartermaster: {
    en: "Quartermaster",
    zh: "补给粮船",
    order: { en: "Open the Stores", zh: "开仓放粮" },
  },
};

// The Red Sails stages, by the level each one starts at.
export const RED_SAILS_STAGES: readonly (Bilingual & { from: number })[] = [
  { from: 0, en: "Quiet Seas", zh: "海上太平" },
  { from: 3, en: "Sails Sighted", zh: "帆影出没" },
  { from: 6, en: "Blockade", zh: "封锁港口" },
  { from: 9, en: "Lord of the Red Sails", zh: "赤帆首领" },
];

export type FleetTalentBranchId = "commerce" | "seamanship" | "diplomacy";
export const FLEET_TALENT_BRANCHES: Record<
  FleetTalentBranchId,
  Bilingual & { talents: readonly Bilingual[] }
> = {
  commerce: {
    en: "Commerce",
    zh: "经商",
    talents: [
      { en: "Plentiful Goods", zh: "货源充足" },
      { en: "North and South", zh: "货通南北" },
      { en: "Half the Duty", zh: "税负减半" },
      { en: "Wealth Pours In", zh: "财源广进" },
    ],
  },
  seamanship: {
    en: "Seamanship",
    zh: "航海",
    talents: [
      { en: "With the Current", zh: "顺流而行" },
      { en: "A Thousand Sails", zh: "千帆竞发" },
      { en: "Ride the Wind", zh: "乘风破浪" },
      { en: "Fortune Turns", zh: "逢凶化吉" },
    ],
  },
  diplomacy: {
    en: "Diplomacy",
    zh: "外交",
    talents: [
      { en: "Many Friends", zh: "广结善缘" },
      { en: "Friends Everywhere", zh: "左右逢源" },
      { en: "A Lenient Hand", zh: "网开一面" },
      { en: "Held in Esteem", zh: "众望所归" },
    ],
  },
};

export const FLEET_ENSIGNS: readonly (Bilingual & { level: number })[] = [
  { level: 1, en: "Rising Gale", zh: "风急浪高" },
  { level: 2, en: "Pressing Decree", zh: "朝廷加码" },
  { level: 3, en: "Scarce Mercy", zh: "宽限难求" },
  { level: 4, en: "Empty Coffers", zh: "金库空虚" },
  { level: 5, en: "Red Sky", zh: "赤帆压境" },
  { level: 6, en: "Thin Purses", zh: "盘缠不足" },
  { level: 7, en: "Dimmed Honor", zh: "荣誉难得" },
  { level: 8, en: "Wrath of the Red Sails", zh: "赤帆震怒" },
];

export type FleetOutcome =
  "triumph" | "completed" | "impounded" | "lost_at_sea";
export const FLEET_ENDINGS: Record<FleetOutcome, Bilingual> = {
  triumph: { en: "Fleet Triumph", zh: "同舟凯旋" },
  completed: { en: "Voyage Complete", zh: "航程结束" },
  impounded: { en: "Impounded", zh: "船队扣押" },
  lost_at_sea: { en: "Lost at Sea", zh: "全船覆没" },
};

export const FLEET_MERITS: Record<string, Bilingual> = {
  one_boat: { en: "One Boat", zh: "同舟共济" },
  pillar_of_the_coffers: { en: "Pillar of the Coffers", zh: "慷慨解囊" },
  four_seas_trader: { en: "Four Seas Trader", zh: "四海通商" },
  red_sails_struck: { en: "Red Sails Struck", zh: "击退赤帆" },
  lifeline: { en: "Lifeline", zh: "雪中送炭" },
};
