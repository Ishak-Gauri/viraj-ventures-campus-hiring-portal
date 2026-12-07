-- Work experience: drive limits and the candidate's own years.
ALTER TABLE "Drive" ADD COLUMN "minExperienceYears" INTEGER;
ALTER TABLE "Drive" ADD COLUMN "maxExperienceYears" INTEGER;
ALTER TABLE "Candidate" ADD COLUMN "experienceYears" INTEGER NOT NULL DEFAULT 0;
