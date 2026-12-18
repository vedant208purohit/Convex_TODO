"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  CUSTOMER_QR_STATUS_MESSAGES,
  KeyboardWedgeBuffer,
  looksLikeCustomerQr,
  toDialCode,
  toLocalPhone,
} from "./customerQrScan";

export interface ScannedCustomer {
  _id: Id<"customers">;
  firstName?: string;
  lastName?: string;
  phone: string;
  /** Phone without the country code, ready for the cashier phone field. */
  localPhone: string;
  /** "+NN" dial code, when the customer record has one. */
  dialCode?: string;
  email?: string;
  isPhoneVerified: boolean;
}

export type CustomerQrResolveResult =
  | { ok: true; customer: ScannedCustomer }
  | { ok: false; message: string };

/** Resolves a scanned "My QR" payload to the store's customer record. */
export function useResolveCustomerQr(
  organizationId: Id<"organizations"> | undefined,
) {
  const resolveMutation = useMutation(api.customerQr.resolveCustomerQr);

  return useCallback(
    async (payload: string): Promise<CustomerQrResolveResult> => {
      const data = payload.trim();
      if (!looksLikeCustomerQr(data)) {
        return { ok: false, message: CUSTOMER_QR_STATUS_MESSAGES.invalid };
      }
      try {
        const res = await resolveMutation({
          payload: data,
          ...(organizationId ? { organizationId } : {}),
        });
        if (res.status === "ok") {
          const c = res.customer;
          return {
            ok: true,
            customer: {
              _id: c._id,
              firstName: c.firstName,
              lastName: c.lastName,
              phone: c.phone,
              localPhone: toLocalPhone(c.phone, c.countryCode),
              dialCode: toDialCode(c.countryCode),
              email: c.email,
              isPhoneVerified: c.isPhoneVerified,
            },
          };
        }
        return {
          ok: false,
          message:
            CUSTOMER_QR_STATUS_MESSAGES[res.status] ??
            CUSTOMER_QR_STATUS_MESSAGES.invalid,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? "");
        return {
          ok: false,
          message: /forbidden|permission/i.test(msg)
            ? "Your account doesn't have permission to view customer data."
            : "Couldn't look up this customer. Check the connection and try again.",
        };
      }
    },
    [resolveMutation, organizationId],
  );
}

/**
 * Listens for a handheld USB/Bluetooth scanner (keyboard mode) anywhere on the
 * page and calls `onScan` with the payload when a customer QR is scanned.
 * Once a burst is recognised as a customer QR, the remaining keystrokes and
 * the final Enter are swallowed so they don't land in a focused field or
 * submit a form.
 */
export function useCustomerQrKeyboardWedge(
  onScan: (payload: string) => void,
  enabled: boolean,
) {
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const buffer = new KeyboardWedgeBuffer();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (typeof e.key !== "string") return;
      const wasCapturing = buffer.isCapturingCustomerQr;
      const payload = buffer.push(e.key, performance.now());
      if (payload) {
        e.preventDefault();
        e.stopPropagation();
        onScanRef.current(payload);
        return;
      }
      if ((wasCapturing || buffer.isCapturingCustomerQr) && e.key.length === 1) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled]);
}

interface CashierCustomerQrScanModalProps {
  open: boolean;
  organizationId: Id<"organizations"> | undefined;
  onClose: () => void;
  onIdentified: (customer: ScannedCustomer) => void;
}

/**
 * Modal that scans a customer's "My QR" with the device camera, or accepts it
 * from a handheld scanner / paste into the text field. The dialog is mounted
 * only while open, so each opening starts with fresh state and a fresh camera.
 */
export function CashierCustomerQrScanModal(props: CashierCustomerQrScanModalProps) {
  if (!props.open) return null;
  return <CustomerQrScanDialog {...props} />;
}

