-- When the "request received" confirmation e-mail went to the college coordinator.
ALTER TABLE "CampusRequest" ADD COLUMN "ackMailSentAt" TIMESTAMP(3);
