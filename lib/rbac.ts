export const STAFF_DESIGNATIONS = [
  "admin",
  "cashier",
  "captain",
  "waiter",
  "chef",
  "worker",
] as const;

export type StaffDesignation = (typeof STAFF_DESIGNATIONS)[number];

export const POS_MODULES = [
  "customer_data",
  "dashboard",
  "orders",
  "menu",
  "kds",
  "queue",
  "inventory",
  "report",
  "survey",
  "workstation",
] as const;

export type PosModule = (typeof POS_MODULES)[number];

export const WORKSTATION_ELIGIBLE_DESIGNATIONS: readonly StaffDesignation[] = [
  "admin",
  "captain",
  "worker",
];

export function isModuleAssignableToDesignation(
  moduleKey: string,
  designation: StaffDesignation | null | undefined
): boolean {
  const norm = moduleKey.trim().toLowerCase();
  if (norm === "workstation") {
    if (!designation) return false;
    return WORKSTATION_ELIGIBLE_DESIGNATIONS.includes(designation);
  }
  return true;
}

export const CRUD_ACTIONS = ["create", "read", "update", "delete"] as const;
export type CrudAction = (typeof CRUD_ACTIONS)[number];

export interface CrudPermissionSet {
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
}

export type PermissionMatrix = Record<string, CrudPermissionSet>;

export const VALID_RBAC_USER_TYPES = [
  ...STAFF_DESIGNATIONS,
  ...POS_MODULES,
  "customer",
  "bot",
] as const;

export const ROLE_MODULE_MAPPING: Record<StaffDesignation, PosModule[]> = {
  admin: [...POS_MODULES],
  cashier: ["orders", "customer_data", "dashboard", "report"],
  captain: ["orders", "queue", "dashboard", "menu"],
  waiter: ["orders", "queue"],
  chef: ["kds", "inventory"],
  worker: ["workstation", "orders", "kds"],
};

export const DESIGNATION_META: Record<
  StaffDesignation,
  {
    label: string;
    badge: string;
    description: string;
    permTitle: string;
    permDesc: string;
  }
> = {
  admin: {
    label: "Admin",
    badge: "ALL MODULES • UNRESTRICTED",
    description: "Full access to restaurant settings and management.",
    permTitle: "Full Access",
    permDesc: "All modules unrestricted",
  },
  cashier: {
    label: "Cashier",
    badge: "CASHIER • ORDERS",
    description: "Handles billing, payments and orders.",
    permTitle: "Standard Cashier + Orders",
    permDesc: "Payment terminal & billing",
  },
  captain: {
    label: "Captain",
    badge: "TABLES • WAITERS",
    description: "Manages tables and takes customer orders.",
    permTitle: "Floor Management",
    permDesc: "Tables, Captain app & Queue",
  },
  waiter: {
    label: "Waiter",
    badge: "TABLE ORDERS",
    description: "Takes table orders and serves customers.",
    permTitle: "Floor Operations",
    permDesc: "Order placement & tables",
  },
  chef: {
    label: "Chef",
    badge: "KITCHEN • KDS",
    description: "Manages kitchen orders and food preparation.",
    permTitle: "Kitchen Operations",
    permDesc: "Order processing & KDS view",
  },
  worker: {
    label: "Worker",
    badge: "WORKSTATION",
    description: "Handles assigned restaurant operations.",
    permTitle: "General Access",
    permDesc: "Basic store functions",
  },
};

export const MODULE_META: Record<
  PosModule,
  { label: string; description: string }
> = {
  customer_data: { label: "Customer Data", description: "Profiles & CRM" },
  dashboard: { label: "Dashboard", description: "Store overview" },
  orders: { label: "Orders", description: "Live orders & logs" },
  menu: { label: "Menu", description: "Items & pricing" },
  kds: { label: "KDS", description: "Kitchen display" },
  queue: { label: "Queue", description: "Waitlist & diners" },
  inventory: { label: "Inventory", description: "Stock & recipes" },
  report: { label: "Report", description: "Sales & tax" },
  survey: { label: "Survey", description: "Guest feedback" },
  workstation: { label: "Workstation", description: "Prep & runner station" },
};

const FULL_CRUD: CrudPermissionSet = {
  create: true,
  read: true,
  update: true,
  delete: true,
};

const STANDARD_MODULE_CRUD: CrudPermissionSet = {
  create: true,
  read: true,
  update: true,
  delete: false,
};

const READ_UPDATE_CRUD: CrudPermissionSet = {
  create: false,
  read: true,
  update: true,
  delete: false,
};

const READ_ONLY_CRUD: CrudPermissionSet = {
  create: false,
  read: true,
  update: false,
  delete: false,
};

/**
 * Default per-role and per-module CRUD permissions.
 * Matches the exact Cashier reference matrix and role operational scopes.
 */
