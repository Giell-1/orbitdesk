import { describe, expect, it } from "vitest";
import {
  parseAssetCsv,
  parseCsv,
  parseCsvDate,
  toCsv,
} from "./asset-csv";

describe("parseCsv", () => {
  it("parses quoted cells, escaped quotes, CRLF and a BOM", () => {
    const text =
      '\uFEFFAsset Tag,Name,Notes\r\n"BUG-1","Dell, Inc.","He said ""hi"""\r\n';

    expect(parseCsv(text)).toEqual([
      ["Asset Tag", "Name", "Notes"],
      ["BUG-1", "Dell, Inc.", 'He said "hi"'],
    ]);
  });

  it("preserves newlines inside quoted cells", () => {
    expect(parseCsv('A,B\n"line one\nline two",C')).toEqual([
      ["A", "B"],
      ["line one\nline two", "C"],
    ]);
  });

  it("drops fully blank rows", () => {
    expect(parseCsv("A,B\n,\n1,2")).toEqual([
      ["A", "B"],
      ["1", "2"],
    ]);
  });
});

describe("parseAssetCsv", () => {
  const required =
    "Asset Tag,Asset Name,Category,Branch\nBUG-1,Laptop,Laptops,Head Office";

  it("accepts the documented required columns", () => {
    const result = parseAssetCsv(required);

    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      assetTag: "BUG-1",
      name: "Laptop",
    });
  });

  it("maps short header aliases such as Tag and Serial", () => {
    const result = parseAssetCsv(
      "Tag,Asset Name,Category,Branch,Serial\nBUG-2,Desktop,Desktops,Kibawe,SN-2"
    );

    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({
      assetTag: "BUG-2",
      serialNumber: "SN-2",
    });
  });

  it("maps documented headers and optional columns", () => {
    const result = parseAssetCsv(
      "Asset Tag,Asset Name,Category,Branch,Serial Number,Purchase Cost\nBUG-1,Laptop,Laptops,Head Office,SN-9,1000"
    );

    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({
      assetTag: "BUG-1",
      name: "Laptop",
      category: "Laptops",
      branch: "Head Office",
      serialNumber: "SN-9",
      purchaseCost: "1000",
    });
  });

  it("reports missing required columns", () => {
    const result = parseAssetCsv("Asset Tag,Name\nBUG-1,Laptop");

    expect(result.rows).toEqual([]);
    expect(result.errors.join(" ")).toContain("Category");
    expect(result.errors.join(" ")).toContain("Branch");
  });

  it("rejects files with more than 250 data rows", () => {
    const rows = Array.from(
      { length: 251 },
      (_, index) => `BUG-${index},Laptop,Laptops,Head Office`
    );
    const result = parseAssetCsv(
      ["Asset Tag,Asset Name,Category,Branch", ...rows].join("\n")
    );

    expect(result.errors.join(" ")).toContain("250");
  });
});

describe("parseCsvDate", () => {
  it("accepts ISO and slash-separated dates", () => {
    expect(parseCsvDate("2026-11-19")?.toISOString()).toBe(
      "2026-11-19T00:00:00.000Z"
    );
    expect(parseCsvDate("11/19/2026")?.toISOString()).toBe(
      "2026-11-19T00:00:00.000Z"
    );
  });

  it("returns null for empty or invalid values", () => {
    expect(parseCsvDate("")).toBeNull();
    expect(parseCsvDate("not a date")).toBeNull();
  });
});

describe("toCsv", () => {
  it("escapes separators, quotes and newlines", () => {
    expect(
      toCsv(["Name", "Note"], [["Dell, Inc.", 'Said "hi"\nagain']])
    ).toBe('Name,Note\r\n"Dell, Inc.","Said ""hi""\nagain"');
  });
});
