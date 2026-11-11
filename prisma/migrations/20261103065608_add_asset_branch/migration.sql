-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "branch" TEXT;

-- CreateIndex
CREATE INDEX "Asset_branch_idx" ON "Asset"("branch");
