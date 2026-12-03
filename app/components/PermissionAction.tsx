"use client";

import { ReactNode, useRef, useState } from "react";
import type { CrudAction } from "../../lib/rbac";
import { getPermissionDeniedTooltip } from "../lib/usePermissions";
import { GlobalTooltip } from "./GlobalTooltip";

interface PermissionActionProps {
  allowed: boolean;
  action: CrudAction;
  tooltip?: string;
  preferredSide?: "top" | "bottom";
  className?: string;
  children: ReactNode;
}

/**
 * Accessible tooltip & click-blocking wrapper for permission-gated UI actions.
 * Native HTML disabled buttons do not reliably trigger hover/focus tooltips,
 * so this wrapper provides keyboard-focusable hover/focus portal tooltips and
 * blocks pointer/keyboard activation when `allowed` is false.
 */
export function PermissionAction({
  allowed,
  action,
  tooltip,
  preferredSide = "top",
  className = "inline-flex",
  children,
}: PermissionActionProps) {
  const [isVisible, setIsVisible] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);

  if (allowed) {
    return <>{children}</>;
  }

  const message = tooltip || getPermissionDeniedTooltip(action);

  return (
    <span
      ref={wrapperRef}
      className={`${className} cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-black rounded-lg`}
      tabIndex={0}
      role="group"
      aria-disabled="true"
      aria-label={message}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
      onClickCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDownCapture={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <span className="pointer-events-none opacity-45 select-none inline-flex w-full">
        {children}
      </span>

      <GlobalTooltip
        content={message}
        open={isVisible}
        anchorEl={wrapperRef.current}
        preferredSide={preferredSide}
      />
    </span>
  );
}
