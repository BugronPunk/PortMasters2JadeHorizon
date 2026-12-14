-- CreateTable
CREATE TABLE "CaptainRival" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userAId" TEXT NOT NULL,
    "userBId" TEXT NOT NULL,
    "meetings" INTEGER NOT NULL DEFAULT 0,
    "aWins" INTEGER NOT NULL DEFAULT 0,
    "bWins" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CaptainRival_userAId_fkey" FOREIGN KEY ("userAId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CaptainRival_userBId_fkey" FOREIGN KEY ("userBId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CaptainRival_userAId_userBId_key" ON "CaptainRival"("userAId", "userBId");

-- CreateIndex
CREATE INDEX "CaptainRival_userBId_idx" ON "CaptainRival"("userBId");
