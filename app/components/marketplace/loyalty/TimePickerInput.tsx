"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";

/**
 * Parses time strings in 12-hour ("03:00 PM", "3pm", "3:00 PM")
 * or 24-hour ("15:00", "03:00") format.
 */
export function parseTimeString(timeStr: string): {
  hour12: number;
  minute: number;
  period: "AM" | "PM";
  time24: string;
  time12: string;
  totalMinutes: number;
} {
  const clean = (timeStr || "").trim().toUpperCase();
  const match12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  let h = 12;
  let m = 0;
  let p: "AM" | "PM" = "PM";

  if (match12) {
    h = parseInt(match12[1], 10);
    m = parseInt(match12[2], 10);
    if (match12[3]) {
      p = match12[3].toUpperCase() as "AM" | "PM";
    } else {
      p = h >= 12 ? "PM" : "AM";
      if (h > 12) h -= 12;
      if (h === 0) h = 12;
    }
  } else {
    const matchSimple = clean.match(/^(\d{1,2})\s*(AM|PM)?$/i);
    if (matchSimple) {
      h = parseInt(matchSimple[1], 10);
      m = 0;
      p = (matchSimple[2]?.toUpperCase() as "AM" | "PM") || "PM";
    }
  }

  if (h < 1) h = 12;
  if (h > 12) h = 12;
  if (m < 0 || m > 59) m = 0;

  let h24 = h;
  if (p === "PM" && h < 12) h24 = h + 12;
  if (p === "AM" && h === 12) h24 = 0;

  const totalMinutes = h24 * 60 + m;
  const time24 = `${String(h24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const time12 = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${p}`;

  return { hour12: h, minute: m, period: p, time24, time12, totalMinutes };
}