function CustomerQrScanDialog({
  organizationId,
  onClose,
  onIdentified,
}: CashierCustomerQrScanModalProps) {
  const resolve = useResolveCustomerQr(organizationId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [manualValue, setManualValue] = useState("");
  // Camera decoding pauses while a scan is being resolved or an error shows.
  const pausedRef = useRef(false);

  const handlePayload = useCallback(
    async (raw: string) => {
      const payload = raw.trim();
      if (!payload || pausedRef.current) return;
      pausedRef.current = true;
      setErrorMessage(null);
      setIsResolving(true);
      const res = await resolve(payload);
      setIsResolving(false);
      if (res.ok) {
        pausedRef.current = false;
        setManualValue("");
        onIdentified(res.customer);
        return;
      }
      setErrorMessage(res.message);
      // Stay paused until the cashier taps "Scan again" so a bad QR held in
      // front of the camera isn't looked up over and over.
    },
    [resolve, onIdentified],
  );

  const scanAgain = () => {
    pausedRef.current = false;
    setErrorMessage(null);
    setManualValue("");
    inputRef.current?.focus();
  };

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Camera + jsQR decode loop.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    let timerId: ReturnType<typeof setInterval> | null = null;

    const start = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError(
          "Camera isn't available in this browser. Use a handheld scanner or paste the code below.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setCameraReady(true);

        const { default: jsQR } = await import("jsqr");
        if (cancelled) return;

        const canvas = document.createElement("canvas");
        const ctx2d = canvas.getContext("2d", { willReadFrequently: true });
        timerId = setInterval(() => {
          const v = videoRef.current;
          if (cancelled || pausedRef.current || !v || v.readyState < 2 || !ctx2d)
            return;
          // Decode a downscaled frame: plenty for a phone-screen QR, and cheap.
          const srcW = v.videoWidth || 640;
          const srcH = v.videoHeight || 480;
          const scale = Math.min(1, 800 / Math.max(srcW, srcH));
          const w = Math.round(srcW * scale);
          const h = Math.round(srcH * scale);
          if (w <= 0 || h <= 0) return;
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          ctx2d.drawImage(v, 0, 0, w, h);
          const img = ctx2d.getImageData(0, 0, w, h);
          // Phone screens in dark mode can show an inverted code.
          const decoded = jsQR(img.data, w, h, {
            inversionAttempts: "attemptBoth",
          });
          const text = decoded?.data?.trim();
          if (text) void handlePayload(text);
        }, 250);
      } catch {
        setCameraError(
          "Couldn't open the camera. Allow camera access in the browser, or use a handheld scanner / paste the code below.",
        );
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [handlePayload]);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-stone-900/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-qr-scan-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <h3
              id="customer-qr-scan-title"
              className="font-serif text-xl text-stone-900"
            >
              Scan customer QR
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Ask the guest to open <span className="font-semibold">My QR</span>{" "}
              in the ordering page.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 text-2xl leading-none px-2"
            aria-label="Close scanner"
          >
            ×
          </button>
        </div>

        <div className="px-6">
          <div className="relative aspect-[4/3] w-full rounded-xl bg-stone-900 overflow-hidden">
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              muted
              playsInline
            />
            {cameraReady && !cameraError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-1/2 aspect-square rounded-2xl border-4 border-white/80" />
              </div>
            )}
            {!cameraReady && !cameraError && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-stone-300">
                Starting camera…
              </div>
            )}
            {cameraError && (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-stone-200">
                {cameraError}
              </div>
            )}
            {isResolving && (
              <div className="absolute inset-0 flex items-center justify-center bg-stone-900/60 text-sm font-semibold text-white">
                Looking up customer…
              </div>
            )}
          </div>
        </div>

        <form
          className="px-6 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            pausedRef.current = false;
            void handlePayload(manualValue);
          }}
        >
          <label
            htmlFor="customer-qr-manual"
            className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5"
          >
            Handheld scanner or paste
          </label>
          <div className="flex gap-2">
            <input
              id="customer-qr-manual"
              ref={inputRef}
              autoFocus
              className="flex-1 min-w-0 text-sm border border-stone-200 rounded-lg px-3.5 py-2.5 text-stone-900 focus:ring-1 focus:ring-stone-900 focus:border-stone-900 focus:outline-none placeholder:text-stone-400"
              placeholder="PRESTCQR1.…"
              autoComplete="off"
              spellCheck={false}
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value)}
            />
            <button
              type="submit"
              disabled={!manualValue.trim() || isResolving}
              className="rounded-lg bg-stone-900 px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              Look up
            </button>
          </div>
        </form>

        <div className="px-6 pt-3 pb-5 min-h-[3.5rem]">
          {errorMessage ? (
            <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
              <p className="text-xs text-red-800">{errorMessage}</p>
              <button
                type="button"
                onClick={scanAgain}
                className="shrink-0 text-xs font-semibold text-red-900 underline"
              >
                Scan again
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-stone-500">
              Tip: a handheld scanner also works without opening this window.
              Just scan the guest&apos;s QR on the cashier screen.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
