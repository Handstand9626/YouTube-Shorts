-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quest" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "recurrence" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "reward" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestCompletion" (
    "id" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "reward" JSONB NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityEntry" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "minutes" INTEGER,
    "count" INTEGER,
    "note" TEXT,
    "reward" JSONB NOT NULL,
    "idempotencyKey" TEXT,
    "dayKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivityEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardRule" (
    "activityType" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "unitSize" INTEGER NOT NULL,
    "reward" JSONB NOT NULL,
    "dailyUnitCap" INTEGER,
    "enabled" BOOLEAN NOT NULL,

    CONSTRAINT "RewardRule_pkey" PRIMARY KEY ("activityType")
);

-- CreateTable
CREATE TABLE "WorldSnapshot" (
    "id" SERIAL NOT NULL,
    "worldId" TEXT NOT NULL,
    "tick" INTEGER NOT NULL,
    "schemaVersion" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorldSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorldGrant" (
    "seq" SERIAL NOT NULL,
    "worldId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "resources" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorldGrant_pkey" PRIMARY KEY ("seq")
);

-- CreateTable
CREATE TABLE "NexusMessage" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "intent" TEXT,
    "provider" TEXT,
    "actions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NexusMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NexusMemory" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "importance" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NexusMemory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Quest_playerId_status_idx" ON "Quest"("playerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "QuestCompletion_idempotencyKey_key" ON "QuestCompletion"("idempotencyKey");

-- CreateIndex
CREATE INDEX "QuestCompletion_playerId_completedAt_idx" ON "QuestCompletion"("playerId", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuestCompletion_questId_periodKey_key" ON "QuestCompletion"("questId", "periodKey");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityEntry_idempotencyKey_key" ON "ActivityEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ActivityEntry_playerId_dayKey_idx" ON "ActivityEntry"("playerId", "dayKey");

-- CreateIndex
CREATE INDEX "ActivityEntry_playerId_createdAt_idx" ON "ActivityEntry"("playerId", "createdAt");

-- CreateIndex
CREATE INDEX "WorldSnapshot_worldId_id_idx" ON "WorldSnapshot"("worldId", "id");

-- CreateIndex
CREATE INDEX "WorldGrant_worldId_seq_idx" ON "WorldGrant"("worldId", "seq");

-- CreateIndex
CREATE INDEX "NexusMessage_playerId_createdAt_idx" ON "NexusMessage"("playerId", "createdAt");

-- CreateIndex
CREATE INDEX "NexusMemory_playerId_createdAt_idx" ON "NexusMemory"("playerId", "createdAt");

-- AddForeignKey
ALTER TABLE "QuestCompletion" ADD CONSTRAINT "QuestCompletion_questId_fkey" FOREIGN KEY ("questId") REFERENCES "Quest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
