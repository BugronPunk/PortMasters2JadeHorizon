// =====================================================================
// [BILINGUAL] UI string dictionary for English / Chinese bilingual UI.
// Every player-facing label, tooltip, and message that is not a game
// data item (those live as nameZh/descZh on the data tables themselves)
// is looked up here by a snake_case key. Falls back to English, then
// to the key itself, so a missing entry never crashes the UI.
// =====================================================================
import type { Locale } from "./index";

const S: Record<string, Record<Locale, string>> = {
  // ----- App identity -----
  app_name: { en: "PortMasters 2", zh: "海上丝路 2" },
  app_edition: { en: "Jade Horizon", zh: "翡翠天际" },
  app_tagline: { en: "Lords of the Silk Road", zh: "丝路霸业" },
  document_title: {
    en: "PortMasters 2: Lords of the Silk Road (Jade Horizon)",
    zh: "海上丝路 2：丝路霸业（翡翠天际）",
  },

  // ----- Phase names -----
  phase_purchase: { en: "Port Purchase", zh: "港口采购" },
  phase_worker: { en: "Artisan Management", zh: "匠人管理" },
  phase_trade: { en: "Trade Transaction", zh: "交易阶段" },
  phase_shipyard: { en: "Shipyard", zh: "船坞" },

  // ----- Common UI -----
  ready: { en: "Ready", zh: "准备就绪" },
  waiting: { en: "Waiting...", zh: "等待中..." },
  cancel: { en: "Cancel", zh: "取消" },
  close: { en: "Close", zh: "关闭" },
  back: { en: "Back", zh: "返回" },
  next: { en: "Next", zh: "下一步" },
  start_voyage: { en: "Start the Voyage", zh: "启航" },
  set_sail: { en: "Set Sail", zh: "扬帆出海" },
  buy: { en: "Buy", zh: "购买" },
  hire: { en: "Hire", zh: "雇佣" },
  equip: { en: "Equip", zh: "装备" },
  swap: { en: "Swap", zh: "替换" },
  accept: { en: "Accept", zh: "接受" },
  decline: { en: "Decline", zh: "婉拒" },
  send: { en: "Send", zh: "发送" },
  chat: { en: "Chat", zh: "聊天" },
  new_player_tutorial: { en: "New Player Tutorial", zh: "新手教程" },
  continue: { en: "Continue", zh: "继续" },
  skip: { en: "Skip", zh: "跳过" },
  ok: { en: "OK", zh: "好" },
  or: { en: "or", zh: "或" },
  no: { en: "No", zh: "否" },
  you: { en: "You", zh: "你" },

  // ----- Game terms -----
  gold: { en: "Gold", zh: "金币" },
  reputation: { en: "Reputation", zh: "声望" },
  renown: { en: "Renown", zh: "名望" },
  round: { en: "Round", zh: "回合" },
  leg: { en: "Leg", zh: "航段" },
  voyage: { en: "Voyage", zh: "航程" },
  harbor: { en: "Harbor", zh: "港" },
  captain: { en: "Captain", zh: "船长" },
  captains: { en: "Captains", zh: "船长" },
  artisans: { en: "Artisans", zh: "匠人" },
  boon: { en: "Boon", zh: "福缘" },
  module: { en: "Module", zh: "船只模块" },
  curio: { en: "Jade Curio", zh: "玉制珍玩" },
  seal: { en: "Jade Seal", zh: "玉印" },
  burden: { en: "Burden", zh: "负担" },
  origin: { en: "Captain Origin", zh: "船长出身" },
  trade_line: { en: "Trade Lines", zh: "商路" },
  assessment: { en: "Imperial Assessment", zh: "朝廷考核" },
  tribute: { en: "Tribute", zh: "贡金" },
  levy: { en: "Levy", zh: "征课" },
  feat: { en: "Feat", zh: "功业" },
  tiding: { en: "Tiding", zh: "见闻" },
  almanac: { en: "The Almanac", zh: "航海宝鉴" },
  daily_voyage: { en: "Daily Voyage", zh: "每日航程" },
  sea_chart: { en: "The Sea Chart", zh: "海图" },
  escort: { en: "Escort", zh: "护航" },
  freight: { en: "Freight", zh: "运费" },
  maintenance: { en: "Maintenance", zh: "维护费" },
  wages: { en: "Wages", zh: "工钱" },
  vat: { en: "VAT", zh: "增值税" },

  // ----- Lobby -----
  lobby_title: { en: "Lobby", zh: "大厅" },
  join: { en: "Join", zh: "加入" },
  leave: { en: "Leave the harbor", zh: "离开港口" },
  online: { en: "Online", zh: "在线" },
  in_harbor: { en: "In a harbor", zh: "港内" },
  in_lobby: { en: "In the lobby", zh: "大厅中" },
  sail_alone: { en: "Sail Alone", zh: "独自启航" },
  classic_name: { en: "Classic Voyage", zh: "经典航程" },
  classic_desc: {
    en: "The harbor race as it has always sailed. Highest Reputation takes the Sea Master crown.",
    zh: "传统的港口竞赛。声望最高者获封海上霸主。",
  },
  horizon_name: { en: "Horizon Voyage", zh: "远洋航程" },
  horizon_desc: {
    en: "Imperial Assessments and Jade Curios over the same harbor race. Finish cleanly to stay in the running.",
    zh: "在港口竞赛中加入朝廷考核和玉制珍玩。顺利完成方可继续角逐。",
  },
  difficulty: { en: "Difficulty", zh: "难度" },
  mode: { en: "Mode", zh: "模式" },
  classic: { en: "Classic", zh: "经典" },
  horizon: { en: "Horizon", zh: "远洋" },
  connecting: { en: "Connecting", zh: "连接中" },
  sign_out: { en: "Sign out", zh: "登出" },
  daily_check_in: { en: "Daily Check In", zh: "每日签到" },
  captains_legacy: { en: "Captain's Legacy", zh: "船长传奇" },
  harbor_office: { en: "Harbor Office", zh: "港务衙门" },
  open_harbors: { en: "Open Harbors", zh: "开放中的港口" },
  refresh_harbors: { en: "Refresh harbors", zh: "刷新港口" },
  no_captains_about: { en: "No captains about", zh: "目前没有船长在线" },
  connecting_harbor: { en: "Connecting to the harbor", zh: "正在连接港口" },
  enter_harbor: { en: "Enter this harbor", zh: "进入此港" },
  already_sailed: {
    en: "This voyage has already set sail",
    zh: "此航程已经启航",
  },
  locked: { en: "Locked", zh: "已锁定" },
  resume_voyage: { en: "Resume today's voyage", zh: "继续今日航程" },
  review_ending: { en: "Review the ending", zh: "查看结局" },
  harbor_code_hint: {
    en: "Harbor codes are 6 characters.",
    zh: "港口代码为6个字符。",
  },
  captains_online: { en: "Captains Online", zh: "在线船长" },
  chart_harbor: { en: "Chart a Harbor", zh: "开设港口" },
  join_harbor: { en: "Join a Harbor", zh: "加入港口" },
  harbor_code: { en: "Harbor code", zh: "港口代码" },
  join_it: { en: "Join", zh: "加入" },

  // ----- Auth screen -----
  auth_register_title: { en: "Chart a new name", zh: "注册新船长" },
  auth_login_title: { en: "Welcome back, Captain", zh: "欢迎回来，船长" },
  auth_register_hint: {
    en: "Register a captain, then join a harbor or open one of your own.",
    zh: "注册一位船长，然后加入港口或自己开设一个。",
  },
  auth_login_hint: {
    en: "Sign in to return to your harbor and your waiting crew.",
    zh: "登录以返回你的港口和等待中的船队。",
  },
  captain_name: { en: "Captain Name", zh: "船长名" },
  display_name: { en: "Display Name", zh: "显示名称" },
  password: { en: "Password", zh: "密码" },
  enter_password: { en: "Enter your password", zh: "输入密码" },
  choose_password: { en: "Choose a password", zh: "设置密码" },
  shown_to_sailors: { en: "shown to other sailors", zh: "其他船长看到的名字" },
  at_least_6: { en: "at least 6 characters", zh: "至少6个字符" },
  sign_in: { en: "Sign In", zh: "登录" },
  register: { en: "Register", zh: "注册" },

  // ----- Welcome screen -----
  new_captain_tip: { en: "New Captain Tip", zh: "新手提示" },
  starting_resources: { en: "Starting Resources", zh: "初始资源" },
  production_delay: { en: "Production Delay", zh: "生产延迟" },
  round_end_costs: { en: "Round End Costs", zh: "回合结算费用" },
  taxes_explained: { en: "Taxes Explained", zh: "税制说明" },
  pirates_info: { en: "Pirates", zh: "海盗" },
  assessments_info: { en: "Imperial Assessments", zh: "朝廷考核" },
  phases_per_round: { en: "4 Phases per Round", zh: "每回合4个阶段" },
  need_captains: { en: "Need at least 2 captains", zh: "至少需要2位船长" },
  waiting_for_host: {
    en: "Waiting for the host to start the voyage",
    zh: "等待房主启航",
  },
  rounds_await: { en: "rounds await", zh: "回合等待你" },
  become_sea_master: { en: "Become the Sea Master!", zh: "成为海上霸主！" },
  clear_assessments: {
    en: "Clear the Emperor's Assessments and finish the voyage.",
    zh: "通过朝廷考核，完成航程。",
  },
  clear_assessments_harbor: {
    en: "Clear the Emperor's Assessments.",
    zh: "通过朝廷考核。",
  },
  production_delay_line1: {
    en: "Assign task now → item arrives at Phase 3",
    zh: "现在分配任务 → 第3阶段产出",
  },
  production_delay_line2: {
    en: "Artisans don't produce instantly!",
    zh: "匠人不会立即完工！",
  },
  wages_at_phase3: {
    en: "Wages settled at Phase 3, not on hire",
    zh: "工钱在第3阶段结算，不是雇佣时",
  },
  vat_explained: {
    en: "VAT: 5% of finished good profit margin",
    zh: "增值税：成品利润的5%",
  },
  income_tax_explained: {
    en: "Income Tax: 10% of round net profit",
    zh: "所得税：回合净利润的10%",
  },
  hire_escort_or_loan: {
    en: "Hire an escort, or ask the harbor for a loan",
    zh: "雇佣护航，或向港内船长借款",
  },
  solo_pirate_tip: {
    en: "Hire an escort to blunt a raid. A lone captain has no harbor to borrow from.",
    zh: "雇佣护航以抵御袭扰。独行船长无法向他人借款。",
  },
  assessment_line1: {
    en: "Due on the last round of each leg, after wages and maintenance",
    zh: "每段航段末回合结算后考核",
  },
  assessment_line2: {
    en: "Tribute, Levy, or Feat. Clear the final one for +25 Reputation",
    zh: "贡金、征课或功业。通过最后一次可获得 25 声望",
  },
  new_captain_tip_body: {
    en: "Rely on raw material orders early. Hire artisans only when you can sustain at least 2 rounds of wages. Always keep funds > Maintenance + All Wages.",
    zh: "前期依靠原材料订单。只在能承担至少2回合工钱时才雇佣匠人。始终保证金币 > 维护费 + 全部工钱。",
  },

  // ----- Status panel -----
  ship_level: { en: "Ship Level", zh: "船只等级" },
  module_slots: { en: "Module Slots", zh: "船只模块槽位" },
  inventory: { en: "Inventory", zh: "库存" },
  raw_materials: { en: "Raw Materials", zh: "原材料" },
  finished_goods: { en: "Finished Goods", zh: "成品" },
  round_revenue: { en: "Round Revenue", zh: "本回合收入" },
  ship_tab: { en: "Ship", zh: "船只" },
  cargo_tab: { en: "Cargo", zh: "货舱" },
  log_tab: { en: "Log", zh: "日志" },
  equipped_modules: { en: "Equipped Modules", zh: "已装备船只模块" },
  jade_curios_held: { en: "Jade Curios", zh: "持有玉制珍玩" },
  no_modules: { en: "No modules equipped", zh: "尚未装备船只模块" },
  no_curios: { en: "No curios yet", zh: "尚无玉制珍玩" },
  per_unit: { en: "per unit", zh: "每件" },
  reward: { en: "Reward", zh: "报酬" },
  product: { en: "Product", zh: "成品" },
  raw_material: { en: "Raw Material", zh: "原材料" },

  // ----- Endgame -----
  final_score: { en: "Final Score", zh: "最终成绩" },
  voyage_complete: { en: "Voyage Complete", zh: "航程结束" },
  bankrupt_title: { en: "Bankrupt", zh: "破产" },
  impounded: { en: "Ship Impounded", zh: "船只被扣" },
  defaulted: { en: "Loan Defaulted", zh: "借款违约" },
  final_gold: { en: "Final Gold", zh: "最终金币" },
  final_reputation: { en: "Final Reputation", zh: "最终声望" },
  rating: { en: "Rating", zh: "评级" },

  // ----- Settlement -----
  hire_escort: { en: "Hire Escort", zh: "雇佣护航" },
  escorts_forbidden: { en: "Escorts Forbidden", zh: "禁止护航" },
  admiralty_forbids: {
    en: "The Admiralty Envoy forbids hiring an escort this round. You sail on your own luck.",
    zh: "水师钦差禁止本回合雇佣护航。全凭天命。",
  },

  // ----- Boon draft -----
  pick_boon: { en: "Pick a Boon", zh: "选择福缘" },

  // ----- Shipyard -----
  upgrade_ship: { en: "Upgrade Ship", zh: "升级船只" },
  draft_module: { en: "Draft Module", zh: "抽取船只模块" },
  upgrade_cost: { en: "Upgrade Cost", zh: "升级费用" },

  // ----- Barter -----
  captains_exchange: { en: "Captain's Exchange", zh: "船长易物" },
  offer: { en: "Offer", zh: "我出" },
  request: { en: "Request", zh: "我要" },
  post_offer: { en: "Post Offer", zh: "发布订单" },
  just_for_you: { en: "Just for you", zh: "仅你可见" },

  // ----- Worker management -----
  hire_artisan: { en: "Hire Artisan", zh: "雇佣匠人" },

  // ----- Curio draft -----
  curio_stays: {
    en: "Choose one curio to keep for the rest of the voyage.",
    zh: "选择一件玉制珍玩，它将伴你走完余下的航程。",
  },
  curio_pilgrim: {
    en: "Two jade pieces from the temple's own shelf. Choose one to carry for the whole voyage; the other stays behind.",
    zh: "庙宇供奉的两件玉制珍玩。选一件随身携带；另一件留在原处。",
  },
  curio_choose_hint: {
    en: "Choose what this voyage needs.",
    zh: "选择这段航程所需之物。",
  },

  // ----- Sea Chart -----
  choose_port: { en: "Choose your port of call", zh: "选择本回合港口" },
  chart_one_port: {
    en: "Only one port is reachable this round",
    zh: "本回合只有一个港口可去",
  },
  chart_assessor_only: {
    en: "The assessor's port is your only course this round",
    zh: "本回合唯一的航向是考核使所在的港口",
  },
  final_port: {
    en: "This is the leg's final port.",
    zh: "这是本航段的最后一个港口。",
  },
  leg_begins_all: {
    en: "The leg begins once every captain has chosen.",
    zh: "所有船长选好后，新航段开始。",
  },

  // ----- Bankruptcy -----
  bankrupt_body_solo: {
    en: "Your funds ran out before this round's bills were paid.",
    zh: "你的资金在本回合费用结清前就耗尽了。",
  },
  bankrupt_body: {
    en: "Not enough Gold to cover this round's wages and maintenance.",
    zh: "金币不够支付本回合的工钱和维护费。",
  },
  bankrupt_ended_solo: {
    en: "Your voyage has ended. Use Restart when you are ready to sail again.",
    zh: "你的航程已结束。准备好后可以重新开始。",
  },
  bankrupt_ended: {
    en: "Your voyage has ended, but the others are still sailing. Click any captain in the Harbor Roster to watch their cargo, artisans, and log update live.",
    zh: "你的航程已结束，但其他船长还在航行。点击船长列表中的任意一位，可以实时观看他们的货舱、匠人和日志。",
  },
  send_repayment: { en: "Send repayment to", zh: "偿还借款给" },

  // ----- Chat -----
  harbor_chat: { en: "Harbor chat", zh: "港内聊天" },
  direct_messages: { en: "Direct messages", zh: "私信" },
  message_harbor: { en: "Message the harbor…", zh: "发消息给港内..." },
  harbor_quiet_chat: { en: "The harbor is quiet", zh: "港内风平浪静" },
  private_channel: { en: "A private channel", zh: "私信频道" },
  say_hello: {
    en: "Say hello, or share a rumor from the docks.",
    zh: "打声招呼，或分享码头上的消息。",
  },
  no_dm_yet: {
    en: "No messages yet between you two.",
    zh: "你们之间还没有消息。",
  },
  youre_muted: { en: "You're muted", zh: "你已被禁言" },
  muted_desc: {
    en: "The host has muted you in harbor chat this voyage.",
    zh: "房主已在本航程的聊天中将你禁言。",
  },

  // ----- Members panel -----
  all_quiet: { en: "All quiet in the harbor", zh: "港内一切安好" },
  mute_captain: { en: "Mute this captain", zh: "禁言此船长" },
  unmute_captain: { en: "Unmute this captain", zh: "解除禁言" },
  host_badge: { en: "Host", zh: "房主" },

  // ----- Misc -----
  restart: { en: "Restart", zh: "重新开始" },
  no_boon: { en: "No boon this round", zh: "本回合没有福缘" },
  select_origin: { en: "Select your Origin", zh: "选择你的出身" },
  view_almanac: { en: "Open the Almanac", zh: "打开航海宝鉴" },
  already_checked_in: { en: "Already checked in today", zh: "今日已签到" },
  come_back_tomorrow: {
    en: "Come back tomorrow for the next reward.",
    zh: "明天再来领取奖励。",
  },
  check_in_failed: { en: "Check in failed", zh: "签到失败" },
  check_in_failed_desc: {
    en: "Could not reach the harbor master. Try again.",
    zh: "无法联系港务官。请重试。",
  },
  level_up: {
    en: "Renown level up! A bigger starting purse in classic voyages, and new Almanac pages and origins in Horizon Voyages.",
    zh: "名望提升！经典航程中起始金币增加，远洋航程中解锁航海宝鉴新页面和新出身。",
  },
  fair_winds_greeting: {
    en: "Fair winds. Come back tomorrow for the next reward.",
    zh: "一帆风顺。明天再来领取奖励。",
  },
  today_failed: {
    en: "Today's voyage could not set sail",
    zh: "今日航程无法启航",
  },
  resume_failed: {
    en: "Could not resume today's voyage",
    zh: "无法继续今日航程",
  },
  harbor_master_silent: {
    en: "The harbor master did not answer.",
    zh: "港务官没有回应。",
  },
  failed_chart: { en: "Failed to chart a harbor", zh: "创建港口失败" },
  failed_solo: { en: "Failed to begin a solo voyage", zh: "独自启航失败" },
  failed_join: { en: "Failed to join the harbor", zh: "加入港口失败" },
  open_browser_hint: {
    en: "Open the harbor in another browser to sail together.",
    zh: "在另一个浏览器中打开港口，一起航行。",
  },
  harbor_master_checking: {
    en: "The harbor master is checking the tide.",
    zh: "港务官正在查看潮汐。",
  },
  every_berth: {
    en: "Every berth on the tide, refreshed as the harbor changes.",
    zh: "潮汐上的每个泊位，随港口变化而刷新。",
  },

  // ----- Auth decorative -----
  auth_kicker: { en: "Captain's Registry", zh: "船长名录" },
  auth_bottom: {
    en: "Sail with another captain, or chart a course alone. Open this page in another browser to share the voyage.",
    zh: "与同伴共航，或独自远征。在另一个浏览器中打开此页即可共享航程。",
  },
  captains_registry: { en: "The Harbor Registry", zh: "港务登记处" },
  auth_tide_fair: { en: "The tide is fair.", zh: "潮起风平。" },
  auth_hero: {
    en: "Every voyage begins at one harbor.",
    zh: "千帆万里，始于一港。",
  },
  auth_desc: {
    en: "Trade the Silk Road with a crew of real captains, all sailing the same tide in one shared voyage.",
    zh: "与真实船长共航丝路，同潮同行，共赴远洋。",
  },
  auth_quote: {
    en: "Sign the ledger, Captain. There is a berth here for every hand.",
    zh: "签名入册吧，船长。此港从不拒来客。",
  },
  auth_quote_by: { en: "The Harbor Master", zh: "港务官" },
  captain_name_hint: {
    en: "3 to 20 chars, letters, numbers, _",
    zh: "3到20个字符，字母、数字或下划线",
  },

  // ----- Notifications -----
  new_messages: { en: "New messages", zh: "新消息" },
  notifications: { en: "Notifications", zh: "通知" },

  // ----- Convoy venture -----

  // ----- Purchase phase -----
  broker_whisper_panel: { en: "Broker's Whisper", zh: "牙行密语" },
  already_purchased: { en: "Purchased", zh: "已购买" },

  // ----- Orders phase -----
  deliver: { en: "Deliver", zh: "交付" },
  guaranteed: { en: "Guaranteed", zh: "保底" },
  emperor_mandate: { en: "Emperor's Mandate", zh: "朝廷旨意" },

  // ----- Word on the Docks -----

  // ----- Port traits -----
  market_day: { en: "Market Day", zh: "集市日" },
  guild_hall: { en: "Guild Hall", zh: "会馆" },
  customs_house: { en: "Customs House", zh: "税关" },
  pirate_waters: { en: "Pirate Waters", zh: "海盗水域" },
  temple: { en: "Temple", zh: "庙宇" },

  // ----- Tidewatch -----

  // ----- Backing -----

  // ----- GameRoom header -----
  solo_horizon: { en: "Solo Horizon", zh: "独航远洋" },
  horizon_voyage: { en: "Horizon Voyage", zh: "远洋航程" },
  copy_harbor_code: { en: "Copy harbor code", zh: "复制港口代码" },
  live: { en: "Live", zh: "在线" },
  linking: { en: "Linking…", zh: "连接中…" },
  colorblind_on: {
    en: "Colorblind safe palette on, click to use the default colors",
    zh: "色觉友好模式已开启，点击恢复默认配色",
  },
  colorblind_off: {
    en: "Use a colorblind safe palette for goods",
    zh: "使用色觉友好配色",
  },
  backing: { en: "Backing", zh: "担保" },
};

export function uiString(key: string, locale: Locale): string {
  return S[key]?.[locale] ?? S[key]?.en ?? key;
}
