-- The Cloudinary id of a stored 3D model, so the file can be removed later.
ALTER TABLE "Clothes" ADD COLUMN "model3dPublicId" TEXT;

-- The sizes a product comes in, e.g. `["S", "M", "L"]`.
--
-- The column already exists in the live database, so the statement is written
-- to be safe on a fresh one as well. The rows that have no size yet are given
-- an empty list before the column is made required, which is what the schema
-- describes.
ALTER TABLE "Clothes" ADD COLUMN IF NOT EXISTS "sizes" TEXT[] DEFAULT ARRAY[]::text[];

UPDATE "Clothes" SET "sizes" = ARRAY[]::text[] WHERE "sizes" IS NULL;

ALTER TABLE "Clothes" ALTER COLUMN "sizes" SET DEFAULT ARRAY[]::text[];
ALTER TABLE "Clothes" ALTER COLUMN "sizes" SET NOT NULL;
