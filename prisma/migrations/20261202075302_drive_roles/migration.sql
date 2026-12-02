-- AlterTable
ALTER TABLE "Candidate" ADD COLUMN     "roleId" TEXT;

-- CreateTable
CREATE TABLE "DriveRole" (
    "id" TEXT NOT NULL,
    "driveId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assessmentId" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriveRole_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DriveRole_driveId_idx" ON "DriveRole"("driveId");

-- CreateIndex
CREATE UNIQUE INDEX "DriveRole_driveId_title_key" ON "DriveRole"("driveId", "title");

-- AddForeignKey
ALTER TABLE "DriveRole" ADD CONSTRAINT "DriveRole_driveId_fkey" FOREIGN KEY ("driveId") REFERENCES "Drive"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriveRole" ADD CONSTRAINT "DriveRole_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "DriveRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;
