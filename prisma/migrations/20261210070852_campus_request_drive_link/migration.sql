-- AlterTable
ALTER TABLE "CampusRequest" ADD COLUMN     "driveId" TEXT;

-- CreateIndex
CREATE INDEX "CampusRequest_driveId_idx" ON "CampusRequest"("driveId");

-- AddForeignKey
ALTER TABLE "CampusRequest" ADD CONSTRAINT "CampusRequest_driveId_fkey" FOREIGN KEY ("driveId") REFERENCES "Drive"("id") ON DELETE SET NULL ON UPDATE CASCADE;
