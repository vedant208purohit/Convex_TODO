import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  parseTimeString,
  formatTime12,
  calculateDuration,
  TimePickerInput,
} from "./TimePickerInput";
import {
  getTimezoneForCountry,
  getCountryMaster,
  resolveOrganizationCurrency,
} from "@/lib/constants/countries";

describe("Step 2 Regional Time & Clock Picker Suite", () => {
  describe("Time Parsing & 12-Hour / 24-Hour Calculations", () => {
    it("parses 12-hour AM/PM string correctly", () => {
      const parsed = parseTimeString("03:00 PM");
      expect(parsed.hour12).toBe(3);
      expect(parsed.minute).toBe(0);
      expect(parsed.period).toBe("PM");
      expect(parsed.time24).toBe("15:00");
      expect(parsed.time12).toBe("03:00 PM");
      expect(parsed.totalMinutes).toBe(15 * 60);
    });

    it("parses 10:00 PM correctly", () => {
      const parsed = parseTimeString("10:00 PM");
      expect(parsed.hour12).toBe(10);
      expect(parsed.minute).toBe(0);
      expect(parsed.period).toBe("PM");
      expect(parsed.time24).toBe("22:00");
      expect(parsed.totalMinutes).toBe(22 * 60);
    });

    it("formats 12-hour time cleanly", () => {
      expect(formatTime12(3, 0, "PM")).toBe("03:00 PM");
      expect(formatTime12(11, 30, "PM")).toBe("11:30 PM");
      expect(formatTime12(9, 15, "AM")).toBe("09:15 AM");
    });

    it("calculates accurate active duration for 3:00 PM to 10:00 PM (7 hours)", () => {
      const duration = calculateDuration("03:00 PM", "10:00 PM");
      expect(duration.hours).toBe(7);
      expect(duration.minutes).toBe(0);
      expect(duration.text).toBe("Active for 7 hours");
      expect(duration.isOvernight).toBe(false);
    });

    it("calculates accurate active duration for 5:00 PM to 10:00 PM (5 hours)", () => {
      const duration = calculateDuration("05:00 PM", "10:00 PM");
      expect(duration.hours).toBe(5);
      expect(duration.minutes).toBe(0);
      expect(duration.text).toBe("Active for 5 hours");
      expect(duration.isOvernight).toBe(false);
    });

    it("handles overnight hours (10:00 PM to 02:00 AM = 4 hours overnight)", () => {
      const duration = calculateDuration("10:00 PM", "02:00 AM");
      expect(duration.hours).toBe(4);
      expect(duration.minutes).toBe(0);
      expect(duration.text).toBe("Active for 4 hours (Overnight)");
      expect(duration.isOvernight).toBe(true);
    });

    it("handles partial hours with minutes (06:30 PM to 10:00 PM = 3 hr 30 min)", () => {
      const duration = calculateDuration("06:30 PM", "10:00 PM");
      expect(duration.hours).toBe(3);
      expect(duration.minutes).toBe(30);
      expect(duration.text).toBe("Active for 3 hr 30 min");
    });
  });

  describe("Centralized Regional Rules via countries.ts", () => {
    it("resolves India organization timezone and currency accurately", () => {
      const mockOrgIndia = {
        country: "IN",
        defaultCurrency: "INR",
        defaultCurrencySymbol: "₹",
      };
      const curr = resolveOrganizationCurrency(mockOrgIndia);
      expect(curr.countryCode).toBe("IN");
      expect(curr.symbol).toBe("₹");

      const tz = getTimezoneForCountry(curr.countryCode);
      expect(tz).toBe("Asia/Kolkata");

      const master = getCountryMaster("IN");
      expect(master?.name).toBe("India");
      expect(master?.defaultTimezone).toBe("Asia/Kolkata");
    });

    it("resolves UAE organization timezone and currency accurately", () => {
      const mockOrgUAE = {
        country: "AE",
        defaultCurrency: "AED",
        defaultCurrencySymbol: "AED",
      };
      const curr = resolveOrganizationCurrency(mockOrgUAE);
      expect(curr.countryCode).toBe("AE");
      expect(curr.symbol).toBe("AED");

      const tz = getTimezoneForCountry(curr.countryCode);
      expect(tz).toBe("Asia/Dubai");

      const master = getCountryMaster("AE");
      expect(master?.name).toBe("United Arab Emirates");
      expect(master?.defaultTimezone).toBe("Asia/Dubai");
    });
  });

  describe("TimePickerInput Component Rendering", () => {
    it("renders the time picker input with clock icon and formatted time", () => {
      const html = renderToStaticMarkup(
        <TimePickerInput
          label="Start Time"
          value="03:00 PM"
          onChange={vi.fn()}
          timezoneLabel="Asia/Kolkata (IST - UTC+05:30)"
        />,
      );
      expect(html).toContain("03:00 PM");
      expect(html).toContain("schedule");
    });
  });
});

