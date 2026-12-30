-- Readable test paper addresses: /console/assessments/sales-manager-assessment instead of the internal id.
ALTER TABLE "Assessment" ADD COLUMN "slug" TEXT;
CREATE UNIQUE INDEX "Assessment_slug_key" ON "Assessment"("slug");

-- Give every existing test paper its slug: title in lower case with hyphens, "-v2" for later versions,
-- "-2", "-3" … if two papers would get the same one. ("new" is a page of its own, so it is never a slug.)
WITH base AS (
  SELECT
    id,
    "createdAt",
    left(COALESCE(NULLIF(trim(BOTH '-' FROM regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')), ''), 'test-paper'), 70)
      || CASE WHEN version > 1 THEN '-v' || version ELSE '' END AS s
  FROM "Assessment"
),
fixed AS (
  SELECT id, "createdAt", CASE WHEN s = 'new' THEN 'new-test' ELSE s END AS s FROM base
),
numbered AS (
  SELECT id, s, row_number() OVER (PARTITION BY s ORDER BY "createdAt", id) AS n FROM fixed
)
UPDATE "Assessment" a
SET slug = CASE WHEN numbered.n = 1 THEN numbered.s ELSE numbered.s || '-' || numbered.n END
FROM numbered
WHERE a.id = numbered.id;
