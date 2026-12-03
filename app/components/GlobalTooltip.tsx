"use client";

import {
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export interface RectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface TooltipPositionResult {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

/**
 * Computes viewport-safe tooltip coordinates with offset, flip, and shift
 * collision avoidance so tooltips never clip or cause scrollbars.
 */
export function computeTooltipPosition({
  triggerRect,
  tooltipRect,
  viewportWidth,
  viewportHeight,
  preferredSide = "top",
  offset = 8,
  padding = 8,
}: {
  triggerRect: RectLike;
  tooltipRect: SizeLike;
  viewportWidth: number;
  viewportHeight: number;
  preferredSide?: "top" | "bottom";
  offset?: number;
  padding?: number;
}): TooltipPositionResult {
  const spaceAbove = triggerRect.top - padding;
  const spaceBelow = viewportHeight - triggerRect.bottom - padding;

  let placement: "top" | "bottom" = preferredSide;
  if (preferredSide === "top") {
    if (spaceAbove < tooltipRect.height + offset && spaceBelow > spaceAbove) {
      placement = "bottom";
    }
  } else {
    if (spaceBelow < tooltipRect.height + offset && spaceAbove > spaceBelow) {
      placement = "top";
    }
  }

  let top =
    placement === "top"
      ? triggerRect.top - tooltipRect.height - offset
      : triggerRect.bottom + offset;

  const maxTop = Math.max(padding, viewportHeight - tooltipRect.height - padding);
  top = Math.min(Math.max(padding, top), maxTop);

  let left = triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2;
  const maxLeft = Math.max(padding, viewportWidth - tooltipRect.width - padding);
  left = Math.min(Math.max(padding, left), maxLeft);

  return { top, left, placement };
}

interface GlobalTooltipProps {
  content: ReactNode;
  open: boolean;
  anchorEl: HTMLElement | null;
  preferredSide?: "top" | "bottom";
  maxWidthClass?: string;
}

/**
 * Portal-based global tooltip rendered into `document.body` with fixed viewport
 * positioning and automatic collision avoidance on scroll and resize.
 */
export function GlobalTooltip({
  content,
  open,
  anchorEl,
  preferredSide = "top",
  maxWidthClass = "max-w-[260px]",
}: GlobalTooltipProps) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<TooltipPositionResult | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!open || !anchorEl || !tooltipRef.current) return;
    const triggerRect = anchorEl.getBoundingClientRect();
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    const next = computeTooltipPosition({
      triggerRect,
      tooltipRect: {
        width: tooltipRect.width || 160,
        height: tooltipRect.height || 32,
      },
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      preferredSide,
    });
    setCoords(next);
  }, [open, anchorEl, preferredSide]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition, content]);

  useEffect(() => {
    if (!open) return;
    const handleUpdate = () => updatePosition();
    window.addEventListener("scroll", handleUpdate, true);
    window.addEventListener("resize", handleUpdate);
    return () => {
      window.removeEventListener("scroll", handleUpdate, true);
      window.removeEventListener("resize", handleUpdate);
    };
  }, [open, updatePosition]);

  if (!mounted || !open || !anchorEl || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      style={{
        position: "fixed",
        top: coords ? `${coords.top}px` : "-9999px",
        left: coords ? `${coords.left}px` : "-9999px",
        visibility: coords ? "visible" : "hidden",
      }}
      className={`pointer-events-none z-[99999] ${maxWidthClass} px-2.5 py-1.5 rounded-lg bg-[#141010] text-white text-[11px] font-medium leading-snug shadow-lg whitespace-normal break-words`}
    >
      {content}
    </div>,
    document.body
  );
}

interface TooltipWrapperProps {
  content: ReactNode;
  preferredSide?: "top" | "bottom";
  maxWidthClass?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Reusable hover/focus portal tooltip wrapper for informational tooltips.
 * Prevents clipping inside overflow-hidden/scrollable containers and avoids
 * creating unwanted horizontal or vertical scrollbars.
 */
export function TooltipWrapper({
  content,
  preferredSide = "top",
  maxWidthClass,
  className = "inline-flex items-center",
  children,
}: TooltipWrapperProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLSpanElement>(null);

  return (
    <span
      ref={triggerRef}
      className={className}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      <GlobalTooltip
        content={content}
        open={open}
        anchorEl={triggerRef.current}
        preferredSide={preferredSide}
        maxWidthClass={maxWidthClass}
      />
    </span>
  );
}
