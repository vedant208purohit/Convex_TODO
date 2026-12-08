"use client";

import React, { createContext, useContext } from "react";

export interface BatchContextValue {
  isBatchActive: boolean;
  data: Record<string, any> | undefined;
}

export const DashboardBatchDataContext = createContext<BatchContextValue>({
  isBatchActive: false,
  data: undefined,
});

export function DashboardBatchDataProvider({
  value,
  children,
}: {
  value: BatchContextValue;
  children: React.ReactNode;
}) {
  return (
    <DashboardBatchDataContext.Provider value={value}>
      {children}
    </DashboardBatchDataContext.Provider>
  );
}

export function useBatchWidgetData(widgetId: string): {
  isBatchActive: boolean;
  data: any;
} {
  const context = useContext(DashboardBatchDataContext);
  if (!context || !context.isBatchActive) {
    return { isBatchActive: false, data: undefined };
  }
  return {
    isBatchActive: true,
    data: context.data ? context.data[widgetId] : undefined,
  };
}

