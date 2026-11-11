-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "anydeskAddress" TEXT,
ADD COLUMN     "branch" TEXT,
ALTER COLUMN "title" DROP NOT NULL,
ALTER COLUMN "category" DROP NOT NULL;
