// =====================================================================
// [BILINGUAL] Chinese text for the Tidings (见闻), kept parallel to the
// English data in tidings.ts and keyed by the same story, choice and
// outcome ids. Outcome lines are ordered exactly as their weighted
// outcomes are in the English table, so the engine's recorded outcome
// index resolves to the matching Chinese line.
// =====================================================================

export type TidingZhChoice = {
  label: string;
  outcomes: string[];
};

export type TidingZhStory = {
  title: string;
  text: string;
  choices: Record<string, TidingZhChoice>;
};

export const TIDINGS_ZH: Record<string, TidingZhStory> = {
  // ===== Leg one: the home coast =====
  drifted_junk: {
    title: "漂泊的帆船",
    text: "一艘帆船随波漂流，船帆尽失，甲板上堆满上了蜡的货箱。你高声招呼，却无人应答。",
    choices: {
      board_her: {
        label: "登船查看",
        outcomes: [
          "货箱里是一位商人的存货。",
          "舱下埋伏着持刀的人。他们收走一笔买路钱，扬长而去。",
        ],
      },
      sail_past: {
        label: "驶过",
        outcomes: ["你让那艘帆船随潮水漂去。"],
      },
    },
  },
  shipwrecked_weaver: {
    title: "海难中的织女",
    text: "一名女子抱着一截断桅，腰间的织梭还在。她恳求你捎她到下一个港口。",
    choices: {
      take_aboard: {
        label: "载她上船",
        outcomes: ["她在你的织机旁安顿下来，一上手便是熟练匠。"],
      },
      pay_passage: {
        label: "为她备好归乡的盘缠",
        outcomes: ["此后每到一港，她都会替你美言。"],
      },
    },
  },
  censor_offer: {
    title: "巡察使的提议",
    text: "一位朝廷巡察使乘一叶小舟而来，说愿意忘记书吏在你的货单上所见的一切。",
    choices: {
      accept: {
        label: "接受",
        outcomes: ["他的钱袋沉甸甸，他的关照却是一笔债。"],
      },
      refuse: {
        label: "拒绝",
        outcomes: ["你的账簿干干净净。"],
      },
    },
  },
  grounded_rival: {
    title: "搁浅的对手",
    text: "一位同行船长的帆船陷在淤泥里，吃水线都没了。她的船员正忙着卸下能卸的货。",
    choices: {
      tow_her_off: {
        label: "把她拖出来",
        outcomes: ["你耗掉绳索和一天工夫，换来她一声道谢。"],
      },
      strip_cargo: {
        label: "搬走她的货",
        outcomes: ["她的船舱让你搬走两批货。此事必将传开。"],
      },
    },
  },
  fishers_chest: {
    title: "渔夫的箱子",
    text: "一名渔夫从网里拖起一只箱子，锁上结满绿锈。他请你帮忙打开。",
    choices: {
      pry_open: {
        label: "撬开它",
        outcomes: [
          "箱子里是一位商人的钱袋和一匹丝绸。",
          "一阵咸腥与腐臭。箱子里只有几只螃蟹。",
        ],
      },
      leave_it: {
        label: "不去碰它",
        outcomes: ["渔夫留着箱子和烦恼，你也留着干干净净的船身。"],
      },
    },
  },
  clerks_passage: {
    title: "书吏搭船",
    text: "一位年轻书吏恳求你捎他一程。他的主人在下一个港口等他，出的船资却少得可怜。",
    choices: {
      take_him: {
        label: "捎上他",
        outcomes: ["你把少年平安送到，他的主人照付船资。"],
      },
      refuse: {
        label: "拒绝",
        outcomes: ["他另找了一艘船。"],
      },
    },
  },
  squall_line: {
    title: "飑线",
    text: "一道墨黑的飑线横在你的航路上。下风处有一处小湾可以避风。",
    choices: {
      shelter: {
        label: "进湾避风",
        outcomes: ["你失去一天和一些补给，船身却安然无恙。"],
      },
      run_through: {
        label: "闯过去",
        outcomes: [
          "你稳住航向，甩开了最凶的那一段。",
          "甲板被浪扫过，货物落入海中。",
        ],
      },
    },
  },
  temple_skiff: {
    title: "庙宇的小舟",
    text: "一艘庙宇的小舟经过，铃声响着化缘。僧人们请你布施，多少不拘。",
    choices: {
      give_alms: {
        label: "布施",
        outcomes: ["僧人们为你的船祈福。"],
      },
      pass_by: {
        label: "径自驶过",
        outcomes: ["铃声在身后渐渐远去。"],
      },
    },
  },

  // ===== Leg two: the kiln coast =====
  kiln_barge: {
    title: "瓷窑货船",
    text: "一艘满载瓷土的货船在航道外搁浅。船主说，只要把船拖出来，便分你一份。",
    choices: {
      tow_her: {
        label: "拖她出来",
        outcomes: ["你把她拖回航道，也收下了自己的一份。"],
      },
      take_clay: {
        label: "搬走她的瓷土",
        outcomes: ["趁她搁浅，你顺手取了些瓷土。"],
      },
    },
  },
  blind_potter: {
    title: "盲眼的陶匠",
    text: "一位老陶匠被窑烟熏瞎了眼，请你捎她去一个有儿子等候的港口。",
    choices: {
      take_aboard: {
        label: "载她上船",
        outcomes: ["她愿意替你照看瓷窑，一上手便是熟练匠。"],
      },
      buy_wares: {
        label: "买下她最后的器物",
        outcomes: ["你买下了她最后一批存货。"],
      },
    },
  },
  customs_launch: {
    title: "税关的巡船",
    text: "一艘税关巡船横切过你的船头，船上的官员已经开始提笔。",
    choices: {
      submit: {
        label: "接受查验",
        outcomes: ["你缴了税，文书依旧清白。"],
      },
      outrun: {
        label: "甩开她",
        outcomes: ["你的船比她的巡船快。", "她鸣枪示警。罚金不轻。"],
      },
    },
  },
  reaver_offer: {
    title: "海盗的提议",
    text: "一位海盗船长靠了上来，说愿意保你平安通过这片水域，只是要收一笔价钱。",
    choices: {
      pay: {
        label: "付钱给海盗船长",
        outcomes: ["海盗船长收下金币，放你过去。"],
      },
      refuse: {
        label: "拒绝",
        outcomes: ["海盗船长咒骂着驶开。流言四起，说你言而无信。"],
      },
    },
  },
  drowned_scholar: {
    title: "沉船上的书生",
    text: "一只书生的行囊漂在残骸的尾迹里，系带上透出一点玉色。",
    choices: {
      recover: {
        label: "捞起行囊",
        outcomes: ["行囊里是一件玉制珍玩。", "系带断裂，行囊沉了下去。"],
      },
      leave: {
        label: "不去打捞",
        outcomes: ["你让大海守住它的秘密。"],
      },
    },
  },
  tea_wager: {
    title: "茶楼的赌局",
    text: "茶楼的老板娘拿出一副骰子，邀你赌一局。",
    choices: {
      bet: {
        label: "押上一注",
        outcomes: ["骰子偏向你，钱袋归你。", "骰子偏向她。"],
      },
      decline: {
        label: "婉拒",
        outcomes: ["你收好钱袋，安心喝茶。"],
      },
    },
  },
  storm_courier: {
    title: "风浪中的信使",
    text: "信使的小船在风浪里挣扎，船员正与一截缠死的缆绳较劲。",
    choices: {
      help: {
        label: "递过一条缆绳",
        outcomes: ["你损失了一些索具，换来一位心怀感激的朋友。"],
      },
      sail_on: {
        label: "继续航行",
        outcomes: ["你不能拿自己的船去冒险。"],
      },
    },
  },
  old_friend: {
    title: "故人",
    text: "一位曾与你同航的船长向你借钱。她的船身斑驳无漆，钱袋空空。",
    choices: {
      lend: {
        label: "借她金币",
        outcomes: ["她双手接过你的金币。"],
      },
      refuse: {
        label: "拒绝",
        outcomes: ["她说她明白。"],
      },
    },
  },

  // ===== Leg three: the far waters =====
  pearl_wreck: {
    title: "采珠人的沉船",
    text: "一艘采珠人的沉船在锚链上摆动，船舱半开，水面漾着玉色的光。",
    choices: {
      board: {
        label: "登上沉船",
        outcomes: [
          "舱里是一笔珍珠的横财。",
          "你登船时沉船移位，金币与货物一同落入海中。",
        ],
      },
      sail_past: {
        label: "驶过",
        outcomes: ["你把沉船的位置记给了领航行会。"],
      },
    },
  },
  spice_caravan: {
    title: "香料的商队",
    text: "一支香料商队的船请你护送他们穿过海盗水域。商队首领愿以一份货物相谢。",
    choices: {
      escort: {
        label: "护送他们",
        outcomes: ["一路风平浪静，谢礼也丰厚。"],
      },
      seize: {
        label: "夺下货物",
        outcomes: ["你夺了货，把商队甩在船尾。"],
      },
    },
  },
  jade_broker: {
    title: "玉商",
    text: "一位牙商要卖一只封好的匣子：一件玉制珍玩，不露真容，四十金币。",
    choices: {
      buy: {
        label: "买下封匣",
        outcomes: ["玉是真的，也是古物。", "匣里空空，只有一块寻常石头。"],
      },
      decline: {
        label: "不买",
        outcomes: ["牙商耸耸肩，把匣子揣回袖里。"],
      },
    },
  },
  straits_censor: {
    title: "海峡上的巡察使",
    text: "一位高品巡察使提出，可以为你打点海峡的关防。",
    choices: {
      accept: {
        label: "接受",
        outcomes: ["书吏们别过脸去，账簿却记住了你的名字。"],
      },
      refuse: {
        label: "拒绝",
        outcomes: ["海峡如何，你便如何过去。"],
      },
    },
  },
  dying_captain: {
    title: "垂危的船长",
    text: "一位遇难的船长被压在横木之下，把她的货单塞进你手里。",
    choices: {
      honor_it: {
        label: "按货单送到",
        outcomes: ["你把它送到，她的家人付了酬劳。"],
      },
      keep_it: {
        label: "卖掉上面的秘密",
        outcomes: ["货单上的秘密卖了个价钱。"],
      },
    },
  },
  the_leak: {
    title: "漏水",
    text: "一场风暴在水线下撕开一道缝，抽水机渐渐不济。",
    choices: {
      jettison: {
        label: "抛弃货物",
        outcomes: ["船身浮高了些，货物却没了。"],
      },
      patch: {
        label: "补上裂缝",
        outcomes: ["你赶在最后补好了它。", "补丁没能撑住，修补又花去一笔钱。"],
      },
    },
  },
  temple_procession: {
    title: "庙会仪仗",
    text: "一支庙宇的仪仗乘着彩绘的船渡过水面，沿途化缘，也为人赐福。",
    choices: {
      give: {
        label: "慷慨布施",
        outcomes: ["僧人们为你赐福，香烟自你肩头卸下一重负担。"],
      },
      decline: {
        label: "退到一旁",
        outcomes: ["你退到一旁，听铃声过去。"],
      },
    },
  },
  rival_challenge: {
    title: "对手的挑战",
    text: "一位同行船长向你叫阵，要一直赛到下一个浮标，赌注不小。",
    choices: {
      race: {
        label: "应战",
        outcomes: ["你的船员抢先一步，赢下赌注。", "你输了比赛，也输了赌注。"],
      },
      decline: {
        label: "不接",
        outcomes: ["你让对手自去比试。"],
      },
    },
  },
};
