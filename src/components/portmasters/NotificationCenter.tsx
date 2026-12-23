"use client";

import { AnimatePresence, motion } from "framer-motion";
import { NotificationToast } from "./NotificationToast";
import type { NotificationItem } from "@/lib/useNotifications";

/**
 * The newest notification, one at a time. It is a slot of the voyage's deck
 * like the panels around it (.pm-bubble in styles/game.css), so it borrows a
 * few lines from its neighbour while it shows and never covers anything. A
 * new push replaces this outright; nothing is lost since it's also in the
 * notification button's full history.
 */
export function NotificationCenter({
  current,
  dismiss,
}: {
  current: NotificationItem | null;
  dismiss: () => void;
}) {
  return (
    <div className="pm-bubble" aria-live="polite">
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <NotificationToast item={current} dismiss={dismiss} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
