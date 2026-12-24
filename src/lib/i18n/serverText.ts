// =====================================================================
// [BILINGUAL] Display time localization for text the server authors:
// REST error literals, room system notices, and the few socket error
// strings each panel renders. The server stays locale blind, so this
// runs on the client, at render time, and only ever rewrites text for
// the Chinese reader. English passes through untouched.
//
// The server strings are stable literals, so they are matched whole.
// Captured values (captain names, Gold, rounds) are slotted into the
// Chinese sentence, and embedded game names are looked up in the same
// content tables the rest of the Chinese UI uses, so a merit or seal is
// always named the same way here as on its own card.
// =====================================================================
import type { Locale } from "./index";
import {
  BOONS,
  BURDENS,
  CURIOS,
  EDICTS,
  MODULES,
  ORIGINS,
  PORT_NAMES_ZH,
} from "@/lib/game/constants";
import { MERITS } from "@/lib/game/merits";
import { RENOWN_TITLES } from "@/lib/game/legacy";
import { SEALS } from "@/lib/game/seals";

function zhMap<T extends { name: string; nameZh?: string }>(
  items: readonly T[],
) {
  return new Map(items.map((item) => [item.name, item.nameZh ?? item.name]));
}

const SEAL_ZH = zhMap(SEALS);
const ORIGIN_ZH = zhMap(ORIGINS);
const BOON_ZH = zhMap(BOONS);
const MODULE_ZH = zhMap(MODULES);
const CURIO_ZH = zhMap(CURIOS);
const EDICT_ZH = zhMap(EDICTS);
const BURDEN_ZH = zhMap(BURDENS);
const MERIT_ZH = new Map(MERITS.map((m) => [m.name, m.nameZh]));
const RENOWN_ZH = new Map(RENOWN_TITLES.map((t) => [t.title, t.titleZh]));

function look(map: Map<string, string>, key: string): string {
  return map.get(key) ?? key;
}

function gameName(name: string): string {
  return (
    SEAL_ZH.get(name) ??
    ORIGIN_ZH.get(name) ??
    BOON_ZH.get(name) ??
    MODULE_ZH.get(name) ??
    CURIO_ZH.get(name) ??
    EDICT_ZH.get(name) ??
    BURDEN_ZH.get(name) ??
    PORT_NAMES_ZH[name] ??
    name
  );
}

type Rule = { re: RegExp; zh: (m: RegExpMatchArray) => string };

