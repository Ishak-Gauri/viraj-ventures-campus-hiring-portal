-- When the "your campus drive is live" e-mail (drive link, dates, roles) went to the college coordinator.
ALTER TABLE "CampusRequest" ADD COLUMN "driveMailSentAt" TIMESTAMP(3);
