-- One business may offer several products. Additive only: nothing is moved
-- or deleted, and every existing business offers exactly what it did before.
ALTER TABLE "Studio" ADD COLUMN "verticals" "Vertical"[] NOT NULL DEFAULT ARRAY[]::"Vertical"[];

UPDATE "Studio" SET "verticals" = ARRAY["vertical"];