export const ROLE_DEFAULT_CRUD_MATRIX: Record<
  StaffDesignation,
  Record<string, CrudPermissionSet>
> = {
  admin: {
    admin: { ...FULL_CRUD },
    customer_data: { ...FULL_CRUD },
    dashboard: { ...FULL_CRUD },
    orders: { ...FULL_CRUD },
    menu: { ...FULL_CRUD },
    kds: { ...FULL_CRUD },
    queue: { ...FULL_CRUD },
    inventory: { ...FULL_CRUD },
    report: { ...FULL_CRUD },
    survey: { ...FULL_CRUD },
    workstation: { ...FULL_CRUD },
  },
  cashier: {
    cashier: { create: false, read: false, update: true, delete: true },
    orders: { create: true, read: true, update: true, delete: true },
    customer_data: { create: true, read: true, update: false, delete: false },
    dashboard: { create: true, read: true, update: true, delete: true },
    report: { create: true, read: true, update: true, delete: true },
  },
  captain: {
    captain: { create: true, read: true, update: true, delete: false },
    orders: { create: true, read: true, update: true, delete: false },
    queue: { create: true, read: true, update: true, delete: false },
    dashboard: { ...READ_ONLY_CRUD },
    menu: { ...READ_ONLY_CRUD },
  },
  waiter: {
    waiter: { create: true, read: true, update: true, delete: false },
    orders: { create: true, read: true, update: true, delete: false },
    queue: { ...READ_UPDATE_CRUD },
  },
  chef: {
    chef: { ...READ_UPDATE_CRUD },
    kds: { ...READ_UPDATE_CRUD },
    inventory: { ...READ_UPDATE_CRUD },
  },
  worker: {
    worker: { ...READ_UPDATE_CRUD },
    workstation: { ...READ_UPDATE_CRUD },
    orders: { ...READ_UPDATE_CRUD },
    kds: { ...READ_UPDATE_CRUD },
  },
};

export function getDefaultCrudForResource(
  designation: StaffDesignation | null | undefined,
  resourceKey: string
): CrudPermissionSet {
  if (designation === "admin" || resourceKey === "admin") {
    return { ...FULL_CRUD };
  }
  if (designation && ROLE_DEFAULT_CRUD_MATRIX[designation]?.[resourceKey]) {
    return { ...ROLE_DEFAULT_CRUD_MATRIX[designation][resourceKey] };
  }
  if (resourceKey === "workstation") {
    return { ...READ_UPDATE_CRUD };
  }
  if (resourceKey === "dashboard" || resourceKey === "report") {
    return { ...READ_ONLY_CRUD };
  }
  return { ...STANDARD_MODULE_CRUD };
}

export function buildDefaultPermissionsForRole(
  designation: StaffDesignation,
  modules?: string[]
): PermissionMatrix {
  const targetModules =
    designation === "admin"
      ? [...POS_MODULES]
      : modules && modules.length > 0
        ? modules
        : [...(ROLE_MODULE_MAPPING[designation] || [])];

  const matrix: PermissionMatrix = {
    [designation]: getDefaultCrudForResource(designation, designation),
  };

  for (const mod of targetModules) {
    matrix[mod] = getDefaultCrudForResource(designation, mod);
  }

  return matrix;
}

export function isStaffDesignation(value: string): value is StaffDesignation {
  return (STAFF_DESIGNATIONS as readonly string[]).includes(value);
}

export function isPosModule(value: string): value is PosModule {
  return (POS_MODULES as readonly string[]).includes(value);
}

export function isAdminRoleTag(role?: string | null): boolean {
  if (!role || typeof role !== "string") return false;
  const normalized = role.trim().toLowerCase();
  return (
    normalized === "admin" ||
    normalized === "store_admin" ||
    normalized === "org_admin" ||
    normalized === "super_admin" ||
    normalized === "owner"
  );
}

export function normalizeUserTypesList(
  userType?: string[] | string | null
): string[] {
  if (!userType) return [];
  const raw = Array.isArray(userType) ? userType : [userType];
  return Array.from(
    new Set(
      raw
        .map((t) => (typeof t === "string" ? t.trim().toLowerCase() : ""))
        .filter(Boolean)
    )
  );
}

export function extractPrimaryDesignation(
  userType?: string[] | string | null,
  explicitDesignation?: string | null
): StaffDesignation | null {
  if (explicitDesignation) {
    const norm = explicitDesignation.trim().toLowerCase();
    if (isAdminRoleTag(norm)) return "admin";
    if (isStaffDesignation(norm)) return norm;
  }
  const types = normalizeUserTypesList(userType);
  if (types.some((t) => isAdminRoleTag(t))) return "admin";
  for (const t of types) {
    if (isStaffDesignation(t)) return t;
  }
  return null;
}

