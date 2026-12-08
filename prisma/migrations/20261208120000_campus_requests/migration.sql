-- CreateTable
CREATE TABLE "CampusRequest" (
    "id" TEXT NOT NULL,
    "collegeName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "coordinatorName" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "website" TEXT,
    "studentsCount" INTEGER NOT NULL,
    "courses" TEXT NOT NULL,
    "graduationYears" TEXT NOT NULL,
    "preferredDates" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'EITHER',
    "rolesInterested" TEXT,
    "message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "adminNote" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampusRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CampusRequest_status_createdAt_idx" ON "CampusRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CampusRequest_email_createdAt_idx" ON "CampusRequest"("email", "createdAt");
