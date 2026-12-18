"use client";

import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  type FormEvent,
  type ChangeEvent,
} from "react";
import { useRouter, useParams, usePathname } from "next/navigation";
import { useQuery, useMutation, useAction } from "convex/react";
import { PosShell } from "../../components/PosShell";
import { Toast, type ToastMessage } from "../../components/Toast";
import { usePermissions } from "../../lib/usePermissions";
import { PermissionAction } from "../../components/PermissionAction";
import { TooltipWrapper } from "../../components/GlobalTooltip";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  getCurrencyForCountry,
  formatCurrencyAmount,
} from "../../../lib/constants/countries";

// ==========================================
// PIXEL-PERFECT ICONS (PREST THEME)
// ==========================================

function EditPencilIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function PlusIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function ChevronDownIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function ChevronRightIcon({
  className = "w-3.5 h-3.5",
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function DragHandleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  );
}

function CloseIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function TrashIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

function CopyIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

function EyeIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function AlertTriangleIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function ImageIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function BoxIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

function VideoIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m22 8-6 4 6 4V8Z" />
      <rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
    </svg>
  );
}

function UploadIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function ClockIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function PowerIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
      <line x1="12" y1="2" x2="12" y2="12" />
    </svg>
  );
}

function InfoIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

function CheckIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function MoreVerticalIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

// Allergen Options
const ALLERGEN_OPTIONS = [
  { id: "Soy", name: "Soy", icon: "🫘" },
  { id: "Sulphite", name: "Sulphite", icon: "🧪" },
  { id: "Nuts", name: "Nuts", icon: "🥜" },
  { id: "Wheat", name: "Wheat", icon: "🌾" },
  { id: "Milk", name: "Milk", icon: "🥛" },
  { id: "Celery", name: "Celery", icon: "🥬" },
  { id: "Lupin", name: "Lupin", icon: "🌱" },
  { id: "Sesame", name: "Sesame", icon: "⚪" },
  { id: "Mustard", name: "Mustard", icon: "🫙" },
  { id: "Egg", name: "Egg", icon: "🥚" },
  { id: "Fish", name: "Fish", icon: "🐟" },
  { id: "Crustaceans", name: "Crustaceans", icon: "🦐" },
  { id: "Pork", name: "Pork", icon: "🥓" },
];

export interface ChildNutrient {
  id: string;
  name: string;
  quantity?: string;
  dailyValue?: string;
}

export interface NutrientItem {
  id: string;
  name: string;
  quantity?: string;
  dailyValue?: string;
  children?: ChildNutrient[];
}

