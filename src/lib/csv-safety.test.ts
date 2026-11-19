import { describe, expect, it } from "vitest";
import { csvCell } from "./csv-safety";

describe("csvCell", () => {
  it("renders empty values and plain text unchanged", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell("Laptop")).toBe("Laptop");
    expect(csvCell(42)).toBe("42");
  });

  it("quotes values containing separators, quotes or newlines", () => {
    expect(csvCell("Dell, Inc.")).toBe('"Dell, Inc."');
    expect(csvCell('14" screen')).toBe('"14"" screen"');
    expect(csvCell("line one\nline two")).toBe('"line one\nline two"');
  });

  it("prefixes values a spreadsheet would run as formulas", () => {
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe(
      "\"'=HYPERLINK(\"\"http://evil\"\")\""
    );
    expect(csvCell("+SUM(A1)")).toBe("'+SUM(A1)");
    expect(csvCell("-2+2")).toBe("'-2+2");
    expect(csvCell("@import")).toBe("'@import");
    expect(csvCell("\tcommand")).toBe("'\tcommand");
  });
});
