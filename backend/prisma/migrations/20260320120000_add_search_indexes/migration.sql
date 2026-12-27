-- Advanced product search.
--
-- Full-text search is served from a generated tsvector column (name is
-- weighted above description) and pg_trgm powers typo-tolerant matching and
-- autocomplete. Both are indexed with GIN so queries stay fast as the
-- catalogue grows.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE "Clothes"
ADD COLUMN IF NOT EXISTS "searchVector" tsvector
GENERATED ALWAYS AS (
  setweight(to_tsvector('english', coalesce("name", '')), 'A') ||
  setweight(to_tsvector('english', coalesce("description", '')), 'B')
) STORED;

CREATE INDEX IF NOT EXISTS "Clothes_searchVector_idx"
ON "Clothes" USING GIN ("searchVector");

CREATE INDEX IF NOT EXISTS "Clothes_name_trgm_idx"
ON "Clothes" USING GIN ("name" gin_trgm_ops);

-- Price filtering and price sorting are both first-class in the search API.
CREATE INDEX IF NOT EXISTS "Clothes_discountPrice_idx"
ON "Clothes" ("discountPrice");
