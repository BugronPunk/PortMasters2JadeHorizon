import type { Locale } from "./index";
import { ORIGINS } from "@/lib/game/constants";
import { MERITS } from "@/lib/game/merits";
import { RENOWN_TITLES } from "@/lib/game/legacy";
import { QUICK_START_ROOM_NAME } from "@/lib/game/quickStart";
import { SEALS } from "@/lib/game/seals";

const ORIGIN_ZH = new Map(ORIGINS.map((o) => [o.name, o.nameZh]));
const SEAL_ZH = new Map(SEALS.map((s) => [s.name, s.nameZh]));
const MERIT_ZH = new Map(MERITS.map((m) => [m.name, m.nameZh]));
const RENOWN_ZH = new Map(RENOWN_TITLES.map((t) => [t.title, t.titleZh]));

// A custom room name may also happen to match a server error.
export function localizeRoomName(name: string, locale: Locale): string {
  if (locale === "en") return name;
  if (name === QUICK_START_ROOM_NAME) return "快速匹配港口";
  if (name === "Daily Voyage") return "每日航程";
  const daily = name.match(/^Daily Voyage (\d{4}-\d{2}-\d{2})$/);
  return daily ? `每日航程 ${daily[1]}` : name;
}

const LITERALS: Record<string, string> = {
  "Invalid JSON body": "请求格式有误。",
  "Invalid input": "输入内容有误。",
  Unauthorized: "请先登录。",
  "Not a member of that harbor": "你不是这座港口的成员。",
  "Harbor not found": "未找到这座港口。",
  "User not found": "未找到这位船长。",
  "Captain not found": "未找到这位船长。",
  "Sign in first.": "请先登录。",
  "This door is for moderators and the admin.": "此门只供版主与管理员通行。",
  "Only the admin can do that.": "只有管理员可以这样做。",
  "Something went wrong on the server. Please try again.":
    "服务器出了点问题，请再试一次。",
  "No account found with that captain name. Please check the spelling or register a new account.":
    "没有找到这个船长名。请检查拼写，或注册一个新账号。",
  "The password you entered is incorrect.": "密码不正确。",
  "That captain name is already registered": "这个船长名已被注册。",
  "Captain names may only contain letters, numbers and underscores.":
    "船长名只能包含字母、数字与下划线。",
  "Captain names need 3 to 20 characters.": "船长名须为 3 到 20 个字符。",
  "Passwords need 6 to 72 characters.": "密码须为 6 到 72 个字符。",
  "Display names need 1 to 24 characters.": "显示名称须为 1 到 24 个字符。",
  "Harbor name must not be blank.": "港口名称不能为空。",
  "No harbor exists with that code": "没有这个港口代码对应的港口。",
  "This voyage has already set sail. Ask the host to open a new harbor.":
    "这段航程已经启航。请让房主另开一座港口。",
  "roomId is required": "缺少港口编号。",
  "Both captains must be in the same harbor": "两位船长必须在同一座港口。",
  "That is a solo voyage. Its captain sails alone, so it takes no crew.":
    "那是一段独自航行，船长独来独往，不带船员。",
  "Today's Daily Voyage is already under way. Resume it from the Lobby.":
    "今日的每日航程已经开始，请到大厅继续。",
  "Today's Daily Voyage has already been sailed. A new one comes at the next UTC day.":
    "今日的每日航程已经驶完。新的一段会在世界标准时间零点到来。",
  "Today's Daily Voyage is already under way.": "今日的每日航程已经开始。",
  "Today's Daily Voyage could not set sail. Try again.":
    "今日的每日航程未能启航，请再试一次。",
  "Invalid barter offer": "易物报价有误。",
  "The barter window has closed.": "易物阶段已结束。",
  "The aid window has closed.": "求助阶段已结束。",
  "You can't direct an offer to yourself.": "不能把报价发给自己。",
  "That captain isn't in this harbor.": "那位船长不在本港。",
  "That offer is no longer available.": "这份报价已经失效。",
  "You can't accept your own offer.": "不能接受自己的报价。",
  "That offer is only open to a specific captain.":
    "这份报价只对某位船长开放。",
  "Invalid aid request": "求助请求有误。",
  "That request is no longer open.": "这个请求已经关闭。",
  "You can't fund your own request.": "不能资助自己的求助。",
  "That loan is no longer outstanding.": "这笔借款已经结清。",
  "You can't back a loan you're already part of.":
    "不能担保自己已经参与的借款。",
  "That loan already has a backer.": "这笔借款已有担保人。",
  "Invalid venture.": "同舟投资有误。",
  "Convoy Ventures are not available on a solo voyage.":
    "独自航行无法发起同舟投资。",
  "This harbor has already used its one Convoy Venture for this voyage.":
    "本港这段航程的唯一一次同舟投资机会已经用掉。",
  "Too late in the voyage to post a new Convoy Venture: there's no round left that would leave time to spend the reward.":
    "此刻发起同舟投资已经太晚，剩下的回合不够领赏。",
  "Check the available Gold and wait for the next save before trying again.":
    "请确认可用金币，等待下次存档后再试。",
  "Check the available Gold and cargo, then try again after saving.":
    "请确认可用金币与货物，存档后再试。",
  "Invalid contribution.": "出资数额有误。",
  "That venture is no longer open.": "这项同舟投资已经关闭。",
  "That venture's deadline has already passed.": "这项同舟投资的期限已过。",
  "You've already backed this venture as much as any single captain can. It needs another captain to fund the rest.":
    "你在这项同舟投资中的出资已达单人上限，余下的需要另一位船长来补。",
  "That venture is already fully funded.": "这项同舟投资已经筹足。",
  "Only the host can mute a captain.": "只有房主可以禁言船长。",
  "This voyage has already set sail.": "这段航程已经启航。",
  "Only the host can start the voyage.": "只有房主可以启航。",
  "A fleet can hold at most four captains. The extra captains must leave the harbor before the fleet sets sail.":
    "船队最多只能有四位船长：多出的船长须先离开本港，船队才能启航。",
  "A Daily Voyage is one attempt. It can be resumed, but not restarted.":
    "每日航程只有一次机会，可以继续，不能重新开始。",
  "Only the host can restart the voyage.": "只有房主可以重新开始航程。",
  "Missing session": "会话缺失。",
  "Invalid or expired session": "会话无效或已过期。",
  "Authenticate first": "请先登录。",
  "🌊 Tidewatch Alert: the harbor takes notice of a bustling crew! One more cargo lot joins every captain's Port Purchase board, for the rest of this voyage.":
    "🌊 潮讯：港口注意到来往繁忙的船队！本段航程余下的日子里，每位船长的港口采购板都会多出一批货物。",
  "⚓ A Convoy Venture missed its deadline. Every contributor gets back a partial refund.":
    "⚓ 同舟投资未能在期限内筹足。每位出资者都会收回部分本金。",
  "⚓ A Convoy Venture was canceled: another venture in the harbor already claimed this voyage's one chance. Every contributor gets back their full stake.":
    "⚓ 同舟投资已取消：本港另一项同舟投资已经占用了这段航程的唯一机会。每位出资者都会收回全部本金。",
  "The admin console is switched off on this server: no ADMIN_KEY is configured.":
    "本服务器的管理员控制台未开启：没有配置管理员密钥。",
  "Enter the admin key.": "请输入管理员密钥。",
  "That is not the admin key.": "管理员密钥不正确。",
  "The admin seat is already taken. There is only ever one admin, and the key cannot move it or claim it again.":
    "管理员席位已被占据。管理员只有一位，密钥无法转移或再次认领。",
  "Role must be moderator or captain.": "身份只能是版主或船长。",
  "Only moderators and the admin can do that.": "只有版主与管理员可以这样做。",
  "You cannot take moderation action on your own account.":
    "不能对自己的账号执行管理操作。",
  "The admin account cannot be moderated.": "管理员账号不受管理操作约束。",
  "Moderators cannot moderate each other. Ask the admin.":
    "版主之间不能互相管理，请联系管理员。",
  "That captain is already a moderator.": "这位船长已经是版主。",
  "That captain is not a moderator.": "这位船长不是版主。",
  "Already banned.": "该账号已处于封禁状态。",
  "Not banned.": "该账号未被封禁。",
  "No captain with that id exists.": "没有这位船长。",
  "That captain is already banned.": "这位船长已被封禁。",
  "That captain is banned. Lift the ban before making them a moderator.":
    "这位船长已被封禁。请先解除封禁，再任命为版主。",
  "That captain is not banned.": "这位船长未被封禁。",
  "Your session was ended by the harbor staff.": "你的会话已被港务人员结束。",
  "That file is not a valid captain roster, so nothing was imported.":
    "该文件不是有效的船长名册，因此没有导入任何内容。",
  "The import request was not in the expected form.": "导入请求的格式不正确。",
  "The roster changed while the import was running, so nothing was written. Please try again.":
    "导入进行期间名册发生了变化，因此没有写入任何内容。请再试一次。",
  "Enter the code to join this private harbor.":
    "请输入港口代码，加入这座私密港口。",
  "Captain unavailable": "这位船长暂时无法加入。",
  "Harbor unavailable for Quick Start": "这座港口暂时不能用于快速匹配。",
  "Daily Voyage not found": "未找到这段每日航程。",
  "This voyage was restarted. Reload to rejoin it.":
    "航程已重新开始。请刷新页面后重新加入。",
  "A newer save is available. Reload to rejoin.":
    "已有更新的存档。请刷新页面后重新加入。",
  "Fleet transfers changed. Reload to rejoin.":
    "船队转账记录已更新。请刷新页面后重新加入。",
  "Unable to settle that offer.": "无法结算这份易物报价。",
};

