"use client";

import { useMemo } from "react";
import { isOrderUnpaidCancelled } from "../../reports/reportCalculations";
import { ORDER_CHANNEL_LABELS, OrderChannel, resolveOrderChannel } from "../../../convex/orderChannels";

type ChannelOrder = {
  totalAmount?: number;
  orderSource?: string;
  channel?: OrderChannel;
  aggregator?: { platformKey: string; platformName: string; commissionAmount?: number; payoutAmount?: number };
};

type ChannelRow = { channel: OrderChannel; orders: number; gross: number };
type PlatformRow = { name: string; orders: number; gross: number; commission: number; payout: number };

/** Builds channel and delivery platform totals from the report's order list. Exported for tests. */
export function summarizeChannels(orders: ChannelOrder[]): { channels: ChannelRow[]; platforms: PlatformRow[]; total: number } {
  const channels = new Map<OrderChannel, ChannelRow>();
  const platforms = new Map<string, PlatformRow>();
  let total = 0;
  for (const o of orders) {
    if (isOrderUnpaidCancelled(o)) continue;
    const gross = Number(o.totalAmount) || 0;
    const channel: OrderChannel = o.channel ?? resolveOrderChannel(o.orderSource, Boolean(o.aggregator));
    const row = channels.get(channel) ?? { channel, orders: 0, gross: 0 };
    row.orders += 1;
    row.gross += gross;
    channels.set(channel, row);
    total += gross;
    if (o.aggregator) {
      const key = o.aggregator.platformKey;
      const p = platforms.get(key) ?? { name: o.aggregator.platformName, orders: 0, gross: 0, commission: 0, payout: 0 };
      p.orders += 1;
      p.gross += gross;
      p.commission += o.aggregator.commissionAmount || 0;
      p.payout += o.aggregator.payoutAmount || 0;
      platforms.set(key, p);
    }
  }
  return {
    channels: Array.from(channels.values()).sort((a, b) => b.gross - a.gross),
    platforms: Array.from(platforms.values()).sort((a, b) => b.gross - a.gross),
    total,
  };
}

export function SalesChannelCard({
  orders,
  formatMoney,
  loading,
}: {
  orders: ChannelOrder[];
  formatMoney: (minor: number) => string;
  loading?: boolean;
}) {
  const summary = useMemo(() => summarizeChannels(orders), [orders]);

  return (
    <div className="lg:col-span-4 bg-white border border-[#e7e5e4] rounded-xl p-5 shadow-xs flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <span className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Sales by channel</span>
        <span className="material-symbols-outlined text-[18px] text-[#78716c]">hub</span>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-4 rounded bg-[#e8ded6]" />
          <div className="h-4 rounded bg-[#e8ded6]" />
        </div>
      ) : summary.channels.length === 0 ? (
        <p className="text-xs text-[#78716c]">No paid orders in this range.</p>
      ) : (
        <ul className="space-y-3">
          {summary.channels.map((c) => {
            const pct = summary.total > 0 ? Math.round((c.gross / summary.total) * 100) : 0;
            return (
              <li key={c.channel}>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-[#0c0a09]">{ORDER_CHANNEL_LABELS[c.channel]}</span>
                  <span className="text-[#0c0a09] font-semibold">{formatMoney(c.gross)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-[#f1edec] overflow-hidden">
                  <div className="h-full bg-[#141010]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-0.5 text-[11px] text-[#78716c]">
                  {c.orders} orders · {pct}%
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {summary.platforms.length > 0 && (
        <div className="mt-4 pt-3 border-t border-[#e7e5e4]">
          <span className="text-[11px] uppercase tracking-wider text-[#5e5e5e] font-semibold">Platform payouts</span>
          <table className="w-full mt-2 text-[11px]">
            <thead>
              <tr className="text-[#78716c]">
                <th className="text-left font-medium">Platform</th>
                <th className="text-right font-medium">Commission</th>
                <th className="text-right font-medium">Payout</th>
              </tr>
            </thead>
            <tbody>
              {summary.platforms.map((p) => (
                <tr key={p.name} className="text-[#0c0a09]">
                  <td className="py-0.5">{p.name}</td>
                  <td className="py-0.5 text-right">-{formatMoney(p.commission)}</td>
                  <td className="py-0.5 text-right font-semibold">{formatMoney(p.payout)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
