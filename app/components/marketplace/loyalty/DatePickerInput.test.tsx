import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DatePickerInput,
  formatIsoToCountryDate,
  parseCountryDateToIso,
} from "./DatePickerInput";

describe("DatePickerInput and Date Localization Helpers", () => {
  it("formats ISO date strings according to country date pattern", () => {
    // India: DD-MM-YYYY
    expect(formatIsoToCountryDate("2026-11-25", "IN")).toBe("25-11-2026");

    // UAE / UK: DD/MM/YYYY
    expect(formatIsoToCountryDate("2026-11-25", "AE")).toBe("25/11/2026");
    expect(formatIsoToCountryDate("2026-11-25", "GB")).toBe("25/11/2026");

    // US: MM/DD/YYYY
    expect(formatIsoToCountryDate("2026-11-25", "US")).toBe("11/25/2026");

    // Germany: DD.MM.YYYY
    expect(formatIsoToCountryDate("2026-11-25", "DE")).toBe("25.11.2026");

    // Canada: YYYY-MM-DD
    expect(formatIsoToCountryDate("2026-11-25", "CA")).toBe("2026-11-25");
  });

  it("parses localized country date strings back to ISO YYYY-MM-DD", () => {
    expect(parseCountryDateToIso("25-11-2026", "IN")).toBe("2026-11-25");
    expect(parseCountryDateToIso("25/11/2026", "AE")).toBe("2026-11-25");
    expect(parseCountryDateToIso("11/25/2026", "US")).toBe("2026-11-25");
    expect(parseCountryDateToIso("25.11.2026", "DE")).toBe("2026-11-25");
    expect(parseCountryDateToIso("2026-11-25", "CA")).toBe("2026-11-25");
  });

  it("renders specific dates mode with month navigation and regional badge", () => {
    const html = renderToStaticMarkup(
      <DatePickerInput
        mode="dates"
        specificDates={["2026-11-25", "2026-12-31"]}
        countryCode="IN"
      />
    );

    // Should display centralized date format badge
    expect(html).toContain("DD-MM-YYYY");
    expect(html).toContain("India");

    // Should display selected chips
    expect(html).toContain("25-11-2026");
    expect(html).toContain("31-12-2026");
    expect(html).toContain("Selected Dates (2)");
  });

  it("renders date range mode with START DATE and END DATE inputs", () => {
    const html = renderToStaticMarkup(
      <DatePickerInput
        mode="range"
        dateRangeStart="2026-11-20"
        dateRangeEnd="2026-12-31"
        countryCode="IN"
      />
    );

    expect(html).toContain("START DATE:");
    expect(html).toContain("END DATE:");
    expect(html).toContain("20-11-2026");
    expect(html).toContain("31-12-2026");
    expect(html).toContain("Next 7 Days");
    expect(html).toContain("Next 14 Days");
    expect(html).toContain("Next 30 Days");
  });

  it("renders presets and calendar controls in specific dates mode", () => {
    const html = renderToStaticMarkup(
      <DatePickerInput
        mode="dates"
        specificDates={[]}
        countryCode="IN"
      />
    );

    expect(html).toContain("Today");
    expect(html).toContain("Tomorrow");
    expect(html).toContain("Christmas Day");
    expect(html).toContain("New Year&#x27;s Eve");
    expect(html).toContain("No dates chosen yet");
  });
});