type Rule = { re: RegExp; zh: (m: RegExpMatchArray) => string };

const RULES: Rule[] = [
  {
    re: /^This account has been banned from the harbor\. Reason: ([\s\S]*)\.$/,
    zh: (m) =>
      `此账号已被港口封禁。原因：${m[1] === "none given" ? "未说明" : m[1]}。`,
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
    re: /^(?:Too small|Too big|Invalid input|Invalid option): /,
    zh: () => "输入内容有误。",
  },
  {
    re: /^Harbor names can be at most (\d+) characters\.$/,
    zh: (m) => `港口名称至多 ${m[1]} 个字符。`,
  },
  {
    re: /^(.+) unlocks at Renown Level (\d+)\.$/,
    zh: (m) =>
      `${ORIGIN_ZH.get(m[1]) ?? "该出身"}需达到名望等级 ${m[2]} 才能解锁。`,
  },
  {
    re: /^A (\d+) character harbor code is required$/,
    zh: (m) => `请输入 ${m[1]} 位港口代码。`,
  },
  {
    re: /^(.+) is not yet unlocked on this tier\. Complete the seal before it first\.$/,
    zh: (m) =>
      `${SEAL_ZH.get(m[1]) ?? "该玉印"}尚未在本档解锁。请先完成它前面那一枚玉印。`,
  },
  {
    re: /^Target must be between (\d+) and (\d+) Gold\.$/,
    zh: (m) => `目标需在 ${m[1]} 到 ${m[2]} 金币之间。`,
  },
  {
    re: /^Deadline must be between round (\d+) and round (\d+)\.$/,
    zh: (m) => `期限需在第 ${m[1]} 到第 ${m[2]} 回合之间。`,
  },
  {
    re: /^Need at least (\d+) captains? in the harbor to set sail\.$/,
    zh: (m) => `启航至少需要 ${m[1]} 位船长。`,
  },
  {
    re: /^(.+)'s voyage has ended; they are no longer a member of this harbor$/,
    zh: (m) => `${m[1]} 的航程已经结束，不再属于这座港口。`,
  },
  {
    re: /^(.+) reached Renown Level (\d+): (.+)!$/,
    zh: (m) =>
      `${m[1]} 达到名望 ${m[2]} 级：${RENOWN_ZH.get(m[3]) ?? "新头衔"}！`,
  },
  {
    re: /^(.+) earned the Captain's Merit: (.+)!$/,
    zh: (m) => `${m[1]} 获得船长功绩「${MERIT_ZH.get(m[2]) ?? "新功绩"}」！`,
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
    re: /^📣 Word on the Docks: (.+) was first to complete (\d+) trade orders? this voyage, and pockets (\d+) Gold for it!$/,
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
    re: /^(.+) was banned from the harbor\. Reason: ([\s\S]*)$/,
    zh: (m) => `${m[1]} 已被港口封禁。原因：${m[2]}。`,
  },
  {
    re: /^(.+)'s account was removed by the admin\.$/,
    zh: (m) => `${m[1]} 的账号已被管理员移除。`,
  },
  {
    re: /^Too many wrong keys\. Try again in about (\d+) minutes?\.$/,
    zh: (m) => `密钥错误次数过多，请约 ${m[1]} 分钟后再试。`,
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
    re: /^removed (\d+) (?:entry|entries)$/,
    zh: (m) => `移除了 ${m[1]} 条记录`,
  },
  { re: /^(\d+) captains?$/, zh: (m) => `${m[1]} 位船长` },
  {
    re: /^(\d+) created, (\d+) updated, (\d+) unchanged, (\d+) skipped$/,
    zh: (m) =>
      `新建 ${m[1]} 位，更新 ${m[2]} 位，未变 ${m[3]} 位，跳过 ${m[4]} 位`,
  },
];

export function localizeServerText(
  text: string,
  locale: Locale,
  fallback = locale === "zh"
    ? "无法显示这条服务器消息。"
    : "This server message is unavailable.",
): string {
  if (typeof text !== "string" || !text.trim()) return fallback;
  if (Object.hasOwn(LITERALS, text))
    return locale === "zh" ? LITERALS[text] : text;
  for (const rule of RULES) {
    const match = text.match(rule.re);
    if (match) return locale === "zh" ? rule.zh(match) : text;
  }
  return locale === "en" && !/\p{Script=Han}/u.test(text) ? text : fallback;
}