export function extractEnabledModules(
  userType?: string[] | string | null,
  explicitModules?: string[] | null,
  designation?: StaffDesignation | null
): PosModule[] {
  if (designation === "admin") {
    return [...POS_MODULES];
  }

  if (Array.isArray(explicitModules)) {
    return Array.from(
      new Set(
        explicitModules
          .map((m) => m.trim().toLowerCase())
          .filter((m): m is PosModule => isPosModule(m))
      )
    );
  }

  const normalized = normalizeUserTypesList(userType);
  const explicitFromUserType = normalized.filter((m): m is PosModule =>
    isPosModule(m)
  );
  if (explicitFromUserType.length > 0) {
    return Array.from(new Set(explicitFromUserType));
  }

  if (designation && ROLE_MODULE_MAPPING[designation]) {
    return [...ROLE_MODULE_MAPPING[designation]];
  }

  return [];
}

export interface EmployeePermissionProfile {
  isAdmin: boolean;
  designation: StaffDesignation | null;
  enabledModules: PosModule[];
  permissions: PermissionMatrix;
  permissionVersion: number;
}

export function buildEmployeePermissionProfile(input: {
  userType?: string[] | string | null;
  primaryDesignation?: string | null;
  enabledModules?: string[] | null;
  userPermission?: Record<string, any> | null;
  isUnrestrictedAdmin?: boolean | null;
  permissionVersion?: number | null;
  isOwner?: boolean;
}): EmployeePermissionProfile {
  const types = normalizeUserTypesList(input.userType);
  const designation = extractPrimaryDesignation(
    types,
    input.primaryDesignation
  );
  const isAdmin = Boolean(
    input.isOwner ||
      input.isUnrestrictedAdmin ||
      designation === "admin" ||
      types.some((t) => isAdminRoleTag(t))
  );

  if (isAdmin) {
    return {
      isAdmin: true,
      designation: "admin",
      enabledModules: [...POS_MODULES],
      permissions: buildDefaultPermissionsForRole("admin"),
      permissionVersion: input.permissionVersion ?? 1,
    };
  }

  const enabledModules = extractEnabledModules(
    types,
    input.enabledModules,
    designation
  );

  const permissions: PermissionMatrix = {};
  const rawPerms = input.userPermission || {};

  if (designation) {
    const existingRolePerm = rawPerms[designation];
    permissions[designation] = normalizeCrudSet(
      existingRolePerm,
      getDefaultCrudForResource(designation, designation)
    );
  }

  for (const mod of enabledModules) {
    permissions[mod] = normalizeCrudSet(
      rawPerms[mod],
      getDefaultCrudForResource(designation, mod)
    );
  }

  return {
    isAdmin: false,
    designation,
    enabledModules,
    permissions,
    permissionVersion: input.permissionVersion ?? 1,
  };
}

function normalizeCrudSet(
  raw: any,
  fallback: CrudPermissionSet
): CrudPermissionSet {
  if (!raw || typeof raw !== "object") {
    return { ...fallback };
  }
  return {
    create: typeof raw.create === "boolean" ? raw.create : fallback.create,
    read: typeof raw.read === "boolean" ? raw.read : fallback.read,
    update: typeof raw.update === "boolean" ? raw.update : fallback.update,
    delete: typeof raw.delete === "boolean" ? raw.delete : fallback.delete,
  };
}

export function checkModuleAccess(
  profile: EmployeePermissionProfile | null | undefined,
  moduleOrResource: string
): boolean {
  if (!profile) return false;
  if (profile.isAdmin) return true;

  const key = moduleOrResource.trim().toLowerCase();
  if (isPosModule(key)) {
    return profile.enabledModules.includes(key);
  }
  if (isStaffDesignation(key)) {
    return profile.designation === key;
  }
  return false;
}

export function checkCrudPermission(
  profile: EmployeePermissionProfile | null | undefined,
  moduleOrResource: string,
  action: CrudAction
): boolean {
  if (!profile) return false;
  if (profile.isAdmin) return true;

  const key = moduleOrResource.trim().toLowerCase();
  if (!checkModuleAccess(profile, key)) {
    return false;
  }

  const permSet = profile.permissions[key];
  if (!permSet) return false;

  // Rule 3: If View (read) is denied, employee cannot read or mutate unless explicitly configured;
  // for read action, check read directly; for create/update/delete, check the specific action.
  return Boolean(permSet[action]);
}

export interface RouteAccessRule {
  prefix: string;
  modules?: PosModule[];
  designations?: StaffDesignation[];
  adminOnly?: boolean;
  allowAnyStaff?: boolean;
}

