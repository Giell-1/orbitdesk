BEGIN;

-- AlterTable
ALTER TABLE "AssetAssignment" ADD COLUMN     "assignedToEmployeeId" TEXT;

-- AlterTable
ALTER TABLE "AssetTransfer" ADD COLUMN     "fromEmployeeId" TEXT,
ADD COLUMN     "toEmployeeId" TEXT;

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT,
    "fullName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "branch" TEXT,
    "departmentId" TEXT,
    "linkedUserId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- Backfill Employee profiles for approved accounts and historical custodians.
-- The User accounts remain intact and retain their original permissions.
INSERT INTO "Employee" (
    "id",
    "employeeId",
    "fullName",
    "email",
    "phone",
    "departmentId",
    "linkedUserId",
    "isActive",
    "createdAt",
    "updatedAt"
)
SELECT
    'emp_' || substr(md5(u."id"), 1, 24),
    NULLIF(u."employeeId", ''),
    u."fullName",
    u."email",
    u."phone",
    u."departmentId",
    u."id",
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "User" u
WHERE
    u."accountStatus" = 'APPROVED'
    OR EXISTS (
        SELECT 1 FROM "AssetAssignment" aa
        WHERE aa."assignedToId" = u."id"
    )
    OR EXISTS (
        SELECT 1 FROM "AssetTransfer" atf
        WHERE atf."fromUserId" = u."id"
    )
    OR EXISTS (
        SELECT 1 FROM "AssetTransfer" atf
        WHERE atf."toUserId" = u."id"
    );

-- Map existing asset assignments to Employee profiles.
UPDATE "AssetAssignment" aa
SET "assignedToEmployeeId" = e."id"
FROM "Employee" e
WHERE e."linkedUserId" = aa."assignedToId";

-- Map historical transfer custodians.
UPDATE "AssetTransfer" atf
SET "fromEmployeeId" = e."id"
FROM "Employee" e
WHERE e."linkedUserId" = atf."fromUserId";

UPDATE "AssetTransfer" atf
SET "toEmployeeId" = e."id"
FROM "Employee" e
WHERE e."linkedUserId" = atf."toUserId";

-- Verify that every existing relationship was mapped.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "AssetAssignment"
        WHERE "assignedToEmployeeId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Employee migration stopped: an assignment has no mapped employee.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "AssetTransfer"
        WHERE "fromUserId" IS NOT NULL
          AND "fromEmployeeId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Employee migration stopped: a previous custodian was not mapped.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "AssetTransfer"
        WHERE "toUserId" IS NOT NULL
          AND "toEmployeeId" IS NULL
    ) THEN
        RAISE EXCEPTION
            'Employee migration stopped: a new custodian was not mapped.';
    END IF;
END $$;


-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeId_key" ON "Employee"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_linkedUserId_key" ON "Employee"("linkedUserId");

-- CreateIndex
CREATE INDEX "Employee_fullName_idx" ON "Employee"("fullName");

-- CreateIndex
CREATE INDEX "Employee_departmentId_idx" ON "Employee"("departmentId");

-- CreateIndex
CREATE INDEX "Employee_branch_idx" ON "Employee"("branch");

-- CreateIndex
CREATE INDEX "Employee_isActive_idx" ON "Employee"("isActive");

-- CreateIndex
CREATE INDEX "AssetAssignment_assignedToEmployeeId_status_idx" ON "AssetAssignment"("assignedToEmployeeId", "status");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_linkedUserId_fkey" FOREIGN KEY ("linkedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetAssignment" ADD CONSTRAINT "AssetAssignment_assignedToEmployeeId_fkey" FOREIGN KEY ("assignedToEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_fromEmployeeId_fkey" FOREIGN KEY ("fromEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_toEmployeeId_fkey" FOREIGN KEY ("toEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
