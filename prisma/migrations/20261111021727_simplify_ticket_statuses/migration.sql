-- AlterTable
ALTER TABLE "Ticket" ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- Fold the retired statuses into the simplified workflow.
UPDATE "Ticket"
SET "status" = 'PENDING'
WHERE "status" = 'OPEN';

UPDATE "Ticket"
SET "status" = 'IN_PROGRESS'
WHERE "status" = 'ASSIGNED';

UPDATE "Ticket"
SET "status" = 'RESOLVED',
    "resolvedAt" = COALESCE("resolvedAt", "closedAt", NOW()),
    "closedAt" = NULL
WHERE "status" = 'CLOSED';
