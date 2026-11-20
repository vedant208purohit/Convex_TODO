"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  getDateFormatForCountry,
  getCountryMaster,
  getLocaleForCountry,
  getTimezoneForCountry,
} from "@/lib/constants/countries";

export interface DatePickerInputProps {
  mode: "dates" | "range";
  specificDates?: string[]; // ISO YYYY-MM-DD
  onSpecificDatesChange?: (dates: string[]) => void;
  dateRangeStart?: string; // ISO YYYY-MM-DD
  dateRangeEnd?: string; // ISO YYYY-MM-DD
  onDateRangeChange?: (range: { startDate: string; endDate: string }) => void;
  countryCode?: string;
  timezone?: string;
  className?: string;
}

/**
 * Format an ISO YYYY-MM-DD date string to the store's localized date format pattern from countries.ts
 * e.g., 2026-11-25 -> 25-11-2026 for India, 25/11/2026 for UAE, 11/25/2026 for US.
 */
export function formatIsoToCountryDate(
  isoDate: string,
  countryCode: string = "IN",
): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [yearStr, monthStr, dayStr] = parts;
  const day = dayStr.padStart(2, "0");
  const month = monthStr.padStart(2, "0");
  const year = yearStr;

  const pattern = getDateFormatForCountry(countryCode);
  switch (pattern) {
    case "DD-MM-YYYY":
      return `${day}-${month}-${year}`;
    case "DD/MM/YYYY":
      return `${day}/${month}/${year}`;
    case "MM/DD/YYYY":
      return `${month}/${day}/${year}`;
    case "YYYY-MM-DD":
      return `${year}-${month}-${day}`;
    case "DD.MM.YYYY":
      return `${day}.${month}.${year}`;
    default:
      return `${day}-${month}-${year}`;
  }
}

/**
 * Parse a localized date string back to ISO YYYY-MM-DD based on the store's date pattern.
 */
