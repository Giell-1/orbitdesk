export const ASSET_IMPORT_COLUMNS = [
  "assetTag",
  "name",
  "category",
  "branch",
  "department",
  "custodianEmployeeId",
  "brand",
  "model",
  "serialNumber",
  "propertyNumber",
  "purchaseDate",
  "purchaseCost",
  "warrantyExpiresAt",
  "supplier",
  "location",
  "condition",
  "status",
  "notes",
] as const;

export type AssetImportColumn = (typeof ASSET_IMPORT_COLUMNS)[number];
export type AssetImportRow = Record<AssetImportColumn, string>;

export const ASSET_IMPORT_HEADERS: Record<AssetImportColumn, string> = {
  assetTag: "Asset Tag",
  name: "Asset Name",
  category: "Category",
  branch: "Branch",
  department: "Department",
  custodianEmployeeId: "Custodian Employee ID",
  brand: "Brand",
  model: "Model",
  serialNumber: "Serial Number",
  propertyNumber: "Property Number",
  purchaseDate: "Purchase Date",
  purchaseCost: "Purchase Cost",
  warrantyExpiresAt: "Warranty Expiration",
  supplier: "Supplier",
  location: "Location",
  condition: "Condition",
  status: "Status",
  notes: "Notes",
};

const HEADER_ALIASES = new Map<string, AssetImportColumn>();
for (const column of ASSET_IMPORT_COLUMNS) {
  HEADER_ALIASES.set(normalizeHeader(column), column);
  HEADER_ALIASES.set(normalizeHeader(ASSET_IMPORT_HEADERS[column]), column);
}
HEADER_ALIASES.set("tag", "assetTag");
HEADER_ALIASES.set("assetname", "name");
HEADER_ALIASES.set("assetcategory", "category");
HEADER_ALIASES.set("employeeid", "custodianEmployeeId");
HEADER_ALIASES.set("custodian", "custodianEmployeeId");
HEADER_ALIASES.set("custodianemployee", "custodianEmployeeId");
HEADER_ALIASES.set("serial", "serialNumber");
HEADER_ALIASES.set("property", "propertyNumber");
HEADER_ALIASES.set("purchasedate", "purchaseDate");
HEADER_ALIASES.set("cost", "purchaseCost");
HEADER_ALIASES.set("warranty", "warrantyExpiresAt");
HEADER_ALIASES.set("warrantyexpiry", "warrantyExpiresAt");

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export type CsvParseResult = {
  rows: AssetImportRow[];
  headers: string[];
  errors: string[];
};

/** RFC 4180-style parser with quoted cells, escaped quotes, CRLF, and BOM support. */
export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];

    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows.filter(values => values.some(value => value.trim() !== ""));
}

export function parseAssetCsv(text: string): CsvParseResult {
  const errors: string[] = [];
  const table = parseCsv(text);

  if (table.length === 0) {
    return { rows: [], headers: [], errors: ["The CSV file is empty."] };
  }

  const rawHeaders = table[0].map(value => value.trim());
  const seen = new Set<AssetImportColumn>();
  const mapping: Array<AssetImportColumn | null> = rawHeaders.map(header => {
    const column = HEADER_ALIASES.get(normalizeHeader(header)) ?? null;
    if (!column) return null;
    if (seen.has(column)) {
      errors.push(`The column "${header}" appears more than once.`);
      return null;
    }
    seen.add(column);
    return column;
  });

  if (!seen.has("assetTag")) errors.push('Missing required column "Asset Tag".');
  if (!seen.has("name")) errors.push('Missing required column "Asset Name".');
  if (!seen.has("category")) errors.push('Missing required column "Category".');
  if (!seen.has("branch")) errors.push('Missing required column "Branch".');
  if (table.length - 1 > 250) {
    errors.push("Import at most 250 asset rows per file.");
  }

  if (errors.length > 0) {
    return { rows: [], headers: rawHeaders, errors };
  }

  const rows = table.slice(1, 251).map(values => {
    const row = Object.fromEntries(
      ASSET_IMPORT_COLUMNS.map(column => [column, ""])
    ) as AssetImportRow;

    mapping.forEach((column, index) => {
      if (column) row[column] = (values[index] ?? "").trim();
    });

    return row;
  });

  return { rows, headers: rawHeaders, errors };
}

function escapeCsvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  return [headers, ...rows]
    .map(row => row.map(escapeCsvCell).join(","))
    .join("\r\n");
}

export function parseCsvDate(value: string): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const date = new Date(`${trimmed}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const month = slashMatch[1].padStart(2, "0");
    const day = slashMatch[2].padStart(2, "0");
    const date = new Date(`${slashMatch[3]}-${month}-${day}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const ASSET_IMPORT_TEMPLATE = `${Object.values(ASSET_IMPORT_HEADERS)
  .join(",")}\r\n`;
