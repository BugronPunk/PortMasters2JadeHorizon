"use client";

import { AnimatePresence, motion } from "framer-motion";
import { NotificationToast } from "./NotificationToast";
import type { NotificationItem } from "@/lib/useNotifications";

/**
 * The single floating bubble for whichever notification just arrived.
 * Fixed at bottom left, the mirror corner of the existing bankruptcy/
 * endgame help button (bottom right, see GameRoom.tsx), so this never
 * sits over the center game board the way the old stacked sonner toasts
 * did. A new push replaces this outright; nothing is lost since it's
 * also in the notification button's full history.
 */
export function NotificationCenter({
  current,
  dismiss,
}: {
  current: NotificationItem | null;
  dismiss: () => void;
}) {
  return (
    <div className="fixed bottom-3 left-3 z-40 w-[min(330px,calc(100vw-1.5rem))] sm:bottom-5 sm:left-5">
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            <NotificationToast
              icon={current.icon}
              title={current.title}
              lines={current.lines}
              kind={current.kind}
              onActivate={current.onActivate}
              toastId={current.id}
              dismiss={dismiss}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