export function formatTime12(
  hour12: number,
  minute: number,
  period: "AM" | "PM",
): string {
  const h = hour12 < 1 ? 12 : hour12 > 12 ? 12 : hour12;
  const m = Math.max(0, Math.min(59, minute));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

/**
 * Calculates duration between two time strings, handling overnight rollovers.
 */
export function calculateDuration(
  startTime: string,
  endTime: string,
): {
  hours: number;
  minutes: number;
  text: string;
  isOvernight: boolean;
} {
  const start = parseTimeString(startTime);
  const end = parseTimeString(endTime);

  let diffMins = end.totalMinutes - start.totalMinutes;
  let isOvernight = false;

  if (diffMins < 0) {
    diffMins += 24 * 60;
    isOvernight = true;
  }

  const hours = Math.floor(diffMins / 60);
  const minutes = diffMins % 60;

  let text = "";
  if (hours > 0 && minutes > 0) {
    text = `Active for ${hours} hr ${minutes} min`;
  } else if (hours > 0) {
    text = `Active for ${hours} ${hours === 1 ? "hour" : "hours"}`;
  } else if (minutes > 0) {
    text = `Active for ${minutes} mins`;
  } else {
    text = `Active for 24 hours`;
  }

  if (isOvernight && diffMins > 0) {
    text += " (Overnight)";
  }

  return { hours, minutes, text, isOvernight };
}

interface TimePickerInputProps {
  label?: string;
  value: string;
  onChange: (val: string) => void;
  timezoneLabel?: string;
  id?: string;
  align?: "left" | "right";
  countryCode?: string;
  disabled?: boolean;
}

const COMMON_PRESETS = [
  { label: "Lunch", time: "12:00 PM" },
  { label: "Afternoon", time: "03:00 PM" },
  { label: "Dinner", time: "07:00 PM" },
  { label: "Late Night", time: "10:00 PM" },
  { label: "Closing", time: "11:30 PM" },
];

export function TimePickerInput({
  label = "",
  value,
  onChange,
  timezoneLabel,
  id,
  align = "left",
}: TimePickerInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const nativeInputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseTimeString(value), [value]);

  const [tempHour, setTempHour] = useState(parsed.hour12);
  const [tempMinute, setTempMinute] = useState(parsed.minute);
  const [tempPeriod, setTempPeriod] = useState<"AM" | "PM">(parsed.period);

  useEffect(() => {
    setTempHour(parsed.hour12);
    setTempMinute(parsed.minute);
    setTempPeriod(parsed.period);
  }, [parsed]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const commitTime = (h: number, m: number, p: "AM" | "PM") => {
    const formatted = formatTime12(h, m, p);
    onChange(formatted);
  };

  const handleHourSelect = (h: number) => {
    setTempHour(h);
    commitTime(h, tempMinute, tempPeriod);
  };

  const handleMinuteSelect = (m: number) => {
    setTempMinute(m);
    commitTime(tempHour, m, tempPeriod);
  };

  const handlePeriodSelect = (p: "AM" | "PM") => {
    setTempPeriod(p);
    commitTime(tempHour, tempMinute, p);
  };

  const handlePresetSelect = (presetTime: string) => {
    const p = parseTimeString(presetTime);
    setTempHour(p.hour12);
    setTempMinute(p.minute);
    setTempPeriod(p.period);
    onChange(p.time12);
  };

  const handleNativeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!val) return;
    const [h24Str, mStr] = val.split(":");
    let h24 = parseInt(h24Str, 10);
    const m = parseInt(mStr, 10);
    const p: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
    let h12 = h24 % 12;
    if (h12 === 0) h12 = 12;
    setTempHour(h12);
    setTempMinute(m);
    setTempPeriod(p);
    commitTime(h12, m, p);
  };

  return (
    <div ref={containerRef} className="relative flex items-center">
      {/* Clickable Time Input Display */}
      <button
        type="button"
        id={id}
        onClick={() => setIsOpen((prev) => !prev)}
        className="px-2.5 py-1.5 bg-white text-[#0c0a09] text-xs font-semibold rounded-lg border border-[#e7e5e4] hover:border-stone-400 focus:outline-none focus:border-[#0c0a09] shadow-2xs w-28 sm:w-29 flex items-center justify-between transition-colors cursor-pointer text-left"
        title={`Click to open clock picker (${parsed.time12})`}
      >
        <span>{parsed.time12}</span>
        <span
          className="material-symbols-outlined text-[16px] text-[#7a716b] hover:text-[#0c0a09] transition-colors"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => !prev);
          }}
        >
          schedule
        </span>
      </button>

      {/* Hidden Native Time Input for System Clock Trigger */}
      <input
        ref={nativeInputRef}
        type="time"
        value={parsed.time24}
        onChange={handleNativeChange}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* Floating Clock / Time Selector Popover */}
      {isOpen && (
        <div
          className={`absolute top-full ${
            align === "right" ? "right-0" : "left-0"
          } mt-2 w-72 bg-white rounded-xl shadow-2xl border border-stone-200/90 p-3.5 z-[999] flex flex-col gap-3 font-sans animate-in fade-in zoom-in-95 duration-100`}
        >
          {/* Popover Header */}
          <div className="flex items-center justify-between pb-2 border-b border-stone-100">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-stone-700">
                schedule
              </span>
              <span className="text-xs font-bold text-stone-900">
                {label} Clock
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="px-2 py-0.5 rounded bg-[#faf2ee] text-[#0c0a09] text-[10px] font-bold border border-[#e7e5e4]">
                {formatTime12(tempHour, tempMinute, tempPeriod)}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-5 h-5 rounded flex items-center justify-center text-stone-400 hover:text-stone-800 hover:bg-stone-100"
              >
                <span className="material-symbols-outlined text-[14px]">
                  close
                </span>
              </button>
            </div>
          </div>

          {/* AM / PM Segmented Control */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-100 rounded-lg">
            <button
              type="button"
              onClick={() => handlePeriodSelect("AM")}
              className={`py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                tempPeriod === "AM"
                  ? "bg-[#0c0a09] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-200/70"
              }`}
            >
              AM
            </button>
            <button
              type="button"
              onClick={() => handlePeriodSelect("PM")}
              className={`py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                tempPeriod === "PM"
                  ? "bg-[#0c0a09] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-200/70"
              }`}
            >
              PM
            </button>
          </div>

          {/* 12-Hour Clock Grid */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Hour
              </span>
              <span className="text-[10px] text-stone-400">12-hr format</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => {
                const isSelected = tempHour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => handleHourSelect(h)}
                    className={`h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? "bg-[#0c0a09] text-white font-bold shadow-xs scale-105"
                        : "bg-stone-50 text-stone-800 hover:bg-stone-100 border border-stone-200/60"
                    }`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minute Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Minute
              </span>
              <span className="text-[10px] text-stone-400">15-min intervals</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[0, 15, 30, 45].map((m) => {
                const isSelected = tempMinute === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleMinuteSelect(m)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? "bg-[#0c0a09] text-white font-bold shadow-xs"
                        : "bg-stone-50 text-stone-800 hover:bg-stone-100 border border-stone-200/60"
                    }`}
                  >
                    :{String(m).padStart(2, "0")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Restaurant Shift Presets */}
          <div className="pt-2 border-t border-stone-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1.5">
              Popular Restaurant Hours
            </span>
            <div className="flex flex-wrap gap-1">
              {COMMON_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handlePresetSelect(p.time)}
                  className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#faf2ee] text-stone-800 hover:bg-stone-200 border border-stone-200/70 transition-colors cursor-pointer"
                >
                  {p.label} ({p.time})
                </button>
              ))}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                if (nativeInputRef.current) {
                  try {
                    nativeInputRef.current.showPicker();
                  } catch {
                    nativeInputRef.current.focus();
                  }
                }
              }}
              className="text-[11px] text-[#7a716b] hover:text-[#0c0a09] underline font-medium cursor-pointer"
            >
              System Clock
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 rounded-md bg-[#0c0a09] text-white font-semibold text-xs hover:bg-neutral-800 shadow-2xs cursor-pointer"
            >
              Confirm
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

