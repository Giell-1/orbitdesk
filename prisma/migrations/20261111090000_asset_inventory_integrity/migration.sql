-- Enforce one active assignment per asset at the database layer.
CREATE UNIQUE INDEX "AssetAssignment_one_active_per_asset"
ON "AssetAssignment" ("assetId")
WHERE "status" = 'ACTIVE';

-- Normalize identifiers so case and surrounding whitespace cannot create duplicates.
CREATE UNIQUE INDEX "Asset_assetTag_normalized_key"
ON "Asset" (lower(btrim("assetTag")));

CREATE UNIQUE INDEX "Asset_serialNumber_normalized_key"
ON "Asset" (lower(btrim("serialNumber")))
WHERE "serialNumber" IS NOT NULL AND btrim("serialNumber") <> '';

CREATE UNIQUE INDEX "Asset_propertyNumber_normalized_key"
ON "Asset" (lower(btrim("propertyNumber")))
WHERE "propertyNumber" IS NOT NULL AND btrim("propertyNumber") <> '';

CREATE UNIQUE INDEX "AssetCategory_name_normalized_key"
ON "AssetCategory" (lower(btrim("name")));

-- Support inventory filtering, warranty attention, and asset history lookups.
CREATE INDEX "Asset_archivedAt_idx" ON "Asset" ("archivedAt");
CREATE INDEX "Asset_warrantyExpiresAt_idx" ON "Asset" ("warrantyExpiresAt");
CREATE INDEX "Asset_archivedAt_status_idx" ON "Asset" ("archivedAt", "status");
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx"
ON "AuditLog" ("entityType", "entityId", "createdAt");
