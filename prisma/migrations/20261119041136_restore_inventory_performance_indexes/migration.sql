-- CreateIndex
CREATE INDEX "Asset_archivedAt_idx" ON "Asset"("archivedAt");

-- CreateIndex
CREATE INDEX "Asset_archivedAt_status_idx" ON "Asset"("archivedAt", "status");

-- CreateIndex
CREATE INDEX "Asset_warrantyExpiresAt_idx" ON "Asset"("warrantyExpiresAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");
