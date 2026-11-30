-- [HORIZON 01] Solo Voyages and the Horizon Voyage mode (docs/HORIZON_PLAN.md).
-- AlterTable
ALTER TABLE "Room" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'classic';
ALTER TABLE "Room" ADD COLUMN "solo" BOOLEAN NOT NULL DEFAULT false;