function RichTextDescriptionEditor({
  value,
  onChange,
  placeholder = "Enter item description",
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isInternalChange = useRef(false);
  const [activeStates, setActiveStates] = useState({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    h1: false,
    h2: false,
    h3: false,
    orderedList: false,
    unorderedList: false,
    format: "normal",
  });

  useEffect(() => {
    if (isInternalChange.current) {
      isInternalChange.current = false;
      return;
    }
    if (editorRef.current && editorRef.current.innerHTML !== (value || "")) {
      editorRef.current.innerHTML = value || "";
    }
  }, [value]);

  const updateActiveStates = () => {
    if (!editorRef.current) return;
    try {
      const isBold = document.queryCommandState("bold");
      const isItalic = document.queryCommandState("italic");
      const isUnderline = document.queryCommandState("underline");
      const isStrike = document.queryCommandState("strikeThrough");
      const isOrdered = document.queryCommandState("insertOrderedList");
      const isUnordered = document.queryCommandState("insertUnorderedList");

      let currentBlock = "";
      try {
        currentBlock = (document.queryCommandValue("formatBlock") || "")
          .replace(/[<>]/g, "")
          .toLowerCase();
      } catch (e) {}

      // Fallback ancestor check
      const sel = window.getSelection();
      if (sel && sel.anchorNode && editorRef.current.contains(sel.anchorNode)) {
        let node: Node | null = sel.anchorNode;
        while (node && node !== editorRef.current) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const tag = (node as HTMLElement).tagName?.toLowerCase();
            if (tag === "h1" || tag === "h2" || tag === "h3") {
              currentBlock = tag;
              break;
            }
          }
          node = node.parentNode;
        }
      }

      const format =
        currentBlock === "h1"
          ? "h1"
          : currentBlock === "h2"
            ? "h2"
            : currentBlock === "h3"
              ? "h3"
              : "normal";

      setActiveStates({
        bold: isBold,
        italic: isItalic,
        underline: isUnderline,
        strike: isStrike,
        h1: format === "h1",
        h2: format === "h2",
        h3: format === "h3",
        orderedList: isOrdered,
        unorderedList: isUnordered,
        format,
      });
    } catch (e) {}
  };

  const focusEditor = () => {
    if (!editorRef.current) return;
    if (document.activeElement !== editorRef.current) {
      editorRef.current.focus();
    }
  };

  const notifyChange = () => {
    if (editorRef.current) {
      isInternalChange.current = true;
      onChange(editorRef.current.innerHTML);
      updateActiveStates();
    }
  };

  const exec = (command: string, arg?: string) => {
    focusEditor();
    try {
      document.execCommand(command, false, arg);
    } catch (e) {
      console.error("execCommand error:", e);
    }
    notifyChange();
  };

  const toggleHeading = (level: "h1" | "h2") => {
    focusEditor();
    try {
      if (activeStates[level]) {
        // Toggle off back to normal paragraph
        const success = document.execCommand("formatBlock", false, "<p>");
        if (!success) document.execCommand("formatBlock", false, "p");
      } else {
        // Toggle heading on
        const success = document.execCommand(
          "formatBlock",
          false,
          `<${level}>`,
        );
        if (!success) document.execCommand("formatBlock", false, level);
      }
    } catch (e) {
      try {
        document.execCommand("formatBlock", false, level);
      } catch (err) {}
    }
    notifyChange();
  };

  const handleFormatChange = (format: string) => {
    focusEditor();
    try {
      if (format === "h1") {
        document.execCommand("formatBlock", false, "<h1>") ||
          document.execCommand("formatBlock", false, "h1");
      } else if (format === "h2") {
        document.execCommand("formatBlock", false, "<h2>") ||
          document.execCommand("formatBlock", false, "h2");
      } else if (format === "h3") {
        document.execCommand("formatBlock", false, "<h3>") ||
          document.execCommand("formatBlock", false, "h3");
      } else {
        document.execCommand("formatBlock", false, "<p>") ||
          document.execCommand("formatBlock", false, "p");
      }
    } catch (e) {}
    notifyChange();
  };

  const handleInput = () => {
    if (editorRef.current) {
      isInternalChange.current = true;
      onChange(editorRef.current.innerHTML);
      updateActiveStates();
    }
  };

  return (
    <div className="space-y-2 font-sans">
      {/* Quill-style Toolbar matching prest design */}
      <div className="bg-[#fcfbfa] border border-[#e7e5e4] rounded-xl p-2.5 space-y-2 select-none shadow-2xs">
        {/* Row 1: Inline & Block Controls */}
        <div className="flex flex-wrap items-center gap-1 text-[#0c0a09]">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("bold");
            }}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors font-bold text-sm cursor-pointer ${
              activeStates.bold
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Bold"
          >
            B
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("italic");
            }}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors italic font-serif text-sm cursor-pointer ${
              activeStates.italic
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Italic"
          >
            I
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("underline");
            }}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors underline text-sm cursor-pointer ${
              activeStates.underline
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Underline"
          >
            U
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("strikeThrough");
            }}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors line-through text-sm cursor-pointer ${
              activeStates.strike
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Strikethrough"
          >
            S
          </button>

          <span className="w-px h-4 bg-[#e7e5e4] mx-1" />

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              toggleHeading("h1");
            }}
            className={`w-8 h-7 rounded flex items-center justify-center transition-colors font-bold text-xs cursor-pointer ${
              activeStates.h1
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Heading 1"
          >
            H<sub className="text-[9px]">1</sub>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              toggleHeading("h2");
            }}
            className={`w-8 h-7 rounded flex items-center justify-center transition-colors font-bold text-xs cursor-pointer ${
              activeStates.h2
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Heading 2"
          >
            H<sub className="text-[9px]">2</sub>
          </button>

          <span className="w-px h-4 bg-[#e7e5e4] mx-1" />

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("insertOrderedList");
            }}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors text-xs cursor-pointer ${
              activeStates.orderedList
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Numbered List"
          >
            <span className="font-mono text-[11px] leading-none">1≡</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("insertUnorderedList");
            }}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors text-xs cursor-pointer ${
              activeStates.unorderedList
                ? "bg-[#0c0a09] text-white"
                : "hover:bg-[#e7e5e4] text-[#0c0a09]"
            }`}
            title="Bullet List"
          >
            <span className="font-mono text-[11px] leading-none">•≡</span>
          </button>

          <span className="w-px h-4 bg-[#e7e5e4] mx-1" />

          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("outdent");
            }}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#e7e5e4] transition-colors text-xs cursor-pointer text-[#0c0a09]"
            title="Outdent"
          >
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="21" y1="4" x2="11" y2="4" />
              <line x1="21" y1="12" x2="11" y2="12" />
              <line x1="21" y1="20" x2="11" y2="20" />
              <polyline points="7 8 3 12 7 16" />
            </svg>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("indent");
            }}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#e7e5e4] transition-colors text-xs cursor-pointer text-[#0c0a09]"
            title="Indent"
          >
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="21" y1="4" x2="11" y2="4" />
              <line x1="21" y1="12" x2="11" y2="12" />
              <line x1="21" y1="20" x2="11" y2="20" />
              <polyline points="3 8 7 12 3 16" />
            </svg>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              handleFormatChange("normal");
            }}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-[#e7e5e4] transition-colors text-xs cursor-pointer text-[#0c0a09]"
            title="Paragraph"
          >
            ¶
          </button>
        </div>

        {/* Row 2: Heading Dropdown & Clean Format */}
        <div className="flex items-center gap-2 pt-1 border-t border-[#f0efed]">
          <div className="relative inline-flex items-center">
            <select
              value={activeStates.format}
              onChange={(e) => handleFormatChange(e.target.value)}
              className="bg-white border border-[#e7e5e4] rounded px-2.5 py-1 text-xs text-[#0c0a09] font-medium pr-6 focus:outline-none cursor-pointer"
            >
              <option value="normal">Normal</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
            </select>
          </div>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              exec("removeFormat");
              handleFormatChange("normal");
            }}
            className="px-2 py-1 hover:bg-[#e7e5e4] rounded text-xs font-semibold text-[#5e5e5e] hover:text-[#0c0a09] transition-colors flex items-center gap-1 cursor-pointer"
            title="Clear Formatting"
          >
            <span className="font-serif italic text-sm">T</span>
            <sub className="text-[9px]">x</sub>
          </button>
        </div>
      </div>

      {/* Editor Content Area */}
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        onBlur={handleInput}
        onKeyUp={updateActiveStates}
        onMouseUp={updateActiveStates}
        data-placeholder={placeholder}
        className="rich-text-editor w-full bg-white border border-[#e7e5e4] rounded-lg p-3.5 min-h-[110px] focus:outline-none focus:border-[#141010] focus:ring-1 focus:ring-[#141010] text-[#0c0a09] text-sm leading-relaxed overflow-y-auto"
      />
    </div>
  );
}

// Helper to strip HTML tags for plain text table/list previews
function stripHtml(html?: string): string {
  if (!html) return "";
  return html.replace(/<[^>]*>?/gm, "").trim();
}

// Dietary Item Types
const DIETARY_TYPES = [
  { id: "veg", label: "Vegetarian", icon: "🟢" },
  { id: "non_veg", label: "Non-Veg", icon: "🔴" },
  { id: "vegan", label: "Vegan", icon: "🌿" },
  { id: "jain", label: "Jain", icon: "🟡" },
  { id: "egg", label: "Contains Egg", icon: "🥚" },
];

// Helper to generate next copy name e.g. Vadapav(1), Vadapav(2)
function getNextDuplicateName(
  baseName: string,
  existingNames: string[],
): string {
  const match = baseName.match(/^(.*?)(?:\s*\(\d+\))?$/);
  const rootName = match && match[1] ? match[1].trim() : baseName;

  let counter = 1;
  let candidate = `${rootName}(${counter})`;
  while (existingNames.includes(candidate)) {
    counter++;
    candidate = `${rootName}(${counter})`;
  }
  return candidate;
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function MenuPage() {
  const organizations = useQuery(api.organizations.list);
  const organization = organizations?.[0] ?? null;

  // Tax & Currency Configuration
  const taxSettings = useQuery(
    api.taxation.getStoreTaxSettings,
    organization?._id ? { organizationId: organization._id } : "skip",
  );
  const taxGroups = useQuery(
    api.taxation.listTaxGroups,
    organization?._id ? { organizationId: organization._id } : "skip",
  );
  const taxComponents = useQuery(
    api.taxation.listTaxComponents,
    organization?._id ? { organizationId: organization._id } : "skip",
  );

  const currencySymbol =
    organization?.defaultCurrencySymbol ||
    (organization?.country
      ? getCurrencyForCountry(organization.country).symbol
      : undefined) ||
    taxSettings?.currencySymbol ||
    "$";

  // Multi-Menu Queries & Mutations
  const {
    canCreate: canCreateMenu,
    canUpdate: canUpdateMenu,
    canDelete: canDeleteMenu,
  } = usePermissions();
  const menus = useQuery(
    api.menu.listMenus,
    organization?._id ? { organizationId: organization._id } : "skip",
  );
  const createMenuMutation = useMutation(api.menu.createMenu);
  const updateMenuMutation = useMutation(api.menu.updateMenu);
  const setDefaultMenuMutation = useMutation(api.menu.setDefaultMenu);
  const deleteMenuMutation = useMutation(api.menu.deleteMenu);
  const seedSampleMenuMutation = useMutation(api.menu.seedSampleMenu);

  // Category Mutations
  const createCategoryMutation = useMutation(api.menu.createCategory);
  const updateCategoryMutation = useMutation(api.menu.updateCategory);
  const toggleCategoryPublishedMutation = useMutation(
    api.menu.toggleCategoryPublished,
  );
  const deleteCategoryMutation = useMutation(api.menu.deleteCategory);
  const reorderCategoriesMutation = useMutation(api.menu.reorderCategories);

  // Item Mutations & R2 Upload Actions
  const createItemMutation = useMutation(api.menu.createItem);
  const addCategoryItemMutation = useMutation(api.menu.addCategoryItem);
  const updateItemMutation = useMutation(api.menu.updateItem);
  const createAssetUpload = useAction(api.r2.createAssetUpload);
  const confirmAssetUpload = useAction(api.r2.confirmAssetUpload);
  const toggleItemAvailabilityMutation = useMutation(
    api.menu.toggleItemAvailability,
  );
  const toggleItemPublishedMutation = useMutation(api.menu.toggleItemPublished);
  const deleteItemMutation = useMutation(api.menu.deleteItem);
  const reorderCategoryItemsMutation = useMutation(
    api.menu.reorderCategoryItems,
  );
  const addExistingItemToCategoryMutation = useMutation(
    api.menu.addExistingItemToCategory,
  );
  const duplicateItemMutation = useMutation(api.menu.duplicateItem);
  const setItemUnavailabilityMutation = useMutation(
    api.menu.setItemUnavailability,
  );

  // Customization Mutations
  const createCustomizationMutation = useMutation(api.menu.createCustomization);
  const updateCustomizationMutation = useMutation(api.menu.updateCustomization);
  const deleteCustomizationMutation = useMutation(api.menu.deleteCustomization);
  const createCustomizationItemMutation = useMutation(
    api.menu.createCustomizationItem,
  );
  const updateCustomizationItemMutation = useMutation(
    api.menu.updateCustomizationItem,
  );
  const deleteCustomizationItemMutation = useMutation(
    api.menu.deleteCustomizationItem,
  );
  const duplicateCustomizationItemMutation = useMutation(
    api.menu.duplicateCustomizationItem,
  );
  const setCustomizationItemUnavailabilityMutation = useMutation(
    api.menu.setCustomizationItemUnavailability,
  );
  const reorderCustomizationItemsMutation = useMutation(
    api.menu.reorderCustomizationItems,
  );
  const reorderCustomizationsMutation = useMutation(
    api.menu.reorderCustomizations,
  );
  const copyCustomizationToItemMutation = useMutation(
    api.menu.copyCustomizationToItem,
  );

  // Dynamic Item Types from Convex itemTypes table
  const rawItemTypes = useQuery(
    api.menu.listItemTypes,
    organization?._id ? { organizationId: organization._id } : "skip",
  );
  const ensureItemTypesMutation = useMutation(api.menu.ensureDefaultItemTypes);

  // Chef Prep Preferences Queries & Mutations
  const masterChefPrepPreferences = useQuery(
    api.chefPrepPreferences.list,
    organization?._id ? { organizationId: organization._id } : "skip",
  );
  const updateItemPreferencesMutation = useMutation(
    api.chefPrepPreferences.updateItemPreferences,
  );
  const createPreferenceMutation = useMutation(api.chefPrepPreferences.create);

  useEffect(() => {
    if (
      organization?._id &&
      rawItemTypes !== undefined &&
      rawItemTypes.length === 0
    ) {
      ensureItemTypesMutation({ organizationId: organization._id }).catch(
        console.error,
      );
    }
  }, [organization?._id, rawItemTypes, ensureItemTypesMutation]);

  const availableItemTypes = useMemo(() => {
    let types: Array<{ id: string; name: string; label: string; icon: string }> = [];
    if (rawItemTypes && rawItemTypes.length > 0) {
      types = rawItemTypes.map((t) => ({
        id: t._id,
        name: t.name,
        label: t.name,
        icon:
          t.icon ||
          (t.name.toLowerCase().includes("non")
            ? "🔴"
            : t.name.toLowerCase().includes("vegan")
              ? "🌿"
              : t.name.toLowerCase().includes("jain")
                ? "🟡"
                : t.name.toLowerCase().includes("egg")
                  ? "🥚"
                  : "🟢"),
      }));
    } else {
      types = [
        { id: "veg", name: "Vegetarian", label: "Vegetarian", icon: "🟢" },
        { id: "non_veg", name: "Non-Veg", label: "Non-Veg", icon: "🔴" },
        { id: "vegan", name: "Vegan", label: "Vegan", icon: "🌿" },
        { id: "jain", name: "Jain", label: "Jain", icon: "🟡" },
        { id: "egg", name: "Contains Egg", label: "Contains Egg", icon: "🥚" },
      ];
    }
    if (organization?.isVeg) {
      types = types.filter((t) => {
        const lower = (t.name || t.label || t.id || "").toLowerCase();
        return !lower.includes("non") && !lower.includes("egg");
      });
    }
    return types;
  }, [rawItemTypes, organization?.isVeg]);

  // Standard Notification Toast State
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (
    message: string,
    type: "success" | "error" | "info" | "warning" = "success",
    subtext?: string,
  ) => {
    setToast({ message, type, subtext });
  };

  const router = useRouter();
  const params = useParams();
  const pathname = usePathname();

  const slug = useMemo(() => {
    if (!params?.slug) return [];
    if (Array.isArray(params.slug)) return params.slug;
    return [params.slug as string];
  }, [params?.slug]);

  // Derive route IDs from slug:
  // Supports:
  // 1) /menu/:menuId/category/:catId/item/:itemId/customization/:custId
  // 2) /menu/:menuId/add-item/:itemId
  // 3) /menu/category/:catId/item/:itemId/customization/:custId
  const parsedRoute = useMemo(() => {
    let menuId: Id<"menus"> | null = null;
    let categoryId: Id<"categories"> | null = null;
    let itemId: Id<"items"> | null = null;
    let customizationId: Id<"customizations"> | null = null;
    let isAddItem = false;
    let editItemId: Id<"items"> | null = null;

    if (!slug || slug.length === 0) {
      return {
        menuId,
        categoryId,
        itemId,
        customizationId,
        isAddItem,
        editItemId,
      };
    }

    let idx = 0;
    // Check if first segment is a menuId (not "category", "add-item", "add-category", "menu")
    if (
      slug[idx] !== "category" &&
      slug[idx] !== "add-item" &&
      slug[idx] !== "add-category"
    ) {
      if (slug[idx] === "menu" && slug[idx + 1]) {
        idx++;
      }
      menuId = slug[idx] as Id<"menus">;
      idx++;
    }

    if (idx < slug.length) {
      if (slug[idx] === "category" && slug[idx + 1]) {
        categoryId = slug[idx + 1] as Id<"categories">;
        idx += 2;
        if (idx < slug.length && slug[idx] === "item" && slug[idx + 1]) {
          itemId = slug[idx + 1] as Id<"items">;
          idx += 2;
          if (
            idx < slug.length &&
            slug[idx] === "customization" &&
            slug[idx + 1]
          ) {
            customizationId = slug[idx + 1] as Id<"customizations">;
            idx += 2;
          }
        }
      } else if (slug[idx] === "add-item") {
        isAddItem = true;
        if (slug[idx + 1]) {
          editItemId = slug[idx + 1] as Id<"items">;
        }
      }
    }

    return {
      menuId,
      categoryId,
      itemId,
      customizationId,
      isAddItem,
      editItemId,
    };
  }, [slug]);

  const routeMenuId = parsedRoute.menuId;
  const routeCategoryId = parsedRoute.categoryId;
  const routeItemId = parsedRoute.itemId;
  const routeCustomizationId = parsedRoute.customizationId;
  const isAddItemRoute = parsedRoute.isAddItem;
  const editItemIdFromRoute = parsedRoute.editItemId;

  const navigateToCategory = (
    catId?: Id<"categories"> | null,
    targetMenuId?: Id<"menus"> | null,
  ) => {
    const mId = targetMenuId || selectedMenuId || activeMenu?._id;
    if (mId && catId) {
      router.push(`/menu/${mId}/category/${catId}`);
    } else if (mId) {
      router.push(`/menu/${mId}`);
    } else if (catId) {
      router.push(`/menu/category/${catId}`);
    } else {
      router.push(`/menu`);
    }
  };

  const navigateToItem = (
    catId: Id<"categories">,
    itemId: Id<"items">,
    targetMenuId?: Id<"menus"> | null,
  ) => {
    const mId = targetMenuId || selectedMenuId || activeMenu?._id;
    if (mId) {
      router.push(`/menu/${mId}/category/${catId}/item/${itemId}`);
    } else {
      router.push(`/menu/category/${catId}/item/${itemId}`);
    }
  };

  const navigateToCustomization = (
    catId: Id<"categories">,
    itemId: Id<"items">,
    customizationId: Id<"customizations">,
    targetMenuId?: Id<"menus"> | null,
  ) => {
    const mId = targetMenuId || selectedMenuId || activeMenu?._id;
    if (mId) {
      router.push(
        `/menu/${mId}/category/${catId}/item/${itemId}/customization/${customizationId}`,
      );
    } else {
      router.push(
        `/menu/category/${catId}/item/${itemId}/customization/${customizationId}`,
      );
    }
  };

  const navigateToAddItem = (
    itemId?: Id<"items">,
    targetMenuId?: Id<"menus"> | null,
  ) => {
    const mId = targetMenuId || selectedMenuId || activeMenu?._id;
    if (mId) {
      if (itemId) {
        router.push(`/menu/${mId}/add-item/${itemId}`);
      } else {
        router.push(`/menu/${mId}/add-item`);
      }
    } else {
      if (itemId) {
        router.push(`/menu/add-item/${itemId}`);
      } else {
        router.push(`/menu/add-item`);
      }
    }
  };

  // Active Selections
  const [selectedMenuId, setSelectedMenuId] = useState<Id<"menus"> | null>(
    routeMenuId,
  );
  const [selectedCategoryId, setSelectedCategoryId] =
    useState<Id<"categories"> | null>(routeCategoryId);
  const [selectedItemId, setSelectedItemId] = useState<Id<"items"> | null>(
    routeItemId,
  );
  const [selectedCustomizationId, setSelectedCustomizationId] =
    useState<Id<"customizations"> | null>(routeCustomizationId);

  // Sync state with URL params (browser back / forward / deep link)
  useEffect(() => {
    if (routeMenuId !== null) {
      setSelectedMenuId(routeMenuId);
    }
    if (routeCategoryId !== null) {
      setSelectedCategoryId(routeCategoryId);
    }
    setSelectedItemId(routeItemId);
    setSelectedCustomizationId(routeCustomizationId);
    if (isAddItemRoute) {
      setIsAddItemOpen(true);
    } else if (isAddItemOpen && !isAddItemRoute) {
      setIsAddItemOpen(false);
    }
  }, [
    routeMenuId,
    routeCategoryId,
    routeItemId,
    routeCustomizationId,
    isAddItemRoute,
  ]);

  // Initialize Default Menu
  useEffect(() => {
    if (menus && menus.length > 0) {
      if (routeMenuId && menus.some((m) => m._id === routeMenuId)) {
        setSelectedMenuId(routeMenuId);
      } else if (
        !selectedMenuId ||
        !menus.some((m) => m._id === selectedMenuId)
      ) {
        const def = menus.find((m) => m.isDefault) || menus[0];
        setSelectedMenuId(def._id);
      }
    }
  }, [menus, selectedMenuId, routeMenuId]);

  const activeMenu = useMemo(() => {
    return menus?.find((m) => m._id === selectedMenuId) || menus?.[0] || null;
  }, [menus, selectedMenuId]);

  // Categories query
  const categories = useQuery(
    api.menu.listCategories,
    activeMenu?._id ? { menuId: activeMenu._id } : "skip",
  );

  // Initialize Default Category
  useEffect(() => {
    if (categories && categories.length > 0) {
      if (
        !selectedCategoryId ||
        !categories.some((c) => c._id === selectedCategoryId)
      ) {
        const defaultCatId = categories[0]._id;
        setSelectedCategoryId(defaultCatId);
        if (slug.length === 0 && activeMenu?._id) {
          router.replace(`/menu/${activeMenu._id}/category/${defaultCatId}`);
        } else if (slug.length === 1 && routeMenuId && activeMenu?._id) {
          router.replace(`/menu/${activeMenu._id}/category/${defaultCatId}`);
        }
      }
    } else if (categories && categories.length === 0) {
      setSelectedCategoryId(null);
    }
  }, [
    categories,
    selectedCategoryId,
    slug,
    router,
    activeMenu?._id,
    routeMenuId,
  ]);

  const activeCategory = useMemo(() => {
    return (
      categories?.find((c) => c._id === selectedCategoryId) ||
      categories?.[0] ||
      null
    );
  }, [categories, selectedCategoryId]);

  // Category Items query
  const rawCategoryItems = useQuery(
    api.menu.listCategoryItems,
    activeCategory?._id ? { categoryId: activeCategory._id } : "skip",
  );

  const categoryItems = useMemo(() => {
    if (!rawCategoryItems) return undefined;
    if (!organization?.isVeg) return rawCategoryItems;
    return rawCategoryItems.filter(({ item }) => {
      if (item.isVeg === false) return false;
      const dt = (item.dietaryType || "").toLowerCase();
      if (dt.includes("non") || dt.includes("egg")) return false;
      if (item.itemTypeIds && item.itemTypeIds.length > 0 && rawItemTypes) {
        const hasNonVegOrEgg = item.itemTypeIds.some((typeId: any) => {
          const matched = rawItemTypes.find((t) => t._id === typeId);
          if (matched) {
            const name = matched.name.toLowerCase();
            return name.includes("non") || name.includes("egg");
          }
          return false;
        });
        if (hasNonVegOrEgg) return false;
      }
      return true;
    });
  }, [rawCategoryItems, organization?.isVeg, rawItemTypes]);

  // Active selected item for customizations view
  const activeItem = useMemo(() => {
    if (!selectedItemId) return null;
    return (
      categoryItems?.find((ci) => ci.item._id === selectedItemId)?.item || null
    );
  }, [categoryItems, selectedItemId]);

  // Customizations for Active Item
  const itemCustomizations = useQuery(
    api.menu.listCustomizations,
    selectedItemId ? { itemId: selectedItemId } : "skip",
  );

  // Active selected customization for choices / options view
  const activeCustomization = useMemo(() => {
    if (!selectedCustomizationId) return null;
    return (
      itemCustomizations?.find((c) => c._id === selectedCustomizationId) || null
    );
  }, [itemCustomizations, selectedCustomizationId]);

  // Choice Item Search Query State
  const [choiceSearchQuery, setChoiceSearchQuery] = useState("");
  const [draggedChoiceIndex, setDraggedChoiceIndex] = useState<number | null>(
    null,
  );
  const [dragOverChoiceIndex, setDragOverChoiceIndex] = useState<number | null>(
    null,
  );
  const [draggedCustomizationIndex, setDraggedCustomizationIndex] = useState<
    number | null
  >(null);
  const [dragOverCustomizationIndex, setDragOverCustomizationIndex] = useState<
    number | null
  >(null);

  const filteredChoices = useMemo(() => {
    if (!activeCustomization?.items) return [];
    let items = activeCustomization.items;
    if (organization?.isVeg) {
      items = items.filter((c: any) => {
        if (c.isVeg === false) return false;
        const dt = (c.dietaryType || "").toLowerCase();
        if (dt.includes("non") || dt.includes("egg")) return false;
        return true;
      });
    }
    if (!choiceSearchQuery.trim()) return items;
    const q = choiceSearchQuery.toLowerCase();
    return items.filter(
      (c: any) =>
        c.name.toLowerCase().includes(q) ||
        (c.description && c.description.toLowerCase().includes(q)),
    );
  }, [activeCustomization, choiceSearchQuery, organization?.isVeg]);

  // All existing items for 'Add Existing Item' Drawer
  const allExistingItems = useQuery(
    api.menu.listAllItems,
    organization?._id
      ? {
          organizationId: organization._id,
          categoryId: activeCategory?._id,
        }
      : "skip",
  );

  // All existing customizations for 'Add Existing Customization' Drawer
  const allExistingCustomizations = useQuery(
    api.menu.listAllCustomizations,
    organization?._id
      ? {
          organizationId: organization._id,
          currentItemId: selectedItemId || undefined,
        }
      : "skip",
  );

  // Dropdown States
  const [isMenuDropdownOpen, setIsMenuDropdownOpen] = useState(false);
  const [isAddItemDropdownOpen, setIsAddItemDropdownOpen] = useState(false);
  const [isAddCustomizationDropdownOpen, setIsAddCustomizationDropdownOpen] =
    useState(false);

  // Drawer & Modal States
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [isEditMenuOpen, setIsEditMenuOpen] = useState(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [isAddExistingItemOpen, setIsAddExistingItemOpen] = useState(false);
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);

  // Customization Group Drawers & Modals
  const [isAddCustomizationOpen, setIsAddCustomizationOpen] = useState(false);
  const [isAddExistingCustomizationOpen, setIsAddExistingCustomizationOpen] =
    useState(false);
  const [selectedExistingCustomization, setSelectedExistingCustomization] =
    useState<any>(null);
  const [
    existingCustomizationSearchQuery,
    setExistingCustomizationSearchQuery,
  ] = useState("");
  const [isCopyingCustomization, setIsCopyingCustomization] = useState(false);
  const [existingCustomizationError, setExistingCustomizationError] = useState<
    string | null
  >(null);
  const [isEditCustomizationOpen, setIsEditCustomizationOpen] = useState(false);
  const [editingCustomization, setEditingCustomization] = useState<any>(null);
  const [isDeleteCustomizationOpen, setIsDeleteCustomizationOpen] =
    useState(false);
  const [targetDeleteCustomization, setTargetDeleteCustomization] =
    useState<any>(null);
  const [isDeletingCustomization, setIsDeletingCustomization] = useState(false);

  // Customization Choice (Item) Drawers & Modals
  const [isAddChoiceOpen, setIsAddChoiceOpen] = useState(false);
  const [isEditChoiceOpen, setIsEditChoiceOpen] = useState(false);
  const [editingChoice, setEditingChoice] = useState<any>(null);
  const [isDeleteChoiceOpen, setIsDeleteChoiceOpen] = useState(false);
  const [targetDeleteChoice, setTargetDeleteChoice] = useState<any>(null);
  const [isDeletingChoice, setIsDeletingChoice] = useState(false);

  // Change Unavailability Modal State
  const [isUnavailabilityModalOpen, setIsUnavailabilityModalOpen] =
    useState(false);
  const [targetUnavailabilityItem, setTargetUnavailabilityItem] =
    useState<any>(null);
  const [unavailabilityTargetType, setUnavailabilityTargetType] = useState<
    "item" | "choice"
  >("item");
  const [unavailabilityToggle, setUnavailabilityToggle] = useState(true);
  const [unavailabilityDuration, setUnavailabilityDuration] = useState<
    "12" | "24" | "48" | "custom"
  >("24");
  const [customDurationHours, setCustomDurationHours] = useState("72");
  const [isSavingUnavailability, setIsSavingUnavailability] = useState(false);

  // Duplicate Item Modal State
  const [isDuplicateItemModalOpen, setIsDuplicateItemModalOpen] =
    useState(false);
  const [targetDuplicateItem, setTargetDuplicateItem] = useState<any>(null);
  const [duplicateTargetType, setDuplicateTargetType] = useState<
    "item" | "choice"
  >("item");
  const [duplicateItemNewName, setDuplicateItemNewName] = useState("");
  const [isDuplicatingItem, setIsDuplicatingItem] = useState(false);

  // Delete Item Modal State
  const [isDeleteItemModalOpen, setIsDeleteItemModalOpen] = useState(false);
  const [targetDeleteItem, setTargetDeleteItem] = useState<any>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  // Delete Category Modal State
  const [isDeleteCategoryModalOpen, setIsDeleteCategoryModalOpen] =
    useState(false);
  const [targetDeleteCategory, setTargetDeleteCategory] = useState<any>(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);

  // Delete Menu Modal State
  const [isDeleteMenuModalOpen, setIsDeleteMenuModalOpen] = useState(false);
  const [targetDeleteMenu, setTargetDeleteMenu] = useState<any>(null);
  const [isDeletingMenu, setIsDeletingMenu] = useState(false);

  // Customization Form State
  const [customizationType, setCustomizationType] = useState<
    "AddOns" | "Preparations"
  >("AddOns");
  const [customizationName, setCustomizationName] = useState("");
  const [customizationDesc, setCustomizationDesc] = useState("");
  const [customizationRequired, setCustomizationRequired] = useState(false);
  const [customizationMaxSelected, setCustomizationMaxSelected] = useState(1);
  const [customizationPublished, setCustomizationPublished] = useState(true);
  const [isSavingCustomization, setIsSavingCustomization] = useState(false);

  // Choice Item Form State
  const [choiceName, setChoiceName] = useState("");
  const [choicePrice, setChoicePrice] = useState("0");
  const [choiceDescription, setChoiceDescription] = useState("");
  const [choiceIsAvailable, setChoiceIsAvailable] = useState(true);
  const [choiceDietaryType, setChoiceDietaryType] = useState<string>("veg");
  const [choiceShowQuantity, setChoiceShowQuantity] = useState(false);
  const [choiceQuantity, setChoiceQuantity] = useState("");
  const [choiceQuantityUnit, setChoiceQuantityUnit] = useState("g");
  const [choiceShowCalorie, setChoiceShowCalorie] = useState(false);
  const [choiceCalorie, setChoiceCalorie] = useState("");
  const [choiceCalorieMetric, setChoiceCalorieMetric] = useState("kcal");
  const [choiceIsGst, setChoiceIsGst] = useState(false);
  const [choiceSelectedTaxGroupId, setChoiceSelectedTaxGroupId] =
    useState<string>("");
  const [choiceTaxMode, setChoiceTaxMode] = useState<"inclusive" | "exclusive">(
    "inclusive",
  );
  const [isChoiceAdvancedOpen, setIsChoiceAdvancedOpen] = useState(false);
  const [isSavingChoice, setIsSavingChoice] = useState(false);

  // Active Tax Group resolved for choice tax calculations
  const resolvedChoiceTaxGroup = useMemo(() => {
    if (!taxGroups || taxGroups.length === 0) return null;
    if (choiceSelectedTaxGroupId === "none") return null;
    if (choiceSelectedTaxGroupId) {
      return taxGroups.find((g) => g._id === choiceSelectedTaxGroupId) || null;
    }
    return taxGroups.find((g) => g.isDefault) || null;
  }, [taxGroups, choiceSelectedTaxGroupId]);

  // Choice Tax Breakdown computation
  const choiceTaxBreakdown = useMemo(() => {
    const rawPrice = parseFloat(choicePrice || "0");
    if (isNaN(rawPrice) || rawPrice <= 0 || !choiceIsGst) {
      return null;
    }

    let components = (taxComponents || []).filter((c) =>
      resolvedChoiceTaxGroup?.componentIds?.includes(c._id),
    );

    const totalRate = components.reduce((sum, c) => sum + c.rate, 0) || 0;

    if (totalRate <= 0) {
      return {
        mode: choiceTaxMode,
        basePrice: rawPrice.toFixed(2),
        totalTax: "0.00",
        finalPrice: rawPrice.toFixed(2),
        totalRate: 0,
        components: [],
      };
    }

    if (choiceTaxMode === "inclusive") {
      const base = rawPrice / (1 + totalRate / 100);
      const totalTax = rawPrice - base;
      const computedComponents = components.map((c) => ({
        name: c.name,
        rate: c.rate,
        amount: ((base * c.rate) / 100).toFixed(2),
      }));
      return {
        mode: "inclusive" as const,
        basePrice: base.toFixed(2),
        totalTax: totalTax.toFixed(2),
        finalPrice: rawPrice.toFixed(2),
        totalRate,
        components: computedComponents,
      };
    } else {
      const base = rawPrice;
      const computedComponents = components.map((c) => ({
        name: c.name,
        rate: c.rate,
        amount: ((base * c.rate) / 100).toFixed(2),
      }));
      const totalTax = computedComponents.reduce(
        (sum, c) => sum + parseFloat(c.amount),
        0,
      );
      const finalPrice = base + totalTax;
      return {
        mode: "exclusive" as const,
        basePrice: base.toFixed(2),
        totalTax: totalTax.toFixed(2),
        finalPrice: finalPrice.toFixed(2),
        totalRate,
        components: computedComponents,
      };
    }
  }, [
    choicePrice,
    choiceIsGst,
    resolvedChoiceTaxGroup,
    taxComponents,
    choiceTaxMode,
  ]);

  // Menu Form State
  const [menuName, setMenuName] = useState("");
  const [menuDescription, setMenuDescription] = useState("");
  const [isCreatingMenu, setIsCreatingMenu] = useState(false);
  const [createMenuError, setCreateMenuError] = useState<string | null>(null);

  const [editMenuName, setEditMenuName] = useState("");
  const [editMenuDescription, setEditMenuDescription] = useState("");
  const [isSavingMenu, setIsSavingMenu] = useState(false);

  // Category Form State
  const [categoryName, setCategoryName] = useState("");
  const [categoryPublished, setCategoryPublished] = useState(true);
  const [editingCategory, setEditingCategory] = useState<any>(null);
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  // Item Form State (with International Tax Engine)
  const [editingItem, setEditingItem] = useState<any>(null);
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemIsVeg, setItemIsVeg] = useState(true);
  const [selectedDietaryType, setSelectedDietaryType] = useState("veg");

  const isDietaryTypeSelected = useCallback(
    (type: { id: string; name: string }) => {
      if (selectedDietaryType === type.id) return true;
      const sel = (selectedDietaryType || "").toLowerCase();
      const name = type.name.toLowerCase();
      if (sel === name) return true;
      if (
        (sel === "veg" || sel === "vegetarian") &&
        name.includes("veg") &&
        !name.includes("non") &&
        !name.includes("vegan")
      )
        return true;
      if (
        (sel === "non_veg" || sel === "non-veg" || sel === "nonveg") &&
        name.includes("non")
      )
        return true;
      if (sel === "vegan" && name.includes("vegan")) return true;
      if (sel === "jain" && name.includes("jain")) return true;
      if ((sel === "egg" || sel === "contains egg") && name.includes("egg"))
        return true;
      return false;
    },
    [selectedDietaryType],
  );

  // Keep dietary type normalized to veg if pure vegetarian restaurant is active
  useEffect(() => {
    if (organization?.isVeg) {
      const lower = (selectedDietaryType || "").toLowerCase();
      if (lower.includes("non") || lower.includes("egg")) {
        setSelectedDietaryType("veg");
      }
      const choiceLower = (choiceDietaryType || "").toLowerCase();
      if (choiceLower.includes("non") || choiceLower.includes("egg")) {
        setChoiceDietaryType("veg");
      }
    }
  }, [organization?.isVeg, selectedDietaryType, choiceDietaryType]);
  const [itemShowItemType, setItemShowItemType] = useState(true);
  const [itemIsSpicy, setItemIsSpicy] = useState(false);
  const [itemIsAvailable, setItemIsAvailable] = useState(true);
  const [itemShowQuantity, setItemShowQuantity] = useState(false);
  const [itemQuantity, setItemQuantity] = useState("");
  const [itemQuantityUnit, setItemQuantityUnit] = useState("g");
  const [itemMarkAsBestseller, setItemMarkAsBestseller] = useState(false);
  const [itemSkuNumber, setItemSkuNumber] = useState("");
  const [itemSelectedCategoryId, setItemSelectedCategoryId] = useState("");
  const [itemImageAssetId, setItemImageAssetId] = useState("");
  const [itemImageUrl, setItemImageUrl] = useState("");
  const [isUploadingItemImage, setIsUploadingItemImage] = useState(false);
  const itemFileInputRef = useRef<HTMLInputElement>(null);

  // 3D & Video state
  const [show3dAndroidUpload, setShow3dAndroidUpload] = useState(false);
  const [item3dAndroidAssetId, setItem3dAndroidAssetId] = useState("");
  const [item3dAndroidUrl, setItem3dAndroidUrl] = useState("");
  const [item3dAndroidFileName, setItem3dAndroidFileName] = useState("");
  const [isUploading3dAndroid, setIsUploading3dAndroid] = useState(false);
  const item3dAndroidInputRef = useRef<HTMLInputElement>(null);

  const [show3dIosUpload, setShow3dIosUpload] = useState(false);
  const [item3dIosAssetId, setItem3dIosAssetId] = useState("");
  const [item3dIosUrl, setItem3dIosUrl] = useState("");
  const [item3dIosFileName, setItem3dIosFileName] = useState("");
  const [isUploading3dIos, setIsUploading3dIos] = useState(false);
  const item3dIosInputRef = useRef<HTMLInputElement>(null);

  const [showVideoUpload, setShowVideoUpload] = useState(false);
  const [itemVideoAssetId, setItemVideoAssetId] = useState("");
  const [itemVideoUrl, setItemVideoUrl] = useState("");
  const [itemVideoFileName, setItemVideoFileName] = useState("");
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const itemVideoInputRef = useRef<HTMLInputElement>(null);

  // Lazy Media Preview Modal State (Zero upfront load overhead)
  const [mediaPreviewModal, setMediaPreviewModal] = useState<{
    type: "video" | "3d_android" | "3d_ios" | "image";
    url: string;
    title: string;
  } | null>(null);

  // Dynamically load Google <model-viewer> only on-demand when preview modal opens
  useEffect(() => {
    if (
      mediaPreviewModal?.type === "3d_android" &&
      typeof window !== "undefined"
    ) {
      if (!customElements.get("model-viewer")) {
        const script = document.createElement("script");
        script.type = "module";
        script.src =
          "https://ajax.googleapis.com/ajax/libs/model-viewer/3.4.0/model-viewer.min.js";
        document.head.appendChild(script);
      }
    }
  }, [mediaPreviewModal]);

  const [isSavingItem, setIsSavingItem] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);

  // Nutrition Information State (Configured during item edit)
  const [itemServingSize, setItemServingSize] = useState("");
  const [itemServing, setItemServing] = useState("");
  const [itemCaloriesPerServing, setItemCaloriesPerServing] = useState("");
  const [itemProtein, setItemProtein] = useState("");
  const [itemCarbs, setItemCarbs] = useState("");
  const [itemFat, setItemFat] = useState("");
  const [itemFiber, setItemFiber] = useState("");
  const [itemSugar, setItemSugar] = useState("");
  const [itemSodium, setItemSodium] = useState("");
  const [itemShowAllergens, setItemShowAllergens] = useState(false);
  const [itemSelectedAllergens, setItemSelectedAllergens] = useState<string[]>(
    [],
  );
  const [itemNutrients, setItemNutrients] = useState<NutrientItem[]>([]);
  const [newNutrientName, setNewNutrientName] = useState("");
  const [activeNutrientMenuId, setActiveNutrientMenuId] = useState<
    string | null
  >(null);
  const [editingNutrientId, setEditingNutrientId] = useState<string | null>(
    null,
  );
  const [editingNutrientName, setEditingNutrientName] = useState("");
  const [addingChildForNutrientId, setAddingChildForNutrientId] = useState<
    string | null
  >(null);
  const [childNutrientNameInput, setChildNutrientNameInput] = useState("");

  // Chef Prep Preferences State for Item Setup
  const [selectedChefPrepPrefIds, setSelectedChefPrepPrefIds] = useState<
    string[]
  >([]);
  const [isQuickCreatePrefOpen, setIsQuickCreatePrefOpen] = useState(false);
  const [quickCreatePrefName, setQuickCreatePrefName] = useState("");
  const [isSubmittingQuickPref, setIsSubmittingQuickPref] = useState(false);

  // Linked preferences query for active editing item
  const linkedItemPrefs = useQuery(
    api.chefPrepPreferences.getLinkedPreferencesForItem,
    editingItem?._id ? { itemId: editingItem._id } : "skip",
  );

  useEffect(() => {
    if (editingItem && linkedItemPrefs) {
      setSelectedChefPrepPrefIds(linkedItemPrefs.map((p) => p._id));
    }
  }, [editingItem?._id, linkedItemPrefs]);

  const handleToggleAllergen = (allergenName: string) => {
    setItemSelectedAllergens((prev) =>
      prev.includes(allergenName)
        ? prev.filter((a) => a !== allergenName)
        : [...prev, allergenName],
    );
  };

  const handleAddNutrient = () => {
    if (!newNutrientName.trim()) return;
    const newNutrient: NutrientItem = {
      id: `nut_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: newNutrientName.trim(),
      quantity: "",
      dailyValue: "",
      children: [],
    };
    setItemNutrients((prev) => [...prev, newNutrient]);
    setNewNutrientName("");
  };

  const handleUpdateNutrient = (
    id: string,
    field: "name" | "quantity" | "dailyValue",
    val: string,
  ) => {
    setItemNutrients((prev) =>
      prev.map((n) => (n.id === id ? { ...n, [field]: val } : n)),
    );
  };

  const handleRemoveNutrient = (id: string) => {
    setItemNutrients((prev) => prev.filter((n) => n.id !== id));
  };

  const handleAddChildNutrient = (parentId: string, childName: string) => {
    if (!childName.trim()) return;
    const newChild: ChildNutrient = {
      id: `child_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: childName.trim(),
      quantity: "",
      dailyValue: "",
    };
    setItemNutrients((prev) =>
      prev.map((n) =>
        n.id === parentId
          ? { ...n, children: [...(n.children || []), newChild] }
          : n,
      ),
    );
  };

  const handleUpdateChildNutrient = (
    parentId: string,
    childId: string,
    field: "name" | "quantity" | "dailyValue",
    val: string,
  ) => {
    setItemNutrients((prev) =>
      prev.map((n) => {
        if (n.id !== parentId) return n;
        return {
          ...n,
          children: (n.children || []).map((c) =>
            c.id === childId ? { ...c, [field]: val } : c,
          ),
        };
      }),
    );
  };

  const handleRemoveChildNutrient = (parentId: string, childId: string) => {
    setItemNutrients((prev) =>
      prev.map((n) => {
        if (n.id !== parentId) return n;
        return {
          ...n,
          children: (n.children || []).filter((c) => c.id !== childId),
        };
      }),
    );
  };

  // AI Assistant & Suggestions State
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiNameSuggestion, setAiNameSuggestion] = useState(
    "Truffle Umami Burger",
  );
  const [aiDescSuggestion, setAiDescSuggestion] = useState(
    "A decadent blend of wagyu beef, black truffle aioli, and aged gruyère on a toasted brioche bun.",
  );
  const [aiNutritionSuggestion, setAiNutritionSuggestion] = useState({
    calories: "520 kcal",
    protein: "24",
    carbs: "42",
    fat: "28",
  });
  const [aiCopiedKey, setAiCopiedKey] = useState<string | null>(null);

  const handleGenerateAiSuggestions = () => {
    setIsGeneratingAi(true);
    const baseName =
      itemName.trim() || activeCategory?.name || "Specialty Item";
    setTimeout(() => {
      if (
        baseName.toLowerCase().includes("vadapav") ||
        baseName.toLowerCase().includes("vada")
      ) {
        setAiNameSuggestion("Artisanal Spiced Vadapav");
        setAiDescSuggestion(
          "Crispy spiced potato dumpling encased in golden chickpea batter, served in a butter-toasted brioche pav with signature dry garlic chutney and mint relish.",
        );
        setAiNutritionSuggestion({
          calories: "290 kcal",
          protein: "7",
          carbs: "38",
          fat: "12",
        });
      } else if (baseName.toLowerCase().includes("burger")) {
        setAiNameSuggestion("Truffle Umami Burger");
        setAiDescSuggestion(
          "A decadent blend of premium patty, black truffle aioli, caramelized onions, and aged melted cheese on a toasted brioche bun.",
        );
        setAiNutritionSuggestion({
          calories: "520 kcal",
          protein: "24",
          carbs: "42",
          fat: "28",
        });
      } else if (baseName.toLowerCase().includes("pizza")) {
        setAiNameSuggestion("Charred Sourdough Margherita");
        setAiDescSuggestion(
          "Wood-fired 48-hour fermented sourdough crust topped with San Marzano tomatoes, fresh buffalo mozzarella, and fragrant sweet basil.",
        );
        setAiNutritionSuggestion({
          calories: "680 kcal",
          protein: "28",
          carbs: "78",
          fat: "22",
        });
      } else if (
        baseName.toLowerCase().includes("coffee") ||
        baseName.toLowerCase().includes("beverage") ||
        baseName.toLowerCase().includes("shake")
      ) {
        setAiNameSuggestion("Velvet Cold Brew Latte");
        setAiDescSuggestion(
          "Slow-steeped single-origin Arabica cold brew infused with organic oat milk and a touch of Madagascar vanilla bean.",
        );
        setAiNutritionSuggestion({
          calories: "140 kcal",
          protein: "4",
          carbs: "18",
          fat: "5",
        });
      } else {
        setAiNameSuggestion(`${baseName} Gourmet Supreme`);
        setAiDescSuggestion(
          `Signature chef-crafted ${baseName} prepared with premium fresh ingredients, balanced aromatic seasonings, and cooked to perfection.`,
        );
        setAiNutritionSuggestion({
          calories: "380 kcal",
          protein: "18",
          carbs: "32",
          fat: "14",
        });
      }
      setIsGeneratingAi(false);
    }, 450);
  };

  const handleCopyAiText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setAiCopiedKey(key);
    setTimeout(() => setAiCopiedKey(null), 1500);
  };

  // Tax Settings on Item Form
  const [itemIsGst, setItemIsGst] = useState(true);
  const [itemSelectedTaxGroupId, setItemSelectedTaxGroupId] =
    useState<string>("");
  const [itemTaxMode, setItemTaxMode] = useState<"inclusive" | "exclusive">(
    "inclusive",
  );

  // Add Existing Item State
  const [existingItemSearchQuery, setExistingItemSearchQuery] = useState("");
  const [selectedExistingItem, setSelectedExistingItem] = useState<any>(null);
  const [isAddingExistingItem, setIsAddingExistingItem] = useState(false);
  const [existingItemError, setExistingItemError] = useState<string | null>(
    null,
  );

  // Active Tax Group resolved for item tax calculations
  const resolvedTaxGroup = useMemo(() => {
    if (!taxGroups || taxGroups.length === 0) return null;
    if (itemSelectedTaxGroupId === "none") return null;
    if (itemSelectedTaxGroupId) {
      return taxGroups.find((g) => g._id === itemSelectedTaxGroupId) || null;
    }
    return taxGroups.find((g) => g.isDefault) || null;
  }, [taxGroups, itemSelectedTaxGroupId]);

  // Tax Breakdown computation
  const taxBreakdown = useMemo(() => {
    if (!itemIsGst) {
      return null;
    }

    const rawPrice = parseFloat(itemPrice || "0");
    const isDemo = isNaN(rawPrice) || rawPrice <= 0;
    const effectivePrice = isDemo ? 100 : rawPrice;

    let matchedComponents = (taxComponents || []).filter((c) =>
      resolvedTaxGroup?.componentIds?.includes(c._id),
    );

    const totalTaxRate =
      matchedComponents.reduce((sum, c) => sum + c.rate, 0) || 0;

    if (totalTaxRate === 0) {
      return {
        mode: itemTaxMode,
        isDemo,
        basePrice: effectivePrice.toFixed(2),
        totalTaxAmount: "0.00",
        finalPrice: effectivePrice.toFixed(2),
        components: [],
        totalRate: 0,
      };
    }

    if (itemTaxMode === "inclusive") {
      const basePrice = effectivePrice / (1 + totalTaxRate / 100);
      const totalTaxAmount = effectivePrice - basePrice;
      const componentSplits = matchedComponents.map((c) => ({
        name: c.name,
        code: c.code,
        rate: c.rate,
        amount: (basePrice * (c.rate / 100)).toFixed(2),
      }));

      return {
        mode: "inclusive" as const,
        isDemo,
        basePrice: basePrice.toFixed(2),
        totalTaxAmount: totalTaxAmount.toFixed(2),
        finalPrice: effectivePrice.toFixed(2),
        components: componentSplits,
        totalRate: totalTaxRate,
      };
    } else {
      const basePrice = effectivePrice;
      const componentSplits = matchedComponents.map((c) => ({
        name: c.name,
        code: c.code,
        rate: c.rate,
        amount: (basePrice * (c.rate / 100)).toFixed(2),
      }));
      const totalTaxAmount = componentSplits.reduce(
        (sum, c) => sum + parseFloat(c.amount),
        0,
      );
      const finalPrice = basePrice + totalTaxAmount;

      return {
        mode: "exclusive" as const,
        isDemo,
        basePrice: basePrice.toFixed(2),
        totalTaxAmount: totalTaxAmount.toFixed(2),
        finalPrice: finalPrice.toFixed(2),
        components: componentSplits,
        totalRate: totalTaxRate,
      };
    }
  }, [itemPrice, itemIsGst, resolvedTaxGroup, taxComponents, itemTaxMode]);

  // Auto seed demo menus if empty
  const handleSeedSample = async () => {
    if (!organization?._id) return;
    try {
      const menuId = await seedSampleMenuMutation({
        organizationId: organization._id,
      });
      setSelectedMenuId(menuId);
      showToast("Sample menu loaded successfully", "success");
    } catch (err: any) {
      console.error("Failed to seed sample menu:", err);
      showToast(err.message || "Failed to load sample menu", "error");
    }
  };

  // Drag & Drop Handlers
  const handleCategoryDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleCategoryDrop = async (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    const dragIndexStr = e.dataTransfer.getData("text/plain");
    if (!dragIndexStr || !categories) return;
    const dragIndex = parseInt(dragIndexStr, 10);
    if (dragIndex === dropIndex) return;

    const newCategories = [...categories];
    const [moved] = newCategories.splice(dragIndex, 1);
    newCategories.splice(dropIndex, 0, moved);

    const categoryIds = newCategories.map((c) => c._id);
    try {
      await reorderCategoriesMutation({ categoryIds });
      showToast("Category order updated successfully", "success");
    } catch (err: any) {
      console.error("Failed to reorder categories:", err);
      showToast(err.message || "Failed to reorder categories", "error");
    }
  };

  const handleItemDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleItemDrop = async (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    const dragIndexStr = e.dataTransfer.getData("text/plain");
    if (!dragIndexStr || !categoryItems) return;
    const dragIndex = parseInt(dragIndexStr, 10);
    if (dragIndex === dropIndex) return;

    const newCategoryItems = [...categoryItems];
    const [moved] = newCategoryItems.splice(dragIndex, 1);
    newCategoryItems.splice(dropIndex, 0, moved);

    const categoryItemIds = newCategoryItems.map((ci) => ci.categoryItemId);
    try {
      await reorderCategoryItemsMutation({ categoryItemIds });
      showToast("Item display order updated successfully", "success");
    } catch (err: any) {
      console.error("Failed to reorder items:", err);
      showToast(err.message || "Failed to reorder items", "error");
    }
  };

  // Create Menu
  const handleCreateMenuSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!organization?._id || !menuName.trim()) return;
    const trimmedName = menuName.trim();
    setIsCreatingMenu(true);
    setCreateMenuError(null);
    try {
      const newMenuId = await createMenuMutation({
        organizationId: organization._id,
        name: trimmedName,
        description: menuDescription.trim() || undefined,
      });
      setSelectedMenuId(newMenuId);
      setIsCreateMenuOpen(false);
      setMenuName("");
      setMenuDescription("");
      showToast(`Menu "${trimmedName}" created successfully`, "success");
    } catch (err: any) {
      setCreateMenuError(err.message || "Failed to create menu");
      showToast(err.message || "Failed to create menu", "error");
    } finally {
      setIsCreatingMenu(false);
    }
  };

  // Edit Menu
  const openEditMenuDrawer = () => {
    if (!activeMenu) return;
    setEditMenuName(activeMenu.name);
    setEditMenuDescription(activeMenu.description || "");
    setIsEditMenuOpen(true);
  };

  const handleEditMenuSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMenu?._id || !editMenuName.trim()) return;
    const trimmedName = editMenuName.trim();
    setIsSavingMenu(true);
    try {
      await updateMenuMutation({
        id: activeMenu._id,
        name: trimmedName,
        description: editMenuDescription.trim() || undefined,
      });
      setIsEditMenuOpen(false);
      showToast(`Menu "${trimmedName}" updated successfully`, "success");
    } catch (err: any) {
      console.error("Failed to update menu:", err);
      showToast(err.message || "Failed to update menu", "error");
    } finally {
      setIsSavingMenu(false);
    }
  };

  // Category Actions
  const handleSaveCategorySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!organization?._id || !activeMenu?._id || !categoryName.trim()) return;
    const trimmedName = categoryName.trim();
    setIsSavingCategory(true);
    try {
      if (editingCategory) {
        await updateCategoryMutation({
          id: editingCategory._id,
          name: trimmedName,
          published: categoryPublished,
        });
        showToast(`Category "${trimmedName}" updated successfully`, "success");
      } else {
        const newCatId = await createCategoryMutation({
          organizationId: organization._id,
          menuId: activeMenu._id,
          name: trimmedName,
        });
        setSelectedCategoryId(newCatId);
        showToast(`Category "${trimmedName}" created successfully`, "success");
      }
      setIsAddCategoryOpen(false);
      setEditingCategory(null);
      setCategoryName("");
      setCategoryPublished(true);
    } catch (err: any) {
      console.error("Failed to save category:", err);
      showToast(err.message || "Failed to save category", "error");
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleToggleCategory = async (
    e: React.MouseEvent,
    catId: Id<"categories">,
    currentPublished: boolean,
    catName?: string,
  ) => {
    e.stopPropagation();
    try {
      await toggleCategoryPublishedMutation({
        id: catId,
        published: !currentPublished,
      });
      const name = catName ? `Category "${catName}"` : "Category";
      showToast(
        `${name} ${!currentPublished ? "published" : "unpublished"} successfully`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to toggle category published status:", err);
      showToast(err.message || "Failed to update category status", "error");
    }
  };

  const handleOpenDeleteMenu = (menu: any) => {
    setTargetDeleteMenu(menu);
    setIsDeleteMenuModalOpen(true);
  };

  const handleConfirmDeleteMenu = async () => {
    if (!targetDeleteMenu?._id) return;
    const menuName = targetDeleteMenu.name || "Menu";
    setIsDeletingMenu(true);
    try {
      await deleteMenuMutation({ id: targetDeleteMenu._id });
      setSelectedMenuId(null);
      setIsDeleteMenuModalOpen(false);
      setTargetDeleteMenu(null);
      setIsEditMenuOpen(false);
      showToast(`Menu "${menuName}" deleted successfully`, "success");
    } catch (err: any) {
      console.error("Failed to delete menu:", err);
      showToast(err.message || "Failed to delete menu", "error");
    } finally {
      setIsDeletingMenu(false);
    }
  };

  const handleOpenDeleteCategory = (category: any) => {
    setTargetDeleteCategory(category);
    setIsDeleteCategoryModalOpen(true);
  };

  const handleConfirmDeleteCategory = async () => {
    if (!targetDeleteCategory?._id) return;
    const catName = targetDeleteCategory.name || "Category";
    setIsDeletingCategory(true);
    try {
      await deleteCategoryMutation({ id: targetDeleteCategory._id });
      if (selectedCategoryId === targetDeleteCategory._id) {
        setSelectedCategoryId(null);
      }
      setIsDeleteCategoryModalOpen(false);
      setTargetDeleteCategory(null);
      setIsAddCategoryOpen(false);
      setEditingCategory(null);
      showToast(`Category "${catName}" deleted successfully`, "success");
    } catch (err: any) {
      console.error("Failed to delete category:", err);
      showToast(err.message || "Failed to delete category", "error");
    } finally {
      setIsDeletingCategory(false);
    }
  };

  const handleDeleteCategory = async (
    e: React.MouseEvent,
    catId: Id<"categories">,
    name: string,
  ) => {
    e.stopPropagation();
    handleOpenDeleteCategory({ _id: catId, name });
  };

  // Open Add Item Mode
  const handleOpenAddNewItem = () => {
    setEditingItem(null);
    setItemName("");
    setItemPrice("");
    setItemDescription("");
    setItemIsVeg(true);
    setSelectedDietaryType("veg");
    setItemShowItemType(true);
    setItemIsSpicy(false);
    setItemIsAvailable(true);
    setItemShowQuantity(false);
    setItemQuantity("");
    setItemQuantityUnit("g");
    setItemIsGst(true);
    const defaultTg = taxGroups?.find((g) => g.isDefault);
    setItemSelectedTaxGroupId(defaultTg?._id || "none");
    setItemTaxMode(defaultTg?.taxMode || "inclusive");
    setItemMarkAsBestseller(false);
    setItemSkuNumber("");
    setItemSelectedCategoryId(activeCategory?._id || "");
    setItemImageAssetId("");
    setItemImageUrl("");
    if (itemFileInputRef.current) itemFileInputRef.current.value = "";
    setShow3dAndroidUpload(false);
    setItem3dAndroidAssetId("");
    setItem3dAndroidUrl("");
    setItem3dAndroidFileName("");
    if (item3dAndroidInputRef.current) item3dAndroidInputRef.current.value = "";
    setShow3dIosUpload(false);
    setItem3dIosAssetId("");
    setItem3dIosUrl("");
    setItem3dIosFileName("");
    if (item3dIosInputRef.current) item3dIosInputRef.current.value = "";
    setShowVideoUpload(false);
    setItemVideoAssetId("");
    setItemVideoUrl("");
    setItemVideoFileName("");
    if (itemVideoInputRef.current) itemVideoInputRef.current.value = "";
    setItemServingSize("");
    setItemServing("");
    setItemCaloriesPerServing("");
    setItemProtein("");
    setItemCarbs("");
    setItemFat("");
    setItemFiber("");
    setItemSugar("");
    setItemSodium("");
    setItemShowAllergens(false);
    setItemSelectedAllergens([]);
    setItemNutrients([]);
    setNewNutrientName("");
    setActiveNutrientMenuId(null);
    setEditingNutrientId(null);
    setAddingChildForNutrientId(null);
    setSelectedChefPrepPrefIds([]);
    setItemError(null);
    setIsAddItemOpen(true);
    setIsAddItemDropdownOpen(false);
  };

  // Open Edit Item Mode
  const handleOpenEditItem = (item: any) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemPrice((item.price / 100).toFixed(2));
    setItemDescription(item.description || "");
    setItemIsVeg(organization?.isVeg ? true : (item.isVeg ?? true));
    let initialDietary = "veg";
    if (item.itemTypeIds && item.itemTypeIds.length > 0) {
      initialDietary = item.itemTypeIds[0];
    } else if (item.dietaryType) {
      initialDietary = item.dietaryType;
    } else {
      initialDietary = item.isVeg === false ? "non_veg" : "veg";
    }
    if (organization?.isVeg) {
      const lower = String(initialDietary || "").toLowerCase();
      if (lower.includes("non") || lower.includes("egg") || item.isVeg === false) {
        initialDietary = "veg";
      }
    }
    setSelectedDietaryType(initialDietary);
    setItemShowItemType(item.showItemType ?? true);
    setItemIsSpicy(item.isSpicy ?? false);
    setItemIsAvailable(item.isAvailable ?? true);
    setItemShowQuantity(item.showQuantity ?? false);
    setItemQuantity(item.quantity ? String(item.quantity) : "");
    setItemQuantityUnit(item.quantityUnit || "g");
    setItemIsGst(item.isGst ?? true);
    const defaultTg = taxGroups?.find((g) => g.isDefault);
    setItemSelectedTaxGroupId(item.taxGroupId || defaultTg?._id || "none");
    setItemTaxMode(item.taxMode || defaultTg?.taxMode || "inclusive");
    setItemMarkAsBestseller(item.markAsBestseller ?? false);
    setItemSkuNumber(item.skuNumber || "");
    setItemSelectedCategoryId(activeCategory?._id || "");
    setItemImageAssetId(item.imageAssetId || "");
    setItemImageUrl(item.imageUrl || "");
    if (itemFileInputRef.current) itemFileInputRef.current.value = "";

    const has3dAndroid = Boolean(
      item.threeDModelAssetId || item.threeDModelUrl,
    );
    setShow3dAndroidUpload(has3dAndroid);
    setItem3dAndroidAssetId(item.threeDModelAssetId || "");
    setItem3dAndroidUrl(item.threeDModelUrl || "");
    setItem3dAndroidFileName(item.threeDModelUrl ? "3D Model (Android)" : "");
    if (item3dAndroidInputRef.current) item3dAndroidInputRef.current.value = "";

    const has3dIos = Boolean(
      item.threeDModelIosAssetId || item.threeDModelIosUrl,
    );
    setShow3dIosUpload(has3dIos);
    setItem3dIosAssetId(item.threeDModelIosAssetId || "");
    setItem3dIosUrl(item.threeDModelIosUrl || "");
    setItem3dIosFileName(item.threeDModelIosUrl ? "3D Model (iOS)" : "");
    if (item3dIosInputRef.current) item3dIosInputRef.current.value = "";

    const hasVideo = Boolean(item.videoAssetId || item.videoUrl);
    setShowVideoUpload(hasVideo);
    setItemVideoAssetId(item.videoAssetId || "");
    setItemVideoUrl(item.videoUrl || "");
    setItemVideoFileName(item.videoUrl ? "Video File" : "");
    if (itemVideoInputRef.current) itemVideoInputRef.current.value = "";

    setItemServingSize(item.servingSize || "");
    setItemServing(item.serving ? String(item.serving) : "");
    setItemCaloriesPerServing(item.caloriesPerServing || item.calorie || "");
    setItemProtein(item.protein || "");
    setItemCarbs(item.carbs || "");
    setItemFat(item.fat || "");
    setItemFiber(item.fiber || "");
    setItemSugar(item.sugar || "");
    setItemSodium(item.sodium || "");
    setItemShowAllergens(item.showAllergenContents ?? false);
    setItemSelectedAllergens(item.allergens || []);
    setItemNutrients(item.nutrients || []);
    setNewNutrientName("");
    setActiveNutrientMenuId(null);
    setEditingNutrientId(null);
    setAddingChildForNutrientId(null);
    const initialPrefIds = (item.chefPrepPreferences || [])
      .map((p: any) => p._id || p.id || p.preferenceId)
      .filter(Boolean);
    setSelectedChefPrepPrefIds(initialPrefIds);
    setItemError(null);
    setIsAddItemOpen(true);
  };

  const compressImageForUpload = async (file: File): Promise<File> => {
    if (
      !file.type.startsWith("image/") ||
      file.type.includes("svg") ||
      file.size < 150 * 1024
    ) {
      return file;
    }
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const MAX_DIMENSION = 1200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_DIMENSION) {
              height = Math.round((height * MAX_DIMENSION) / width);
              width = MAX_DIMENSION;
            }
          } else {
            if (height > MAX_DIMENSION) {
              width = Math.round((width * MAX_DIMENSION) / height);
              height = MAX_DIMENSION;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(file);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);

          const outputFormat =
            file.type === "image/png" ? "image/png" : "image/jpeg";
          canvas.toBlob(
            (blob) => {
              if (!blob || blob.size >= file.size) {
                resolve(file);
                return;
              }
              const cleanName =
                file.name.replace(/\.[^/.]+$/, "") +
                (outputFormat === "image/jpeg" ? ".jpg" : ".png");
              const optimizedFile = new File([blob], cleanName, {
                type: outputFormat,
                lastModified: Date.now(),
              });
              resolve(optimizedFile);
            },
            outputFormat,
            0.85,
          );
        };
        img.onerror = () => resolve(file);
        img.src = e.target?.result as string;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  const handleItemImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!organization?._id) {
      setItemError("Organization not found. Please refresh the page.");
      return;
    }

    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setItemError(
        "Invalid file format. Only JPG, PNG, and WEBP files are allowed.",
      );
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setItemError("File size exceeds 25MB limit.");
      return;
    }

    setItemError(null);
    setIsUploadingItemImage(true);

    try {
      const processedFile = await compressImageForUpload(file);
      const effectiveContentType = processedFile.type || "image/jpeg";

      const uploadResult = await createAssetUpload({
        assetType: "menu_image",
        fileName: processedFile.name,
        contentType: effectiveContentType,
        fileSize: processedFile.size,
        organizationId: organization._id,
      });

      const putResult = await fetch(uploadResult.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": effectiveContentType },
        body: processedFile,
      });

      if (!putResult.ok) {
        throw new Error(
          `Failed to upload item image (Status: ${putResult.status})`,
        );
      }

      await confirmAssetUpload({
        assetId: uploadResult.assetId,
      });

      setItemImageAssetId(uploadResult.assetId);
      setItemImageUrl(URL.createObjectURL(processedFile));
      showToast("Item image uploaded successfully", "success");
    } catch (err: any) {
      setItemError(err?.message || "Failed to upload item image.");
      showToast(err?.message || "Failed to upload item image", "error");
    } finally {
      setIsUploadingItemImage(false);
    }
  };

  const handleItem3dAndroidUpload = async (
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!organization?._id) {
      setItemError("Organization not found. Please refresh the page.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setItemError("File size exceeds 100MB limit.");
      return;
    }

    setItemError(null);
    setIsUploading3dAndroid(true);

    try {
      const isGltf = file.name.toLowerCase().endsWith(".gltf");
      const effectiveContentType = isGltf
        ? "model/gltf+json"
        : "model/gltf-binary";

      const uploadResult = await createAssetUpload({
        assetType: "menu_3d_model",
        fileName: file.name,
        contentType: effectiveContentType,
        fileSize: file.size,
        organizationId: organization._id,
      });

      const putResult = await fetch(uploadResult.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": effectiveContentType },
        body: file,
      });

      if (!putResult.ok) {
        throw new Error(
          `Failed to upload 3D model (Status: ${putResult.status})`,
        );
      }

      await confirmAssetUpload({
        assetId: uploadResult.assetId,
      });

      setItem3dAndroidAssetId(uploadResult.assetId);
      setItem3dAndroidUrl(URL.createObjectURL(file));
      setItem3dAndroidFileName(file.name);
      showToast("3D model (Android) uploaded successfully", "success");
    } catch (err: any) {
      setItemError(err?.message || "Failed to upload 3D model (Android).");
      showToast(err?.message || "Failed to upload 3D model (Android)", "error");
    } finally {
      setIsUploading3dAndroid(false);
    }
  };

  const handleItem3dIosUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!organization?._id) {
      setItemError("Organization not found. Please refresh the page.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setItemError("File size exceeds 100MB limit.");
      return;
    }

    setItemError(null);
    setIsUploading3dIos(true);

    try {
      const effectiveContentType = "model/vnd.usdz+zip";

      const uploadResult = await createAssetUpload({
        assetType: "menu_3d_model_ios",
        fileName: file.name,
        contentType: effectiveContentType,
        fileSize: file.size,
        organizationId: organization._id,
      });

      const putResult = await fetch(uploadResult.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": effectiveContentType },
        body: file,
      });

      if (!putResult.ok) {
        throw new Error(
          `Failed to upload 3D model iOS (Status: ${putResult.status})`,
        );
      }

      await confirmAssetUpload({
        assetId: uploadResult.assetId,
      });

      setItem3dIosAssetId(uploadResult.assetId);
      setItem3dIosUrl(URL.createObjectURL(file));
      setItem3dIosFileName(file.name);
      showToast("3D model (iOS) uploaded successfully", "success");
    } catch (err: any) {
      setItemError(err?.message || "Failed to upload 3D model (iOS).");
      showToast(err?.message || "Failed to upload 3D model (iOS)", "error");
    } finally {
      setIsUploading3dIos(false);
    }
  };

  const handleItemVideoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!organization?._id) {
      setItemError("Organization not found. Please refresh the page.");
      return;
    }

    if (file.size > 200 * 1024 * 1024) {
      setItemError("File size exceeds 200MB limit.");
      return;
    }

    setItemError(null);
    setIsUploadingVideo(true);

    try {
      const lowerName = file.name.toLowerCase();
      const effectiveContentType = lowerName.endsWith(".mov")
        ? "video/quicktime"
        : lowerName.endsWith(".webm")
          ? "video/webm"
          : file.type && file.type !== "application/octet-stream"
            ? file.type
            : "video/mp4";

      const uploadResult = await createAssetUpload({
        assetType: "menu_video",
        fileName: file.name,
        contentType: effectiveContentType,
        fileSize: file.size,
        organizationId: organization._id,
      });

      const putResult = await fetch(uploadResult.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": effectiveContentType },
        body: file,
      });

      if (!putResult.ok) {
        throw new Error(`Failed to upload video (Status: ${putResult.status})`);
      }

      await confirmAssetUpload({
        assetId: uploadResult.assetId,
      });

      setItemVideoAssetId(uploadResult.assetId);
      setItemVideoUrl(URL.createObjectURL(file));
      setItemVideoFileName(file.name);
      showToast("Video uploaded successfully", "success");
    } catch (err: any) {
      setItemError(err?.message || "Failed to upload video.");
      showToast(err?.message || "Failed to upload video", "error");
    } finally {
      setIsUploadingVideo(false);
    }
  };

  // Save Item Submit
  const handleSaveItemSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!organization?._id || !itemName.trim() || !itemPrice) {
      setItemError("Please provide an item name and price.");
      return;
    }

    const priceNum = parseFloat(itemPrice);
    if (isNaN(priceNum) || priceNum < 0) {
      setItemError("Please enter a valid price.");
      return;
    }

    const priceCents = Math.round(priceNum * 100);
    const targetCatId = (itemSelectedCategoryId ||
      activeCategory?._id) as Id<"categories">;

    if (!targetCatId && !editingItem) {
      setItemError("Please select or create a category first.");
      return;
    }

    setIsSavingItem(true);
    setItemError(null);

    const trimmedItemName = itemName.trim();
    try {
      const isVegBool = (() => {
        if (organization?.isVeg) return true;
        const matchedType = availableItemTypes.find((t) =>
          isDietaryTypeSelected(t),
        );
        const name = (
          matchedType?.name ||
          selectedDietaryType ||
          ""
        ).toLowerCase();
        if (name.includes("non") || name.includes("egg")) return false;
        return true;
      })();

      const matchedTypeObj = availableItemTypes.find((t) =>
        isDietaryTypeSelected(t),
      );
      const itemTypeIdsToSave =
        matchedTypeObj && matchedTypeObj.id && matchedTypeObj.id.length > 10
          ? [matchedTypeObj.id as Id<"itemTypes">]
          : undefined;

      const effectiveTaxGroupId =
        itemSelectedTaxGroupId === "none"
          ? undefined
          : ((itemSelectedTaxGroupId ||
              resolvedTaxGroup?._id ||
              undefined) as Id<"taxGroups"> | undefined);

      if (editingItem) {
        await updateItemMutation({
          id: editingItem._id,
          name: trimmedItemName,
          price: priceCents,
          description: itemDescription.trim() || undefined,
          isVeg: isVegBool,
          itemTypeIds: itemTypeIdsToSave,
          isSpicy: itemIsSpicy,
          showItemType: itemShowItemType,
          showQuantity: itemShowQuantity,
          quantity:
            itemShowQuantity && itemQuantity
              ? parseFloat(itemQuantity)
              : undefined,
          quantityUnit: itemShowQuantity ? itemQuantityUnit : undefined,
          isGst: itemIsGst,
          taxGroupId: effectiveTaxGroupId,
          taxMode: itemTaxMode,
          markAsBestseller: itemMarkAsBestseller,
          isAvailable: itemIsAvailable,
          servingSize: itemServingSize.trim() || undefined,
          serving: itemServing ? parseFloat(itemServing) : undefined,
          caloriesPerServing: itemCaloriesPerServing.trim() || undefined,
          calorie: itemCaloriesPerServing.trim() || undefined,
          protein: itemProtein.trim() || undefined,
          carbs: itemCarbs.trim() || undefined,
          fat: itemFat.trim() || undefined,
          fiber: itemFiber.trim() || undefined,
          sugar: itemSugar.trim() || undefined,
          sodium: itemSodium.trim() || undefined,
          showAllergenContents: itemShowAllergens,
          allergens: itemSelectedAllergens,
          nutrients: itemNutrients,
          imageAssetId: itemImageAssetId
            ? (itemImageAssetId as Id<"organization_assets">)
            : null,
          threeDModelAssetId:
            show3dAndroidUpload && item3dAndroidAssetId
              ? (item3dAndroidAssetId as Id<"organization_assets">)
              : null,
          threeDModelIosAssetId:
            show3dIosUpload && item3dIosAssetId
              ? (item3dIosAssetId as Id<"organization_assets">)
              : null,
          videoAssetId:
            showVideoUpload && itemVideoAssetId
              ? (itemVideoAssetId as Id<"organization_assets">)
              : null,
        });

        // Persist Chef Prep Preferences for editing item
        await updateItemPreferencesMutation({
          organizationId: organization._id,
          itemId: editingItem._id,
          preferenceIds: selectedChefPrepPrefIds as Id<"chefPrepPreferences">[],
        });

        showToast(`Item "${trimmedItemName}" updated successfully`, "success");
      } else {
        const newItemId = await createItemMutation({
          organizationId: organization._id,
          name: trimmedItemName,
          price: priceCents,
          description: itemDescription.trim() || undefined,
          isVeg: isVegBool,
          itemTypeIds: itemTypeIdsToSave,
          isSpicy: itemIsSpicy,
          showItemType: itemShowItemType,
          isAvailable: itemIsAvailable,
          isGst: itemIsGst,
          taxGroupId: effectiveTaxGroupId,
          taxMode: itemTaxMode,
          showQuantity: itemShowQuantity,
          quantity:
            itemShowQuantity && itemQuantity
              ? parseFloat(itemQuantity)
              : undefined,
          quantityUnit: itemShowQuantity ? itemQuantityUnit : undefined,
          skuNumber: itemSkuNumber.trim() || undefined,
          markAsBestseller: itemMarkAsBestseller,
          servingSize: itemServingSize.trim() || undefined,
          serving: itemServing ? parseFloat(itemServing) : undefined,
          caloriesPerServing: itemCaloriesPerServing.trim() || undefined,
          calorie: itemCaloriesPerServing.trim() || undefined,
          protein: itemProtein.trim() || undefined,
          carbs: itemCarbs.trim() || undefined,
          fat: itemFat.trim() || undefined,
          fiber: itemFiber.trim() || undefined,
          sugar: itemSugar.trim() || undefined,
          sodium: itemSodium.trim() || undefined,
          showAllergenContents: itemShowAllergens,
          allergens: itemSelectedAllergens,
          nutrients: itemNutrients,
          imageAssetId: itemImageAssetId
            ? (itemImageAssetId as Id<"organization_assets">)
            : undefined,
          threeDModelAssetId:
            show3dAndroidUpload && item3dAndroidAssetId
              ? (item3dAndroidAssetId as Id<"organization_assets">)
              : undefined,
          threeDModelIosAssetId:
            show3dIosUpload && item3dIosAssetId
              ? (item3dIosAssetId as Id<"organization_assets">)
              : undefined,
          videoAssetId:
            showVideoUpload && itemVideoAssetId
              ? (itemVideoAssetId as Id<"organization_assets">)
              : undefined,
        });

        await addCategoryItemMutation({
          organizationId: organization._id,
          categoryId: targetCatId,
          itemId: newItemId,
        });

        // Persist Chef Prep Preferences for new item
        if (selectedChefPrepPrefIds.length > 0) {
          await updateItemPreferencesMutation({
            organizationId: organization._id,
            itemId: newItemId,
            preferenceIds:
              selectedChefPrepPrefIds as Id<"chefPrepPreferences">[],
          });
        }

        // Set active item to newly created item to view its customizations!
        setSelectedItemId(newItemId);
        showToast(`Item "${trimmedItemName}" created successfully`, "success");
      }

      setIsAddItemOpen(false);
      setEditingItem(null);
    } catch (err: any) {
      setItemError(err.message || "Failed to save item");
      showToast(err.message || "Failed to save item", "error");
    } finally {
      setIsSavingItem(false);
    }
  };

  // Open Duplicate Item Modal
  const handleOpenDuplicateItem = (item: any) => {
    if (!item) return;
    const existingNames = (categoryItems || []).map(
      (ci: any) => ci.item?.name || "",
    );
    const nextName = getNextDuplicateName(item.name, existingNames);
    setTargetDuplicateItem(item);
    setDuplicateTargetType("item");
    setDuplicateItemNewName(nextName);
    setIsDuplicateItemModalOpen(true);
  };

  // Open Duplicate Customization Item Modal
  const handleOpenDuplicateChoice = (choice: any) => {
    if (!choice) return;
    const existingNames = (activeCustomization?.items || []).map(
      (c: any) => c.name || "",
    );
    const nextName = getNextDuplicateName(choice.name, existingNames);
    setTargetDuplicateItem(choice);
    setDuplicateTargetType("choice");
    setDuplicateItemNewName(nextName);
    setIsDuplicateItemModalOpen(true);
  };

  const handleConfirmDuplicateItem = async () => {
    if (!organization?._id || !targetDuplicateItem) return;
    const trimmedNewName =
      duplicateItemNewName.trim() || `${targetDuplicateItem.name}(1)`;
    setIsDuplicatingItem(true);
    try {
      if (duplicateTargetType === "choice") {
        await duplicateCustomizationItemMutation({
          organizationId: organization._id,
          customizationItemId: targetDuplicateItem._id,
          newName: trimmedNewName,
        });
        setIsDuplicateItemModalOpen(false);
        setTargetDuplicateItem(null);
        showToast(
          `Customization choice duplicated as "${trimmedNewName}"`,
          "success",
        );
      } else {
        if (!activeCategory?._id) return;
        const duplicatedId = await duplicateItemMutation({
          organizationId: organization._id,
          itemId: targetDuplicateItem._id,
          categoryId: activeCategory._id,
          newName: trimmedNewName,
        });
        setIsDuplicateItemModalOpen(false);
        setTargetDuplicateItem(null);
        setSelectedItemId(duplicatedId);
        showToast(`Item duplicated as "${trimmedNewName}"`, "success");
      }
    } catch (err: any) {
      console.error("Failed to duplicate:", err);
      showToast(err.message || "Failed to duplicate", "error");
    } finally {
      setIsDuplicatingItem(false);
    }
  };

  // Add Existing Item
  const handleOpenAddExistingItemDrawer = () => {
    setIsAddItemDropdownOpen(false);
    setSelectedExistingItem(null);
    setExistingItemSearchQuery("");
    setExistingItemError(null);
    setIsAddExistingItemOpen(true);
  };

  const handleAddExistingItemSubmit = async () => {
    if (!organization?._id || !activeCategory?._id || !selectedExistingItem)
      return;

    const addedName = selectedExistingItem.name;
    setIsAddingExistingItem(true);
    setExistingItemError(null);
    try {
      await addExistingItemToCategoryMutation({
        organizationId: organization._id,
        categoryId: activeCategory._id,
        itemId: selectedExistingItem._id,
      });
      setIsAddExistingItemOpen(false);
      setSelectedExistingItem(null);
      showToast(
        `Item "${addedName}" added to category successfully`,
        "success",
      );
    } catch (err: any) {
      setExistingItemError(err.message || "Failed to add existing item");
      showToast(err.message || "Failed to add existing item", "error");
    } finally {
      setIsAddingExistingItem(false);
    }
  };

  const filteredExistingItems = useMemo(() => {
    if (!allExistingItems) return [];
    let items = allExistingItems;
    if (organization?.isVeg) {
      items = items.filter((item: any) => {
        if (item.isVeg === false) return false;
        const dt = (item.dietaryType || "").toLowerCase();
        if (dt.includes("non") || dt.includes("egg")) return false;
        if (item.itemTypeIds && item.itemTypeIds.length > 0 && rawItemTypes) {
          const hasNonVegOrEgg = item.itemTypeIds.some((typeId: string) => {
            const matched = rawItemTypes.find((t) => t._id === typeId);
            if (matched) {
              const name = matched.name.toLowerCase();
              return name.includes("non") || name.includes("egg");
            }
            return false;
          });
          if (hasNonVegOrEgg) return false;
        }
        return true;
      });
    }
    if (!existingItemSearchQuery.trim()) return [];
    const query = existingItemSearchQuery.toLowerCase();
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        (item.categoryName && item.categoryName.toLowerCase().includes(query)),
    );
  }, [allExistingItems, existingItemSearchQuery, organization?.isVeg, rawItemTypes]);

  // Add Existing Customization Handlers
  const handleOpenAddExistingCustomizationDrawer = () => {
    setIsAddCustomizationDropdownOpen(false);
    setSelectedExistingCustomization(null);
    setExistingCustomizationSearchQuery("");
    setExistingCustomizationError(null);
    setIsAddExistingCustomizationOpen(true);
  };

  const handleAddExistingCustomizationSubmit = async () => {
    if (!organization?._id || !selectedItemId || !selectedExistingCustomization)
      return;

    const custName = selectedExistingCustomization.name;
    setIsCopyingCustomization(true);
    setExistingCustomizationError(null);
    try {
      await copyCustomizationToItemMutation({
        organizationId: organization._id,
        targetItemId: selectedItemId,
        customizationIds: [selectedExistingCustomization._id],
      });
      setIsAddExistingCustomizationOpen(false);
      setSelectedExistingCustomization(null);
      showToast(
        `Customization "${custName}" attached to item successfully`,
        "success",
      );
    } catch (err: any) {
      setExistingCustomizationError(
        err.message || "Failed to add existing customization",
      );
      showToast(err.message || "Failed to add existing customization", "error");
    } finally {
      setIsCopyingCustomization(false);
    }
  };

  const filteredExistingCustomizations = useMemo(() => {
    if (!allExistingCustomizations || !existingCustomizationSearchQuery.trim())
      return [];
    const query = existingCustomizationSearchQuery.toLowerCase();
    return allExistingCustomizations.filter(
      (cust: any) =>
        cust.name.toLowerCase().includes(query) ||
        (cust.itemName && cust.itemName.toLowerCase().includes(query)) ||
        (cust.customizationType &&
          cust.customizationType.toLowerCase().includes(query)),
    );
  }, [allExistingCustomizations, existingCustomizationSearchQuery]);

  const handleToggleItemAvailability = async (
    itemId: Id<"items">,
    currentAvailable: boolean,
    name?: string,
  ) => {
    try {
      await toggleItemAvailabilityMutation({
        id: itemId,
        isAvailable: !currentAvailable,
      });
      const label = name ? `"${name}"` : "Item";
      showToast(
        `${label} marked as ${!currentAvailable ? "Available" : "Sold Out"}`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to toggle item availability:", err);
      showToast(err.message || "Failed to update item availability", "error");
    }
  };

  const handleToggleItemPublished = async (
    itemId: Id<"items">,
    currentPublished: boolean,
    name?: string,
  ) => {
    try {
      await toggleItemPublishedMutation({
        id: itemId,
        published: !currentPublished,
      });
      const label = name ? `"${name}"` : "Item";
      showToast(
        `${label} ${!currentPublished ? "published" : "unpublished"} successfully`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to toggle item published:", err);
      showToast(err.message || "Failed to update item status", "error");
    }
  };

  const handleOpenUnavailabilityModal = (item: any) => {
    setTargetUnavailabilityItem(item);
    setUnavailabilityTargetType("item");
    setUnavailabilityToggle(!item.isAvailable);
    const existingDays = item.daysOfUnavailable || 0;
    if (existingDays === 0.5) {
      setUnavailabilityDuration("12");
    } else if (existingDays === 1) {
      setUnavailabilityDuration("24");
    } else if (existingDays === 2) {
      setUnavailabilityDuration("48");
    } else if (existingDays > 0) {
      setUnavailabilityDuration("custom");
      setCustomDurationHours(String(existingDays * 24));
    } else {
      setUnavailabilityDuration("24");
    }
    setIsUnavailabilityModalOpen(true);
  };

  const handleOpenChoiceUnavailabilityModal = (choice: any) => {
    setTargetUnavailabilityItem(choice);
    setUnavailabilityTargetType("choice");
    setUnavailabilityToggle(!choice.isAvailable);
    const existingDays = choice.daysOfUnavailable || 0;
    if (existingDays === 0.5) {
      setUnavailabilityDuration("12");
    } else if (existingDays === 1) {
      setUnavailabilityDuration("24");
    } else if (existingDays === 2) {
      setUnavailabilityDuration("48");
    } else if (existingDays > 0) {
      setUnavailabilityDuration("custom");
      setCustomDurationHours(String(existingDays * 24));
    } else {
      setUnavailabilityDuration("24");
    }
    setIsUnavailabilityModalOpen(true);
  };

  const handleSaveUnavailabilityConfirm = async () => {
    if (!targetUnavailabilityItem?._id) return;
    const targetName = targetUnavailabilityItem.name || "Item";
    setIsSavingUnavailability(true);
    try {
      let days = 1;
      if (unavailabilityDuration === "12") days = 0.5;
      else if (unavailabilityDuration === "24") days = 1;
      else if (unavailabilityDuration === "48") days = 2;
      else if (unavailabilityDuration === "custom") {
        const parsed = parseFloat(customDurationHours || "24");
        days = isNaN(parsed) || parsed <= 0 ? 1 : parsed / 24;
      }

      if (unavailabilityTargetType === "choice") {
        await setCustomizationItemUnavailabilityMutation({
          id: targetUnavailabilityItem._id,
          isAvailable: !unavailabilityToggle,
          daysOfUnavailable: unavailabilityToggle ? days : 0,
        });
      } else {
        await setItemUnavailabilityMutation({
          id: targetUnavailabilityItem._id,
          isAvailable: !unavailabilityToggle,
          daysOfUnavailable: unavailabilityToggle ? days : 0,
        });
      }
      setIsUnavailabilityModalOpen(false);
      setTargetUnavailabilityItem(null);
      showToast(
        unavailabilityToggle
          ? `"${targetName}" marked as unavailable`
          : `"${targetName}" is now available`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to update unavailability:", err);
      showToast(
        err.message || "Failed to update unavailability status",
        "error",
      );
    } finally {
      setIsSavingUnavailability(false);
    }
  };

  // Open Delete Item Modal
  const handleOpenDeleteItem = (item: any) => {
    if (!item) return;
    setTargetDeleteItem(item);
    setIsDeleteItemModalOpen(true);
  };

  const handleConfirmDeleteItem = async () => {
    if (!targetDeleteItem) return;
    const deletedName = targetDeleteItem.name || "Item";
    setIsDeletingItem(true);
    try {
      await deleteItemMutation({
        id: targetDeleteItem._id,
        categoryId: activeCategory?._id,
      });
      if (selectedItemId === targetDeleteItem._id) {
        setSelectedItemId(null);
        setSelectedCustomizationId(null);
      }
      setIsDeleteItemModalOpen(false);
      setTargetDeleteItem(null);
      showToast(`Item "${deletedName}" deleted successfully`, "success");
    } catch (err: any) {
      console.error("Failed to delete item:", err);
      showToast(err.message || "Failed to delete item", "error");
    } finally {
      setIsDeletingItem(false);
    }
  };

  // ==========================================
  // CUSTOMIZATION GROUP HANDLERS
  // ==========================================

  const handleOpenAddCustomization = () => {
    setCustomizationType("AddOns");
    setCustomizationName("");
    setCustomizationDesc("");
    setCustomizationRequired(false);
    setCustomizationMaxSelected(1);
    setCustomizationPublished(true);
    setIsAddCustomizationOpen(true);
  };

  const handleOpenEditCustomization = (cust: any) => {
    setEditingCustomization(cust);
    setCustomizationType(cust.customizationType || "AddOns");
    setCustomizationName(cust.name);
    setCustomizationDesc(cust.description || "");
    setCustomizationRequired(cust.required ?? false);
    setCustomizationMaxSelected(cust.maxSelected ?? 1);
    setCustomizationPublished(cust.published ?? true);
    setIsEditCustomizationOpen(true);
  };

  const handleSaveCustomizationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!organization?._id || !selectedItemId || !customizationName.trim())
      return;

    const trimmedName = customizationName.trim();
    setIsSavingCustomization(true);
    try {
      if (editingCustomization) {
        await updateCustomizationMutation({
          id: editingCustomization._id,
          name: trimmedName,
          customizationType,
          required: customizationRequired,
          maxSelected: customizationMaxSelected,
          published: customizationPublished,
        });
        setIsEditCustomizationOpen(false);
        setEditingCustomization(null);
        showToast(
          `Customization "${trimmedName}" updated successfully`,
          "success",
        );
      } else {
        const newCustId = await createCustomizationMutation({
          organizationId: organization._id,
          itemId: selectedItemId,
          name: trimmedName,
          customizationType,
          required: customizationRequired,
          maxSelected: customizationMaxSelected,
          published: customizationPublished,
        });
        setIsAddCustomizationOpen(false);
        setSelectedCustomizationId(newCustId);
        showToast(
          `Customization "${trimmedName}" created successfully`,
          "success",
        );
      }
    } catch (err: any) {
      console.error("Failed to save customization:", err);
      showToast(err.message || "Failed to save customization", "error");
    } finally {
      setIsSavingCustomization(false);
    }
  };

  const handleOpenDeleteCustomization = (cust: any) => {
    setTargetDeleteCustomization(cust);
    setIsDeleteCustomizationOpen(true);
  };

  const handleDeleteCustomizationConfirm = async () => {
    if (!targetDeleteCustomization?._id) return;
    const custName = targetDeleteCustomization.name || "Customization";
    setIsDeletingCustomization(true);
    try {
      await deleteCustomizationMutation({ id: targetDeleteCustomization._id });
      if (selectedCustomizationId === targetDeleteCustomization._id) {
        setSelectedCustomizationId(null);
      }
      setIsDeleteCustomizationOpen(false);
      setTargetDeleteCustomization(null);
      showToast(
        `Customization group "${custName}" deleted successfully`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to delete customization:", err);
      showToast(err.message || "Failed to delete customization", "error");
    } finally {
      setIsDeletingCustomization(false);
    }
  };

  const handleToggleCustomizationPublished = async (cust: any) => {
    try {
      await updateCustomizationMutation({
        id: cust._id,
        published: !cust.published,
      });
      showToast(
        `Customization "${cust.name}" ${!cust.published ? "enabled" : "disabled"}`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to toggle customization published status:", err);
      showToast(
        err.message || "Failed to update customization status",
        "error",
      );
    }
  };

  const handleCustomizationDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData("text/plain", index.toString());
    e.dataTransfer.effectAllowed = "move";
    setDraggedCustomizationIndex(index);
  };

  const handleCustomizationDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCustomizationIndex !== index) {
      setDragOverCustomizationIndex(index);
    }
  };

  const handleCustomizationDrop = async (
    e: React.DragEvent,
    targetIndex: number,
  ) => {
    e.preventDefault();
    if (
      draggedCustomizationIndex === null ||
      draggedCustomizationIndex === targetIndex
    ) {
      setDraggedCustomizationIndex(null);
      setDragOverCustomizationIndex(null);
      return;
    }

    if (!itemCustomizations) return;

    const items = [...itemCustomizations];
    const [movedItem] = items.splice(draggedCustomizationIndex, 1);
    items.splice(targetIndex, 0, movedItem);

    setDraggedCustomizationIndex(null);
    setDragOverCustomizationIndex(null);

    try {
      await reorderCustomizationsMutation({
        customizationIds: items.map((c) => c._id),
      });
      showToast("Customization groups reordered successfully", "success");
    } catch (err: any) {
      console.error("Failed to reorder customizations:", err);
      showToast(err.message || "Failed to reorder customizations", "error");
    }
  };

  const handleCustomizationDragEnd = () => {
    setDraggedCustomizationIndex(null);
    setDragOverCustomizationIndex(null);
  };

  // ==========================================
  // CUSTOMIZATION ITEM (CHOICE) HANDLERS
  // ==========================================

  const handleOpenAddChoice = () => {
    setEditingChoice(null);
    setChoiceName("");
    setChoicePrice("0.00");
    setChoiceDescription("");
    setChoiceIsAvailable(true);
    setChoiceDietaryType("veg");
    setChoiceShowQuantity(false);
    setChoiceQuantity("");
    setChoiceQuantityUnit("g");
    setChoiceShowCalorie(false);
    setChoiceCalorie("");
    setChoiceCalorieMetric("kcal");
    setChoiceIsGst(false);
    const defaultTg = taxGroups?.find((g) => g.isDefault);
    setChoiceSelectedTaxGroupId(defaultTg?._id || "none");
    setChoiceTaxMode(defaultTg?.taxMode || "inclusive");
    setIsChoiceAdvancedOpen(false);
    setIsAddChoiceOpen(true);
  };

  const handleOpenEditChoice = (choice: any) => {
    setEditingChoice(choice);
    setChoiceName(choice.name);
    setChoicePrice((choice.price / 100).toFixed(2));
    setChoiceDescription(choice.description || "");
    setChoiceIsAvailable(choice.isAvailable ?? true);
    let initialChoiceDietary = choice.dietaryType || (choice.isVeg === false ? "non_veg" : "veg");
    if (organization?.isVeg) {
      const lower = String(initialChoiceDietary || "").toLowerCase();
      if (lower.includes("non") || lower.includes("egg") || choice.isVeg === false) {
        initialChoiceDietary = "veg";
      }
    }
    setChoiceDietaryType(initialChoiceDietary);
    setChoiceShowQuantity(!!choice.showQuantity);
    setChoiceQuantity(choice.quantity ? String(choice.quantity) : "");
    setChoiceQuantityUnit(choice.quantityUnit || "g");
    setChoiceShowCalorie(!!choice.showCalorie);
    setChoiceCalorie(choice.calorie || "");
    setChoiceCalorieMetric(choice.calorieMetric || "kcal");
    setChoiceIsGst(!!choice.isGst);
    const defaultTg = taxGroups?.find((g) => g.isDefault);
    setChoiceSelectedTaxGroupId(
      choice.taxGroupId ||
        defaultTg?._id ||
        "none",
    );
    setChoiceTaxMode(choice.taxMode || "inclusive");
    setIsChoiceAdvancedOpen(
      !!(
        choice.description ||
        choice.isGst ||
        choice.showQuantity ||
        choice.showCalorie ||
        (choice.dietaryType && choice.dietaryType !== "veg")
      ),
    );
    setIsEditChoiceOpen(true);
  };

  const handleSaveChoiceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!organization?._id || !selectedCustomizationId || !choiceName.trim())
      return;

    const trimmedName = choiceName.trim();
    const priceNum = parseFloat(choicePrice || "0");
    const priceCents = Math.round(priceNum * 100);
    const quantityNum =
      choiceShowQuantity && choiceQuantity
        ? parseFloat(choiceQuantity)
        : undefined;
    const isVeg =
      organization?.isVeg ||
      choiceDietaryType === "veg" ||
      choiceDietaryType === "vegan" ||
      choiceDietaryType === "jain";
    const matchedType = availableItemTypes.find(
      (t) =>
        t.id === choiceDietaryType ||
        t.name.toLowerCase() === choiceDietaryType.toLowerCase() ||
        (choiceDietaryType === "veg" &&
          t.name.toLowerCase().includes("veg") &&
          !t.name.toLowerCase().includes("non")),
    );
    const resolvedItemTypeIds =
      matchedType &&
      matchedType.id &&
      !["veg", "non_veg", "vegan", "jain", "egg"].includes(matchedType.id)
        ? [matchedType.id as any]
        : undefined;

    setIsSavingChoice(true);
    try {
      if (editingChoice) {
        await updateCustomizationItemMutation({
          id: editingChoice._id,
          name: trimmedName,
          price: priceCents,
          description: choiceDescription.trim() || undefined,
          isVeg,
          dietaryType: choiceDietaryType,
          itemTypeIds: resolvedItemTypeIds,
          showQuantity: choiceShowQuantity,
          quantity: quantityNum,
          quantityUnit: choiceShowQuantity ? choiceQuantityUnit : undefined,
          showCalorie: choiceShowCalorie,
          calorie: choiceShowCalorie
            ? choiceCalorie.trim() || undefined
            : undefined,
          calorieMetric: choiceShowCalorie ? choiceCalorieMetric : undefined,
          isGst: choiceIsGst,
          taxGroupId:
            choiceIsGst && choiceSelectedTaxGroupId && choiceSelectedTaxGroupId !== "none"
              ? (choiceSelectedTaxGroupId as any)
              : undefined,
          taxMode: choiceIsGst ? choiceTaxMode : undefined,
          isAvailable: choiceIsAvailable,
        });
        setIsEditChoiceOpen(false);
        setEditingChoice(null);
        showToast(
          `Choice item "${trimmedName}" updated successfully`,
          "success",
        );
      } else {
        await createCustomizationItemMutation({
          organizationId: organization._id,
          customizationId: selectedCustomizationId,
          name: trimmedName,
          price: priceCents,
          description: choiceDescription.trim() || undefined,
          isVeg,
          dietaryType: choiceDietaryType,
          itemTypeIds: resolvedItemTypeIds,
          showQuantity: choiceShowQuantity,
          quantity: quantityNum,
          quantityUnit: choiceShowQuantity ? choiceQuantityUnit : undefined,
          showCalorie: choiceShowCalorie,
          calorie: choiceShowCalorie
            ? choiceCalorie.trim() || undefined
            : undefined,
          calorieMetric: choiceShowCalorie ? choiceCalorieMetric : undefined,
          isGst: choiceIsGst,
          taxGroupId:
            choiceIsGst && choiceSelectedTaxGroupId && choiceSelectedTaxGroupId !== "none"
              ? (choiceSelectedTaxGroupId as any)
              : undefined,
          taxMode: choiceIsGst ? choiceTaxMode : undefined,
          isAvailable: true,
        });
        setIsAddChoiceOpen(false);
        showToast(`Choice item "${trimmedName}" added successfully`, "success");
      }
      setChoiceName("");
      setChoicePrice("0.00");
      setChoiceDescription("");
    } catch (err: any) {
      console.error("Failed to save choice option:", err);
      showToast(err.message || "Failed to save choice option", "error");
    } finally {
      setIsSavingChoice(false);
    }
  };

  const handleOpenDeleteChoice = (choice: any) => {
    setTargetDeleteChoice(choice);
    setIsDeleteChoiceOpen(true);
  };

  const handleDeleteChoiceConfirm = async () => {
    if (!targetDeleteChoice?._id) return;
    const choiceName = targetDeleteChoice.name || "Customization item";
    setIsDeletingChoice(true);
    try {
      await deleteCustomizationItemMutation({ id: targetDeleteChoice._id });
      setIsDeleteChoiceOpen(false);
      setTargetDeleteChoice(null);
      showToast(
        `Customization item "${choiceName}" deleted successfully`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to delete choice item:", err);
      showToast(err.message || "Failed to delete choice item", "error");
    } finally {
      setIsDeletingChoice(false);
    }
  };

  const handleToggleChoiceAvailability = async (choice: any) => {
    try {
      await updateCustomizationItemMutation({
        id: choice._id,
        isAvailable: !choice.isAvailable,
      });
      showToast(
        `Choice "${choice.name}" marked as ${!choice.isAvailable ? "Available" : "Out of stock"}`,
        "success",
      );
    } catch (err: any) {
      console.error("Failed to toggle choice availability:", err);
      showToast(err.message || "Failed to update choice availability", "error");
    }
  };

  const handleChoiceDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.setData("text/plain", index.toString());
    e.dataTransfer.effectAllowed = "move";
    setDraggedChoiceIndex(index);
  };

  const handleChoiceDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverChoiceIndex !== index) {
      setDragOverChoiceIndex(index);
    }
  };

  const handleChoiceDrop = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedChoiceIndex === null || draggedChoiceIndex === targetIndex) {
      setDraggedChoiceIndex(null);
      setDragOverChoiceIndex(null);
      return;
    }

    if (!activeCustomization?.items) return;

    const items = [...activeCustomization.items];
    const [movedItem] = items.splice(draggedChoiceIndex, 1);
    items.splice(targetIndex, 0, movedItem);

    setDraggedChoiceIndex(null);
    setDragOverChoiceIndex(null);

    try {
      await reorderCustomizationItemsMutation({
        itemIds: items.map((i: any) => i._id),
      });
      showToast("Customization items reordered successfully", "success");
    } catch (err: any) {
      console.error("Failed to reorder customization items:", err);
      showToast(err.message || "Failed to reorder items", "error");
    }
  };

  const handleChoiceDragEnd = () => {
    setDraggedChoiceIndex(null);
    setDragOverChoiceIndex(null);
  };

  const activeItemsCount =
    categoryItems?.filter((ci) => ci.item.published ?? true).length || 0;

  return (
    <PosShell
      title="Menu Management"
      subtitle="Catalog, Categories & Customizations"
    >
      {/* Global Standard Toast Notification Banner */}
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="flex flex-col flex-1 min-w-0 bg-[#f5f5f5] text-[#1c1b1b] min-h-0 h-full font-sans overflow-hidden">
        {/* ======================================================== */}
        {/* VIEW 1: FULL SCREEN ADD / EDIT ITEM STUDIO (WITH TAXES) */}
        {/* ======================================================== */}
        {isAddItemOpen ? (
          <div className="w-full flex-1 min-h-0 flex flex-col font-sans bg-[#fdf8f7]">
            {/* Top Workspace & Breadcrumb Header */}
            <div className="bg-[#fdf8f7] px-6 lg:px-8 py-6 border-b border-[#e7e5e4] shrink-0">
              <div className="flex flex-col md:flex-row md:items-end justify-between w-full gap-4">
                <div>
                  <nav className="flex items-center text-[13px] text-[#5e5e5e] mb-2 gap-2 font-sans font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddItemOpen(false);
                        setEditingItem(null);
                        navigateToCategory(activeCategory?._id || null);
                      }}
                      className="hover:text-[#141010] transition-colors cursor-pointer"
                    >
                      Menu
                    </button>
                    <ChevronRightIcon className="w-3.5 h-3.5 text-[#928c8a]" />
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddItemOpen(false);
                        setEditingItem(null);
                        navigateToCategory(activeCategory?._id || null);
                      }}
                      className="hover:text-[#141010] transition-colors cursor-pointer"
                    >
                      {activeMenu?.name || "Main Menu"}
                    </button>
                    <ChevronRightIcon className="w-3.5 h-3.5 text-[#928c8a]" />
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddItemOpen(false);
                        setEditingItem(null);
                        navigateToCategory(activeCategory?._id || null);
                      }}
                      className="hover:text-[#141010] transition-colors cursor-pointer"
                    >
                      {activeCategory?.name || "Category"}
                    </button>
                    <ChevronRightIcon className="w-3.5 h-3.5 text-[#928c8a]" />
                    <span className="text-[#141010] font-semibold">
                      {editingItem ? "Edit Item" : "Add New Item"}
                    </span>
                  </nav>
                  <h1 className="font-garamond text-[32px] md:text-[36px] text-[#0c0a09] font-normal leading-tight">
                    {editingItem ? "Edit Item" : "Add New Item"}
                  </h1>
                  <p className="text-[#5e5e5e] text-[14px] mt-1">
                    Configure details, taxes, dietary classification, and base
                    pricing.
                  </p>
                </div>
              </div>
            </div>

            {/* Scrollable Form Content Area */}
            <div className="flex-1 overflow-y-auto min-h-0 w-full p-6 lg:p-8">
              <form id="item-details-form" onSubmit={handleSaveItemSubmit}>
                {itemError && (
                  <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {itemError}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* Left Column (Forms) */}
                  <div className="lg:col-span-7 xl:col-span-8 space-y-8">
                    {/* Card 1: Item Details & Pricing */}
                    <div className="bg-white rounded-xl border border-[#e7e5e4] p-6 lg:p-8 shadow-sm space-y-6">
                      <h2 className="text-[20px] font-semibold text-[#0c0a09]">
                        Item Details & Pricing
                      </h2>

                      {/* Image Upload Area (Compact) */}
                      <input
                        type="file"
                        ref={itemFileInputRef}
                        onChange={handleItemImageUpload}
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                      />
                      <div
                        onClick={() => itemFileInputRef.current?.click()}
                        className="border border-dashed border-[#d1c4c1] rounded-xl p-4 flex flex-col items-center justify-center text-center bg-[#f7f3f2] hover:bg-[#f1edec] transition-colors cursor-pointer group relative overflow-hidden"
                      >
                        {isUploadingItemImage ? (
                          <div className="flex items-center gap-2 py-2">
                            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#141010] border-t-transparent"></div>
                            <span className="text-xs font-medium text-[#141010]">
                              Uploading item image...
                            </span>
                          </div>
                        ) : itemImageUrl || itemImageAssetId ? (
                          <div className="flex items-center justify-between w-full px-2">
                            <div className="flex items-center gap-3">
                              <div className="w-14 h-14 rounded-lg overflow-hidden border border-[#e7e5e4] shadow-xs shrink-0 bg-white">
                                <img
                                  src={itemImageUrl}
                                  alt="Item Preview"
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                  decoding="async"
                                />
                              </div>
                              <span className="text-xs font-medium text-[#141010]">
                                Item image uploaded
                              </span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-xs font-medium text-[#141010] hover:underline cursor-pointer">
                                Change Image
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setItemImageAssetId("");
                                  setItemImageUrl("");
                                  if (itemFileInputRef.current)
                                    itemFileInputRef.current.value = "";
                                }}
                                className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3 py-1">
                            <div className="w-9 h-9 rounded-lg bg-[#f0efed] flex items-center justify-center border border-[#e7e5e4]">
                              <ImageIcon className="w-5 h-5 text-[#141010]" />
                            </div>
                            <div className="text-left">
                              <p className="font-medium text-xs text-[#0c0a09]">
                                Click to upload item image
                              </p>
                              <p className="text-[11px] text-[#5e5e5e]">
                                JPG, PNG, WEBP (Max 25MB)
                              </p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Checkboxes & Uploads for 3D Images & Video (Compact & Near) */}
                      <div className="space-y-2.5 pt-1">
                        {/* Add 3D images (Android) */}
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-2.5 text-xs font-medium text-[#0c0a09] cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={show3dAndroidUpload}
                              onChange={(e) => {
                                setShow3dAndroidUpload(e.target.checked);
                                if (!e.target.checked) {
                                  setItem3dAndroidAssetId("");
                                  setItem3dAndroidUrl("");
                                  setItem3dAndroidFileName("");
                                }
                              }}
                              className="w-3.5 h-3.5 rounded border-[#d1c4c1] text-[#141010] focus:ring-[#141010] cursor-pointer"
                            />
                            <span>Add 3d images (Android)</span>
                          </label>

                          {show3dAndroidUpload && (
                            <div className="pl-6">
                              <input
                                type="file"
                                ref={item3dAndroidInputRef}
                                onChange={handleItem3dAndroidUpload}
                                accept=".glb,model/gltf-binary,application/octet-stream"
                                className="hidden"
                              />
                              <div
                                onClick={() =>
                                  item3dAndroidInputRef.current?.click()
                                }
                                className="border border-dashed border-[#d1c4c1] rounded-lg px-3 py-2 flex items-center justify-between bg-[#f7f3f2] hover:bg-[#f1edec] transition-colors cursor-pointer"
                              >
                                {isUploading3dAndroid ? (
                                  <div className="flex items-center gap-2 py-0.5">
                                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#141010] border-t-transparent"></div>
                                    <span className="text-xs font-medium text-[#141010]">
                                      Uploading 3D model (Android)...
                                    </span>
                                  </div>
                                ) : item3dAndroidUrl || item3dAndroidAssetId ? (
                                  <>
                                    <div className="flex items-center gap-2 truncate mr-2">
                                      <BoxIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                                      <span className="text-xs font-medium text-[#141010] truncate">
                                        {item3dAndroidFileName ||
                                          "3D Model (Android) Uploaded"}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2.5 shrink-0">
                                      {item3dAndroidUrl && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setMediaPreviewModal({
                                              type: "3d_android",
                                              url: item3dAndroidUrl,
                                              title:
                                                item3dAndroidFileName ||
                                                "3D Model (Android)",
                                            });
                                          }}
                                          className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                                        >
                                          Preview 3D
                                        </button>
                                      )}
                                      <span
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          item3dAndroidInputRef.current?.click();
                                        }}
                                        className="text-xs font-medium text-[#141010] hover:underline cursor-pointer"
                                      >
                                        Change
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setItem3dAndroidAssetId("");
                                          setItem3dAndroidUrl("");
                                          setItem3dAndroidFileName("");
                                          if (item3dAndroidInputRef.current)
                                            item3dAndroidInputRef.current.value =
                                              "";
                                        }}
                                        className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <div className="flex items-center gap-2 text-xs text-[#5e5e5e] py-0.5">
                                    <UploadIcon className="w-3.5 h-3.5 text-[#5e5e5e]" />
                                    <span>
                                      Click to upload 3D Android model (.glb)
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Add 3D images (iOS) */}
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-2.5 text-xs font-medium text-[#0c0a09] cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={show3dIosUpload}
                              onChange={(e) => {
                                setShow3dIosUpload(e.target.checked);
                                if (!e.target.checked) {
                                  setItem3dIosAssetId("");
                                  setItem3dIosUrl("");
                                  setItem3dIosFileName("");
                                }
                              }}
                              className="w-3.5 h-3.5 rounded border-[#d1c4c1] text-[#141010] focus:ring-[#141010] cursor-pointer"
                            />
                            <span>Add 3d images (Ios)</span>
                          </label>

                          {show3dIosUpload && (
                            <div className="pl-6">
                              <input
                                type="file"
                                ref={item3dIosInputRef}
                                onChange={handleItem3dIosUpload}
                                accept=".usdz,model/vnd.usdz+zip,model/usdz,application/octet-stream"
                                className="hidden"
                              />
                              <div
                                onClick={() =>
                                  item3dIosInputRef.current?.click()
                                }
                                className="border border-dashed border-[#d1c4c1] rounded-lg px-3 py-2 flex items-center justify-between bg-[#f7f3f2] hover:bg-[#f1edec] transition-colors cursor-pointer"
                              >
                                {isUploading3dIos ? (
                                  <div className="flex items-center gap-2 py-0.5">
                                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#141010] border-t-transparent"></div>
                                    <span className="text-xs font-medium text-[#141010]">
                                      Uploading 3D model (iOS)...
                                    </span>
                                  </div>
                                ) : item3dIosUrl || item3dIosAssetId ? (
                                  <>
                                    <div className="flex items-center gap-2 truncate mr-2">
                                      <BoxIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                                      <span className="text-xs font-medium text-[#141010] truncate">
                                        {item3dIosFileName ||
                                          "3D Model (iOS) Uploaded"}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2.5 shrink-0">
                                      {item3dIosUrl && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setMediaPreviewModal({
                                              type: "3d_ios",
                                              url: item3dIosUrl,
                                              title:
                                                item3dIosFileName ||
                                                "3D Model (iOS)",
                                            });
                                          }}
                                          className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                                        >
                                          Preview
                                        </button>
                                      )}
                                      <span
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          item3dIosInputRef.current?.click();
                                        }}
                                        className="text-xs font-medium text-[#141010] hover:underline cursor-pointer"
                                      >
                                        Change
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setItem3dIosAssetId("");
                                          setItem3dIosUrl("");
                                          setItem3dIosFileName("");
                                          if (item3dIosInputRef.current)
                                            item3dIosInputRef.current.value =
                                              "";
                                        }}
                                        className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <div className="flex items-center gap-2 text-xs text-[#5e5e5e] py-0.5">
                                    <UploadIcon className="w-3.5 h-3.5 text-[#5e5e5e]" />
                                    <span>
                                      Click to upload 3D iOS model (.usdz)
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Add video */}
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-2.5 text-xs font-medium text-[#0c0a09] cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={showVideoUpload}
                              onChange={(e) => {
                                setShowVideoUpload(e.target.checked);
                                if (!e.target.checked) {
                                  setItemVideoAssetId("");
                                  setItemVideoUrl("");
                                  setItemVideoFileName("");
                                }
                              }}
                              className="w-3.5 h-3.5 rounded border-[#d1c4c1] text-[#141010] focus:ring-[#141010] cursor-pointer"
                            />
                            <span>Add video</span>
                          </label>

                          {showVideoUpload && (
                            <div className="pl-6">
                              <input
                                type="file"
                                ref={itemVideoInputRef}
                                onChange={handleItemVideoUpload}
                                accept="video/mp4,video/quicktime,.mp4,.mov"
                                className="hidden"
                              />
                              <div
                                onClick={() =>
                                  itemVideoInputRef.current?.click()
                                }
                                className="border border-dashed border-[#d1c4c1] rounded-lg px-3 py-2 flex items-center justify-between bg-[#f7f3f2] hover:bg-[#f1edec] transition-colors cursor-pointer"
                              >
                                {isUploadingVideo ? (
                                  <div className="flex items-center gap-2 py-0.5">
                                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#141010] border-t-transparent"></div>
                                    <span className="text-xs font-medium text-[#141010]">
                                      Uploading video...
                                    </span>
                                  </div>
                                ) : itemVideoUrl || itemVideoAssetId ? (
                                  <>
                                    <div className="flex items-center gap-2 truncate mr-2">
                                      <VideoIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                                      <span className="text-xs font-medium text-[#141010] truncate">
                                        {itemVideoFileName ||
                                          "Video File Uploaded"}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2.5 shrink-0">
                                      {itemVideoUrl && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setMediaPreviewModal({
                                              type: "video",
                                              url: itemVideoUrl,
                                              title:
                                                itemVideoFileName ||
                                                "Item Video",
                                            });
                                          }}
                                          className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                                        >
                                          Preview Video
                                        </button>
                                      )}
                                      <span
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          itemVideoInputRef.current?.click();
                                        }}
                                        className="text-xs font-medium text-[#141010] hover:underline cursor-pointer"
                                      >
                                        Change
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setItemVideoAssetId("");
                                          setItemVideoUrl("");
                                          setItemVideoFileName("");
                                          if (itemVideoInputRef.current)
                                            itemVideoInputRef.current.value =
                                              "";
                                        }}
                                        className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <div className="flex items-center gap-2 text-xs text-[#5e5e5e] py-0.5">
                                    <UploadIcon className="w-3.5 h-3.5 text-[#5e5e5e]" />
                                    <span>
                                      Click to upload item video (.mp4, .mov)
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Category & Search Code / SKU */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="block text-sm font-medium text-[#0c0a09]">
                            Category *
                          </label>
                          <div className="relative">
                            <select
                              value={
                                itemSelectedCategoryId ||
                                activeCategory?._id ||
                                ""
                              }
                              onChange={(e) =>
                                setItemSelectedCategoryId(e.target.value)
                              }
                              className="w-full bg-white border border-[#e7e5e4] rounded-lg px-4 py-2.5 appearance-none focus:outline-none focus:border-[#141010] focus:ring-1 focus:ring-[#141010] text-[#0c0a09] text-sm"
                            >
                              {categories?.map((cat) => (
                                <option key={cat._id} value={cat._id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDownIcon className="absolute right-3.5 top-3.5 w-4 h-4 text-[#5e5e5e] pointer-events-none" />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="block text-sm font-medium text-[#0c0a09]">
                            Search Code / SKU (Optional)
                          </label>
                          <input
                            type="text"
                            value={itemSkuNumber}
                            onChange={(e) => setItemSkuNumber(e.target.value)}
                            placeholder="e.g. 1211 / VF-001"
                            className="w-full bg-white border border-[#e7e5e4] rounded-lg px-4 py-2.5 focus:outline-none focus:border-[#141010] focus:ring-1 focus:ring-[#141010] text-[#0c0a09] text-sm"
                          />
                        </div>
                      </div>

                      {/* Item Name */}
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-[#0c0a09]">
                          Item Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={itemName}
                          onChange={(e) => setItemName(e.target.value)}
                          placeholder="Enter item name (e.g., Vadapav / Truffle Umami Burger)"
                          className="w-full bg-white border border-[#e7e5e4] rounded-lg px-4 py-2.5 focus:outline-none focus:border-[#141010] focus:ring-1 focus:ring-[#141010] text-[#0c0a09] text-sm font-medium"
                        />
                      </div>

                      {/* Price */}
                      <div className="space-y-2">
                        <label className="block text-sm font-medium text-[#0c0a09]">
                          Base Price *
                        </label>
                        <div className="flex rounded-lg border border-[#e7e5e4] bg-white overflow-hidden focus-within:border-[#141010] focus-within:ring-1 focus-within:ring-[#141010] transition-colors">
                          <span className="inline-flex items-center px-3.5 bg-stone-50 border-r border-[#e7e5e4] text-[#5e5e5e] text-sm font-semibold select-none whitespace-nowrap">
                            {currencySymbol}
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            required
                            value={itemPrice}
                            onChange={(e) => setItemPrice(e.target.value)}
                            placeholder="0.00"
                            className="w-full bg-transparent px-3.5 py-2.5 focus:outline-none text-[#0c0a09] text-sm font-semibold placeholder:text-stone-400"
                          />
                        </div>
                      </div>

                      {/* Description */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <label className="block text-sm font-medium text-[#0c0a09]">
                            Enter description
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              handleGenerateAiSuggestions();
                              setItemDescription(aiDescSuggestion);
                            }}
                            className="text-xs text-[#5e5e5e] hover:text-[#0c0a09] flex items-center gap-1 transition-colors font-medium cursor-pointer"
                          >
                            <span>✨</span>
                            <span>Generate with AI</span>
                          </button>
                        </div>
                        <RichTextDescriptionEditor
                          value={itemDescription}
                          onChange={(val) => setItemDescription(val)}
                          placeholder="Enter item description"
                        />
                      </div>
                    </div>

                    {/* Card 2: Item Settings (Toggle Grid & Contextual Configuration) */}
                    <div className="bg-white rounded-xl border border-[#e7e5e4] p-6 lg:p-8 shadow-sm space-y-6">
                      <div>
                        <h2 className="text-[20px] font-semibold text-[#0c0a09]">
                          Item Settings
                        </h2>
                        <p className="text-xs text-[#5e5e5e] mt-0.5">
                          Enable attributes, portion sizes, dietary types, and
                          tax configurations for this item.
                        </p>
                      </div>

                      {/* 2-Column Settings Toggle Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* 1. Show quantity */}
                        <div
                          onClick={() => setItemShowQuantity(!itemShowQuantity)}
                          className="flex items-center justify-between p-3.5 bg-[#f8f6f5] hover:bg-[#f2efee] rounded-xl border border-[#e7e5e4] cursor-pointer transition select-none"
                        >
                          <span className="text-sm font-medium text-[#0c0a09]">
                            Show quantity
                          </span>
                          <div
                            className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${itemShowQuantity ? "bg-[#0c0a09]" : "bg-[#d1c4c1]"}`}
                          >
                            <div
                              className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${itemShowQuantity ? "right-0.5" : "left-0.5"}`}
                            />
                          </div>
                        </div>

                        {/* 2. Show item type */}
                        <div
                          onClick={() => setItemShowItemType(!itemShowItemType)}
                          className="flex items-center justify-between p-3.5 bg-[#f8f6f5] hover:bg-[#f2efee] rounded-xl border border-[#e7e5e4] cursor-pointer transition select-none"
                        >
                          <span className="text-sm font-medium text-[#0c0a09]">
                            Show item type
                          </span>
                          <div
                            className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${itemShowItemType ? "bg-[#0c0a09]" : "bg-[#d1c4c1]"}`}
                          >
                            <div
                              className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${itemShowItemType ? "right-0.5" : "left-0.5"}`}
                            />
                          </div>
                        </div>

                        {/* 3. Is this item taxable? */}
                        <div
                          onClick={() => setItemIsGst(!itemIsGst)}
                          className="flex items-center justify-between p-3.5 bg-[#f8f6f5] hover:bg-[#f2efee] rounded-xl border border-[#e7e5e4] cursor-pointer transition select-none"
                        >
                          <span className="text-sm font-medium text-[#0c0a09]">
                            Is this item taxable?
                          </span>
                          <div
                            className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${itemIsGst ? "bg-[#0c0a09]" : "bg-[#d1c4c1]"}`}
                          >
                            <div
                              className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${itemIsGst ? "right-0.5" : "left-0.5"}`}
                            />
                          </div>
                        </div>

                        {/* 4. Mark as Bestseller */}
                        <div
                          onClick={() =>
                            setItemMarkAsBestseller(!itemMarkAsBestseller)
                          }
                          className="flex items-center justify-between p-3.5 bg-[#f8f6f5] hover:bg-[#f2efee] rounded-xl border border-[#e7e5e4] cursor-pointer transition select-none"
                        >
                          <span className="text-sm font-medium text-[#0c0a09]">
                            Mark as Bestseller
                          </span>
                          <div
                            className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${itemMarkAsBestseller ? "bg-[#0c0a09]" : "bg-[#d1c4c1]"}`}
                          >
                            <div
                              className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${itemMarkAsBestseller ? "right-0.5" : "left-0.5"}`}
                            />
                          </div>
                        </div>

                        {/* 5. Mark as Spicy */}
                        <div
                          onClick={() => setItemIsSpicy(!itemIsSpicy)}
                          className="flex items-center justify-between p-3.5 bg-[#f8f6f5] hover:bg-[#f2efee] rounded-xl border border-[#e7e5e4] cursor-pointer transition select-none"
                        >
                          <span className="text-sm font-medium text-[#0c0a09]">
                            Mark as Spicy
                          </span>
                          <div
                            className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${itemIsSpicy ? "bg-[#0c0a09]" : "bg-[#d1c4c1]"}`}
                          >
                            <div
                              className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${itemIsSpicy ? "right-0.5" : "left-0.5"}`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Contextual Section A: Portion & Quantity Configuration */}
                      {itemShowQuantity && (
                        <div className="p-4 bg-[#faf9f9] rounded-xl border border-[#e7e5e4] space-y-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#0c0a09] border-b border-[#e7e5e4] pb-2">
                            <span>⚖️</span>
                            <span>Portion &amp; Quantity Configuration</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="block text-xs font-medium text-[#5e5e5e]">
                                Quantity / Portion Size
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={itemQuantity}
                                onChange={(e) =>
                                  setItemQuantity(e.target.value)
                                }
                                placeholder="e.g. 250, 1, 500"
                                className="w-full bg-white border border-[#e7e5e4] rounded-lg px-3 py-2 text-sm font-medium text-[#0c0a09] focus:outline-none focus:border-[#141010]"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="block text-xs font-medium text-[#5e5e5e]">
                                Unit of Measure
                              </label>
                              <select
                                value={itemQuantityUnit}
                                onChange={(e) =>
                                  setItemQuantityUnit(e.target.value)
                                }
                                className="w-full bg-white border border-[#e7e5e4] rounded-lg px-3 py-2 text-sm font-medium text-[#0c0a09] focus:outline-none focus:border-[#141010]"
                              >
                                <option value="g">Grams (g)</option>
                                <option value="kg">Kilograms (kg)</option>
                                <option value="ml">Milliliters (ml)</option>
                                <option value="l">Liters (L)</option>
                                <option value="pcs">Pieces (pcs)</option>
                                <option value="plates">Plates</option>
                                <option value="slices">Slices</option>
                                <option value="servings">Servings</option>
                                <option value="oz">Ounces (oz)</option>
                                <option value="lbs">Pounds (lbs)</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Contextual Section B: Dietary Classification */}
                      {itemShowItemType && (
                        <div className="p-4 bg-[#faf9f9] rounded-xl border border-[#e7e5e4] space-y-3">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#0c0a09] border-b border-[#e7e5e4] pb-2">
                            <span>🏷️</span>
                            <span>Dietary Category</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            {availableItemTypes.map((type) => {
                              const isSelected = isDietaryTypeSelected(type);
                              return (
                                <button
                                  key={type.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedDietaryType(type.id)
                                  }
                                  className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                                    isSelected
                                      ? "bg-[#0c0a09] text-white border-[#0c0a09] shadow-sm ring-1 ring-[#0c0a09]"
                                      : "border-[#e7e5e4] bg-white hover:bg-[#f1edec] text-[#5e5e5e] hover:text-[#0c0a09]"
                                  }`}
                                >
                                  <span>{type.icon}</span>
                                  <span>{type.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Contextual Section C: Taxation & Compliance Engine */}
                      {itemIsGst && (
                        <div className="p-4 bg-[#faf9f9] rounded-xl border border-[#e7e5e4] space-y-4">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#0c0a09] border-b border-[#e7e5e4] pb-2">
                            <span>🏛️</span>
                            <span>Taxation &amp; Calculation Mode</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Tax Group Selector */}
                            <div className="space-y-1.5">
                              <label className="block text-xs font-medium text-[#5e5e5e]">
                                Tax Group / Rate
                              </label>
                              <div className="relative">
                                <select
                                  value={
                                    itemSelectedTaxGroupId === "none"
                                      ? "none"
                                      : itemSelectedTaxGroupId ||
                                        resolvedTaxGroup?._id ||
                                        "none"
                                  }
                                  onChange={(e) => {
                                    setItemSelectedTaxGroupId(e.target.value);
                                    const matched = taxGroups?.find(
                                      (g) => g._id === e.target.value,
                                    );
                                    if (matched?.taxMode) {
                                      setItemTaxMode(matched.taxMode);
                                    }
                                  }}
                                  className="w-full bg-white border border-[#e7e5e4] rounded-lg px-3 py-2 appearance-none focus:outline-none focus:border-[#141010] text-[#0c0a09] text-xs font-medium"
                                >
                                  {taxGroups && taxGroups.length > 0 ? (
                                    <>
                                      <option value="none">None (0% Tax)</option>
                                      {taxGroups.map((tg) => (
                                        <option key={tg._id} value={tg._id}>
                                          {tg.name}{" "}
                                          {tg.isDefault
                                            ? "⭐ (Store Default)"
                                            : ""}
                                        </option>
                                      ))}
                                    </>
                                  ) : (
                                    <option value="none">None (0% Tax)</option>
                                  )}
                                </select>
                                <ChevronDownIcon className="absolute right-3 top-3 w-4 h-4 text-[#5e5e5e] pointer-events-none" />
                              </div>
                            </div>

                            {/* Tax Calculation Mode */}
                            <div className="space-y-1.5">
                              <label className="block text-xs font-medium text-[#5e5e5e]">
                                Tax Calculation Mode
                              </label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setItemTaxMode("inclusive")}
                                  className={`py-2 px-2.5 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                                    itemTaxMode === "inclusive"
                                      ? "bg-[#0c0a09] text-white border-[#0c0a09] shadow-sm"
                                      : "bg-white text-[#5e5e5e] border-[#e7e5e4] hover:bg-[#f1edec]"
                                  }`}
                                >
                                  Tax Inclusive
                                  <span className="block text-[9px] font-normal opacity-80 mt-0.5">
                                    Price includes tax
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setItemTaxMode("exclusive")}
                                  className={`py-2 px-2.5 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                                    itemTaxMode === "exclusive"
                                      ? "bg-[#0c0a09] text-white border-[#0c0a09] shadow-sm"
                                      : "bg-white text-[#5e5e5e] border-[#e7e5e4] hover:bg-[#f1edec]"
                                  }`}
                                >
                                  Tax Exclusive
                                  <span className="block text-[9px] font-normal opacity-80 mt-0.5">
                                    Tax added at checkout
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Live Tax Computation Preview */}
                          {taxBreakdown && (
                            <div className="p-3.5 rounded-lg bg-white border border-[#e7e5e4] space-y-2 text-xs shadow-xs">
                              <div className="flex items-center justify-between font-semibold text-[#141010] border-b border-[#e7e5e4] pb-2 flex-wrap gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-sm">🧾</span>
                                  <span className="text-xs font-bold">
                                    Receipt Split Preview (
                                    {taxBreakdown.totalRate}% Total Tax):
                                  </span>
                                  {taxBreakdown.isDemo && (
                                    <span className="text-[10px] bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded font-medium">
                                      Demo for {currencySymbol}100
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded border ${
                                    taxBreakdown.mode === "inclusive"
                                      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                      : "text-blue-700 bg-blue-50 border-blue-200"
                                  }`}
                                >
                                  {taxBreakdown.mode === "inclusive"
                                    ? "Inclusive Pricing"
                                    : "Exclusive Pricing"}
                                </span>
                              </div>
                              <div className="flex justify-between text-[#5e5e5e] text-xs">
                                <span>Base Item Price:</span>
                                <span className="font-semibold text-[#141010]">
                                  {currencySymbol}
                                  {taxBreakdown.basePrice}
                                </span>
                              </div>
                              {taxBreakdown.totalRate === 0 && (
                                <div className="flex justify-between text-[#5e5e5e] text-xs">
                                  <span>• Tax (0%):</span>
                                  <span className="font-medium text-[#141010]">
                                    +{currencySymbol}0.00
                                  </span>
                                </div>
                              )}
                              {taxBreakdown.components.map((c, idx) => (
                                <div
                                  key={idx}
                                  className="flex justify-between text-[#5e5e5e] text-xs"
                                >
                                  <span>
                                    • {c.name} ({c.rate}%):
                                  </span>
                                  <span className="font-medium text-[#141010]">
                                    +{currencySymbol}
                                    {c.amount}
                                  </span>
                                </div>
                              ))}
                              <div className="flex justify-between text-[#141010] font-bold pt-1.5 border-t border-[#e7e5e4] text-xs">
                                <span>Total Customer Pays:</span>
                                <span className="text-xs font-bold text-[#0c0a09]">
                                  {currencySymbol}
                                  {taxBreakdown.finalPrice}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Card 3: Nutrition Information (Shown ONLY in Edit Mode per specifications) */}
                    {editingItem && (
                      <div className="bg-white rounded-xl border border-[#e7e5e4] p-6 lg:p-8 shadow-sm space-y-6">
                        {/* Card Header with Show Allergen Contents Checkbox */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#e7e5e4] pb-4 gap-3">
                          <div>
                            <h2 className="text-[20px] font-semibold text-[#0c0a09]">
                              Nutrition Information
                            </h2>
                            <p className="text-xs text-[#5e5e5e] mt-0.5">
                              Configure nutritional breakdown, portion metrics,
                              and allergen contents.
                            </p>
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={itemShowAllergens}
                              onChange={(e) =>
                                setItemShowAllergens(e.target.checked)
                              }
                              className="w-4 h-4 rounded text-[#0c0a09] focus:ring-[#0c0a09] border-[#d1c4c1] cursor-pointer accent-[#0c0a09]"
                            />
                            <span className="text-xs text-[#0c0a09] font-medium">
                              Show allergen contents
                            </span>
                          </label>
                        </div>

                        {/* Allergen Pills Grid (when itemShowAllergens is checked) */}
                        {itemShowAllergens && (
                          <div className="space-y-2 pt-1">
                            <p className="text-xs font-medium text-[#5e5e5e]">
                              Allergen Contents (Select all that apply)
                            </p>
                            <div className="flex flex-wrap gap-2.5">
                              {ALLERGEN_OPTIONS.map((allergen) => {
                                const isSelected =
                                  itemSelectedAllergens.includes(allergen.name);
                                return (
                                  <button
                                    key={allergen.id}
                                    type="button"
                                    onClick={() =>
                                      handleToggleAllergen(allergen.name)
                                    }
                                    className={`px-3.5 py-2 rounded-lg border text-sm font-medium flex items-center gap-2 transition-all cursor-pointer ${
                                      isSelected
                                        ? "bg-[#1c1b1b] text-white border-[#1c1b1b] shadow-xs"
                                        : "bg-white text-[#1c1b1b] border-[#e7e5e4] hover:bg-[#f7f3f2]"
                                    }`}
                                  >
                                    <span className="text-base leading-none">
                                      {allergen.icon}
                                    </span>
                                    <span>{allergen.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Base Serving Metrics */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-[#5e5e5e]">
                              Serving size
                            </label>
                            <input
                              type="text"
                              value={itemServingSize}
                              onChange={(e) =>
                                setItemServingSize(e.target.value)
                              }
                              className="w-full bg-[#f7f3f2] border-0 rounded-lg px-3 py-2 text-sm text-[#0c0a09] focus:ring-1 focus:ring-[#141010]"
                              placeholder="Enter the serving size"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-[#5e5e5e]">
                              Servings
                            </label>
                            <input
                              type="text"
                              value={itemServing}
                              onChange={(e) => setItemServing(e.target.value)}
                              className="w-full bg-[#f7f3f2] border-0 rounded-lg px-3 py-2 text-sm text-[#0c0a09] focus:ring-1 focus:ring-[#141010]"
                              placeholder="Enter the servings"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-[#5e5e5e]">
                              Calories per serving
                            </label>
                            <input
                              type="text"
                              value={itemCaloriesPerServing}
                              onChange={(e) =>
                                setItemCaloriesPerServing(e.target.value)
                              }
                              className="w-full bg-[#f7f3f2] border-0 rounded-lg px-3 py-2 text-sm text-[#0c0a09] focus:ring-1 focus:ring-[#141010]"
                              placeholder="Enter the quantity"
                            />
                          </div>
                        </div>

                        {/* Dynamic Nutrients Builder */}
                        <div className="space-y-4 pt-2 border-t border-[#e7e5e4]">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-[#5e5e5e]">
                              Nutrient name
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newNutrientName}
                                onChange={(e) =>
                                  setNewNutrientName(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddNutrient();
                                  }
                                }}
                                placeholder="Enter nutrient name"
                                className="flex-1 bg-[#f7f3f2] border-0 rounded-lg px-3 py-2 text-sm text-[#0c0a09] focus:ring-1 focus:ring-[#141010]"
                              />
                              <button
                                type="button"
                                onClick={handleAddNutrient}
                                className="px-6 py-2 bg-[#0c0a09] text-white rounded-lg font-medium text-sm hover:bg-[#252626] transition-colors cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          </div>

                          {/* Nutrients List */}
                          <div className="space-y-3">
                            {itemNutrients.map((nutrient) => {
                              const isMenuOpen =
                                activeNutrientMenuId === nutrient.id;
                              const isRenaming =
                                editingNutrientId === nutrient.id;
                              const isAddingChild =
                                addingChildForNutrientId === nutrient.id;

                              return (
                                <div
                                  key={nutrient.id}
                                  className="border border-[#e7e5e4] rounded-xl p-4 bg-[#fcfbfa] space-y-3 shadow-2xs relative"
                                >
                                  {/* Nutrient Card Header */}
                                  <div className="flex items-center justify-between border-b border-[#f0efed] pb-2">
                                    {isRenaming ? (
                                      <div className="flex items-center gap-2 flex-1 mr-2">
                                        <input
                                          type="text"
                                          value={editingNutrientName}
                                          onChange={(e) =>
                                            setEditingNutrientName(
                                              e.target.value,
                                            )
                                          }
                                          className="bg-white border border-[#e7e5e4] rounded px-2.5 py-1 text-sm text-[#0c0a09] flex-1"
                                          autoFocus
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (editingNutrientName.trim()) {
                                              handleUpdateNutrient(
                                                nutrient.id,
                                                "name",
                                                editingNutrientName.trim(),
                                              );
                                            }
                                            setEditingNutrientId(null);
                                          }}
                                          className="px-3 py-1 bg-[#0c0a09] text-white text-xs rounded hover:bg-[#252626] font-medium"
                                        >
                                          Save
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditingNutrientId(null)
                                          }
                                          className="px-2.5 py-1 text-[#5e5e5e] text-xs hover:text-[#0c0a09]"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="font-semibold text-sm text-[#0c0a09]">
                                        {nutrient.name}
                                      </span>
                                    )}

                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setActiveNutrientMenuId(
                                            isMenuOpen ? null : nutrient.id,
                                          )
                                        }
                                        className="p-1 text-[#5e5e5e] hover:text-[#0c0a09] rounded hover:bg-[#f0efed] cursor-pointer"
                                      >
                                        <MoreVerticalIcon className="w-4 h-4" />
                                      </button>

                                      {isMenuOpen && (
                                        <div className="absolute right-0 top-6 z-20 w-44 bg-white border border-[#e7e5e4] rounded-lg shadow-lg py-1 text-xs font-medium">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingNutrientId(nutrient.id);
                                              setEditingNutrientName(
                                                nutrient.name,
                                              );
                                              setActiveNutrientMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-[#0c0a09] hover:bg-[#f7f3f2] flex items-center gap-2 cursor-pointer"
                                          >
                                            <EditPencilIcon className="w-3.5 h-3.5 text-[#5e5e5e]" />
                                            <span>Edit nutrient name</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              handleRemoveNutrient(nutrient.id);
                                              setActiveNutrientMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                                          >
                                            <TrashIcon className="w-3.5 h-3.5 text-red-500" />
                                            <span>Remove nutrient</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Quantity & %DV */}
                                  <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                      <label className="text-xs font-medium text-[#5e5e5e]">
                                        Quantity
                                      </label>
                                      <input
                                        type="text"
                                        value={nutrient.quantity || ""}
                                        onChange={(e) =>
                                          handleUpdateNutrient(
                                            nutrient.id,
                                            "quantity",
                                            e.target.value,
                                          )
                                        }
                                        placeholder="Ex: 20g"
                                        className="w-full bg-white border border-[#e7e5e4] rounded-lg px-3 py-1.5 text-sm text-[#0c0a09] focus:ring-1 focus:ring-[#141010]"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-xs font-medium text-[#5e5e5e]">
                                        %DV
                                      </label>
                                      <input
                                        type="text"
                                        value={nutrient.dailyValue || ""}
                                        onChange={(e) =>
                                          handleUpdateNutrient(
                                            nutrient.id,
                                            "dailyValue",
                                            e.target.value,
                                          )
                                        }
                                        placeholder="Ex: 2%"
                                        className="w-full bg-white border border-[#e7e5e4] rounded-lg px-3 py-1.5 text-sm text-[#0c0a09] focus:ring-1 focus:ring-[#141010]"
                                      />
                                    </div>
                                  </div>

                                  {/* Child Nutrients List */}
                                  {nutrient.children &&
                                    nutrient.children.length > 0 && (
                                      <div className="space-y-2 pt-2 border-t border-[#f0efed]">
                                        {nutrient.children.map((child) => (
                                          <div
                                            key={child.id}
                                            className="pl-3 border-l-2 border-[#d1c4c1] space-y-2 bg-[#f7f6f5] p-2.5 rounded-r-lg"
                                          >
                                            <div className="flex items-center justify-between">
                                              <span className="text-xs font-semibold text-[#0c0a09]">
                                                {child.name}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleRemoveChildNutrient(
                                                    nutrient.id,
                                                    child.id,
                                                  )
                                                }
                                                className="text-[#928c8a] hover:text-red-600 p-0.5 cursor-pointer"
                                              >
                                                <TrashIcon className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                              <input
                                                type="text"
                                                value={child.quantity || ""}
                                                onChange={(e) =>
                                                  handleUpdateChildNutrient(
                                                    nutrient.id,
                                                    child.id,
                                                    "quantity",
                                                    e.target.value,
                                                  )
                                                }
                                                placeholder="Ex: 5g"
                                                className="w-full bg-white border border-[#e7e5e4] rounded px-2.5 py-1 text-xs text-[#0c0a09]"
                                              />
                                              <input
                                                type="text"
                                                value={child.dailyValue || ""}
                                                onChange={(e) =>
                                                  handleUpdateChildNutrient(
                                                    nutrient.id,
                                                    child.id,
                                                    "dailyValue",
                                                    e.target.value,
                                                  )
                                                }
                                                placeholder="Ex: 1%"
                                                className="w-full bg-white border border-[#e7e5e4] rounded px-2.5 py-1 text-xs text-[#0c0a09]"
                                              />
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                  {/* Add Child Nutrient Inline Adder */}
                                  {isAddingChild ? (
                                    <div className="pt-2 border-t border-[#f0efed] space-y-2">
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="text"
                                          value={childNutrientNameInput}
                                          onChange={(e) =>
                                            setChildNutrientNameInput(
                                              e.target.value,
                                            )
                                          }
                                          placeholder="Enter child nutrient name"
                                          className="bg-white border border-[#e7e5e4] rounded px-2.5 py-1 text-xs text-[#0c0a09] flex-1"
                                          autoFocus
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                              e.preventDefault();
                                              if (
                                                childNutrientNameInput.trim()
                                              ) {
                                                handleAddChildNutrient(
                                                  nutrient.id,
                                                  childNutrientNameInput.trim(),
                                                );
                                                setChildNutrientNameInput("");
                                                setAddingChildForNutrientId(
                                                  null,
                                                );
                                              }
                                            }
                                          }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (childNutrientNameInput.trim()) {
                                              handleAddChildNutrient(
                                                nutrient.id,
                                                childNutrientNameInput.trim(),
                                              );
                                              setChildNutrientNameInput("");
                                              setAddingChildForNutrientId(null);
                                            }
                                          }}
                                          className="px-3 py-1 bg-[#0c0a09] text-white text-xs rounded hover:bg-[#252626] font-medium cursor-pointer"
                                        >
                                          Add
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAddingChildForNutrientId(null);
                                            setChildNutrientNameInput("");
                                          }}
                                          className="px-2 py-1 text-[#5e5e5e] text-xs hover:text-[#0c0a09] cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex justify-end pt-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAddingChildForNutrientId(
                                            nutrient.id,
                                          );
                                          setChildNutrientNameInput("");
                                        }}
                                        className="px-3 py-1.5 bg-[#0c0a09] text-white rounded-lg text-xs font-medium hover:bg-[#252626] transition-colors cursor-pointer"
                                      >
                                        Add child nutrient
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Card: Chef Prep Preferences Connection */}
                    <div className="bg-white rounded-xl border border-[#e7e5e4] p-6 lg:p-8 shadow-sm space-y-6">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[#7f7570] text-[20px]">
                              soup_kitchen
                            </span>
                            <h2 className="text-[20px] font-semibold text-[#0c0a09]">
                              Chef Prep Preferences
                            </h2>
                          </div>
                          <p className="text-sm text-[#78716c] mt-1">
                            Select which preparation options are available to
                            customers when ordering this item. Manage master
                            preferences in{" "}
                            <button
                              type="button"
                              onClick={() =>
                                router.push("/menu/chef-prep-preferences")
                              }
                              className="underline font-medium text-[#0c0a09] hover:text-[#44403c] cursor-pointer"
                            >
                              Menu → Chef Prep Preferences
                            </button>
                            .
                          </p>
                        </div>
                      </div>

                      {/* Preference Checklist */}
                      {masterChefPrepPreferences === undefined ? (
                        <div className="py-4 text-center text-sm text-[#78716c]">
                          Loading preferences...
                        </div>
                      ) : masterChefPrepPreferences.length === 0 ? (
                        <div className="p-4 rounded-xl bg-[#faf2ee] border border-[#f4ece8] flex flex-col items-center justify-center text-center gap-2">
                          <p className="text-sm text-[#78716c]">
                            No chef prep preferences created yet.
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsQuickCreatePrefOpen(true)}
                            className="text-xs font-semibold text-[#0c0a09] underline hover:text-[#44403c] cursor-pointer"
                          >
                            + Create first preference
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {masterChefPrepPreferences.map((pref) => {
                            const isChecked = selectedChefPrepPrefIds.includes(
                              pref._id,
                            );
                            return (
                              <label
                                key={pref._id}
                                className={`flex items-center justify-between p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                                  isChecked
                                    ? "bg-[#faf2ee] border-[#0c0a09]/20 shadow-xs"
                                    : "bg-white border-[#e7e5e4] hover:bg-[#faf9f8] opacity-75"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedChefPrepPrefIds((prev) => [
                                          ...prev,
                                          pref._id,
                                        ]);
                                      } else {
                                        setSelectedChefPrepPrefIds((prev) =>
                                          prev.filter((id) => id !== pref._id),
                                        );
                                      }
                                    }}
                                    className="w-4 h-4 accent-black rounded cursor-pointer"
                                  />
                                  <span
                                    className={`text-sm font-medium ${isChecked ? "text-[#0c0a09]" : "text-[#78716c]"}`}
                                  >
                                    {pref.name}
                                  </span>
                                </div>
                                <span
                                  style={
                                    isChecked
                                      ? {
                                          color: "#ffffff",
                                          backgroundColor: "#0c0a09",
                                        }
                                      : undefined
                                  }
                                  className={`text-[11px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full ${
                                    isChecked
                                      ? "bg-[#0c0a09] !text-white"
                                      : "bg-[#f5f5f4] text-[#a8a29e]"
                                  }`}
                                >
                                  {isChecked ? "Active" : "Excluded"}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {/* Master Link Alert Notice */}
                      <div className="p-3.5 rounded-xl bg-[#faf2ee] border border-[#f4ece8] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-[#78716c]">
                          <span className="material-symbols-outlined text-[#7f7570] text-[18px]">
                            lightbulb
                          </span>
                          <span>
                            Need a new preference? Add it first in Menu → Chef
                            Prep Preferences.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsQuickCreatePrefOpen(true)}
                          className="text-xs font-semibold text-[#0c0a09] underline hover:text-[#44403c] shrink-0 cursor-pointer"
                        >
                          + Create new
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Live Card Preview & AI Assistant */}
                  <div className="lg:col-span-5 xl:col-span-4 space-y-6 sticky top-6">
                    {/* Item Preview Card */}
                    <div className="bg-white rounded-xl border border-[#e7e5e4] p-6 shadow-sm">
                      <h2 className="text-[16px] font-semibold text-[#0c0a09] mb-4">
                        Live Menu Preview Card
                      </h2>
                      <div className="border border-[#e7e5e4] rounded-xl overflow-hidden bg-white shadow-sm">
                        <div className="aspect-[4/3] bg-[#f0efed] flex items-center justify-center relative overflow-hidden">
                          {itemImageUrl ? (
                            <img
                              src={itemImageUrl}
                              loading="lazy"
                              decoding="async"
                              alt={itemName || "Preview"}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-12 h-12 text-[#928c8a]" />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-4 justify-between">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="bg-white/90 backdrop-blur-sm text-[#0c0a09] text-xs font-semibold px-2.5 py-1 rounded-md shadow-sm">
                                {categories?.find(
                                  (c) =>
                                    c._id ===
                                    (itemSelectedCategoryId ||
                                      activeCategory?._id),
                                )?.name || "Category"}
                              </span>
                              {itemMarkAsBestseller && (
                                <span className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs flex items-center gap-1">
                                  <span>⭐</span>
                                  <span>Bestseller</span>
                                </span>
                              )}
                              {itemIsSpicy && (
                                <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs flex items-center gap-1">
                                  <span>🌶️</span>
                                  <span>Spicy</span>
                                </span>
                              )}
                            </div>
                            {itemShowItemType && (
                              <span className="bg-black/75 backdrop-blur-sm text-white text-xs px-2 py-0.5 rounded flex items-center gap-1">
                                <span>
                                  {availableItemTypes.find((d) =>
                                    isDietaryTypeSelected(d),
                                  )?.icon || "🟢"}
                                </span>
                                <span>
                                  {availableItemTypes.find((d) =>
                                    isDietaryTypeSelected(d),
                                  )?.label || "Vegetarian"}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-5 space-y-2">
                          <div className="flex justify-between items-start">
                            <div>
                              <h3 className="font-garamond text-[24px] text-[#0c0a09] leading-snug truncate pr-3">
                                {itemName || "Item Name"}
                              </h3>
                              {itemShowQuantity && itemQuantity && (
                                <p className="text-xs text-[#5e5e5e] font-medium mt-0.5">
                                  Portion: {itemQuantity} {itemQuantityUnit}
                                </p>
                              )}
                            </div>
                            <span className="font-semibold text-[16px] text-[#0c0a09]">
                              {currencySymbol}
                              {itemPrice
                                ? parseFloat(itemPrice).toFixed(2)
                                : "0.00"}
                            </span>
                          </div>
                          {itemDescription ? (
                            <div
                              className="text-sm text-[#5e5e5e] rich-text-content line-clamp-3 overflow-hidden"
                              dangerouslySetInnerHTML={{
                                __html: itemDescription,
                              }}
                            />
                          ) : (
                            <p className="text-sm text-[#5e5e5e] italic">
                              Description will appear here as you type...
                            </p>
                          )}
                          {itemIsGst && taxBreakdown && (
                            <div className="text-[11px] text-[#5e5e5e] pt-1 border-t border-[#f0efed] mt-2">
                              Tax:{" "}
                              {taxBreakdown.mode === "inclusive"
                                ? "Included"
                                : `+${currencySymbol}${taxBreakdown.totalTaxAmount}`}{" "}
                              ({taxBreakdown.totalRate}% Tax)
                            </div>
                          )}

                          {/* Allergen Contents Preview */}
                          {itemShowAllergens &&
                            itemSelectedAllergens.length > 0 && (
                              <div className="text-[11px] text-amber-950 bg-amber-50/80 rounded-lg p-2 border border-amber-200/80 mt-2 flex items-start gap-1.5">
                                <span className="font-semibold shrink-0">
                                  ⚠️ Allergens:
                                </span>
                                <span className="truncate">
                                  {itemSelectedAllergens.join(", ")}
                                </span>
                              </div>
                            )}

                          {/* Nutrition Preview */}
                          {(itemCaloriesPerServing ||
                            itemProtein ||
                            itemCarbs ||
                            itemFat ||
                            itemNutrients.length > 0) && (
                            <div className="mt-4 pt-3 border-t border-[#e7e5e4]">
                              <p className="text-[10px] uppercase tracking-wider text-[#5e5e5e] font-semibold mb-1">
                                Nutrition Preview
                              </p>
                              <p className="text-xs text-[#5e5e5e]">
                                {[
                                  itemCaloriesPerServing || "520 kcal",
                                  itemProtein
                                    ? `${itemProtein}g Protein`
                                    : null,
                                  itemCarbs ? `${itemCarbs}g Carbs` : null,
                                  itemFat ? `${itemFat}g Fat` : null,
                                ]
                                  .filter(Boolean)
                                  .join(" | ")}
                              </p>
                              {itemNutrients.length > 0 && (
                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5e5e5e] mt-1.5 pt-1.5 border-t border-[#f0efed]">
                                  {itemNutrients.map((n) => (
                                    <span key={n.id}>
                                      <strong className="text-[#0c0a09]">
                                        {n.name}
                                      </strong>
                                      : {n.quantity || "-"}
                                      {n.dailyValue
                                        ? ` (${n.dailyValue} DV)`
                                        : ""}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* AI Assistant Card */}
                    <div className="bg-white rounded-xl border border-[#e7e5e4] p-6 shadow-sm">
                      <h2 className="text-[16px] font-semibold text-[#0c0a09] mb-2 flex items-center gap-1.5">
                        <span>✨</span>
                        <span>AI Assistant</span>
                      </h2>
                      <p className="text-sm text-[#5e5e5e] mb-4">
                        Use AI to improve your item information and estimate
                        nutrition values.
                      </p>
                      <button
                        type="button"
                        disabled={isGeneratingAi}
                        onClick={handleGenerateAiSuggestions}
                        className="w-full h-10 bg-[#0c0a09] text-white rounded-full font-medium text-[14px] hover:bg-[#252626] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
                      >
                        {isGeneratingAi ? (
                          <>
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Generating AI Suggestions...</span>
                          </>
                        ) : (
                          <span>Confirm &amp; Generate AI Suggestions</span>
                        )}
                      </button>
                    </div>

                    {/* AI Suggestions Card (Lavender Accent) */}
                    <div className="bg-white rounded-xl border border-[#c8b8e0]/40 p-6 shadow-sm bg-[#c8b8e0]/5 space-y-4">
                      <h2 className="text-[16px] font-semibold text-[#0c0a09] flex items-center gap-2">
                        <span>✨</span>
                        <span>AI Suggestions</span>
                      </h2>

                      <div className="space-y-4">
                        {/* Suggested Name */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                            Suggested Name
                          </p>
                          <div className="p-3 bg-white rounded-lg border border-[#e7e5e4] flex justify-between items-center gap-2 shadow-xs">
                            <span className="text-sm font-medium text-[#0c0a09] truncate">
                              {aiNameSuggestion}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setItemName(aiNameSuggestion)}
                                className="text-xs text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                              >
                                Use
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyAiText(aiNameSuggestion, "name")
                                }
                                className="text-xs text-[#5e5e5e] hover:text-[#0c0a09] cursor-pointer"
                              >
                                {aiCopiedKey === "name" ? "Copied!" : "Copy"}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Suggested Description */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                            Suggested Description
                          </p>
                          <div className="p-3 bg-white rounded-lg border border-[#e7e5e4] space-y-2 shadow-xs">
                            <p className="text-xs text-[#0c0a09] leading-relaxed">
                              {aiDescSuggestion}
                            </p>
                            <div className="flex justify-end gap-3 pt-1 border-t border-[#f0efed]">
                              <button
                                type="button"
                                onClick={() =>
                                  setItemDescription(aiDescSuggestion)
                                }
                                className="text-xs text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                              >
                                Use
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyAiText(aiDescSuggestion, "desc")
                                }
                                className="text-xs text-[#5e5e5e] hover:text-[#0c0a09] cursor-pointer"
                              >
                                {aiCopiedKey === "desc" ? "Copied!" : "Copy"}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Nutrition Estimate */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center">
                            <p className="text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                              Nutrition Estimate
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setItemCaloriesPerServing(
                                  aiNutritionSuggestion.calories,
                                );
                                setItemProtein(aiNutritionSuggestion.protein);
                                setItemCarbs(aiNutritionSuggestion.carbs);
                                setItemFat(aiNutritionSuggestion.fat);
                              }}
                              className="text-xs text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                            >
                              Use All
                            </button>
                          </div>
                          <div className="bg-white rounded-lg border border-[#e7e5e4] overflow-hidden divide-y divide-[#e7e5e4] shadow-xs">
                            <div className="flex justify-between items-center p-2.5 text-xs">
                              <span className="text-[#0c0a09]">
                                Calories:{" "}
                                <strong>
                                  {aiNutritionSuggestion.calories}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setItemCaloriesPerServing(
                                    aiNutritionSuggestion.calories,
                                  )
                                }
                                className="text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                              >
                                Use
                              </button>
                            </div>
                            <div className="flex justify-between items-center p-2.5 text-xs">
                              <span className="text-[#0c0a09]">
                                Protein:{" "}
                                <strong>
                                  {aiNutritionSuggestion.protein}g
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setItemProtein(aiNutritionSuggestion.protein)
                                }
                                className="text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                              >
                                Use
                              </button>
                            </div>
                            <div className="flex justify-between items-center p-2.5 text-xs">
                              <span className="text-[#0c0a09]">
                                Carbs:{" "}
                                <strong>{aiNutritionSuggestion.carbs}g</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setItemCarbs(aiNutritionSuggestion.carbs)
                                }
                                className="text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                              >
                                Use
                              </button>
                            </div>
                            <div className="flex justify-between items-center p-2.5 text-xs">
                              <span className="text-[#0c0a09]">
                                Total Fat:{" "}
                                <strong>{aiNutritionSuggestion.fat}g</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setItemFat(aiNutritionSuggestion.fat)
                                }
                                className="text-[#0c0a09] font-semibold hover:underline cursor-pointer"
                              >
                                Use
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            </div>

            {/* Solid Docked Bottom Action Bar */}
            <div className="shrink-0 bg-white border-t border-[#e7e5e4] px-6 lg:px-8 py-4 flex items-center justify-between z-10 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]">
              <button
                type="button"
                onClick={() => {
                  setIsAddItemOpen(false);
                  setEditingItem(null);
                  navigateToCategory(activeCategory?._id || null);
                }}
                className="h-11 px-6 border border-[#e7e5e4] rounded-full text-[#141010] hover:bg-[#f1edec] transition-colors font-medium text-[15px] bg-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="item-details-form"
                disabled={isSavingItem}
                style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                className="h-11 px-8 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {isSavingItem ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : editingItem ? (
                  "Save Changes"
                ) : (
                  "Save & Create Item"
                )}
              </button>
            </div>
          </div>
        ) : selectedCustomizationId && activeCustomization ? (
          /* ======================================================== */
          /* VIEW 2: CUSTOMIZATION CHOICES (OPTIONS) SCREEN           */
          /* ======================================================== */
          <div className="flex flex-col flex-1 min-w-0 bg-[#fdf8f7] font-sans overflow-y-auto min-h-0 pb-12">
            {/* Breadcrumb Navigation */}
            <div className="px-6 lg:px-8 pt-6 pb-2">
              <nav className="flex items-center text-xs font-medium text-[#5e5e5e] gap-2">
                <button
                  type="button"
                  onClick={() => navigateToCategory(null)}
                  className="hover:text-[#141010] transition-colors cursor-pointer"
                >
                  {activeMenu?.name || "Main Menu"}
                </button>
                <ChevronRightIcon className="w-3.5 h-3.5 text-[#928c8a]" />
                <button
                  type="button"
                  onClick={() => navigateToCategory(activeCategory?._id)}
                  className="hover:text-[#141010] transition-colors cursor-pointer"
                >
                  {activeCategory?.name || "Category"}
                </button>
                <ChevronRightIcon className="w-3.5 h-3.5 text-[#928c8a]" />
                <button
                  type="button"
                  onClick={() => {
                    if (activeCategory?._id && activeItem?._id) {
                      navigateToItem(activeCategory._id, activeItem._id);
                    } else {
                      setSelectedCustomizationId(null);
                    }
                  }}
                  className="hover:text-[#141010] transition-colors cursor-pointer"
                >
                  {activeItem?.name || "Item"}
                </button>
                <ChevronRightIcon className="w-3.5 h-3.5 text-[#928c8a]" />
                <span className="text-[#141010] font-bold uppercase">
                  {activeCustomization.name}
                </span>
              </nav>
            </div>

            {/* Full-Width Customization Items Workspace */}
            <main className="flex-1 w-full px-6 lg:px-8 py-4 space-y-6 min-h-[calc(100vh-140px)]">
              {/* BEGIN: CustomizationGroupHeader */}
              <section className="bg-[#fdf8f7] rounded-2xl border border-[#e7e5e4] shadow-xs p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Title & Config Badges */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h1 className="font-garamond text-[32px] text-[#141010] font-normal leading-tight">
                        {activeCustomization.name}
                      </h1>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#f1edec] text-[#141010] border border-[#e7e5e4]">
                        {activeCustomization.customizationType === "AddOns"
                          ? "Add-Ons"
                          : "Preparations"}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {activeCustomization.maxSelected === 1
                          ? "Single Selection Modifier"
                          : `Multiple Selection Modifier (Max ${activeCustomization.maxSelected ?? 1})`}
                      </span>
                    </div>
                    {/* Parameters summary line */}
                    <p className="text-sm text-[#5e5e5e] flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-[#141010]">
                        {activeCustomization.required ? "Required" : "Optional"}
                      </span>
                      <span className="text-[#e7e5e4]">•</span>
                      <span>
                        Maximum {activeCustomization.maxSelected ?? 1} selection
                      </span>
                      <span className="text-[#e7e5e4]">•</span>
                      <span className="font-medium text-[#141010]">
                        {(activeCustomization.items || []).length} customization
                        items configured
                      </span>
                      <span className="text-[#e7e5e4]">•</span>
                      <span className="text-emerald-700 font-medium">
                        {
                          (activeCustomization.items || []).filter(
                            (i: any) => i.isAvailable,
                          ).length
                        }{" "}
                        Available to customers
                      </span>
                    </p>
                  </div>

                  {/* Actions Toolbar */}
                  <div className="flex items-center gap-3 self-start sm:self-center">
                    {/* Published Toggle */}
                    <div className="flex items-center gap-2.5 bg-[#f7f3f2] px-3.5 py-1.5 rounded-xl border border-[#e7e5e4]">
                      <span className="text-xs font-medium text-[#141010]">
                        Group Published
                      </span>
                      <div
                        onClick={() =>
                          handleToggleCustomizationPublished(
                            activeCustomization,
                          )
                        }
                        className={`w-9 h-5 rounded-full relative cursor-pointer transition-colors ${
                          activeCustomization.published
                            ? "bg-[#0c0a09]"
                            : "bg-[#e6e1e1]"
                        }`}
                      >
                        <div
                          className={`absolute top-[2px] w-4 h-4 bg-white rounded-full transition-transform ${
                            activeCustomization.published
                              ? "right-[2px]"
                              : "left-[2px]"
                          }`}
                        />
                      </div>
                    </div>

                    {/* Edit Customization Settings */}
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenEditCustomization(activeCustomization)
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#141010] bg-white border border-[#e7e5e4] rounded-xl hover:bg-[#f1edec] transition-colors cursor-pointer"
                    >
                      <EditPencilIcon className="w-3.5 h-3.5 text-[#5e5e5e]" />
                      <span>Edit Settings</span>
                    </button>
                  </div>
                </div>
              </section>
              {/* END: CustomizationGroupHeader */}

              {/* Contextual Helper Banner */}
              <div className="bg-[#eff6ff] border border-[#dbeafe] rounded-xl p-4 flex items-center gap-3 text-xs text-[#1e40af]">
                <InfoIcon className="w-4 h-4 text-[#2563eb] shrink-0" />
                <p className="font-normal">
                  <span className="font-semibold text-[#1e3a8a]">
                    Customization Live:
                  </span>{" "}
                  Customization items configured here will be presented directly
                  to cashier staff &amp; diners when adding{" "}
                  <span className="underline decoration-blue-300 font-medium">
                    {activeItem.name}
                  </span>{" "}
                  to orders. Reorder items using the drag handles on the left.
                </p>
              </div>

              {/* BEGIN: ChoicesSection */}
              <section className="space-y-4">
                {/* Table Section Header & Add Action */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div>
                    <h2 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                      Customization Items
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Manage, price, and toggle availability of items under this
                      customization group.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {/* Search / Quick Filter */}
                    <div className="relative">
                      <input
                        type="text"
                        value={choiceSearchQuery}
                        onChange={(e) => setChoiceSearchQuery(e.target.value)}
                        placeholder="Filter customization items..."
                        className="text-xs pl-8 pr-3 py-2 rounded-xl border border-[#e7e5e4] bg-[#f7f3f2] focus:bg-white focus:border-[#141010] text-[#141010] w-52 placeholder-[#928c8a] outline-none font-medium transition"
                      />
                      <svg
                        className="w-3.5 h-3.5 text-[#928c8a] absolute left-2.5 top-2.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        <path
                          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    {/* Primary Action Button: + Add customization item */}
                    <button
                      type="button"
                      onClick={handleOpenAddChoice}
                      style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0c0a09] hover:bg-[#252626] rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      <PlusIcon className="w-4 h-4 text-white" />
                      <span className="text-white font-semibold">
                        Add customization item
                      </span>
                    </button>
                  </div>
                </div>

                {/* Full-Width Clean Table Card */}
                <div className="bg-white border border-[#e7e5e4] rounded-2xl shadow-none overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#e7e5e4] bg-[#fdf8f7] text-[#5e5e5e] uppercase tracking-wider font-semibold text-[11px]">
                          <th
                            className="py-3.5 pl-5 pr-2 w-14 text-center"
                            scope="col"
                          >
                            #
                          </th>
                          <th className="py-3.5 px-4" scope="col">
                            Customization Item Name
                          </th>
                          <th className="py-3.5 px-4" scope="col">
                            Additional Price
                          </th>
                          <th className="py-3.5 px-4" scope="col">
                            Dietary Attributes
                          </th>
                          <th className="py-3.5 px-4" scope="col">
                            Availability
                          </th>
                          <th
                            className="py-3.5 pr-6 pl-4 text-right"
                            scope="col"
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1edec] text-[#141010] font-normal">
                        {filteredChoices && filteredChoices.length > 0 ? (
                          filteredChoices.map((choice: any, index: number) => {
                            const isSnoozed = !choice.isAvailable;
                            const isDragging = draggedChoiceIndex === index;
                            const isDragOver = dragOverChoiceIndex === index;
                            return (
                              <tr
                                key={choice._id}
                                draggable
                                onDragStart={(e) =>
                                  handleChoiceDragStart(e, index)
                                }
                                onDragOver={(e) =>
                                  handleChoiceDragOver(e, index)
                                }
                                onDrop={(e) => handleChoiceDrop(e, index)}
                                onDragEnd={handleChoiceDragEnd}
                                className={`transition-all duration-150 group select-none ${
                                  isDragging
                                    ? "opacity-25 bg-[#f1edec] scale-[0.99]"
                                    : isDragOver
                                      ? "bg-[#f1edec] border-t-2 border-[#141010]"
                                      : isSnoozed
                                        ? "bg-amber-50/30 hover:bg-amber-50/50"
                                        : "hover:bg-[#fafafa]"
                                }`}
                              >
                                {/* Handle & Index */}
                                <td className="py-4 pl-5 pr-2 text-center cursor-grab active:cursor-grabbing">
                                  <div className="flex items-center justify-center gap-1 text-[#928c8a] group-hover:text-[#141010]">
                                    <DragHandleIcon className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100" />
                                    <span className="text-[11px] font-mono font-medium text-[#928c8a]">
                                      {index + 1}
                                    </span>
                                  </div>
                                </td>
                                {/* Customization Item Name */}
                                <td className="py-4 px-4">
                                  <div className="font-semibold text-[#141010] text-sm flex items-center gap-2">
                                    <span>{choice.name}</span>
                                    {isSnoozed && (
                                      <span className="text-[10px] bg-amber-100 text-amber-900 font-medium px-1.5 py-0.5 rounded border border-amber-200">
                                        Snoozed
                                      </span>
                                    )}
                                  </div>
                                  {choice.description && (
                                    <div className="text-[11px] text-[#5e5e5e] mt-0.5">
                                      {choice.description}
                                    </div>
                                  )}
                                </td>
                                {/* Additional Price */}
                                <td className="py-4 px-4 font-semibold text-[#141010] text-sm">
                                  {choice.price > 0
                                    ? `+${currencySymbol}${formatCurrencyAmount(choice.price / 100, organization?.country)}`
                                    : `${currencySymbol}0.00`}
                                </td>
                                {/* Dietary / Attributes */}
                                <td className="py-4 px-4">
                                  {(() => {
                                    const dtype =
                                      choice.dietaryType ||
                                      (choice.isVeg === false
                                        ? "non_veg"
                                        : "veg");
                                    const dietaryObj = availableItemTypes.find(
                                      (d) =>
                                        d.id === dtype ||
                                        d.name.toLowerCase() ===
                                          dtype.toLowerCase() ||
                                        (dtype === "veg" &&
                                          d.name
                                            .toLowerCase()
                                            .includes("veg") &&
                                          !d.name
                                            .toLowerCase()
                                            .includes("non")),
                                    );
                                    const isVegType = !dietaryObj?.name
                                      ?.toLowerCase()
                                      .includes("non");
                                    return (
                                      <span
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-medium border ${
                                          isVegType
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : "bg-red-50 text-red-700 border-red-200"
                                        }`}
                                      >
                                        <span>{dietaryObj?.icon || "🟢"}</span>
                                        <span>
                                          {dietaryObj?.label || "Veg"}
                                        </span>
                                      </span>
                                    );
                                  })()}
                                </td>
                                {/* Availability Pill */}
                                <td className="py-4 px-4">
                                  {choice.isAvailable ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                      Available
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                      <ClockIcon className="w-3.5 h-3.5 text-amber-600" />
                                      <span>Out of stock</span>
                                    </span>
                                  )}
                                </td>
                                {/* Actions */}
                                <td className="py-4 pr-6 pl-4 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenChoiceUnavailabilityModal(
                                          choice,
                                        )
                                      }
                                      className="p-1.5 text-[#5e5e5e] hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                      title="Quick restock / snooze timer"
                                    >
                                      <ClockIcon className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenEditChoice(choice)
                                      }
                                      className="p-1.5 text-[#5e5e5e] hover:text-[#141010] hover:bg-[#f1edec] rounded transition-colors cursor-pointer"
                                      title="Edit customization item details"
                                    >
                                      <EditPencilIcon className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenDuplicateChoice(choice)
                                      }
                                      className="p-1.5 text-[#5e5e5e] hover:text-[#141010] hover:bg-[#f1edec] rounded transition-colors cursor-pointer"
                                      title="Duplicate customization item"
                                    >
                                      <CopyIcon className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenDeleteChoice(choice)
                                      }
                                      className="p-1.5 text-[#5e5e5e] hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                      title="Delete customization item"
                                    >
                                      <TrashIcon className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-12 text-center text-[#5e5e5e] text-xs"
                            >
                              No customization items found. Click{" "}
                              <strong>+ Add customization item</strong> to add
                              items.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {/* Bottom Table Footer Summary */}
                  <div className="px-6 py-3.5 bg-[#fdf8f7] border-t border-[#e7e5e4] flex flex-col sm:flex-row items-center justify-between text-xs text-[#5e5e5e] gap-2">
                    <div className="flex items-center gap-4">
                      <span>
                        Showing{" "}
                        <strong className="font-medium text-[#141010]">
                          {filteredChoices.length}
                        </strong>{" "}
                        of {(activeCustomization.items || []).length}{" "}
                        customization items
                      </span>
                      <span className="text-[#e7e5e4]">•</span>
                      <span>
                        All changes automatically synced with terminal registers
                      </span>
                    </div>
                  </div>
                </div>
              </section>
              {/* END: ChoicesSection */}

              {/* Advanced Technical Rules Box */}
              <section className="bg-white rounded-2xl border border-[#e7e5e4] p-5 shadow-none">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#f1edec] flex items-center justify-center text-[#141010]">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        <path
                          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <div>
                      <h3 className="font-garamond text-[18px] text-[#141010] font-normal leading-tight">
                        Customization Tax &amp; Inventory Calculation
                      </h3>
                      <p className="text-xs text-[#5e5e5e]">
                        Tax calculation is configured for all customization
                        items under this group. Stock deductions trigger recipe
                        level debits on order fulfillment.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    Tax Configured
                  </span>
                </div>
              </section>
            </main>
          </div>
        ) : selectedItemId && activeItem ? (
          /* ======================================================== */
          /* VIEW 3: ITEM CUSTOMIZATIONS MANAGEMENT VIEW (PREST THEME)*/
          /* ======================================================== */
          <div className="flex flex-col flex-1 min-w-0 overflow-y-auto min-h-0 pb-12">
            {/* Workspace Header (Consistent with PREST) */}
            <div className="bg-[#fdf8f7] px-6 lg:px-8 py-6 border-b border-[#e7e5e4] shrink-0">
              <div className="flex items-end justify-between w-full">
                <div>
                  <nav className="flex items-center text-xs font-medium text-gray-500 mb-2 gap-2">
                    <button
                      type="button"
                      onClick={() => navigateToCategory(null)}
                      className="hover:text-gray-900 transition-colors cursor-pointer"
                    >
                      {activeMenu?.name || "Main Menu"}
                    </button>
                    <ChevronRightIcon className="w-3.5 h-3.5 text-gray-400" />
                    <button
                      type="button"
                      onClick={() => navigateToCategory(activeCategory?._id)}
                      className="hover:text-gray-900 transition-colors cursor-pointer"
                    >
                      {activeCategory?.name || "Category"}
                    </button>
                    <ChevronRightIcon className="w-3.5 h-3.5 text-gray-400" />
                    <span className="text-gray-900 font-bold uppercase">
                      {activeItem.name}
                    </span>
                  </nav>
                  <h1 className="font-garamond text-[32px] text-[#141010] font-normal leading-tight flex items-center gap-3">
                    <span>{activeItem.name}</span>
                    <span className="text-2xl font-normal text-[#5e5e5e]">
                      {currencySymbol}
                      {(activeItem.price / 100).toFixed(2)}
                    </span>
                  </h1>
                </div>

                <div className="flex items-center gap-3 font-sans">
                  <button
                    type="button"
                    onClick={() => setSelectedItemId(null)}
                    className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent hover:bg-[#f1edec] text-[#141010] font-medium text-[14px] transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <ChevronRightIcon className="w-3.5 h-3.5 rotate-180" />
                    <span>Back to Items</span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsAddCustomizationDropdownOpen(
                          !isAddCustomizationDropdownOpen,
                        )
                      }
                      style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                      className="h-10 px-5 rounded-full bg-[#0c0a09] text-white font-medium text-[14px] hover:bg-[#252626] transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
                    >
                      <PlusIcon className="w-4 h-4 text-white" />
                      <span className="text-white font-medium text-[14px]">
                        Add Customization
                      </span>
                      <ChevronDownIcon className="w-4 h-4 text-white opacity-80" />
                    </button>

                    {isAddCustomizationDropdownOpen && (
                      <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-white border border-[#e7e5e4] shadow-xl py-1 z-50 divide-y divide-[#e7e5e4]">
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddCustomizationDropdownOpen(false);
                            handleOpenAddCustomization();
                          }}
                          className="w-full text-left px-4 py-2.5 text-sm text-[#141010] hover:bg-[#fafafa] flex items-center gap-2 font-medium cursor-pointer"
                        >
                          <PlusIcon className="w-4 h-4" />
                          <span>New Customization</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenAddExistingCustomizationDrawer}
                          className="w-full text-left px-4 py-2.5 text-sm text-[#141010] hover:bg-[#fafafa] flex items-center gap-2 font-medium cursor-pointer"
                        >
                          <CopyIcon className="w-4 h-4" />
                          <span>Existing Customization</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Two Column Layout: Left Item Switcher, Right Customizations Table */}
            <main className="flex-1 flex flex-row w-full px-4 lg:px-6 py-5 gap-5 items-start font-sans min-h-[calc(100vh-210px)]">
              {/* Left Items Column in Category */}
              <div className="w-60 lg:w-64 shrink-0 flex flex-col bg-[#fdf8f7] rounded-xl border border-[#e7e5e4] overflow-hidden sticky top-6 shadow-xs">
                <div className="p-4 border-b border-[#e7e5e4] flex justify-between items-center bg-[#fdf8f7] shrink-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[18px] font-medium text-[#141010]">
                      Items
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-[#f1edec] text-[#5e5e5e] text-xs font-semibold border border-[#e7e5e4]">
                      {categoryItems?.length || 0}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenAddNewItem}
                    className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#141010] transition-colors cursor-pointer"
                    title="Add Item"
                  >
                    <PlusIcon className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#e7e5e4] max-h-[calc(100vh-300px)]">
                  {categoryItems && categoryItems.length > 0 ? (
                    categoryItems.map(({ item }) => {
                      const isSelected = item._id === selectedItemId;
                      const initialLetter = item.name
                        ? item.name.charAt(0).toUpperCase()
                        : "I";
                      return (
                        <div
                          key={item._id}
                          onClick={() => {
                            setSelectedItemId(item._id);
                            setSelectedCustomizationId(null);
                          }}
                          className={`flex items-center justify-between p-4 cursor-pointer transition-colors border-l-2 group select-none ${
                            isSelected
                              ? "bg-[#fafafa] border-b border-[#e7e5e4] border-l-[#0c0a09]"
                              : "hover:bg-white border-b border-[#e7e5e4] border-l-transparent"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 pr-2">
                            <span
                              className={`cursor-grab text-[#5e5e5e] text-[18px] transition-opacity ${
                                isSelected
                                  ? "opacity-50 group-hover:opacity-100"
                                  : "opacity-0 group-hover:opacity-50"
                              }`}
                            >
                              <DragHandleIcon className="w-4 h-4" />
                            </span>
                            <div className="w-7 h-7 rounded-full bg-[#f1edec] border border-[#e7e5e4] flex items-center justify-center font-bold text-[11px] text-[#141010] shrink-0">
                              {initialLetter}
                            </div>
                            <span
                              className={`text-[15px] truncate ${isSelected ? "font-semibold text-[#141010]" : "text-[#5e5e5e]"}`}
                            >
                              {item.name}
                            </span>
                          </div>

                          {isSelected && (
                            <ChevronRightIcon className="w-4 h-4 text-[#141010] shrink-0" />
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-8 text-center text-xs text-[#5e5e5e]">
                      No items in this category.
                    </div>
                  )}
                </div>
              </div>

              {/* Right Customizations Workspace */}
              <div className="flex-1 flex flex-col bg-[#fdf8f7] rounded-xl border border-[#e7e5e4] overflow-hidden min-h-[500px] shadow-xs">
                {/* Item Hero Banner */}
                <div className="p-6 border-b border-[#e7e5e4] bg-[#fdf8f7] shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <h2 className="font-garamond text-[26px] md:text-[30px] font-normal text-[#141010] leading-tight">
                        {activeItem.name}
                      </h2>
                      <span className="text-xl font-medium text-[#5e5e5e]">
                        {currencySymbol}
                        {(activeItem.price / 100).toFixed(0)}
                      </span>

                      {/* Clean Availability badge */}
                      <PermissionAction
                        allowed={canUpdateMenu("menu")}
                        action="update"
                      >
                        <div
                          role="switch"
                          aria-checked={!!activeItem.isAvailable}
                          aria-disabled={!canUpdateMenu("menu")}
                          onClick={() => {
                            if (!canUpdateMenu("menu")) return;
                            handleToggleItemAvailability(
                              activeItem._id,
                              activeItem.isAvailable,
                              activeItem.name,
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold cursor-pointer transition select-none ${
                            activeItem.isAvailable
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100"
                              : "bg-[#e6e1e1] text-[#5e5e5e] border-[#e7e5e4] hover:bg-[#ddd9d8]"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${activeItem.isAvailable ? "bg-emerald-500" : "bg-gray-400"}`}
                          />
                          <span>
                            {activeItem.isAvailable ? "Available" : "Sold Out"}
                          </span>
                        </div>
                      </PermissionAction>

                      {/* Published switch */}
                      <div className="flex items-center gap-2 pl-2 border-l border-gray-200 select-none">
                        <PermissionAction
                          allowed={canUpdateMenu("menu")}
                          action="update"
                        >
                          <div
                            role="switch"
                            aria-checked={!!activeItem.published}
                            aria-disabled={!canUpdateMenu("menu")}
                            onClick={() => {
                              if (!canUpdateMenu("menu")) return;
                              handleToggleItemPublished(
                                activeItem._id,
                                !!activeItem.published,
                                activeItem.name,
                              );
                            }}
                            className={`w-9 h-5 rounded-full relative cursor-pointer transition-colors ${
                              activeItem.published ? "bg-black" : "bg-gray-300"
                            }`}
                          >
                            <div
                              className={`absolute top-[2px] w-4 h-4 bg-white rounded-full transition-transform ${
                                activeItem.published
                                  ? "right-[2px]"
                                  : "left-[2px]"
                              }`}
                            />
                          </div>
                        </PermissionAction>
                        <span className="text-xs font-medium text-gray-700">
                          Published
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 mt-1.5">
                      Manage add-ons, availability, and customizations available
                      for this item.
                    </p>
                  </div>

                  {/* Quick Action Buttons */}
                  <div className="flex items-center gap-1 text-gray-500">
                    <button
                      type="button"
                      onClick={() => handleOpenEditItem(activeItem)}
                      className="p-2 hover:text-black hover:bg-gray-100 rounded-md transition cursor-pointer"
                      title="View details"
                    >
                      <EyeIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenUnavailabilityModal(activeItem)}
                      className="p-2 hover:text-black hover:bg-gray-100 rounded-md transition cursor-pointer"
                      title="Set unavailability timer"
                    >
                      <ClockIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenDuplicateItem(activeItem)}
                      className="p-2 hover:text-black hover:bg-gray-100 rounded-md transition cursor-pointer"
                      title="Duplicate item"
                    >
                      <CopyIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditItem(activeItem)}
                      className="p-2 hover:text-black hover:bg-gray-100 rounded-md transition cursor-pointer"
                      title="Edit this item"
                    >
                      <EditPencilIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenDeleteItem(activeItem)}
                      className="p-2 hover:text-red-600 hover:bg-red-50 rounded-md transition cursor-pointer"
                      title="Delete item"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Customizations Table */}
                <div className="flex-1 overflow-x-auto overflow-y-auto">
                  <table className="w-full text-left border-collapse font-sans min-w-[620px]">
                    <thead className="bg-white sticky top-0 border-b border-[#e7e5e4] z-10 text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                      <tr>
                        <th className="w-8 px-2 py-3 text-center"></th>
                        <th className="px-3 py-3">CUSTOMIZATION</th>
                        <th className="px-3 py-3">TYPE</th>
                        <th className="px-3 py-3">SELECTION RULES</th>
                        <th className="px-3 py-3">CUSTOMIZATION ITEMS</th>
                        <th className="px-2 py-3 text-center">PUBLISHED</th>
                        <th className="px-3 py-3 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="text-[13px] text-[#1c1b1b]">
                      {itemCustomizations && itemCustomizations.length > 0 ? (
                        itemCustomizations.map((cust, index) => {
                          const choicesCount = cust.items?.length || 0;
                          const isDragging =
                            draggedCustomizationIndex === index;
                          const isDragOver =
                            dragOverCustomizationIndex === index;
                          return (
                            <tr
                              key={cust._id}
                              draggable
                              onDragStart={(e) =>
                                handleCustomizationDragStart(e, index)
                              }
                              onDragOver={(e) =>
                                handleCustomizationDragOver(e, index)
                              }
                              onDrop={(e) => handleCustomizationDrop(e, index)}
                              onDragEnd={handleCustomizationDragEnd}
                              onClick={() => {
                                if (activeCategory?._id && activeItem?._id) {
                                  navigateToCustomization(
                                    activeCategory._id,
                                    activeItem._id,
                                    cust._id,
                                  );
                                } else {
                                  setSelectedCustomizationId(cust._id);
                                }
                              }}
                              className={`border-b border-[#e7e5e4] transition-all select-none cursor-pointer group ${
                                isDragging
                                  ? "opacity-25 bg-[#f1edec]"
                                  : isDragOver
                                    ? "bg-[#f1edec] border-t-2 border-[#141010]"
                                    : "hover:bg-[#fafafa]"
                              }`}
                              title="Click to manage customization items or drag to reorder"
                            >
                              <td className="px-2 py-3 text-center text-[#5e5e5e] opacity-40 group-hover:opacity-100 cursor-grab active:cursor-grabbing">
                                <DragHandleIcon className="w-4 h-4 mx-auto" />
                              </td>
                              <td className="px-3 py-3">
                                <span className="font-semibold text-[#141010] block">
                                  {cust.name}
                                </span>
                                <span className="text-[11px] text-[#5e5e5e] block">
                                  {cust.customizationType === "AddOns"
                                    ? "Add-on modifier group"
                                    : "Kitchen cook instruction"}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                                    cust.customizationType === "AddOns"
                                      ? "bg-[#f1edec] text-[#141010] border-[#e7e5e4]"
                                      : "bg-blue-50 text-blue-700 border-blue-200"
                                  }`}
                                >
                                  {cust.customizationType === "AddOns"
                                    ? "Add-Ons"
                                    : "Preparations"}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-[#5e5e5e]">
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded text-[10px] uppercase tracking-wider ${
                                    cust.required
                                      ? "text-amber-800 bg-amber-100"
                                      : "text-[#5e5e5e] bg-[#f1edec]"
                                  }`}
                                >
                                  {cust.required ? "Required" : "Optional"}
                                </span>
                                <span className="text-[11px] text-[#5e5e5e] ml-1">
                                  · Max {cust.maxSelected ?? 1}{" "}
                                  {cust.maxSelected === 1 ? "item" : "items"}
                                </span>
                              </td>
                              <td className="px-3 py-3">
                                <span className="font-medium text-[#141010] hover:underline">
                                  {choicesCount}{" "}
                                  {choicesCount === 1 ? "item" : "items"}
                                </span>
                              </td>
                              <td className="px-2 py-3 text-center">
                                <div className="inline-flex items-center justify-center gap-2">
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleCustomizationPublished(cust);
                                    }}
                                    className={`w-8 h-4 rounded-full relative cursor-pointer transition-colors ${
                                      cust.published
                                        ? "bg-[#0c0a09]"
                                        : "bg-[#e6e1e1] border border-[#e7e5e4]"
                                    }`}
                                  >
                                    <div
                                      className={`absolute top-[2px] w-3 h-3 bg-white rounded-full transition-transform ${
                                        cust.published
                                          ? "right-[2px]"
                                          : "left-[2px]"
                                      }`}
                                    />
                                  </div>
                                  <span
                                    className={`text-[11px] font-semibold w-7 text-left ${cust.published ? "text-[#141010]" : "text-[#5e5e5e]"}`}
                                  >
                                    {cust.published ? "ON" : "OFF"}
                                  </span>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right space-x-1 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditCustomization(cust);
                                  }}
                                  className="p-1.5 hover:bg-[#f1edec] rounded text-[#5e5e5e] hover:text-[#141010] transition cursor-pointer"
                                  title="Edit customization"
                                >
                                  <EditPencilIcon className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenDeleteCustomization(cust);
                                  }}
                                  className="p-1.5 hover:bg-red-50 hover:text-red-600 rounded text-[#5e5e5e] transition cursor-pointer"
                                  title="Delete customization"
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-12 text-center text-[#5e5e5e] text-xs"
                          >
                            No customizations configured for this item. Click{" "}
                            <strong>+ Add Customization</strong> to add
                            modifiers, portion sizes, or kitchen instructions.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </main>
          </div>
        ) : (
          /* ======================================================== */
          /* VIEW 4: TWO-PANEL INTERFACE (EXACT PREST MOCKUP)         */
          /* ======================================================== */
          <div className="flex flex-col flex-1 min-w-0">
            {/* Workspace Context (Top-level Menu Selector) */}
            <div className="bg-[#fdf8f7] px-6 lg:px-8 py-6 border-b border-[#e7e5e4] shrink-0">
              <div className="flex items-end justify-between w-full">
                <div>
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#5e5e5e] mb-2">
                    Workspace
                  </p>
                  <div className="relative flex items-center gap-4">
                    {/* Menu Title Dropdown Button */}
                    <button
                      type="button"
                      onClick={() => setIsMenuDropdownOpen(!isMenuDropdownOpen)}
                      className="flex items-center gap-2 group cursor-pointer"
                    >
                      <span className="font-garamond text-[32px] text-[#141010] font-normal leading-tight">
                        {activeMenu?.name || "Main Menu"}
                      </span>
                      <span className="text-[#5e5e5e] group-hover:text-[#141010] transition-colors mt-1">
                        <ChevronDownIcon className="w-5 h-5" />
                      </span>
                    </button>

                    {activeMenu?.isActive && (
                      <span className="px-2 py-1 bg-[#f1edec] text-[#5e5e5e] font-sans text-[10px] font-semibold rounded uppercase tracking-wider border border-[#e7e5e4] self-center mt-2">
                        Active
                      </span>
                    )}

                    {/* Menu Dropdown Menu */}
                    {isMenuDropdownOpen && (
                      <div className="absolute left-0 top-full mt-2 w-64 rounded-xl bg-white border border-[#e7e5e4] shadow-xl py-2 z-50 divide-y divide-[#e7e5e4]">
                        <div className="py-1">
                          {menus?.map((m) => {
                            const isSelected = m._id === selectedMenuId;
                            return (
                              <button
                                key={m._id}
                                type="button"
                                onClick={() => {
                                  setSelectedMenuId(m._id);
                                  setSelectedCategoryId(null);
                                  setSelectedItemId(null);
                                  setSelectedCustomizationId(null);
                                  setIsMenuDropdownOpen(false);
                                  navigateToCategory(null, m._id);
                                }}
                                className={`w-full text-left px-4 py-2.5 flex items-center justify-between text-sm transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-[#f1edec] font-semibold text-[#141010]"
                                    : "hover:bg-[#fafafa] text-[#5e5e5e]"
                                }`}
                              >
                                <span>{m.name}</span>
                                {m.isDefault && (
                                  <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-medium">
                                    Default
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <PermissionAction allowed={canCreateMenu("menu")} action="create" className="w-full">
                          <div className="pt-1 w-full">
                            <button
                              type="button"
                              disabled={!canCreateMenu("menu")}
                              onClick={() => {
                                if (!canCreateMenu("menu")) return;
                                setIsMenuDropdownOpen(false);
                                setIsCreateMenuOpen(true);
                              }}
                              className="w-full text-left px-4 py-2.5 text-sm text-[#141010] hover:bg-[#fafafa] flex items-center gap-2 font-medium cursor-pointer disabled:cursor-not-allowed"
                            >
                              <PlusIcon className="w-4 h-4" />
                              <span>Create New Menu</span>
                            </button>
                          </div>
                        </PermissionAction>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-3 font-sans">
                  {activeMenu && (
                    <PermissionAction allowed={canUpdateMenu("menu")} action="update">
                      <button
                        type="button"
                        disabled={!canUpdateMenu("menu")}
                        onClick={() => canUpdateMenu("menu") && openEditMenuDrawer()}
                        className="h-10 px-4 rounded-full border border-[#e7e5e4] bg-transparent hover:bg-[#f1edec] text-[#141010] font-medium text-[15px] transition-colors flex items-center gap-2 cursor-pointer shadow-none disabled:cursor-not-allowed"
                      >
                        <EditPencilIcon className="w-4 h-4 text-[#141010]" />
                        <span>Edit Details</span>
                      </button>
                    </PermissionAction>
                  )}

                  <PermissionAction allowed={canCreateMenu("menu")} action="create">
                    <button
                      type="button"
                      disabled={!canCreateMenu("menu")}
                      onClick={() => canCreateMenu("menu") && setIsCreateMenuOpen(true)}
                      style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                      className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <PlusIcon className="w-4 h-4 text-white" />
                      <span className="text-white font-medium text-[15px]">
                        Create Menu
                      </span>
                    </button>
                  </PermissionAction>
                </div>
              </div>
            </div>

            {/* Empty State Banner */}
            {(!menus || menus.length === 0) && (
              <div className="w-full p-8 text-center bg-[#fdf8f7] rounded-xl border border-[#e7e5e4] mt-6">
                <div className="text-4xl">🍽</div>
                <h2 className="mt-3 font-garamond text-2xl font-normal text-[#141010]">
                  No Menus Created Yet
                </h2>
                <p className="mt-1 text-sm text-[#5e5e5e]">
                  Get started by creating a new menu or loading sample
                  categories (Viral Food, Starters, Mains).
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  <PermissionAction allowed={canCreateMenu("menu")} action="create">
                    <button
                      type="button"
                      disabled={!canCreateMenu("menu")}
                      onClick={() => canCreateMenu("menu") && handleSeedSample()}
                      style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                      className="rounded-full bg-[#0c0a09] text-white px-6 py-2.5 text-sm font-medium shadow-none hover:bg-[#252626] transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      Load Sample Menu (Demo)
                    </button>
                  </PermissionAction>
                  <PermissionAction allowed={canCreateMenu("menu")} action="create">
                    <button
                      type="button"
                      disabled={!canCreateMenu("menu")}
                      onClick={() => canCreateMenu("menu") && setIsCreateMenuOpen(true)}
                      className="rounded-full border border-[#e7e5e4] bg-transparent px-6 py-2.5 text-sm font-medium text-[#141010] hover:bg-[#f1edec] transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      + Create Custom Menu
                    </button>
                  </PermissionAction>
                </div>
              </div>
            )}

            {/* Two Panel Layout */}
            {activeMenu && (
              <main className="flex-1 flex flex-row w-full px-4 lg:px-6 py-5 gap-5 items-start font-sans min-h-[calc(100vh-210px)]">
                {/* ---------------------------------------------------- */}
                {/* LEFT PANEL (Categories)                              */}
                {/* ---------------------------------------------------- */}
                <div className="w-60 lg:w-64 shrink-0 flex flex-col bg-[#fdf8f7] rounded-xl border border-[#e7e5e4] overflow-hidden sticky top-6 shadow-xs">
                  <div className="p-4 border-b border-[#e7e5e4] flex justify-between items-center bg-[#fdf8f7] shrink-0">
                    <h2 className="text-[18px] font-medium text-[#141010]">
                      Categories
                    </h2>
                    <PermissionAction allowed={canCreateMenu("menu")} action="create">
                      <button
                        type="button"
                        disabled={!canCreateMenu("menu")}
                        onClick={() => {
                          if (!canCreateMenu("menu")) return;
                          setEditingCategory(null);
                          setCategoryName("");
                          setCategoryPublished(true);
                          setIsAddCategoryOpen(true);
                        }}
                        className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#141010] transition-colors cursor-pointer disabled:cursor-not-allowed"
                        title={canCreateMenu("menu") ? "Add Category" : undefined}
                      >
                        <PlusIcon className="w-5 h-5" />
                      </button>
                    </PermissionAction>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-[#e7e5e4] max-h-[calc(100vh-300px)]">
                    {categories && categories.length > 0 ? (
                      categories.map((cat, index) => {
                        const isSelected = cat._id === selectedCategoryId;
                        return (
                          <div
                            key={cat._id}
                            draggable
                            onDragStart={(e) =>
                              handleCategoryDragStart(e, index)
                            }
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => handleCategoryDrop(e, index)}
                            onClick={() => {
                              setSelectedCategoryId(cat._id);
                              setSelectedItemId(null);
                              setSelectedCustomizationId(null);
                              navigateToCategory(cat._id);
                            }}
                            className={`flex items-center justify-between p-4 cursor-pointer transition-colors border-l-2 group ${
                              isSelected
                                ? "bg-[#fafafa] border-b border-[#e7e5e4] border-l-[#0c0a09]"
                                : "hover:bg-white border-b border-[#e7e5e4] border-l-transparent"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 pr-2">
                              <span
                                className={`cursor-grab active:cursor-grabbing text-[#5e5e5e] text-[18px] transition-opacity ${
                                  isSelected
                                    ? "opacity-50 group-hover:opacity-100"
                                    : "opacity-0 group-hover:opacity-50"
                                }`}
                              >
                                <DragHandleIcon className="w-4 h-4" />
                              </span>
                              <span
                                className={`text-[15px] truncate ${isSelected ? "font-semibold text-[#141010]" : "text-[#5e5e5e]"}`}
                              >
                                {cat.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              {/* Toggle */}
                              <PermissionAction
                                allowed={canUpdateMenu("menu")}
                                action="update"
                              >
                                <div
                                  role="switch"
                                  aria-checked={!!cat.published}
                                  aria-disabled={!canUpdateMenu("menu")}
                                  onClick={(e) => {
                                    if (!canUpdateMenu("menu")) {
                                      e.stopPropagation();
                                      return;
                                    }
                                    handleToggleCategory(
                                      e,
                                      cat._id,
                                      cat.published,
                                      cat.name,
                                    );
                                  }}
                                  className={`w-8 h-4 rounded-full relative cursor-pointer transition-colors ${
                                    cat.published
                                      ? "bg-[#0c0a09]"
                                      : "bg-[#e6e1e1] border border-[#e7e5e4]"
                                  }`}
                                >
                                  <div
                                    className={`absolute top-[2px] w-3 h-3 bg-white rounded-full transition-transform ${
                                      cat.published
                                        ? "right-[2px]"
                                        : "left-[2px] bg-[#5e5e5e]"
                                    }`}
                                  />
                                </div>
                              </PermissionAction>

                              {/* Edit Button */}
                              <PermissionAction allowed={canUpdateMenu("menu")} action="update">
                                <button
                                  type="button"
                                  disabled={!canUpdateMenu("menu")}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!canUpdateMenu("menu")) return;
                                    setEditingCategory(cat);
                                    setCategoryName(cat.name);
                                    setCategoryPublished(cat.published);
                                    setIsAddCategoryOpen(true);
                                  }}
                                  className={`w-6 h-6 rounded hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] transition-all cursor-pointer disabled:cursor-not-allowed ${
                                    canUpdateMenu("menu") ? "opacity-0 group-hover:opacity-100" : "opacity-60"
                                  }`}
                                  title={canUpdateMenu("menu") ? "Edit Category" : undefined}
                                >
                                  <EditPencilIcon className="w-3.5 h-3.5" />
                                </button>
                              </PermissionAction>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-8 text-center text-xs text-[#5e5e5e]">
                        No categories found. Click <strong>+</strong> to create
                        one.
                      </div>
                    )}
                  </div>
                </div>

                {/* ---------------------------------------------------- */}
                {/* RIGHT PANEL (Items Table - Clean & Clickable)        */}
                {/* ---------------------------------------------------- */}
                <div className="flex-1 flex flex-col bg-[#fdf8f7] rounded-xl border border-[#e7e5e4] overflow-hidden min-h-[360px] max-h-[calc(100vh-230px)] shadow-xs">
                  {activeCategory ? (
                    <>
                      {/* Category Items Header */}
                      <div className="p-6 border-b border-[#e7e5e4] bg-[#fdf8f7] shrink-0 flex justify-between items-start">
                        <div>
                          <h2 className="font-garamond text-[26px] md:text-[30px] font-normal text-[#141010] leading-tight">
                            Items in {activeCategory.name}
                          </h2>
                          <p className="text-[14px] text-[#5e5e5e] mt-1">
                            {activeItemsCount} active items in this category.
                          </p>
                        </div>

                        {/* Add Item Dropdown Button */}
                        <div className="relative">
                          <PermissionAction allowed={canCreateMenu("menu")} action="create">
                            <button
                              type="button"
                              disabled={!canCreateMenu("menu")}
                              onClick={() =>
                                canCreateMenu("menu") &&
                                setIsAddItemDropdownOpen(!isAddItemDropdownOpen)
                              }
                              style={{
                                backgroundColor: "#0c0a09",
                                color: "#ffffff",
                              }}
                              className="h-10 px-5 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <PlusIcon className="w-4 h-4 text-white" />
                              <span className="text-white font-medium text-[15px]">
                                Add Item
                              </span>
                              <ChevronDownIcon className="w-4 h-4 ml-1 text-white opacity-80" />
                            </button>
                          </PermissionAction>

                          {/* Dropdown Popover */}
                          {canCreateMenu("menu") && isAddItemDropdownOpen && (
                            <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-white border border-[#e7e5e4] shadow-xl py-1 z-50 divide-y divide-[#e7e5e4] font-sans">
                              <button
                                type="button"
                                onClick={handleOpenAddNewItem}
                                className="w-full text-left px-4 py-2.5 text-sm text-[#141010] hover:bg-[#fafafa] flex items-center gap-2 font-medium cursor-pointer"
                              >
                                <PlusIcon className="w-4 h-4" />
                                <span>New Item</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleOpenAddExistingItemDrawer}
                                className="w-full text-left px-4 py-2.5 text-sm text-[#141010] hover:bg-[#fafafa] flex items-center gap-2 font-medium cursor-pointer"
                              >
                                <CopyIcon className="w-4 h-4" />
                                <span>Existing Item</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Clean Items Table Matching Mockup */}
                      <div className="flex-1 min-h-0 overflow-y-auto">
                        <table className="w-full text-left border-collapse font-sans">
                          <thead className="bg-white sticky top-0 border-b border-[#e7e5e4] z-10 text-[11px] font-semibold text-[#5e5e5e] uppercase tracking-wider">
                            <tr>
                              <th className="w-12 px-4 py-3"></th>
                              <th className="px-4 py-3">Item Details</th>
                              <th className="px-4 py-3 w-32 text-right">
                                Base Price
                              </th>
                              <th className="px-4 py-3 w-20 text-center">
                                Status
                              </th>
                              <th className="w-16 px-4 py-3 text-right"></th>
                            </tr>
                          </thead>
                          <tbody className="text-[14px] text-[#1c1b1b]">
                            {categoryItems && categoryItems.length > 0 ? (
                              categoryItems.map(
                                ({ categoryItemId, item }, index) => {
                                  const initialLetter = item.name
                                    ? item.name.charAt(0).toUpperCase()
                                    : "I";
                                  return (
                                    <tr
                                      key={categoryItemId}
                                      draggable
                                      onDragStart={(e) =>
                                        handleItemDragStart(e, index)
                                      }
                                      onDragOver={(e) => e.preventDefault()}
                                      onDrop={(e) => handleItemDrop(e, index)}
                                      onClick={() => {
                                        if (activeCategory?._id) {
                                          navigateToItem(
                                            activeCategory._id,
                                            item._id,
                                          );
                                        } else {
                                          setSelectedItemId(item._id);
                                        }
                                      }}
                                      className={`border-b border-[#e7e5e4] hover:bg-[#fafafa] transition-colors group select-none cursor-pointer ${
                                        !item.isAvailable ? "opacity-60" : ""
                                      }`}
                                      title="Click to manage item customizations"
                                    >
                                      {/* Drag Handle */}
                                      <td className="px-4 py-3 text-center">
                                        <span
                                          onClick={(e) => e.stopPropagation()}
                                          className="cursor-grab active:cursor-grabbing text-[#5e5e5e] text-[18px] opacity-0 group-hover:opacity-50 transition-opacity"
                                        >
                                          <DragHandleIcon className="w-4 h-4 mx-auto" />
                                        </span>
                                      </td>

                                      {/* Item Details */}
                                      <td className="px-4 py-3">
                                        <div className="flex items-center gap-4">
                                          <div className="w-12 h-12 rounded-lg bg-[#f1edec] border border-[#e7e5e4] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[#141010] text-sm">
                                            {item.imageUrl ? (
                                              <img
                                                src={item.imageUrl}
                                                loading="lazy"
                                                decoding="async"
                                                alt={item.name}
                                                className="w-full h-full object-cover"
                                              />
                                            ) : (
                                              <span>{initialLetter}</span>
                                            )}
                                          </div>
                                          <div>
                                            <p className="font-semibold text-[16px] text-[#141010] flex items-center gap-2">
                                              <span
                                                className={
                                                  (item.published ?? true)
                                                    ? ""
                                                    : "text-[#928c8a]"
                                                }
                                              >
                                                {item.name}
                                              </span>
                                              {(item.published ?? true) &&
                                                !item.isAvailable && (
                                                  <span className="inline-block px-1.5 py-0.5 bg-[#e6e1e1] text-[#5e5e5e] text-[10px] uppercase font-bold tracking-wider rounded">
                                                    Sold Out
                                                  </span>
                                                )}
                                            </p>
                                            {item.description ? (
                                              <p className="text-[#5e5e5e] text-[13px] line-clamp-1 mt-0.5 max-w-xl">
                                                {stripHtml(item.description)}
                                              </p>
                                            ) : (
                                              <p className="text-[#928c8a] text-[12px] italic mt-0.5">
                                                No description
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      </td>

                                      {/* Base Price */}
                                      <td className="px-4 py-3 text-right font-medium text-[#141010] whitespace-nowrap">
                                        {currencySymbol}
                                        {formatCurrencyAmount(
                                          item.price / 100,
                                          organization?.country,
                                        )}
                                      </td>

                                      {/* Status Toggle */}
                                      <td className="px-4 py-3 text-center">
                                        <PermissionAction allowed={canUpdateMenu("menu")} action="update">
                                          <div
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (!canUpdateMenu("menu")) return;
                                              handleToggleItemPublished(
                                                item._id,
                                                item.published ?? true,
                                                item.name,
                                              );
                                            }}
                                            className={`w-8 h-4 rounded-full relative inline-block transition-colors ${
                                              canUpdateMenu("menu") ? "cursor-pointer" : "cursor-not-allowed"
                                            } ${
                                              (item.published ?? true)
                                                ? "bg-[#0c0a09]"
                                                : "bg-[#e6e1e1] border border-[#e7e5e4]"
                                            }`}
                                            title={
                                              canUpdateMenu("menu")
                                                ? (item.published ?? true)
                                                  ? "Published (Click to Unpublish)"
                                                  : "Unpublished (Click to Publish)"
                                                : undefined
                                            }
                                          >
                                            <div
                                              className={`absolute top-[2px] w-3 h-3 bg-white rounded-full transition-transform ${
                                                (item.published ?? true)
                                                  ? "right-[2px]"
                                                  : "left-[2px] bg-[#5e5e5e]"
                                              }`}
                                            />
                                          </div>
                                        </PermissionAction>
                                      </td>

                                      {/* Edit Icon on Hover */}
                                      <td className="px-4 py-3 text-right">
                                        <PermissionAction allowed={canUpdateMenu("menu")} action="update">
                                          <button
                                            type="button"
                                            disabled={!canUpdateMenu("menu")}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (!canUpdateMenu("menu")) return;
                                              handleOpenEditItem(item);
                                            }}
                                            className={`w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] transition-colors inline-flex cursor-pointer disabled:cursor-not-allowed ${
                                              canUpdateMenu("menu") ? "opacity-0 group-hover:opacity-100" : "opacity-60"
                                            }`}
                                            title={canUpdateMenu("menu") ? "Edit Item Details" : undefined}
                                          >
                                            <EditPencilIcon className="w-4 h-4 text-[#141010]" />
                                          </button>
                                        </PermissionAction>
                                      </td>
                                    </tr>
                                  );
                                },
                              )
                            ) : (
                              <tr>
                                <td
                                  colSpan={5}
                                  className="py-16 text-center text-[#5e5e5e] text-sm"
                                >
                                  No items in this category yet. Click{" "}
                                  <strong>+ Add Item</strong> to create one.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div className="p-16 text-center text-[#5e5e5e] text-sm">
                      Please select a category from the left panel.
                    </div>
                  )}
                </div>
              </main>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: CREATE MENU                       */}
        {/* ---------------------------------------------------- */}
        {isCreateMenuOpen && (
          <div className="fixed inset-0 bg-[#0c0a09]/20 backdrop-blur-sm z-50 transition-opacity flex justify-end font-sans">
            <div className="h-full w-96 max-w-full bg-[#fdf8f7] shadow-2xl border-l border-[#e7e5e4] transform transition-transform duration-300 flex flex-col justify-between">
              <div>
                <div className="p-6 border-b border-[#e7e5e4] flex justify-between items-center bg-[#fdf8f7]">
                  <h2 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                    Create New Menu
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsCreateMenuOpen(false)}
                    className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] hover:text-[#141010] transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <form
                  id="create-menu-form"
                  onSubmit={handleCreateMenuSubmit}
                  className="p-6 space-y-4"
                >
                  {createMenuError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      {createMenuError}
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                      Menu Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={menuName}
                      onChange={(e) => setMenuName(e.target.value)}
                      placeholder="e.g. Breakfast Menu"
                      className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={menuDescription}
                      onChange={(e) => setMenuDescription(e.target.value)}
                      placeholder="Optional details or service times..."
                      className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none"
                    />
                  </div>
                </form>
              </div>

              <div className="p-6 border-t border-[#e7e5e4] bg-[#fdf8f7] flex justify-end gap-3 font-sans">
                <button
                  type="button"
                  onClick={() => setIsCreateMenuOpen(false)}
                  className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent text-[#141010] font-medium text-[15px] hover:bg-[#f1edec] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="create-menu-form"
                  disabled={isCreatingMenu}
                  style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                  className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isCreatingMenu ? "Creating..." : "Create Menu"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: EDIT MENU                         */}
        {/* ---------------------------------------------------- */}
        {isEditMenuOpen && (
          <div className="fixed inset-0 bg-[#0c0a09]/20 backdrop-blur-sm z-50 transition-opacity flex justify-end font-sans">
            <div className="h-full w-96 max-w-full bg-[#fdf8f7] shadow-2xl border-l border-[#e7e5e4] transform transition-transform duration-300 flex flex-col justify-between">
              <div>
                <div className="p-6 border-b border-[#e7e5e4] flex justify-between items-center bg-[#fdf8f7]">
                  <h2 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                    Edit Menu
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsEditMenuOpen(false)}
                    className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] hover:text-[#141010] transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <form
                  id="edit-menu-form"
                  onSubmit={handleEditMenuSubmit}
                  className="p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                      Menu Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={editMenuName}
                      onChange={(e) => setEditMenuName(e.target.value)}
                      className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={editMenuDescription}
                      onChange={(e) => setEditMenuDescription(e.target.value)}
                      className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none"
                    />
                  </div>

                  <div className="pt-4 border-t border-[#e7e5e4] space-y-2">
                    {!activeMenu?.isDefault && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!activeMenu?._id) return;
                          try {
                            const name = activeMenu.name;
                            await setDefaultMenuMutation({
                              id: activeMenu._id,
                            });
                            setIsEditMenuOpen(false);
                            showToast(
                              `Menu "${name}" set as default menu`,
                              "success",
                            );
                          } catch (err: any) {
                            showToast(
                              err.message || "Failed to set default menu",
                              "error",
                            );
                          }
                        }}
                        className="w-full py-2 px-3 text-xs font-medium text-[#141010] bg-[#f1edec] hover:bg-[#e7e5e4] rounded-lg transition cursor-pointer"
                      >
                        ⭐ Set as Default Menu
                      </button>
                    )}

                    {menus && menus.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!activeMenu) return;
                          handleOpenDeleteMenu(activeMenu);
                        }}
                        className="w-full py-2 px-3 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                      >
                        Delete Menu
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="p-6 border-t border-[#e7e5e4] bg-[#fdf8f7] flex justify-end gap-3 font-sans">
                <button
                  type="button"
                  onClick={() => setIsEditMenuOpen(false)}
                  className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent text-[#141010] font-medium text-[15px] hover:bg-[#f1edec] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="edit-menu-form"
                  disabled={isSavingMenu}
                  style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                  className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSavingMenu ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: ADD / EDIT CATEGORY               */}
        {/* ---------------------------------------------------- */}
        {isAddCategoryOpen && (
          <div className="fixed inset-0 bg-[#0c0a09]/20 backdrop-blur-sm z-50 transition-opacity flex justify-end font-sans">
            <div className="h-full w-96 max-w-full bg-[#fdf8f7] shadow-2xl border-l border-[#e7e5e4] transform transition-transform duration-300 flex flex-col justify-between">
              <div>
                <div className="p-6 border-b border-[#e7e5e4] flex justify-between items-center bg-[#fdf8f7]">
                  <h2 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                    {editingCategory ? "Edit Category" : "Add Category"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddCategoryOpen(false);
                      setEditingCategory(null);
                    }}
                    className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] hover:text-[#141010] transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <form
                  id="category-form"
                  onSubmit={handleSaveCategorySubmit}
                  className="p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                      Category Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={categoryName}
                      onChange={(e) => setCategoryName(e.target.value)}
                      placeholder="e.g. Starters, Desserts, Viral Food"
                      className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none"
                    />
                  </div>

                  {editingCategory && canDeleteMenu("menu") && (
                    <div className="pt-4 border-t border-[#e7e5e4]">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenDeleteCategory(editingCategory)
                        }
                        className="w-full py-2 px-3 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                      >
                        Delete Category
                      </button>
                    </div>
                  )}
                </form>
              </div>

              <div className="p-6 border-t border-[#e7e5e4] bg-[#fdf8f7] flex justify-end gap-3 font-sans">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddCategoryOpen(false);
                    setEditingCategory(null);
                  }}
                  className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent text-[#141010] font-medium text-[15px] hover:bg-[#f1edec] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="category-form"
                  disabled={isSavingCategory}
                  style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                  className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSavingCategory
                    ? "Saving..."
                    : editingCategory
                      ? "Save Changes"
                      : "Create Category"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: ADD EXISTING ITEM TO CATEGORY     */}
        {/* ---------------------------------------------------- */}
        {isAddExistingItemOpen && (
          <div className="fixed inset-0 bg-[#0c0a09]/20 backdrop-blur-sm z-50 transition-opacity flex justify-end font-sans">
            <div className="h-full w-[450px] max-w-full bg-[#fdf8f7] shadow-2xl border-l border-[#e7e5e4] transform transition-transform duration-300 flex flex-col justify-between">
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="p-6 border-b border-[#e7e5e4] flex justify-between items-center bg-[#fdf8f7] shrink-0">
                  <div>
                    <h2 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                      Add Existing Item
                    </h2>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Attach an existing item from your catalog to{" "}
                      <strong>{activeCategory?.name}</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddExistingItemOpen(false)}
                    className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] hover:text-[#141010] transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 border-b border-[#e7e5e4] bg-white shrink-0">
                  <input
                    type="text"
                    value={existingItemSearchQuery}
                    onChange={(e) => setExistingItemSearchQuery(e.target.value)}
                    placeholder="Search catalog by name or category..."
                    className="w-full rounded-lg border border-[#e7e5e4] bg-[#f7f3f2] px-3.5 py-2 text-sm text-[#141010] focus:bg-white focus:border-[#141010] outline-none"
                  />
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {existingItemError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      {existingItemError}
                    </div>
                  )}

                  {!existingItemSearchQuery.trim() ? (
                    <div className="py-12 text-center text-xs text-[#5e5e5e]">
                      Type in the search box above to find items in your
                      catalog.
                    </div>
                  ) : filteredExistingItems &&
                    filteredExistingItems.length > 0 ? (
                    filteredExistingItems.map((item) => {
                      const isSelected = selectedExistingItem?._id === item._id;
                      return (
                        <div
                          key={item._id}
                          onClick={() => setSelectedExistingItem(item)}
                          className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition select-none ${
                            isSelected
                              ? "border-[#141010] bg-[#f1edec] ring-1 ring-[#141010]"
                              : "border-[#e7e5e4] bg-white hover:bg-[#fafafa]"
                          }`}
                        >
                          <div>
                            <p className="font-semibold text-sm text-[#141010]">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#5e5e5e] mt-0.5">
                              {item.categoryName
                                ? `In category: ${item.categoryName}`
                                : "Catalog item"}
                            </p>
                          </div>
                          <span className="font-medium text-sm text-[#141010]">
                            {currencySymbol}
                            {formatCurrencyAmount(
                              item.price / 100,
                              organization?.country,
                            )}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-12 text-center text-xs text-[#5e5e5e]">
                      No existing items found matching "
                      {existingItemSearchQuery}".
                    </div>
                  )}
                </div>
              </div>

              <div className="p-6 border-t border-[#e7e5e4] bg-[#fdf8f7] flex justify-end gap-3 font-sans shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddExistingItemOpen(false)}
                  className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent text-[#141010] font-medium text-[15px] hover:bg-[#f1edec] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddExistingItemSubmit}
                  disabled={!selectedExistingItem || isAddingExistingItem}
                  style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                  className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isAddingExistingItem ? "Adding..." : "Add to Category"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: ADD EXISTING CUSTOMIZATION        */}
        {/* ---------------------------------------------------- */}
        {isAddExistingCustomizationOpen && (
          <div className="fixed inset-0 bg-[#0c0a09]/20 backdrop-blur-sm z-50 transition-opacity flex justify-end font-sans">
            <div className="relative w-full max-w-md bg-[#fdf8f7] h-full shadow-2xl border-l border-[#e7e5e4] flex flex-col z-10 justify-between">
              <div>
                <div className="p-6 border-b border-[#e7e5e4] flex items-center justify-between bg-[#fdf8f7]">
                  <div>
                    <h3 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                      Add Existing Customization
                    </h3>
                    <p className="text-xs text-[#5e5e5e] mt-0.5">
                      Attach an existing customization from your catalog to{" "}
                      <strong>{activeItem?.name}</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddExistingCustomizationOpen(false)}
                    className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] hover:text-[#141010] transition-colors cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 border-b border-[#e7e5e4] bg-white shrink-0">
                  <input
                    type="text"
                    value={existingCustomizationSearchQuery}
                    onChange={(e) =>
                      setExistingCustomizationSearchQuery(e.target.value)
                    }
                    placeholder="Search customization by name, type, or item..."
                    className="w-full rounded-lg border border-[#e7e5e4] bg-[#f7f3f2] px-3.5 py-2 text-sm text-[#141010] focus:bg-white focus:border-[#141010] outline-none"
                  />
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[calc(100vh-220px)]">
                  {existingCustomizationError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      {existingCustomizationError}
                    </div>
                  )}

                  {!existingCustomizationSearchQuery.trim() ? (
                    <div className="py-12 text-center text-xs text-[#5e5e5e]">
                      Type in the search box above to find customizations from
                      your catalog.
                    </div>
                  ) : filteredExistingCustomizations &&
                    filteredExistingCustomizations.length > 0 ? (
                    filteredExistingCustomizations.map((cust: any) => {
                      const isSelected =
                        selectedExistingCustomization?._id === cust._id;
                      return (
                        <div
                          key={cust._id}
                          onClick={() => setSelectedExistingCustomization(cust)}
                          className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition select-none ${
                            isSelected
                              ? "border-[#141010] bg-[#f1edec] ring-1 ring-[#141010]"
                              : "border-[#e7e5e4] bg-white hover:bg-[#fafafa]"
                          }`}
                        >
                          <div>
                            <p className="font-semibold text-sm text-[#141010]">
                              {cust.name}
                            </p>
                            <p className="text-xs text-[#5e5e5e] mt-0.5">
                              {cust.itemName
                                ? `${cust.itemName} (${cust.choiceCount} choices)`
                                : `${cust.choiceCount} choices`}
                            </p>
                          </div>
                          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#f1edec] text-[#5e5e5e] border border-[#e7e5e4]">
                            {cust.customizationType === "AddOns"
                              ? "Add-Ons"
                              : "Preparations"}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-12 text-center text-xs text-[#5e5e5e]">
                      No existing customizations found matching "
                      {existingCustomizationSearchQuery}".
                    </div>
                  )}
                </div>
              </div>

              <div className="p-6 border-t border-[#e7e5e4] bg-[#fdf8f7] flex justify-end gap-3 font-sans shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddExistingCustomizationOpen(false)}
                  className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent text-[#141010] font-medium text-[15px] hover:bg-[#f1edec] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddExistingCustomizationSubmit}
                  disabled={
                    !selectedExistingCustomization || isCopyingCustomization
                  }
                  style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                  className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[15px] hover:bg-[#252626] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isCopyingCustomization ? "Adding..." : "Add to Item"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: ADD / EDIT CUSTOMIZATION GROUP    */}
        {/* ---------------------------------------------------- */}
        {(isAddCustomizationOpen || isEditCustomizationOpen) && (
          <div className="fixed inset-0 bg-[#0c0a09]/20 backdrop-blur-sm z-50 transition-opacity flex justify-end font-sans">
            <div className="relative w-full max-w-md bg-[#fdf8f7] h-full shadow-2xl border-l border-[#e7e5e4] flex flex-col z-10 justify-between overflow-hidden">
              {/* Drawer Header */}
              <div className="p-6 border-b border-[#e7e5e4] flex items-center justify-between bg-[#fdf8f7] shrink-0">
                <div>
                  <h3 className="font-garamond text-[24px] text-[#141010] font-normal leading-tight">
                    {isEditCustomizationOpen
                      ? "Edit Customization"
                      : "Add Customization"}
                  </h3>
                  <p className="text-xs text-[#5e5e5e] mt-0.5">
                    Configure customization group for{" "}
                    <strong>{activeItem?.name}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddCustomizationOpen(false);
                    setIsEditCustomizationOpen(false);
                    setEditingCustomization(null);
                  }}
                  className="w-8 h-8 rounded-full hover:bg-[#f1edec] flex items-center justify-center text-[#5e5e5e] hover:text-[#141010] transition cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Content Form (Scrollable) */}
              <form
                id="customization-form"
                onSubmit={handleSaveCustomizationSubmit}
                className="flex-1 overflow-y-auto p-6 space-y-6"
              >
                {/* Customization Type Tabs */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#5e5e5e] mb-2">
                    Type <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 p-1 bg-[#f1edec] rounded-lg border border-[#e7e5e4]">
                    <button
                      type="button"
                      onClick={() => setCustomizationType("AddOns")}
                      className={`py-2 text-xs font-semibold rounded-md transition cursor-pointer text-center ${
                        customizationType === "AddOns"
                          ? "bg-white text-[#141010] shadow-sm font-bold"
                          : "text-[#5e5e5e] hover:text-[#141010]"
                      }`}
                    >
                      Add-Ons
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomizationType("Preparations")}
                      className={`py-2 text-xs font-semibold rounded-md transition cursor-pointer text-center ${
                        customizationType === "Preparations"
                          ? "bg-white text-[#141010] shadow-sm font-bold"
                          : "text-[#5e5e5e] hover:text-[#141010]"
                      }`}
                    >
                      Preparations
                    </button>
                  </div>
                  <p className="text-[11px] text-[#5e5e5e] mt-1.5">
                    {customizationType === "AddOns"
                      ? "Add-ons can have prices (e.g. Extra Cheese, Truffle Dip)."
                      : "Preparation instructions are kitchen notes (e.g. Cooking Style, Mild/Spicy)."}
                  </p>
                </div>

                {/* Customization Name */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                    Customization Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customizationName}
                    onChange={(e) => setCustomizationName(e.target.value)}
                    placeholder="e.g. Cheese, Spice Level, Sauce, Size"
                    className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none font-medium"
                  />
                </div>

                {/* Description / Note */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#5e5e5e]">
                    Description / Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={customizationDesc}
                    onChange={(e) => setCustomizationDesc(e.target.value)}
                    placeholder="e.g. Customer portion or spice level preference"
                    className="w-full rounded-lg border border-[#e7e5e4] bg-white px-3 py-2 text-sm text-[#141010] focus:border-[#141010] focus:ring-0 outline-none"
                  />
                </div>

                {/* Selection Rules Box */}
                <div className="border border-[#e7e5e4] rounded-xl p-4 bg-white space-y-4 shadow-none">
                  <span className="text-xs font-bold text-[#141010] uppercase tracking-wider block">
                    Selection Rules
                  </span>

                  {/* Required Selection Toggle */}
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-medium text-[#141010] block">
                        Required Selection
                      </span>
                      <span className="text-[11px] text-[#5e5e5e]">
                        Customer must select at least 1 option
                      </span>
                    </div>
                    <div
                      onClick={() =>
                        setCustomizationRequired(!customizationRequired)
                      }
                      className={`w-8 h-4 rounded-full relative cursor-pointer transition-colors ${
                        customizationRequired
                          ? "bg-[#0c0a09]"
                          : "bg-[#e6e1e1] border border-[#e7e5e4]"
                      }`}
                    >
                      <div
                        className={`absolute top-[2px] w-3 h-3 bg-white rounded-full transition-transform ${
                          customizationRequired
                            ? "right-[2px]"
                            : "left-[2px] bg-[#5e5e5e]"
                        }`}
                      />
                    </div>
                  </div>

                  {/* Maximum Selections */}
                  <div className="flex items-center justify-between pt-3 border-t border-[#e7e5e4]">
                    <div>
                      <span className="text-xs font-medium text-[#141010] block">
                        Maximum selections allowed
                      </span>
                      <span className="text-[11px] text-[#5e5e5e]">
                        Limit how many customization items can be chosen
                      </span>
                    </div>
                    <div className="flex items-center border border-[#e7e5e4] rounded-lg bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setCustomizationMaxSelected(
                            Math.max(1, customizationMaxSelected - 1),
                          )
                        }
                        className="px-2.5 py-1 text-[#5e5e5e] hover:bg-[#f1edec] border-r border-[#e7e5e4] cursor-pointer"
                      >
                        -
                      </button>
                      <span className="px-3 text-xs font-bold text-[#141010]">
                        {customizationMaxSelected}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomizationMaxSelected(
                            customizationMaxSelected + 1,
                          )
                        }
                        className="px-2.5 py-1 text-[#5e5e5e] hover:bg-[#f1edec] border-l border-[#e7e5e4] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {/* Drawer Footer */}
              <div className="p-6 border-t border-[#e7e5e4] flex items-center justify-end gap-3 bg-[#fdf8f7] shrink-0 font-sans">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddCustomizationOpen(false);
                    setIsEditCustomizationOpen(false);
                    setEditingCustomization(null);
                  }}
                  className="h-10 px-5 rounded-full border border-[#e7e5e4] bg-transparent text-[#141010] font-medium text-[14px] hover:bg-[#f1edec] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="customization-form"
                  disabled={isSavingCustomization}
                  style={{ backgroundColor: "#0c0a09", color: "#ffffff" }}
                  className="h-10 px-6 rounded-full bg-[#0c0a09] text-white font-medium text-[14px] hover:bg-[#252626] transition shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isSavingCustomization
                    ? "Saving..."
                    : isEditCustomizationOpen
                      ? "Save changes"
                      : "Create customization"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* SLIDE-OVER DRAWER: ADD / EDIT CHOICE (OPTION)        */}
        {/* ---------------------------------------------------- */}
        {(isAddChoiceOpen || isEditChoiceOpen) && (
          <div className="fixed inset-0 z-50 overflow-hidden font-sans">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-neutral-900/40 backdrop-blur-[1px] transition-opacity"
              onClick={() => {
                setIsAddChoiceOpen(false);
                setIsEditChoiceOpen(false);
                setEditingChoice(null);
              }}
            />

            {/* Right Drawer */}
            <aside
              className="fixed inset-y-0 right-0 w-full max-w-md bg-white shadow-2xl z-50 flex flex-col border-l border-neutral-200 transition-transform duration-300 ease-out"
              data-purpose="add-choice-drawer"
            >
              {/* Drawer Header */}
              <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between shrink-0 bg-white">
                <h2 className="text-base font-bold text-neutral-900 tracking-tight">
                  {isEditChoiceOpen
                    ? `Edit customization item in "${activeCustomization?.name || "Customization"}"`
                    : `Add customization item to "${activeCustomization?.name || "Customization"}"`}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddChoiceOpen(false);
                    setIsEditChoiceOpen(false);
                    setEditingChoice(null);
                  }}
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-md hover:bg-neutral-100 transition-colors cursor-pointer"
                  title="Close drawer"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="M6 18L18 6M6 6l12 12"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </button>
              </div>

              {/* Drawer Form Scrollable Body */}
              <form
                id="choice-form"
                onSubmit={handleSaveChoiceSubmit}
                className="flex-1 overflow-y-auto px-6 py-5 space-y-6"
              >
                {/* Field: Customization Item Name */}
                <div className="space-y-1.5" data-purpose="field-choice-name">
                  <label
                    className="block text-xs font-semibold text-neutral-700"
                    htmlFor="choice-name"
                  >
                    Customization item name{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="choice-name"
                    type="text"
                    required
                    value={choiceName}
                    onChange={(e) => setChoiceName(e.target.value)}
                    placeholder="e.g. Extra Cheese"
                    className="block w-full rounded-md border border-neutral-300 text-xs px-3 py-2 text-neutral-900 placeholder-neutral-400 focus:border-neutral-900 focus:ring-neutral-900 shadow-xs outline-none"
                  />
                </div>

                {/* Field: Additional Price */}
                <div className="space-y-1.5" data-purpose="field-price">
                  <label
                    className="block text-xs font-semibold text-neutral-700"
                    htmlFor="choice-price"
                  >
                    Additional price ({currencySymbol}){" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="flex rounded-md border border-neutral-300 bg-white overflow-hidden focus-within:border-neutral-900 focus-within:ring-1 focus-within:ring-neutral-900 shadow-xs">
                    <div className="inline-flex items-center px-3 bg-neutral-50 border-r border-neutral-200">
                      <span className="text-neutral-500 text-xs font-semibold whitespace-nowrap">
                        {currencySymbol}
                      </span>
                    </div>
                    <input
                      id="choice-price"
                      type="number"
                      step="0.01"
                      required
                      value={choicePrice}
                      onChange={(e) => setChoicePrice(e.target.value)}
                      placeholder="0.00"
                      className="block w-full bg-transparent text-xs px-3 py-2 text-neutral-900 placeholder-neutral-400 focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-tight">
                    Additional amount added to the item's base price. (Add 0 for
                    free item)
                  </p>
                </div>

                {/* Advanced Details Collapsible (Accordion) */}
                <div
                  className="border-t border-neutral-200 pt-3"
                  data-purpose="advanced-details-accordion"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setIsChoiceAdvancedOpen(!isChoiceAdvancedOpen)
                    }
                    className="w-full flex items-center justify-between py-1 text-xs font-semibold text-neutral-900 select-none cursor-pointer"
                  >
                    <span className="flex items-center">
                      <svg
                        className={`w-3.5 h-3.5 mr-1 text-neutral-500 transform transition-transform duration-200 ${
                          isChoiceAdvancedOpen ? "rotate-90" : ""
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          d="M9 5l7 7-7 7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                      Advanced details
                    </span>
                    <span className="text-[10px] text-neutral-400 font-normal uppercase tracking-wider">
                      {isChoiceAdvancedOpen ? "Configured" : "Optional"}
                    </span>
                  </button>

                  {/* Advanced Inner Inputs */}
                  {isChoiceAdvancedOpen && (
                    <div className="mt-4 space-y-4 pl-4 border-l-2 border-neutral-100">
                      {/* Description */}
                      <div className="space-y-1">
                        <label
                          className="block text-[11px] font-medium text-neutral-700"
                          htmlFor="adv-desc"
                        >
                          Description (Optional)
                        </label>
                        <textarea
                          id="adv-desc"
                          rows={2}
                          value={choiceDescription}
                          onChange={(e) => setChoiceDescription(e.target.value)}
                          placeholder="Short description for receipt or menu summary..."
                          className="block w-full rounded-md border border-neutral-300 text-xs text-neutral-900 placeholder-neutral-400 focus:border-neutral-900 focus:ring-neutral-900 p-2.5 outline-none shadow-xs"
                        />
                      </div>

                      {/* Tax Checkbox & Calculation Engine */}
                      <div className="space-y-3 pt-1">
                        <div className="flex items-start">
                          <div className="flex h-5 items-center">
                            <input
                              id="is-taxable"
                              type="checkbox"
                              checked={choiceIsGst}
                              onChange={(e) => setChoiceIsGst(e.target.checked)}
                              className="h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer accent-[#0c0a09]"
                            />
                          </div>
                          <div className="ml-2.5 text-xs">
                            <label
                              className="font-medium text-neutral-700 cursor-pointer"
                              htmlFor="is-taxable"
                            >
                              Tax applicable
                            </label>
                            <p className="text-[11px] text-neutral-400">
                              Include in regular item tax calculations
                            </p>
                          </div>
                        </div>

                        {choiceIsGst && (
                          <div className="space-y-3 pl-6 pt-1">
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-neutral-600">
                                Tax Group / Rate
                              </label>
                              <div className="relative">
                                <select
                                  value={
                                    choiceSelectedTaxGroupId === "none"
                                      ? "none"
                                      : choiceSelectedTaxGroupId ||
                                        resolvedChoiceTaxGroup?._id ||
                                        "none"
                                  }
                                  onChange={(e) =>
                                    setChoiceSelectedTaxGroupId(e.target.value)
                                  }
                                  className="w-full bg-white border border-neutral-300 rounded-md px-3 py-1.5 appearance-none focus:outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 text-neutral-900 text-xs font-medium shadow-xs"
                                >
                                  {taxGroups && taxGroups.length > 0 ? (
                                    <>
                                      <option value="none">None (0% Tax)</option>
                                      {taxGroups.map((tg) => (
                                        <option key={tg._id} value={tg._id}>
                                          {tg.name}{" "}
                                          {tg.isDefault ? "⭐ (Default)" : ""}
                                        </option>
                                      ))}
                                    </>
                                  ) : (
                                    <option value="none">None (0% Tax)</option>
                                  )}
                                </select>
                                <ChevronDownIcon className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-neutral-500 pointer-events-none" />
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-neutral-600">
                                Tax Calculation Mode
                              </label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setChoiceTaxMode("inclusive")}
                                  className={`py-1.5 px-2 text-xs font-medium rounded-md border text-center transition-all cursor-pointer ${
                                    choiceTaxMode === "inclusive"
                                      ? "bg-neutral-900 text-white border-neutral-900 shadow-xs font-semibold"
                                      : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-50"
                                  }`}
                                >
                                  Tax Inclusive
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setChoiceTaxMode("exclusive")}
                                  className={`py-1.5 px-2 text-xs font-medium rounded-md border text-center transition-all cursor-pointer ${
                                    choiceTaxMode === "exclusive"
                                      ? "bg-neutral-900 text-white border-neutral-900 shadow-xs font-semibold"
                                      : "bg-white text-neutral-600 border-neutral-300 hover:bg-neutral-50"
                                  }`}
                                >
                                  Tax Exclusive
                                </button>
                              </div>
                            </div>

                            {choiceTaxBreakdown && (
                              <div className="p-2.5 rounded-md bg-neutral-50 border border-neutral-200 space-y-1 text-[11px]">
                                <div className="flex items-center justify-between font-semibold text-neutral-900 border-b border-neutral-200 pb-1">
                                  <span>
                                    Tax Breakdown (
                                    {choiceTaxBreakdown.totalRate}%):
                                  </span>
                                  <span
                                    className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded border ${
                                      choiceTaxBreakdown.mode === "inclusive"
                                        ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                        : "text-blue-700 bg-blue-50 border-blue-200"
                                    }`}
                                  >
                                    {choiceTaxBreakdown.mode === "inclusive"
                                      ? "Inclusive"
                                      : "Exclusive"}
                                  </span>
                                </div>
                                <div className="flex justify-between text-neutral-500">
                                  <span>Base:</span>
                                  <span className="font-medium text-neutral-900">
                                    {currencySymbol}
                                    {choiceTaxBreakdown.basePrice}
                                  </span>
                                </div>
                                {choiceTaxBreakdown.totalRate === 0 && (
                                  <div className="flex justify-between text-neutral-500">
                                    <span>• Tax (0%):</span>
                                    <span className="font-medium text-neutral-900">
                                      +{currencySymbol}0.00
                                    </span>
                                  </div>
                                )}
                                {choiceTaxBreakdown.components.map((c, idx) => (
                                  <div
                                    key={idx}
                                    className="flex justify-between text-neutral-500"
                                  >
                                    <span>
                                      • {c.name} ({c.rate}%):
                                    </span>
                                    <span className="font-medium text-neutral-900">
                                      +{currencySymbol}
                                      {c.amount}
                                    </span>
                                  </div>
                                ))}
                                <div className="flex justify-between text-neutral-900 font-bold pt-1 border-t border-neutral-200">
                                  <span>Total Customer Pays:</span>
                                  <span>
                                    {currencySymbol}
                                    {choiceTaxBreakdown.finalPrice}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Show Quantity */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-neutral-700">
                            Show quantity
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={choiceShowQuantity}
                            onClick={() =>
                              setChoiceShowQuantity(!choiceShowQuantity)
                            }
                            className={`${
                              choiceShowQuantity
                                ? "bg-neutral-900"
                                : "bg-neutral-200"
                            } relative inline-flex h-4 w-7 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none`}
                          >
                            <span
                              aria-hidden="true"
                              className={`${
                                choiceShowQuantity
                                  ? "translate-x-3"
                                  : "translate-x-0"
                              } pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`}
                            />
                          </button>
                        </div>
                        {choiceShowQuantity && (
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              step="0.01"
                              value={choiceQuantity}
                              onChange={(e) =>
                                setChoiceQuantity(e.target.value)
                              }
                              placeholder="Quantity (e.g. 50)"
                              className="block w-full rounded-md border border-neutral-300 text-xs py-1.5 px-3 text-neutral-900 focus:border-neutral-900 focus:ring-neutral-900 shadow-xs outline-none"
                            />
                            <select
                              value={choiceQuantityUnit}
                              onChange={(e) =>
                                setChoiceQuantityUnit(e.target.value)
                              }
                              className="block w-full rounded-md border border-neutral-300 text-xs py-1.5 px-3 text-neutral-900 focus:border-neutral-900 focus:ring-neutral-900 shadow-xs outline-none"
                            >
                              <option value="g">gm (Grams)</option>
                              <option value="ml">ml (Millilitres)</option>
                              <option value="pcs">pcs (Pieces)</option>
                              <option value="portion">portion</option>
                              <option value="oz">oz (Ounces)</option>
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Show Calories */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-neutral-700">
                            Show calorie value
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={choiceShowCalorie}
                            onClick={() =>
                              setChoiceShowCalorie(!choiceShowCalorie)
                            }
                            className={`${
                              choiceShowCalorie
                                ? "bg-neutral-900"
                                : "bg-neutral-200"
                            } relative inline-flex h-4 w-7 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none`}
                          >
                            <span
                              aria-hidden="true"
                              className={`${
                                choiceShowCalorie
                                  ? "translate-x-3"
                                  : "translate-x-0"
                              } pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`}
                            />
                          </button>
                        </div>
                        {choiceShowCalorie && (
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              value={choiceCalorie}
                              onChange={(e) => setChoiceCalorie(e.target.value)}
                              placeholder="Calories (e.g. 150)"
                              className="block w-full rounded-md border border-neutral-300 text-xs py-1.5 px-3 text-neutral-900 focus:border-neutral-900 focus:ring-neutral-900 shadow-xs outline-none"
                            />
                            <select
                              value={choiceCalorieMetric}
                              onChange={(e) =>
                                setChoiceCalorieMetric(e.target.value)
                              }
                              className="block w-full rounded-md border border-neutral-300 text-xs py-1.5 px-3 text-neutral-900 focus:border-neutral-900 focus:ring-neutral-900 shadow-xs outline-none"
                            >
                              <option value="kcal">kcal</option>
                              <option value="cal">cal</option>
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Dietary Type */}
                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-medium text-neutral-700">
                          Dietary classification
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {availableItemTypes.map((type) => {
                            const isSelected =
                              choiceDietaryType === type.id ||
                              choiceDietaryType.toLowerCase() ===
                                type.name.toLowerCase() ||
                              (choiceDietaryType === "veg" &&
                                type.name.toLowerCase() === "vegetarian");
                            return (
                              <button
                                key={type.id}
                                type="button"
                                onClick={() => setChoiceDietaryType(type.id)}
                                className={`inline-flex items-center px-2.5 py-1 rounded text-xs transition-colors cursor-pointer ${
                                  isSelected
                                    ? "font-semibold bg-neutral-900 text-white shadow-xs"
                                    : "font-medium bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-50"
                                }`}
                              >
                                <span className="mr-1.5">{type.icon}</span>
                                {type.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </form>

              {/* Drawer Sticky Footer Actions */}
              <div
                className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex items-center justify-end space-x-3 shrink-0"
                data-purpose="drawer-footer"
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsAddChoiceOpen(false);
                    setIsEditChoiceOpen(false);
                    setEditingChoice(null);
                  }}
                  className="px-4 py-2 border border-neutral-300 text-xs font-semibold rounded-md text-neutral-700 bg-white hover:bg-neutral-100 transition-colors shadow-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="choice-form"
                  disabled={isSavingChoice}
                  className="px-4 py-2 border border-transparent text-xs font-semibold rounded-md shadow-xs text-white bg-neutral-900 hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingChoice
                    ? "Saving..."
                    : isEditChoiceOpen
                      ? "Save customization item"
                      : "Save customization item"}
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: CHANGE UNAVAILABILITY (PREST DESIGN)          */}
        {/* ---------------------------------------------------- */}
        {isUnavailabilityModalOpen && targetUnavailabilityItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isSavingUnavailability) {
                  setIsUnavailabilityModalOpen(false);
                  setTargetUnavailabilityItem(null);
                }
              }}
            />
            <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden border border-gray-200 flex flex-col z-10">
              {/* Header */}
              <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-gray-900 tracking-tight">
                    {unavailabilityTargetType === "choice"
                      ? "Change unavailability"
                      : "Change unavailability"}
                  </h3>
                  <TooltipWrapper
                    preferredSide="bottom"
                    maxWidthClass="max-w-64"
                    content={
                      <div className="flex flex-col">
                        <span className="font-bold text-xs text-white">
                          {unavailabilityTargetType === "choice"
                            ? "Customization Item Unavailability"
                            : "Item Unavailability"}
                        </span>
                        <span className="text-[11px] text-gray-300 leading-relaxed mt-1">
                          {unavailabilityTargetType === "choice"
                            ? "Temporarily hide this customization item from your online store and customer ordering for a specific duration or shift."
                            : "Temporarily hide this item from your online store and customer ordering for a specific duration or shift."}
                        </span>
                      </div>
                    }
                  >
                    <button
                      type="button"
                      className="text-gray-400 hover:text-gray-700 transition p-0.5 rounded cursor-pointer"
                    >
                      <InfoIcon className="w-4 h-4 text-gray-400 hover:text-gray-700 transition-colors" />
                    </button>
                  </TooltipWrapper>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isSavingUnavailability) {
                      setIsUnavailabilityModalOpen(false);
                      setTargetUnavailabilityItem(null);
                    }
                  }}
                  className="text-gray-400 hover:text-gray-700 p-1 rounded-md hover:bg-gray-100 transition cursor-pointer"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Body Content */}
              <div className="p-6 space-y-6 bg-white">
                {/* Item Price Box */}
                <div className="border border-gray-200 rounded-lg px-4 py-3.5 flex items-center justify-between bg-white shadow-xs">
                  <span className="text-sm font-bold text-gray-900 truncate pr-2">
                    {targetUnavailabilityItem.name}
                  </span>
                  <span className="text-sm font-semibold text-gray-900 shrink-0">
                    {unavailabilityTargetType === "choice"
                      ? targetUnavailabilityItem.price > 0
                        ? `+${currencySymbol}${formatCurrencyAmount(targetUnavailabilityItem.price / 100, organization?.country)}`
                        : `${currencySymbol}0.00 (Free)`
                      : `${currencySymbol}${formatCurrencyAmount(targetUnavailabilityItem.price / 100, organization?.country)}`}
                  </span>
                </div>

                {/* Switch Row */}
                <div
                  onClick={() => setUnavailabilityToggle(!unavailabilityToggle)}
                  className="flex items-center justify-between pt-1 cursor-pointer select-none"
                >
                  <span className="text-sm font-bold text-gray-900">
                    {unavailabilityTargetType === "choice"
                      ? "Make this customization item unavailable"
                      : "Make this item unavailable"}
                  </span>
                  <div
                    className={`w-10 h-5 rounded-full relative transition-colors ${
                      unavailabilityToggle ? "bg-neutral-800" : "bg-gray-300"
                    }`}
                  >
                    <div
                      className={`absolute top-[2px] w-4 h-4 bg-white rounded-full transition-transform ${
                        unavailabilityToggle ? "right-[2px]" : "left-[2px]"
                      }`}
                    />
                  </div>
                </div>

                {/* Unavailability Duration */}
                {unavailabilityToggle && (
                  <div className="space-y-2 pt-1">
                    <label className="block text-xs font-semibold text-gray-500">
                      Unavailability duration
                    </label>
                    <div className="grid grid-cols-4 border border-gray-200 rounded-lg overflow-hidden bg-white text-xs divide-x divide-gray-200">
                      {[
                        { id: "12", label: "12 Hours" },
                        { id: "24", label: "24 Hours" },
                        { id: "48", label: "48 Hours" },
                        { id: "custom", label: "Custom" },
                      ].map((dur) => (
                        <button
                          key={dur.id}
                          type="button"
                          onClick={() =>
                            setUnavailabilityDuration(dur.id as any)
                          }
                          className={`py-2.5 px-2 text-center transition cursor-pointer ${
                            unavailabilityDuration === dur.id
                              ? "bg-gray-100 text-gray-900 font-bold shadow-xs"
                              : "text-gray-600 hover:bg-gray-50 font-medium"
                          }`}
                        >
                          {dur.label}
                        </button>
                      ))}
                    </div>

                    {unavailabilityDuration === "custom" && (
                      <div className="pt-2">
                        <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                          Custom Duration (Hours)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={customDurationHours}
                          onChange={(e) =>
                            setCustomDurationHours(e.target.value)
                          }
                          placeholder="e.g. 72"
                          className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-900 focus:border-black outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUnavailabilityModalOpen(false);
                      setTargetUnavailabilityItem(null);
                    }}
                    className="w-full py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-lg text-xs transition text-center cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveUnavailabilityConfirm}
                    disabled={isSavingUnavailability}
                    className="w-full py-2.5 px-4 bg-neutral-700 hover:bg-neutral-800 text-white font-semibold rounded-lg text-xs shadow-sm transition text-center cursor-pointer disabled:opacity-50"
                  >
                    {isSavingUnavailability ? "Saving..." : "Confirm"}
                  </button>
                </div>

                {/* Footnote text */}
                <p className="text-[11px] leading-relaxed text-gray-500 pt-1">
                  {unavailabilityTargetType === "choice"
                    ? "Note: This particular customization item will become unavailable to your online store till the duration you have selected above. To make this customization item available again before the fixed duration, just turn off the switch and hit confirm, so the customization item will be available again."
                    : "Note: This particular item will become unavailable to your online store till the duration you have selected above. To make this item available again before the fixed duration, just turn off the switch and hit confirm, so the item will be available again."}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: DUPLICATE ITEM / CHOICE (PREST DESIGN)        */}
        {/* ---------------------------------------------------- */}
        {isDuplicateItemModalOpen && targetDuplicateItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isDuplicatingItem) {
                  setIsDuplicateItemModalOpen(false);
                  setTargetDuplicateItem(null);
                }
              }}
            />
            <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden border border-gray-200 flex flex-col z-10">
              {/* Header */}
              <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900 tracking-tight">
                  {duplicateTargetType === "choice"
                    ? "Duplicate Customization Item"
                    : "Duplicate Item"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    if (!isDuplicatingItem) {
                      setIsDuplicateItemModalOpen(false);
                      setTargetDuplicateItem(null);
                    }
                  }}
                  className="text-gray-400 hover:text-gray-700 p-1 rounded-md hover:bg-gray-100 transition cursor-pointer"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Body Content */}
              <div className="p-6 space-y-5 bg-white">
                {/* Source item info */}
                <div className="border border-gray-200 rounded-lg px-4 py-3.5 flex items-center justify-between bg-white shadow-xs">
                  <div>
                    <span className="text-xs text-gray-500 block">
                      {duplicateTargetType === "choice"
                        ? "Source Customization Item"
                        : "Source Item"}
                    </span>
                    <span className="text-sm font-bold text-gray-900 truncate">
                      {targetDuplicateItem.name}
                    </span>
                  </div>
                  <span className="text-sm font-semibold text-gray-900 shrink-0">
                    {duplicateTargetType === "choice"
                      ? targetDuplicateItem.price > 0
                        ? `+${currencySymbol}${formatCurrencyAmount(targetDuplicateItem.price / 100, organization?.country)}`
                        : `${currencySymbol}0.00 (Free)`
                      : `${currencySymbol}${formatCurrencyAmount(targetDuplicateItem.price / 100, organization?.country)}`}
                  </span>
                </div>

                {/* New Item Name */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-700">
                    {duplicateTargetType === "choice"
                      ? "New customization item name"
                      : "New item name"}
                  </label>
                  <input
                    type="text"
                    value={duplicateItemNewName}
                    onChange={(e) => setDuplicateItemNewName(e.target.value)}
                    className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2.5 text-sm text-gray-900 focus:border-black outline-none font-medium"
                    placeholder={
                      duplicateTargetType === "choice"
                        ? "e.g. Spice(1)"
                        : "e.g. Vadapav(1)"
                    }
                  />
                  <p className="text-[11px] text-gray-500">
                    {duplicateTargetType === "choice"
                      ? "A clone will be created in this customization group with the same price and settings."
                      : "A clone will be created with all customization groups and items from the source item."}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDuplicateItemModalOpen(false);
                      setTargetDuplicateItem(null);
                    }}
                    className="w-full py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-lg text-xs transition text-center cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDuplicateItem}
                    disabled={isDuplicatingItem || !duplicateItemNewName.trim()}
                    className="w-full py-2.5 px-4 bg-neutral-800 hover:bg-black text-white font-semibold rounded-lg text-xs shadow-sm transition text-center cursor-pointer disabled:opacity-50"
                  >
                    {isDuplicatingItem ? "Duplicating..." : "Duplicate"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: DELETE ITEM (PREST DESIGN)                    */}
        {/* ---------------------------------------------------- */}
        {isDeleteItemModalOpen && targetDeleteItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isDeletingItem) {
                  setIsDeleteItemModalOpen(false);
                  setTargetDeleteItem(null);
                }
              }}
            />
            <div className="relative w-full max-w-sm bg-white rounded-xl shadow-2xl p-6 z-10 space-y-4 border border-gray-200">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangleIcon className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  Delete item?
                </h4>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-gray-900">
                    {targetDeleteItem.name}
                  </strong>
                  ? This action will remove this item and its customization
                  settings. This action cannot be undone.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeleteItemModalOpen(false);
                    setTargetDeleteItem(null);
                  }}
                  className="px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-md text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteItem}
                  disabled={isDeletingItem}
                  className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  {isDeletingItem ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: DELETE CATEGORY                               */}
        {/* ---------------------------------------------------- */}
        {isDeleteCategoryModalOpen && targetDeleteCategory && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isDeletingCategory) {
                  setIsDeleteCategoryModalOpen(false);
                  setTargetDeleteCategory(null);
                }
              }}
            />
            <div className="relative w-full max-w-sm bg-white rounded-xl shadow-2xl p-6 z-10 space-y-4 border border-gray-200">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangleIcon className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  Delete category?
                </h4>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-gray-900">
                    {targetDeleteCategory.name}
                  </strong>
                  ? This action will remove this category and unassign its items
                  from this category. This action cannot be undone.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeleteCategoryModalOpen(false);
                    setTargetDeleteCategory(null);
                  }}
                  className="px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-md text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteCategory}
                  disabled={isDeletingCategory}
                  className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  {isDeletingCategory ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: DELETE MENU                                   */}
        {/* ---------------------------------------------------- */}
        {isDeleteMenuModalOpen && targetDeleteMenu && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isDeletingMenu) {
                  setIsDeleteMenuModalOpen(false);
                  setTargetDeleteMenu(null);
                }
              }}
            />
            <div className="relative w-full max-w-sm bg-white rounded-xl shadow-2xl p-6 z-10 space-y-4 border border-gray-200">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangleIcon className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  Delete menu?
                </h4>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-gray-900">
                    {targetDeleteMenu.name}
                  </strong>
                  ? This action will remove this menu and its categories. This
                  action cannot be undone.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeleteMenuModalOpen(false);
                    setTargetDeleteMenu(null);
                  }}
                  className="px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-md text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteMenu}
                  disabled={isDeletingMenu}
                  className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  {isDeletingMenu ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: DELETE CUSTOMIZATION GROUP                    */}
        {/* ---------------------------------------------------- */}
        {isDeleteCustomizationOpen && targetDeleteCustomization && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isDeletingCustomization) {
                  setIsDeleteCustomizationOpen(false);
                  setTargetDeleteCustomization(null);
                }
              }}
            />
            <div className="relative w-full max-w-sm bg-white rounded-xl shadow-2xl p-6 z-10 space-y-4 border border-gray-200">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangleIcon className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  Delete customization?
                </h4>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-gray-900">
                    {targetDeleteCustomization.name}
                  </strong>
                  ? This action will remove this customization group and all its
                  modifier options.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeleteCustomizationOpen(false);
                    setTargetDeleteCustomization(null);
                  }}
                  className="px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-md text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCustomizationConfirm}
                  disabled={isDeletingCustomization}
                  className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  {isDeletingCustomization ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: DELETE CHOICE / CUSTOMIZATION ITEM            */}
        {/* ---------------------------------------------------- */}
        {isDeleteChoiceOpen && targetDeleteChoice && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!isDeletingChoice) {
                  setIsDeleteChoiceOpen(false);
                  setTargetDeleteChoice(null);
                }
              }}
            />
            <div className="relative w-full max-w-sm bg-white rounded-xl shadow-2xl p-6 z-10 space-y-4 border border-gray-200">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
                <AlertTriangleIcon className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  Delete customization item?
                </h4>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-gray-900">
                    {targetDeleteChoice.name}
                  </strong>
                  ? This action will remove this modifier item.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeleteChoiceOpen(false);
                    setTargetDeleteChoice(null);
                  }}
                  className="px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-md text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteChoiceConfirm}
                  disabled={isDeletingChoice}
                  className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  {isDeletingChoice ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* MODAL: ON-DEMAND MEDIA PREVIEW (3D & VIDEO)          */}
        {/* ---------------------------------------------------- */}
        {mediaPreviewModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
            <div
              className="fixed inset-0"
              onClick={() => setMediaPreviewModal(null)}
            />
            <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl p-6 z-10 space-y-4 border border-gray-200 flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h4 className="text-base font-bold text-gray-900 truncate">
                  {mediaPreviewModal.title}
                </h4>
                <button
                  type="button"
                  onClick={() => setMediaPreviewModal(null)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-hidden flex items-center justify-center min-h-[300px] bg-[#f7f3f2] rounded-xl relative p-4">
                {mediaPreviewModal.type === "video" && (
                  <video
                    src={mediaPreviewModal.url}
                    controls
                    autoPlay
                    className="max-w-full max-h-[60vh] rounded-lg shadow-md"
                  />
                )}

                {mediaPreviewModal.type === "3d_android" && (
                  // @ts-expect-error model-viewer is a web component
                  <model-viewer
                    src={mediaPreviewModal.url}
                    camera-controls
                    auto-rotate
                    shadow-intensity="1"
                    style={{ width: "100%", height: "400px" }}
                  />
                )}

                {mediaPreviewModal.type === "3d_ios" && (
                  <div className="flex flex-col items-center justify-center text-center p-6 space-y-4">
                    <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <BoxIcon className="w-8 h-8 text-emerald-600" />
                    </div>
                    <div>
                      <h5 className="font-semibold text-gray-900 text-sm">
                        iOS 3D AR Model (.usdz)
                      </h5>
                      <p className="text-xs text-gray-500 mt-1 max-w-sm">
                        Apple USDZ models render directly in AR Quick Look on
                        iPhone & iPad Safari.
                      </p>
                    </div>
                    <a
                      href={mediaPreviewModal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-[#141010] text-white rounded-lg text-xs font-semibold hover:bg-black transition shadow-xs"
                    >
                      Open / Download USDZ Model
                    </a>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setMediaPreviewModal(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Create Preference Modal */}
        {isQuickCreatePrefOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 flex flex-col gap-4 border border-[#e7e5e4]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#0c0a09]">
                  Add Chef Prep Preference
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickCreatePrefOpen(false);
                    setQuickCreatePrefName("");
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#78716c] hover:bg-[#f5f5f4]"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    close
                  </span>
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0c0a09] uppercase tracking-wider mb-1.5">
                  Preference Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={quickCreatePrefName}
                  onChange={(e) => setQuickCreatePrefName(e.target.value)}
                  placeholder="e.g. No Onion, Less Spicy"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#e7e5e4] text-sm text-[#0c0a09] outline-none focus:border-black"
                  autoFocus
                />
                <p className="text-xs text-[#78716c] mt-1.5">
                  Instructs the kitchen prep station without altering inventory
                  deductions or pricing.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickCreatePrefOpen(false);
                    setQuickCreatePrefName("");
                  }}
                  className="px-4 py-2 rounded-full text-xs font-medium text-[#78716c] hover:bg-[#f5f5f4]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    !quickCreatePrefName.trim() || isSubmittingQuickPref
                  }
                  onClick={async () => {
                    if (!organization?._id || !quickCreatePrefName.trim())
                      return;
                    setIsSubmittingQuickPref(true);
                    try {
                      const newPrefId = await createPreferenceMutation({
                        organizationId: organization._id,
                        name: quickCreatePrefName.trim(),
                      });
                      setSelectedChefPrepPrefIds((prev) => [
                        ...prev,
                        newPrefId,
                      ]);
                      setQuickCreatePrefName("");
                      setIsQuickCreatePrefOpen(false);
                      showToast(
                        `Preference "${quickCreatePrefName.trim()}" created`,
                        "success",
                      );
                    } catch (err: any) {
                      showToast(
                        err.message || "Failed to create preference",
                        "error",
                      );
                    } finally {
                      setIsSubmittingQuickPref(false);
                    }
                  }}
                  style={{ color: "#ffffff", backgroundColor: "#0c0a09" }}
                  className="px-5 py-2 rounded-full text-xs font-semibold bg-[#0c0a09] !text-white hover:bg-[#252626] disabled:opacity-50"
                >
                  <span className="!text-white" style={{ color: "#ffffff" }}>
                    {isSubmittingQuickPref ? "Creating..." : "Create & Select"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toast Notification Component */}
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    </PosShell>
  );
}
