"use client";

import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { WidgetDataResponse } from "../../../../convex/dashboardTypes";
import { useBatchWidgetData } from "../DashboardBatchDataContext";

export interface WidgetCommonProps {
  organizationId: Id<"organizations">;
  widgetId: string;
  width?: number;
  dateRangePreset?: any;
  fromTimestamp?: number;
  toTimestamp?: number;
  dateLabel?: string;
  prefetchedData?: any;
}

export function useWidgetData(props: WidgetCommonProps): WidgetDataResponse | undefined {
  const { isBatchActive, data: batchData } = useBatchWidgetData(props.widgetId);

  // If prefetchedData is passed directly as a prop, use that first
  const explicitData = (props.prefetchedData ?? (isBatchActive ? batchData : undefined)) as
    | WidgetDataResponse
    | undefined;

  // If batch mode is active or explicitData is provided, skip standalone query
  const shouldSkipQuery =
    !props.organizationId || isBatchActive || explicitData !== undefined;

  const queryData = useQuery(
    api.dashboards.getWidgetData,
    shouldSkipQuery
      ? "skip"
      : {
          organizationId: props.organizationId,
          widgetId: props.widgetId,
          dateRangePreset: props.dateRangePreset,
          fromTimestamp: props.fromTimestamp,
          toTimestamp: props.toTimestamp,
        }
  );

  return explicitData !== undefined ? explicitData : queryData;
}

export function formatLiveRelativeTime(timestamp?: number, fallback = "Just now"): string {
  if (!timestamp) return fallback;
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${Math.floor(diffHours / 24)}d ago`;
}

