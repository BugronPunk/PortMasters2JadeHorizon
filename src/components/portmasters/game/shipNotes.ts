import { maxShipLevel, moduleSlots } from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import type { Locale } from "@/lib/i18n";
import type { SeaNote } from "./SeaView";

// What the shipyard points out on the junk herself. The points are shares of
// the painting she stands in (/art/ship-day.webp): her tall sail, her stern
// and the open deck at her bow.
export function shipNotes(game: GameState, locale: Locale): SeaNote[] {
  const zh = locale === "zh";
  const slots = moduleSlots(game);
  const fitted = game.equippedModules.length;
  const top = maxShipLevel(game);
  return [
    {
      at: [0.592, 0.6],
      side: "right",
      title: zh ? "船帆" : "Sails",
      text:
        game.shipLevel > 0
          ? zh
            ? `每笔运费最多减 ${game.shipLevel * 5} 金币`
            : `Up to ${game.shipLevel * 5} Gold off freight`
          : zh
            ? "尚无运费减免"
            : "No freight discount yet",
    },
    {
      at: [0.5, 0.86],
      side: "left",
      title: zh ? `船身 ${game.shipLevel} 级` : `Hull, Level ${game.shipLevel}`,
      text:
        game.shipLevel < top
          ? zh
            ? `还可升 ${top - game.shipLevel} 级`
            : `${top - game.shipLevel} more to build`
          : zh
            ? "已升至最高"
            : "As high as she goes",
    },
    {
      at: [0.635, 0.872],
      side: "right",
      title: zh ? "模块槽位" : "Module slots",
      text:
        fitted > slots
          ? zh
            ? `保留 ${fitted} 件，现有 ${slots} 个槽位`
            : `${fitted} retained, ${slots} ${slots === 1 ? "slot" : "slots"}`
          : slots === 0
            ? zh
              ? "1 级时开放"
              : "The first opens at Level 1"
            : zh
              ? `已装 ${fitted} / ${slots}`
              : `${fitted} of ${slots} fitted`,
    },
  ];
}
