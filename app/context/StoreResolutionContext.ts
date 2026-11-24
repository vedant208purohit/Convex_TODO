import { createContext, useContext } from "react";

export interface AvailableStore {
  id: string;
  slug: string;
  name: string;
  role: string;
  status: string;
}

export interface StoreResolutionContextValue {
  activeOrganization: { id?: string; slug?: string; name?: string } | null;
  availableStores: AvailableStore[];
  switchStore: (orgId: string) => Promise<void>;
  openStoreSelector: () => void;
  isSwitching: boolean;
}

export const StoreResolutionContext = createContext<StoreResolutionContextValue>({
  activeOrganization: null,
  availableStores: [],
  switchStore: async () => {},
  openStoreSelector: () => {},
  isSwitching: false,
});

export function useStoreResolution() {
  return useContext(StoreResolutionContext);
}

