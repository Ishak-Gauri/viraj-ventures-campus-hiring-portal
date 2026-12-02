-- AlterEnum
ALTER TYPE "SubmitReason" ADD VALUE 'TAB_SWITCH';

-- AlterTable
ALTER TABLE "Attempt" ADD COLUMN     "tabSwitchCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);