export function parseCountryDateToIso(
  dateStr: string,
  countryCode: string = "IN",
): string | null {
  if (!dateStr) return null;
  const clean = dateStr.trim();
  const pattern = getDateFormatForCountry(countryCode);

  let day = "";
  let month = "";
  let year = "";

  if (pattern === "YYYY-MM-DD") {
    const parts = clean.split("-");
    if (parts.length === 3) [year, month, day] = parts;
  } else if (pattern === "MM/DD/YYYY") {
    const parts = clean.split("/");
    if (parts.length === 3) [month, day, year] = parts;
  } else if (pattern === "DD/MM/YYYY") {
    const parts = clean.split("/");
    if (parts.length === 3) [day, month, year] = parts;
  } else if (pattern === "DD.MM.YYYY") {
    const parts = clean.split(".");
    if (parts.length === 3) [day, month, year] = parts;
  } else {
    // DD-MM-YYYY
    const parts = clean.split("-");
    if (parts.length === 3) [day, month, year] = parts;
  }

  if (day && month && year && year.length === 4) {
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return null;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function pad2(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

function toIsoString(year: number, month: number, day: number) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

export function DatePickerInput({
  mode,
  specificDates = [],
  onSpecificDatesChange,
  dateRangeStart = "",
  dateRangeEnd = "",
  onDateRangeChange,
  countryCode = "IN",
  timezone,
  className = "",
}: DatePickerInputProps) {
  const countryMaster = useMemo(() => getCountryMaster(countryCode) || getCountryMaster("IN")!, [countryCode]);
  const dateFormat = countryMaster.dateFormat || "DD-MM-YYYY";
  const storeTz = timezone || getTimezoneForCountry(countryCode);

  // Initialize view month based on active selections or today
  const today = useMemo(() => new Date(), []);
  const initialDate = useMemo(() => {
    if (mode === "dates" && specificDates.length > 0) {
      const first = specificDates[0].split("-");
      if (first.length === 3) {
        return new Date(parseInt(first[0], 10), parseInt(first[1], 10) - 1, 1);
      }
    }
    if (mode === "range" && dateRangeStart) {
      const parts = dateRangeStart.split("-");
      if (parts.length === 3) {
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
      }
    }
    return new Date(today.getFullYear(), today.getMonth(), 1);
  }, [mode, specificDates, dateRangeStart, today]);

  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  // Range selection temporary state for clicking
  const [rangeSelectingStart, setRangeSelectingStart] = useState<string | null>(null);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Calendar matrix calculation
  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Monday = 0, Sunday = 6
    const firstDayIndex = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const days: Array<{
      day: number;
      month: number;
      year: number;
      isCurrentMonth: boolean;
      iso: string;
    }> = [];

    // Leading days from previous month
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const m = viewMonth === 0 ? 11 : viewMonth - 1;
      const y = viewMonth === 0 ? viewYear - 1 : viewYear;
      days.push({
        day: d,
        month: m,
        year: y,
        isCurrentMonth: false,
        iso: toIsoString(y, m, d),
      });
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({
        day: d,
        month: viewMonth,
        year: viewYear,
        isCurrentMonth: true,
        iso: toIsoString(viewYear, viewMonth, d),
      });
    }

    // Trailing days into next month to complete row
    const remainder = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remainder; d++) {
      const m = viewMonth === 11 ? 0 : viewMonth + 1;
      const y = viewMonth === 11 ? viewYear + 1 : viewYear;
      days.push({
        day: d,
        month: m,
        year: y,
        isCurrentMonth: false,
        iso: toIsoString(y, m, d),
      });
    }

    return days;
  }, [viewYear, viewMonth]);

  // Click handler for a date cell
  const handleDayClick = (iso: string) => {
    if (mode === "dates") {
      const exists = specificDates.includes(iso);
      let updated: string[];
      if (exists) {
        updated = specificDates.filter((d) => d !== iso);
      } else {
        updated = [...specificDates, iso].sort();
      }
      onSpecificDatesChange?.(updated);
    } else {
      // Range mode
      if (!rangeSelectingStart) {
        // First click sets candidate start
        setRangeSelectingStart(iso);
      } else {
        // Second click completes range
        let start = rangeSelectingStart;
        let end = iso;
        if (start > end) {
          const temp = start;
          start = end;
          end = temp;
        }
        setRangeSelectingStart(null);
        onDateRangeChange?.({ startDate: start, endDate: end });
      }
    }
  };

  const handleRemoveSpecificDate = (iso: string) => {
    onSpecificDatesChange?.(specificDates.filter((d) => d !== iso));
  };

  const handleClearAll = () => {
    if (mode === "dates") {
      onSpecificDatesChange?.([]);
    } else {
      setRangeSelectingStart(null);
    }
  };

  // Quick holiday and restaurant presets
  const todayIso = toIsoString(today.getFullYear(), today.getMonth(), today.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tomorrowIso = toIsoString(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate());

  const applyPresetDate = (iso: string) => {
    if (mode === "dates") {
      if (!specificDates.includes(iso)) {
        onSpecificDatesChange?.([...specificDates, iso].sort());
      }
      const [y, m] = iso.split("-");
      setViewYear(parseInt(y, 10));
      setViewMonth(parseInt(m, 10) - 1);
    }
  };

  const applyRangePreset = (daysAhead: number) => {
    const end = new Date(today);
    end.setDate(today.getDate() + daysAhead);
    const endIso = toIsoString(end.getFullYear(), end.getMonth(), end.getDate());
    onDateRangeChange?.({ startDate: todayIso, endDate: endIso });
    setRangeSelectingStart(null);
  };

  const currentYear = today.getFullYear();

  return (
    <div
      className={`bg-[#faf2ee]/50 p-4 sm:p-5 rounded-xl border border-[#e7e5e4] flex flex-col gap-4 ${className}`}
    >
      {/* Header bar with Mode info & Centralized Country Date Format Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[#e7e5e4]">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b]">
            {mode === "dates" ? "Select Specific Calendar Dates" : "Select Campaign Date Range"}
          </span>
          <p className="text-xs text-[#5e5e5e] mt-0.5">
            {mode === "dates"
              ? "Click any calendar day to toggle it. Points apply only on selected dates."
              : "Select the starting and ending dates for this active loyalty bonus campaign."}
          </p>
        </div>

        {/* Centralized Regional Rules Badge from countries.ts */}
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-stone-100/90 border border-stone-200 text-[#0c0a09] text-[11px] self-start sm:self-auto shrink-0 font-medium">
          <span className="material-symbols-outlined text-[15px] text-stone-600">
            calendar_today
          </span>
          <span>
            Date Format: <strong className="font-bold">{dateFormat}</strong>
          </span>
          <span className="text-stone-400">•</span>
          <span className="text-stone-600">{countryMaster.name}</span>
        </div>
      </div>

      {/* Date Range Summary Header (when in range mode) */}
      {mode === "range" && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-[#e7e5e4]">
          <div className="flex items-center gap-2 sm:gap-3 flex-nowrap overflow-x-auto">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b] shrink-0">
              START DATE:
            </span>
            <div className="px-3 py-1.5 rounded-lg border border-[#e7e5e4] bg-stone-50 font-bold text-xs text-[#0c0a09] shrink-0">
              {dateRangeStart ? formatIsoToCountryDate(dateRangeStart, countryCode) : "Select on Calendar"}
            </div>

            <span className="text-xs font-bold text-[#7a716b] shrink-0 px-1">to</span>

            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b] shrink-0">
              END DATE:
            </span>
            <div className="px-3 py-1.5 rounded-lg border border-[#e7e5e4] bg-stone-50 font-bold text-xs text-[#0c0a09] shrink-0">
              {dateRangeEnd ? formatIsoToCountryDate(dateRangeEnd, countryCode) : "Select on Calendar"}
            </div>
          </div>

          {rangeSelectingStart && (
            <span className="text-xs text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200 font-medium">
              Click a second date on the calendar to finish range
            </span>
          )}
        </div>
      )}

      {/* Main Calendar View and Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Side: Calendar Month View */}
        <div className="lg:col-span-8 bg-white p-4 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col gap-3">
          {/* Month Navigation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous Month"
              className="w-8 h-8 rounded-lg border border-[#e7e5e4] hover:bg-stone-100 flex items-center justify-center transition-all cursor-pointer text-[#0c0a09]"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>

            <span className="text-sm font-bold text-[#0c0a09]">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next Month"
              className="w-8 h-8 rounded-lg border border-[#e7e5e4] hover:bg-stone-100 flex items-center justify-center transition-all cursor-pointer text-[#0c0a09]"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_right</span>
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 text-center border-b border-[#e7e5e4] pb-2">
            {WEEKDAY_NAMES.map((name) => (
              <span key={name} className="text-[11px] font-semibold text-[#7a716b]">
                {name}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarDays.map((item, idx) => {
              const isToday = item.iso === todayIso;

              let isSelected = false;
              let isInRange = false;

              if (mode === "dates") {
                isSelected = specificDates.includes(item.iso);
              } else {
                isSelected = item.iso === dateRangeStart || item.iso === dateRangeEnd || item.iso === rangeSelectingStart;
                if (dateRangeStart && dateRangeEnd && item.iso >= dateRangeStart && item.iso <= dateRangeEnd) {
                  isInRange = true;
                }
              }

              return (
                <button
                  key={`${item.iso}-${idx}`}
                  type="button"
                  onClick={() => handleDayClick(item.iso)}
                  className={`h-9 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center relative ${
                    isSelected
                      ? "bg-[#0c0a09] text-white shadow-xs z-10"
                      : isInRange
                        ? "bg-stone-100 text-[#0c0a09] rounded-none hover:bg-stone-200"
                        : item.isCurrentMonth
                          ? isToday
                            ? "border border-[#0c0a09] text-[#0c0a09] font-bold hover:bg-[#faf2ee]"
                            : "text-[#0c0a09] hover:bg-[#faf2ee]"
                          : "text-stone-300 hover:bg-stone-50"
                  }`}
                >
                  <span>{item.day}</span>
                  {isSelected && mode === "dates" && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side: Quick Presets & Selected Dates Summary */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          {/* Quick Presets */}
          <div className="bg-white p-3.5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b]">
              Quick Presets
            </span>

            {mode === "dates" ? (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPresetDate(todayIso)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Today</span>
                  <span className="text-[10px] text-stone-500 font-mono">
                    {formatIsoToCountryDate(todayIso, countryCode)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => applyPresetDate(tomorrowIso)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Tomorrow</span>
                  <span className="text-[10px] text-stone-500 font-mono">
                    {formatIsoToCountryDate(tomorrowIso, countryCode)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => applyPresetDate(`${currentYear}-12-25`)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Christmas Day</span>
                  <span className="text-[10px] text-stone-500 font-mono">25 Dec</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyPresetDate(`${currentYear}-12-31`)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>New Year's Eve</span>
                  <span className="text-[10px] text-stone-500 font-mono">31 Dec</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyPresetDate(`${currentYear + 1}-01-01`)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>New Year's Day</span>
                  <span className="text-[10px] text-stone-500 font-mono">01 Jan</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => applyRangePreset(7)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Next 7 Days</span>
                  <span className="text-[10px] text-stone-500 font-mono">+7d</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyRangePreset(14)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Next 14 Days</span>
                  <span className="text-[10px] text-stone-500 font-mono">+14d</span>
                </button>

                <button
                  type="button"
                  onClick={() => applyRangePreset(30)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Next 30 Days</span>
                  <span className="text-[10px] text-stone-500 font-mono">+30d</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const start = `${currentYear}-12-15`;
                    const end = `${currentYear + 1}-01-05`;
                    onDateRangeChange?.({ startDate: start, endDate: end });
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[#0c0a09] hover:bg-[#faf2ee] border border-transparent hover:border-[#e7e5e4] transition-all flex items-center justify-between"
                >
                  <span>Holiday Season</span>
                  <span className="text-[10px] text-stone-500 font-mono">15 Dec - 05 Jan</span>
                </button>
              </div>
            )}
          </div>

          {/* Selected Dates Chips (when in specific dates mode) */}
          {mode === "dates" && (
            <div className="bg-white p-3.5 rounded-xl border border-[#e7e5e4] shadow-xs flex flex-col gap-2.5 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#7a716b]">
                  Selected Dates ({specificDates.length})
                </span>
                {specificDates.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-[11px] text-[#7a716b] hover:text-rose-600 font-semibold cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {specificDates.length === 0 ? (
                <div className="py-4 text-center text-xs text-stone-400">
                  No dates chosen yet. Click any day on the calendar or click a preset above.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {specificDates.map((iso) => (
                    <span
                      key={iso}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0c0a09] text-white text-xs font-medium"
                    >
                      <span className="font-mono">{formatIsoToCountryDate(iso, countryCode)}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSpecificDate(iso)}
                        className="hover:text-stone-300 text-stone-400 cursor-pointer flex items-center"
                        title="Remove date"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
