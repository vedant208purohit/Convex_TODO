"use client";

export interface OrderDeliveryAddressInfo {
  addressLine1?: string;
  addressLine2?: string;
  landmark?: string;
  city?: string;
  zipCode?: string;
  addressType?: string;
}

export function formatFullDeliveryAddress(
  address?: OrderDeliveryAddressInfo | null,
): string {
  if (!address) return "";
  return [
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.zipCode,
  ]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(", ");
}

interface OrderAddressDetailsFooterProps {
  orderType?: string;
  deliveryAddress?: OrderDeliveryAddressInfo | null;
  deliveryInstructions?: string | null;
  tableDisplay: string;
  waiterDisplay: string;
}

/**
 * Renders the Customer & Address Details card footer with full delivery address,
 * landmark, delivery instructions, and assigned captain.
 */
export function OrderAddressDetailsFooter({
  orderType,
  deliveryAddress,
  deliveryInstructions,
  tableDisplay,
  waiterDisplay,
}: OrderAddressDetailsFooterProps) {
  const isDelivery =
    orderType === "Delivery" || orderType === "ScheduledDelivery";
  const formattedAddress = formatFullDeliveryAddress(deliveryAddress);
  const landmark = deliveryAddress?.landmark?.trim();
  const instructions = deliveryInstructions?.trim();

  return (
    <div className="mt-4 pt-3.5 border-t border-[#e7e5e4] flex flex-col sm:flex-row sm:items-start justify-between gap-3 bg-[#fdf8f7]/60 -mx-6 -mb-6 px-6 py-3 rounded-b-xl">
      <div className="space-y-1 text-xs text-[#0c0a09] min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-semibold uppercase tracking-wider text-[10px] text-[#7a716b] shrink-0">
            {isDelivery ? "Delivery Address:" : "Dine-In Note:"}
          </span>
          <span className="font-medium break-words">
            {formattedAddress || tableDisplay}
          </span>
        </div>

        {landmark && (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-semibold uppercase tracking-wider text-[10px] text-[#7a716b] shrink-0">
              Landmark:
            </span>
            <span className="font-medium text-[#0c0a09] break-words">
              {landmark}
            </span>
          </div>
        )}

        {instructions && (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-semibold uppercase tracking-wider text-[10px] text-[#7a716b] shrink-0">
              Delivery Instructions:
            </span>
            <span className="font-medium text-[#0c0a09] break-words">
              {instructions}
            </span>
          </div>
        )}
      </div>

      <div className="text-xs text-[#7a716b] shrink-0">
        Assigned Captain:{" "}
        <span className="font-semibold text-[#0c0a09]">{waiterDisplay}</span>
      </div>
    </div>
  );
}
