-- Work experience rule per job role (null = use the drive's rule)
ALTER TABLE "DriveRole" ADD COLUMN "minExperienceYears" INTEGER;
ALTER TABLE "DriveRole" ADD COLUMN "maxExperienceYears" INTEGER;