export const ROUTE_ACCESS_RULES: RouteAccessRule[] = [
  { prefix: "/dashboard", modules: ["dashboard"] },
  { prefix: "/orders", modules: ["orders"] },
  { prefix: "/menu", modules: ["menu"] },
  { prefix: "/kds", modules: ["kds"] },
  { prefix: "/workstation", modules: ["workstation"] },
  { prefix: "/workstation-queue", modules: ["workstation"] },
  { prefix: "/workstation-completed", modules: ["workstation"] },
  { prefix: "/cashier", designations: ["cashier"], modules: ["orders"] },
  { prefix: "/captain", designations: ["captain"], modules: ["orders"] },
  { prefix: "/queue", modules: ["queue"] },
  { prefix: "/inventory", modules: ["inventory"] },
  { prefix: "/reports", modules: ["report"] },
  { prefix: "/customers", modules: ["customer_data"] },
  { prefix: "/surveys", modules: ["survey"] },
  { prefix: "/attempts", modules: ["survey"] },
  { prefix: "/live-order-screen", modules: ["orders", "kds", "queue"] },
  { prefix: "/front-display", modules: ["orders", "queue"] },
  { prefix: "/qr-codes", adminOnly: true },
  { prefix: "/marketplace", adminOnly: true },
  { prefix: "/settings", adminOnly: true },
  { prefix: "/organization", adminOnly: true },
  { prefix: "/vouchers-gift-cards", adminOnly: true },
  { prefix: "/support", allowAnyStaff: true },
];

export function canAccessRoute(
  profile: EmployeePermissionProfile | null | undefined,
  pathname: string
): boolean {
  if (!profile) return false;
  if (profile.isAdmin) return true;

  const cleanPath = (pathname || "/").split("?")[0];
  if (cleanPath === "/" || cleanPath === "") return true;

  // Match longest prefix first
  const sortedRules = [...ROUTE_ACCESS_RULES].sort(
    (a, b) => b.prefix.length - a.prefix.length
  );
  const rule = sortedRules.find(
    (r) => cleanPath === r.prefix || cleanPath.startsWith(`${r.prefix}/`)
  );

  if (!rule) return true; // Public/unlisted utility routes
  if (rule.allowAnyStaff) return true;
  if (rule.adminOnly) return false;

  if (rule.designations) {
    const matchesDesignation = Boolean(
      profile.designation && rule.designations.includes(profile.designation)
    );
    if (!matchesDesignation) {
      return false;
    }
    if (!rule.modules) {
      return true;
    }
  }

  if (rule.modules) {
    return rule.modules.some(
      (mod) =>
        checkModuleAccess(profile, mod) &&
        checkCrudPermission(profile, mod, "read")
    );
  }

  return false;
}

const DESIGNATION_LANDING_PRIORITY: Record<StaffDesignation, string[]> = {
  admin: [
    "/dashboard",
    "/orders",
    "/menu",
    "/kds",
    "/queue",
    "/inventory",
    "/reports",
    "/customers",
    "/surveys",
  ],
  cashier: [
    "/orders",
    "/cashier",
    "/customers",
    "/reports",
    "/dashboard",
    "/queue",
    "/menu",
    "/inventory",
    "/surveys",
  ],
  captain: [
    "/captain",
    "/orders",
    "/queue",
    "/menu",
    "/dashboard",
    "/customers",
    "/reports",
    "/inventory",
    "/surveys",
  ],
  waiter: [
    "/orders",
    "/queue",
    "/menu",
    "/customers",
    "/dashboard",
    "/reports",
    "/inventory",
    "/surveys",
  ],
  chef: [
    "/kds",
    "/workstation",
    "/inventory",
    "/orders",
    "/menu",
    "/queue",
    "/dashboard",
    "/reports",
    "/customers",
    "/surveys",
  ],
  worker: [
    "/workstation",
    "/orders",
    "/kds",
    "/queue",
    "/inventory",
    "/menu",
    "/dashboard",
    "/reports",
    "/customers",
    "/surveys",
  ],
};

const DEFAULT_LANDING_PRIORITY = [
  "/dashboard",
  "/orders",
  "/kds",
  "/queue",
  "/menu",
  "/inventory",
  "/reports",
  "/customers",
  "/surveys",
];

/**
 * Resolves the highest-priority valid landing page for an employee
 * based on their actual designation, enabled modules, and View permissions.
 * Returns null if the employee has no permitted workspace.
 */
export function getEmployeeLandingPage(
  profile: EmployeePermissionProfile | null | undefined
): string | null {
  if (!profile) return null;
  if (profile.isAdmin) return "/dashboard";

  const candidates =
    (profile.designation && DESIGNATION_LANDING_PRIORITY[profile.designation]) ||
    DEFAULT_LANDING_PRIORITY;

  for (const route of candidates) {
    if (canAccessRoute(profile, route)) {
      return route;
    }
  }

  return null;
}

export function getFirstPermittedRoute(
  profile: EmployeePermissionProfile | null | undefined
): string {
  return getEmployeeLandingPage(profile) ?? "/support";
}
