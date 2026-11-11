BEGIN;

-- AlterTable
ALTER TABLE "AssetAssignment" ALTER COLUMN "assignedToId" DROP NOT NULL;

COMMIT;