// Order matters: exact literals first, then the templates that carry
// names and numbers. Every rule is anchored so a longer server string
// can never be half rewritten.
const RULES: Rule[] = [
  // ----- REST error literals -----
  { re: /^Invalid JSON body$/, zh: () => "请求格式有误。" },
  { re: /^Invalid input$/, zh: () => "输入内容有误。" },
  { re: /^Unauthorized$/, zh: () => "请先登录。" },
  { re: /^Not a member of that harbor$/, zh: () => "你不是这座港口的成员。" },
  { re: /^Harbor not found$/, zh: () => "未找到这座港口。" },
  { re: /^User not found$/, zh: () => "未找到这位船长。" },
  { re: /^Captain not found$/, zh: () => "未找到这位船长。" },
  { re: /^Sign in first\.$/, zh: () => "请先登录。" },
  {
    re: /^This door is for moderators and the admin\.$/,
    zh: () => "此门只供版主与管理员通行。",
  },
  {
    re: /^Only the admin can do that\.$/,
    zh: () => "只有管理员可以这样做。",
  },
  {
    re: /^Something went wrong on the server\. Please try again\.$/,
    zh: () => "服务器出了点问题，请再试一次。",
  },
  {
    re: /^No account found with that captain name\. Please check the spelling or register a new account\.$/,
    zh: () => "没有找到这个船长名。请检查拼写，或注册一个新账号。",
  },
  {
    re: /^The password you entered is incorrect\.$/,
    zh: () => "密码不正确。",
  },
  {
    re: /^This account has been banned from the harbor\. Reason: (.*)\.$/,
    zh: (m) =>
      `此账号已被港口封禁。原因：${m[1] === "none given" ? "未说明" : m[1]}。`,
  },
  {
    re: /^That captain name is already registered$/,
    zh: () => "这个船长名已被注册。",
  },
  {
    re: /^Captain names may only contain letters, numbers and underscores\.$/,
    zh: () => "船长名只能包含字母、数字与下划线。",
  },
  {
    re: /^Captain names need 3 to 20 characters\.$/,
    zh: () => "船长名须为 3 到 20 个字符。",
  },
  {
    re: /^Passwords need 6 to 72 characters\.$/,
    zh: () => "密码须为 6 到 72 个字符。",
  },
  {
    re: /^Display names need 1 to 24 characters\.$/,
    zh: () => "显示名称须为 1 到 24 个字符。",
  },
  {
    re: /^Too small: expected string to have >=(\d+) characters$/,
    zh: (m) => `至少需要 ${m[1]} 个字符。`,
  },
  {
    re: /^Too big: expected string to have <=(\d+) characters$/,
    zh: (m) => `至多 ${m[1]} 个字符。`,
  },
  {
    re: /^Invalid input: expected string, received undefined$/,
    zh: () => "输入内容有误。",
  },
  // Any other default validation message (a number out of range, a wrong
  // type, an unknown option). The game's own forms never send these, but a
  // crafted request can, and the answer should still read in Chinese.
  {
    re: /^(?:Too small|Too big|Invalid input|Invalid option): /,
    zh: () => "输入内容有误。",
  },
  { re: /^Harbor name must not be blank\.$/, zh: () => "港口名称不能为空。" },
  {
    re: /^Harbor names can be at most (\d+) characters\.$/,
    zh: (m) => `港口名称至多 ${m[1]} 个字符。`,
  },
  {
    re: /^(.+) unlocks at Renown Level (\d+)\.$/,
    zh: (m) => `${gameName(m[1])}需达到名望等级 ${m[2]} 才能解锁。`,
  },
  {
    re: /^A (\d+) character harbor code is required$/,
    zh: (m) => `请输入 ${m[1]} 位港口代码。`,
  },
  {
    re: /^No harbor exists with that code$/,
    zh: () => "没有这个港口代码对应的港口。",
  },
  {
    re: /^This voyage has already set sail\. Ask the host to open a new harbor\.$/,
    zh: () => "这段航程已经启航。请让房主另开一座港口。",
  },
  { re: /^roomId is required$/, zh: () => "缺少港口编号。" },
  {
    re: /^Both captains must be in the same harbor$/,
    zh: () => "两位船长必须在同一座港口。",
  },
  {
    re: /^That is a solo voyage\. Its captain sails alone, so it takes no crew\.$/,
    zh: () => "那是一段独自航行，船长独来独往，不带船员。",
  },
  {
    re: /^(.+) is not yet unlocked on this tier\. Complete the seal before it first\.$/,
    zh: (m) => `${gameName(m[1])}尚未在本档解锁。请先完成它前面那一枚玉印。`,
  },
  {
    re: /^Today's Daily Voyage is already under way\. Resume it from the Lobby\.$/,
    zh: () => "今日的每日航程已经开始，请到大厅继续。",
  },
  {
    re: /^Today's Daily Voyage has already been sailed\. A new one comes at the next UTC day\.$/,
    zh: () => "今日的每日航程已经驶完。新的一段会在世界标准时间零点到来。",
  },
  {
    re: /^Today's Daily Voyage is already under way\.$/,
    zh: () => "今日的每日航程已经开始。",
  },
  {
    re: /^Today's Daily Voyage could not set sail\. Try again\.$/,
    zh: () => "今日的每日航程未能启航，请再试一次。",
  },

  // ----- Socket: barters, aid, backing, ventures -----
  { re: /^Invalid barter offer$/, zh: () => "易物报价有误。" },
  {
    re: /^You can't direct an offer to yourself\.$/,
    zh: () => "不能把报价发给自己。",
  },
  {
    re: /^That captain isn't in this harbor\.$/,
    zh: () => "那位船长不在本港。",
  },
  {
    re: /^That offer is no longer available\.$/,
    zh: () => "这份报价已经失效。",
  },
  {
    re: /^You can't accept your own offer\.$/,
    zh: () => "不能接受自己的报价。",
  },
  {
    re: /^That offer is only open to a specific captain\.$/,
    zh: () => "这份报价只对某位船长开放。",
  },
  { re: /^Invalid aid request$/, zh: () => "求助请求有误。" },
  {
    re: /^That request is no longer open\.$/,
    zh: () => "这个请求已经关闭。",
  },
  {
    re: /^You can't fund your own request\.$/,
    zh: () => "不能资助自己的求助。",
  },
  {
    re: /^That loan is no longer outstanding\.$/,
    zh: () => "这笔借款已经结清。",
  },
  {
    re: /^You can't back a loan you're already part of\.$/,
    zh: () => "不能担保自己已经参与的借款。",
  },
  {
    re: /^That loan already has a backer\.$/,
    zh: () => "这笔借款已有担保人。",
  },
  { re: /^Invalid venture\.$/, zh: () => "同舟投资有误。" },
  {
    re: /^Target must be between (\d+) and (\d+) Gold\.$/,
    zh: (m) => `目标需在 ${m[1]} 到 ${m[2]} 金币之间。`,
  },
  {
    re: /^Convoy Ventures are not available on a solo voyage\.$/,
    zh: () => "独自航行无法发起同舟投资。",
  },
  {
    re: /^This harbor has already used its one Convoy Venture for this voyage\.$/,
    zh: () => "本港这段航程的唯一一次同舟投资机会已经用掉。",
  },
  {
    re: /^Too late in the voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward\.$/,
    zh: () => "此刻发起同舟投资已经太晚，剩下的回合不够领赏。",
  },
  {
    re: /^Deadline must be between round (\d+) and round (\d+)\.$/,
    zh: (m) => `期限需在第 ${m[1]} 到第 ${m[2]} 回合之间。`,
  },
  { re: /^Invalid contribution\.$/, zh: () => "出资数额有误。" },
  {
    re: /^That venture is no longer open\.$/,
    zh: () => "这项同舟投资已经关闭。",
  },
  {
    re: /^That venture's deadline has already passed\.$/,
    zh: () => "这项同舟投资的期限已过。",
  },
  {
    re: /^You've already backed this venture as much as any single captain can\. It needs another captain to fund the rest\.$/,
    zh: () =>
      "你在这项同舟投资中的出资已达单人上限，余下的需要另一位船长来补。",
  },
  {
    re: /^That venture is already fully funded\.$/,
    zh: () => "这项同舟投资已经筹足。",
  },

  // ----- Socket: room control -----
  {
    re: /^Only the host can mute a captain\.$/,
    zh: () => "只有房主可以禁言船长。",
  },
  {
    re: /^This voyage has already set sail\.$/,
    zh: () => "这段航程已经启航。",
  },
  {
    re: /^Only the host can start the voyage\.$/,
    zh: () => "只有房主可以启航。",
  },
  {
    re: /^Need at least (\d+) captains in the harbor to set sail\.$/,
    zh: (m) => `启航至少需要 ${m[1]} 位船长。`,
  },
  {
    re: /^A fleet can hold at most four captains\. The extra captains must leave the harbor before the fleet sets sail\.$/,
    zh: () => "船队最多只能有四位船长：多出的船长须先离开本港，船队才能启航。",
  },
  {
    re: /^A Daily Voyage is one attempt\. It can be resumed, but not restarted\.$/,
    zh: () => "每日航程只有一次机会，可以继续，不能重新开始。",
  },
  {
    re: /^Only the host can restart the voyage\.$/,
    zh: () => "只有房主可以重新开始航程。",
  },
  { re: /^Missing session$/, zh: () => "会话缺失。" },
  {
    re: /^Invalid or expired session$/,
    zh: () => "会话无效或已过期。",
  },
  { re: /^Authenticate first$/, zh: () => "请先登录。" },

  // ----- Room system notices -----
  {
    re: /^(.+)'s voyage has ended; they are no longer a member of this harbor$/,
    zh: (m) => `${m[1]} 的航程已经结束，不再属于这座港口。`,
  },
  {
    re: /^(.+) reached Renown Level (\d+): (.+)!$/,
    zh: (m) => `${m[1]} 达到名望 ${m[2]} 级：${look(RENOWN_ZH, m[3])}！`,
  },
  {
    re: /^(.+) earned the Captain's Merit: (.+)!$/,
    zh: (m) => `${m[1]} 获得船长功绩「${look(MERIT_ZH, m[2])}」！`,
  },
  {
    re: /^(.+) set sail for another port$/,
    zh: (m) => `${m[1]} 扬帆驶向他港。`,
  },
  {
    re: /^(.+) entered the harbor$/,
    zh: (m) => `${m[1]} 驶入港口。`,
  },
  {
    re: /^(.+) left the harbor$/,
    zh: (m) => `${m[1]} 离开了港口。`,
  },
  {
    re: /^(.+) has gone ashore$/,
    zh: (m) => `${m[1]} 已上岸离港。`,
  },
  {
    re: /^🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins every captain's Port Purchase board, for the rest of this voyage\.$/,
    zh: () =>
      "🌊 潮讯：港口注意到来往繁忙的船队！本段航程余下的日子里，每位船长的港口采购板都会多出一批货物。",
  },
  {
    re: /^📣 Word on the Docks: (.+) was first to complete (\d+) trade orders this voyage, and pockets (\d+) Gold for it!$/,
    zh: (m) =>
      `📣 码头传闻：${m[1]} 本段航程抢先完成 ${m[2]} 笔交易订单，获得 ${m[3]} 金币！`,
  },
  {
    re: /^⚓ (.+) posted a Convoy Venture: (\d+) Gold needed by Round (\d+)\.$/,
    zh: (m) =>
      `⚓ ${m[1]} 发起了一项同舟投资：需在第 ${m[3]} 回合前筹得 ${m[2]} 金币。`,
  },
  {
    re: /^⚓ A Convoy Venture filled! Every contributor is paid ([\d.]+) times their share\. This harbor's one Convoy Venture chance for this voyage has now been used\.$/,
    zh: (m) =>
      `⚓ 同舟投资已筹足！每位出资者都按出资份额获得 ${m[1]} 倍回报。本港这段航程的唯一一次同舟投资机会已经用掉。`,
  },
  {
    re: /^⚓ A Convoy Venture missed its deadline\. Every contributor gets back a partial refund\.$/,
    zh: () => "⚓ 同舟投资未能在期限内筹足。每位出资者都会收回部分本金。",
  },
  {
    re: /^⚓ A Convoy Venture was canceled: another venture in the harbor already claimed this voyage's one chance\. Every contributor gets back their full stake\.$/,
    zh: () =>
      "⚓ 同舟投资已取消：本港另一项同舟投资已经占用了这段航程的唯一机会。每位出资者都会收回全部本金。",
  },

  // ----- Admin notices that reach players -----
  {
    re: /^(.+) was banned from the harbor\. Reason: (.*)$/,
    zh: (m) => `${m[1]} 已被港口封禁。原因：${m[2]}。`,
  },
  {
    re: /^(.+)'s account was removed by the admin\.$/,
    zh: (m) => `${m[1]} 的账号已被管理员移除。`,
  },
  {
    re: /^The admin console is switched off on this server: no ADMIN_KEY is configured\.$/,
    zh: () => "本服务器的管理员控制台未开启：没有配置管理员密钥。",
  },
  { re: /^Enter the admin key\.$/, zh: () => "请输入管理员密钥。" },
  {
    re: /^Too many wrong keys\. Try again in about (\d+) minutes?\.$/,
    zh: (m) => `密钥错误次数过多，请约 ${m[1]} 分钟后再试。`,
  },
  {
    re: /^That is not the admin key\.$/,
    zh: () => "管理员密钥不正确。",
  },
  {
    re: /^The admin seat is already taken\. There is only ever one admin, and the key cannot move it or claim it again\.$/,
    zh: () => "管理员席位已被占据。管理员只有一位，密钥无法转移或再次认领。",
  },
  {
    re: /^Give a reason for the ban, up to (\d+) characters\. The captain will see it when they try to sign in\.$/,
    zh: (m) => `请填写封禁原因，最多 ${m[1]} 个字符。船长登录时会看到它。`,
  },
  {
    re: /^Pick an action and between 1 and (\d+) captains\.$/,
    zh: (m) => `请选择一项操作，并勾选 1 到 ${m[1]} 位船长。`,
  },
  {
    re: /^Give one reason for the bans, up to (\d+) characters\. Every banned captain will see it\.$/,
    zh: (m) =>
      `请为封禁填写一条原因，最多 ${m[1]} 个字符。每位被封禁的船长都会看到。`,
  },
  {
    re: /^Role must be moderator or captain\.$/,
    zh: () => "身份只能是版主或船长。",
  },
  {
    re: /^Only moderators and the admin can do that\.$/,
    zh: () => "只有版主与管理员可以这样做。",
  },
  {
    re: /^You cannot take moderation action on your own account\.$/,
    zh: () => "不能对自己的账号执行管理操作。",
  },
  {
    re: /^The admin account cannot be moderated\.$/,
    zh: () => "管理员账号不受管理操作约束。",
  },
  {
    re: /^Moderators cannot moderate each other\. Ask the admin\.$/,
    zh: () => "版主之间不能互相管理，请联系管理员。",
  },
  {
    re: /^That captain is already a moderator\.$/,
    zh: () => "这位船长已经是版主。",
  },
  {
    re: /^That captain is not a moderator\.$/,
    zh: () => "这位船长不是版主。",
  },
  { re: /^Already banned\.$/, zh: () => "该账号已处于封禁状态。" },
  { re: /^Not banned\.$/, zh: () => "该账号未被封禁。" },
  {
    re: /^No captain with that id exists\.$/,
    zh: () => "没有这位船长。",
  },
  {
    re: /^That captain is already banned\.$/,
    zh: () => "这位船长已被封禁。",
  },
  {
    re: /^That captain is banned\. Lift the ban before making them a moderator\.$/,
    zh: () => "这位船长已被封禁。请先解除封禁，再任命为版主。",
  },
  {
    re: /^That captain is not banned\.$/,
    zh: () => "这位船长未被封禁。",
  },

  {
    re: /^Your session was ended by the harbor staff\.$/,
    zh: () => "你的会话已被港务人员结束。",
  },
  // The clear writes "entry" for one and "entries" for more. A plural made
  // with "s?" would match "entrie" and miss the singular, which is how a
  // one entry clear used to stay English in Chinese mode.
  {
    re: /^removed (\d+) (?:entry|entries)$/,
    zh: (m) => `移除了 ${m[1]} 条记录`,
  },

  // ----- The captain roster: export and import -----
  {
    re: /^That file is not a valid captain roster, so nothing was imported\.$/,
    zh: () => "该文件不是有效的船长名册，因此没有导入任何内容。",
  },
  {
    re: /^The import request was not in the expected form\.$/,
    zh: () => "导入请求的格式不正确。",
  },
  {
    re: /^The roster changed while the import was running, so nothing was written\. Please try again\.$/,
    zh: () => "导入进行期间名册发生了变化，因此没有写入任何内容。请再试一次。",
  },
  // The log reasons an export and an import leave behind.
  { re: /^(\d+) captains?$/, zh: (m) => `${m[1]} 位船长` },
  {
    re: /^(\d+) created, (\d+) updated, (\d+) unchanged, (\d+) skipped$/,
    zh: (m) =>
      `新建 ${m[1]} 位，更新 ${m[2]} 位，未变 ${m[3]} 位，跳过 ${m[4]} 位`,
  },

  // ----- Names the server embeds in otherwise localized payloads -----
  { re: /^Imperial Edict$/, zh: () => "朝廷敕令" },
  { re: /^none given$/, zh: () => "未说明" },
  {
    re: /^Daily Voyage (\d{4}-\d{2}-\d{2})$/,
    zh: (m) => `每日航程 ${m[1]}`,
  },
  { re: /^Daily Voyage$/, zh: () => "每日航程" },
  { re: /^Quick Start Harbor$/, zh: () => "快速匹配港口" },
];

export function localizeServerText(text: string, locale: Locale): string {
  if (locale !== "zh" || !text) return text;
  for (const rule of RULES) {
    const m = text.match(rule.re);
    if (m) return rule.zh(m);
  }
  // A server literal this table has not met yet. Returning it unchanged
  // keeps the message readable instead of hiding it behind a generic line.
  return text;
}
