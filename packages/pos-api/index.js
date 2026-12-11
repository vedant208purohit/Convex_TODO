// Runtime side of @joshidhruv/pos-api. Convex function references are resolved
// by name at runtime, so `anyApi` is all a client needs; the types in
// index.d.ts are what keep callers in sync with the deployed backend.
import { anyApi } from "convex/server";

export const api = anyApi;
