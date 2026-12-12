-- Fast public drive list at scale (open drives ordered / filtered by closing date, role filter)
-- CreateIndex
CREATE INDEX "Drive_status_endsAt_idx" ON "Drive"("status", "endsAt");

-- CreateIndex
CREATE INDEX "DriveRole_title_idx" ON "DriveRole"("title");
