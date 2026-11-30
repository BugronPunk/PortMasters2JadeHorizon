-- [HORIZON 08, 09, 10] Jade Seals, The Almanac, and the Daily Voyage
-- (docs/HORIZON_PLAN.md).

-- AlterTable
ALTER TABLE "Room" ADD COLUMN "seal" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Room" ADD COLUMN "sharedChart" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Room" ADD COLUMN "dailyKey" TEXT;

-- AlterTable
ALTER TABLE "CaptainLegacy" ADD COLUMN "almanac" TEXT NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "VoyageRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "seal" INTEGER NOT NULL DEFAULT 0,
    "origin" TEXT,
    "dayKey" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "maxRounds" INTEGER NOT NULL DEFAULT 0,
    "legsCleared" INTEGER NOT NULL DEFAULT 0,
    "reputation" INTEGER NOT NULL DEFAULT 0,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "outcome" TEXT,
    "route" TEXT NOT NULL DEFAULT '[]',
    "build" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VoyageRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "VoyageRecord_userId_createdAt_idx" ON "VoyageRecord"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "VoyageRecord_roomId_idx" ON "VoyageRecord"("roomId");

-- CreateIndex
CREATE INDEX "VoyageRecord_dayKey_idx" ON "VoyageRecord"("dayKey");

-- CreateTable
CREATE TABLE "DailyResult" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "legsCleared" INTEGER NOT NULL DEFAULT 0,
    "reputation" INTEGER NOT NULL DEFAULT 0,
    "gold" INTEGER NOT NULL DEFAULT 0,
    "outcome" TEXT,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DailyResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "DailyResult_userId_dayKey_key" ON "DailyResult"("userId", "dayKey");

-- CreateIndex
CREATE INDEX "DailyResult_dayKey_legsCleared_reputation_idx" ON "DailyResult"("dayKey", "legsCleared", "reputation");
