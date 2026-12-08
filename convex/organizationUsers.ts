import { mutation, query, QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { requireProvisioningAuth } from "./organizations";
import { resolveOrganizationCurrency } from "../lib/constants/countries";
import {
  ROLE_MODULE_MAPPING as SHARED_ROLE_MODULE_MAPPING,
  buildEmployeePermissionProfile,
  extractEnabledModules,
  extractPrimaryDesignation,
  getDefaultCrudForResource,
  isAdminRoleTag,
  isModuleAssignableToDesignation,
  isPosModule,
  isStaffDesignation,
} from "../lib/rbac";

// ----------------------------------------------------
// VALID USER TYPES & DEFAULT PERMISSIONS
// ----------------------------------------------------

export const VALID_USER_TYPES = [
  "admin",
  "cashier",
  "captain",
  "waiter",
  "chef",
  "worker",
  "customer",
  "customer_data",
  "bot",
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

export type ValidUserType = (typeof VALID_USER_TYPES)[number];

export const DEFAULT_PERMISSIONS: Record<
  string,
  { create: boolean; read: boolean; update: boolean; delete: boolean }
> = {
  admin: { create: true, read: true, update: true, delete: true },
  captain: { create: true, read: true, update: true, delete: true },
  waiter: { create: true, read: true, update: true, delete: true },
  worker: { create: true, read: true, update: true, delete: true },
  cashier: { create: true, read: true, update: true, delete: true },
  customer: { create: true, read: true, update: true, delete: true },
  customer_data: { create: true, read: true, update: true, delete: true },
  chef: { create: true, read: true, update: true, delete: true },
  dashboard: { create: true, read: true, update: true, delete: true },
  orders: { create: true, read: true, update: true, delete: true },
  menu: { create: true, read: true, update: true, delete: true },
  kds: { create: true, read: true, update: true, delete: true },
  queue: { create: true, read: true, update: true, delete: true },
  inventory: { create: true, read: true, update: true, delete: true },
  report: { create: true, read: true, update: true, delete: true },
  survey: { create: true, read: true, update: true, delete: true },
  workstation: { create: false, read: true, update: true, delete: false },
  bot: { create: true, read: true, update: true, delete: true },
};

export const ROLE_MODULE_MAPPING: Record<string, string[]> = SHARED_ROLE_MODULE_MAPPING;

// ----------------------------------------------------
// HELPER FUNCTIONS
// ----------------------------------------------------

/**
 * Validates and normalizes user type strings against allowed list
 */
export function validateAndNormalizeUserTypes(types: string[]): string[] {
  if (!Array.isArray(types) || types.length === 0) {
    throw new Error("User types cannot be empty");
  }

  const validSet = new Set<string>(VALID_USER_TYPES);
  const normalizedSet = new Set<string>();

  for (const t of types) {
    const trimmed = (t || "").trim().toLowerCase();
    if (!trimmed) {
      throw new Error("User type cannot be blank");
    }
    if (!validSet.has(trimmed)) {
      throw new Error(`Invalid user type: ${t}`);
    }
    normalizedSet.add(trimmed);
  }

  const result = Array.from(normalizedSet);
  const designation = extractPrimaryDesignation(result);
  if (
    result.includes("workstation") &&
    !isModuleAssignableToDesignation("workstation", designation)
  ) {
    throw new Error(
      "Forbidden: Workstation module can only be assigned to Admin, Captain, or Worker."
    );
  }
  return result;
}

/**
 * Validates email format according to standard specification.
 */
export function isValidEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  const trimmed = email.trim();
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(trimmed);
}

/**
 * Validates email format if provided, throwing a user-friendly error message if invalid.
 */
export function validateEmail(email?: string | null): void {
  if (!email || email.trim() === "") return;
  if (!isValidEmail(email)) {
    throw new Error("Please enter a valid email address.");
  }
}

/**
 * Automatically synchronizes granular CRUD permissions based on userType array.
 * Mirrors legacy Rails `update_permissions` callback:
 * - Injects default CRUD permissions for newly assigned roles.
 * - Prunes (`slice!`) permission keys for roles that are no longer assigned.
 */
export function syncPermissions(
  userType: string[],
  existingPermissions?: Record<string, any> | null
): Record<string, { create: boolean; read: boolean; update: boolean; delete: boolean }> {
  const designation = extractPrimaryDesignation(userType);
  const isAdmin = designation === "admin" || userType.some((t) => isAdminRoleTag(t));
  const currentPermissions: Record<string, any> = { ...(existingPermissions || {}) };

  for (const type of userType) {
    if (isAdmin) {
      currentPermissions[type] = { create: true, read: true, update: true, delete: true };
    } else if (!currentPermissions[type] && DEFAULT_PERMISSIONS[type]) {
      currentPermissions[type] = { ...DEFAULT_PERMISSIONS[type] };
    }
  }

  // Prune any permissions not in userType
  const userTypeSet = new Set(userType);
  for (const key of Object.keys(currentPermissions)) {
    if (!userTypeSet.has(key)) {
      delete currentPermissions[key];
    }
  }

  return currentPermissions;
}

function buildRbacMetadata(
  userType: string[],
  previousVersion?: number
) {
  const designation = extractPrimaryDesignation(userType);
  const isUnrestrictedAdmin =
    designation === "admin" || userType.some((t) => isAdminRoleTag(t));
  const enabledModules = extractEnabledModules(
    userType,
    undefined,
    designation
  );
  return {
    primaryDesignation: designation ?? undefined,
    enabledModules,
    isUnrestrictedAdmin,
    permissionVersion: (previousVersion ?? 0) + 1,
    permissionsUpdatedAt: Date.now(),
  };
}

/**
 * Centralized admin role validator supporting standard store & system admin role tags
 */
export function isAdminRole(role?: string | null): boolean {
  if (!role || typeof role !== "string") return false;
  const normalizedRole = role.trim().toLowerCase();
  return [
    "admin",
    "store_admin",
    "org_admin",
    "super_admin",
  ].includes(normalizedRole);
}

/**
 * Requires an authenticated user from Clerk JWT
 */
export async function requireAuth(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated. Please provide a valid authentication token.");
  }
  return identity;
}

/**
 * Resolves the primary store organization for this isolated deployment
 */
export async function resolveStoreOrganization(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
): Promise<Doc<"organizations">> {
  if (explicitOrgId) {
    const org = await ctx.db.get(explicitOrgId);
    if (!org || org.deletedAt !== undefined) {
      throw new Error("Organization not found");
    }
    return org;
  }

  const firstOrg = await ctx.db.query("organizations").first();
  if (!firstOrg || firstOrg.deletedAt !== undefined) {
    throw new Error("Store organization not initialized");
  }
  return firstOrg;
}

/**
 * Resolves caller's active membership in the target organization
 */
export async function getCallerMembership(
  ctx: QueryCtx | MutationCtx,
  userId: string,
  organizationId: Id<"organizations">,
  email?: string
): Promise<Doc<"organizationUsers"> | null> {
  const member = await ctx.db
    .query("organizationUsers")
    .withIndex("by_user_and_org", (q) =>
      q.eq("userId", userId).eq("organizationId", organizationId)
    )
    .first();

  if (member && member.deletedAt === undefined) {
    return member;
  }

  // Check by email if provided
  if (email) {
    const byEmailAsUser = await ctx.db
      .query("organizationUsers")
      .withIndex("by_user_and_org", (q) =>
        q.eq("userId", email).eq("organizationId", organizationId)
      )
      .first();

    if (byEmailAsUser && byEmailAsUser.deletedAt === undefined) {
      return byEmailAsUser;
    }

    const allMembers = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", organizationId))
      .collect();

    const byEmailField = allMembers.find(
      (m) => m.deletedAt === undefined && m.email?.toLowerCase() === email.toLowerCase()
    );

    if (byEmailField) {
      return byEmailField;
    }
  }

  return null;
}

/**
 * Counts the number of active admins in an organization
 */
export async function countActiveAdmins(
  ctx: QueryCtx | MutationCtx,
  organizationId: Id<"organizations">
): Promise<number> {
  const allMembers = await ctx.db
    .query("organizationUsers")
    .withIndex("by_org", (q) => q.eq("organizationId", organizationId))
    .collect();

  return allMembers.filter(
    (m) => m.deletedAt === undefined && m.userType.some((r) => isAdminRole(r))
  ).length;
}

/**
 * Requires caller to be an active admin of the target organization
 */
export async function requireAdmin(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
) {
  const identity = await requireAuth(ctx);
  const org = await resolveStoreOrganization(ctx, explicitOrgId);

  // 1. Primary Authorization: Database store membership record
  let callerMember = await getCallerMembership(ctx, identity.subject, org._id, identity.email);

  // 2. Check active admin count in organization
  const allMembers = await ctx.db
    .query("organizationUsers")
    .withIndex("by_org", (q) => q.eq("organizationId", org._id))
    .collect();
  const activeAdmins = allMembers.filter(
    (m) => m.deletedAt === undefined && m.userType.some((r) => isAdminRole(r))
  );

  const isSameEmailOwner = Boolean(
    identity.email &&
      allMembers.some(
        (m) =>
          m.deletedAt === undefined &&
          m.email?.toLowerCase() === identity.email!.toLowerCase() &&
          m.userType.some((r) => isAdminRole(r))
      )
  );

  // 3. Store Owner / Pre-existing Store Repair Check
  const isStoreOwnerOrUnowned = Boolean(
    !org.ownerClerkId ||
      org.ownerClerkId === identity.subject ||
      activeAdmins.length === 0 ||
      isSameEmailOwner
  );

  const callerRoles = Array.isArray(callerMember?.userType)
    ? callerMember.userType
    : typeof callerMember?.userType === "string"
      ? [callerMember.userType]
      : [];

  const isMemberAdmin = Boolean(
    callerMember && callerRoles.some((role) => isAdminRole(role))
  );

  // 4. Secondary Authorization: Trusted identity claim role (if present on auth identity)
  const tokenRole = (identity as any).role ? String((identity as any).role) : undefined;
  const isTokenAdmin = isAdminRole(tokenRole);

  if (!isMemberAdmin && !isStoreOwnerOrUnowned && !isTokenAdmin) {
    throw new Error("Forbidden. Admin access required.");
  }

  // Auto-repair/seed store owner membership & backfill ownerClerkId if missing
  if (isStoreOwnerOrUnowned && "insert" in ctx.db) {
    const now = Date.now();

    // Backfill ownerClerkId on organization document if missing or unclaimed
    if ((!org.ownerClerkId || activeAdmins.length === 0 || isSameEmailOwner) && "patch" in ctx.db) {
      await (ctx as MutationCtx).db.patch(org._id, {
        ownerClerkId: identity.subject,
        updatedAt: now,
      });
    }

    if (!callerMember) {
      const newId = await (ctx as MutationCtx).db.insert("organizationUsers", {
        organizationId: org._id,
        userId: identity.subject,
        email: identity.email,
        userType: ["admin"],
        userPermission: {
          admin: { create: true, read: true, update: true, delete: true },
        },
        createdAt: now,
        updatedAt: now,
      });
      callerMember = await ctx.db.get(newId);
    }
  }

  return {
    identity,
    org,
    organization: org,
    callerMember,
    membership: callerMember,
  };
}

/**
 * Requires caller to be an active member of the target organization
 */
export async function requireMember(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
) {
  const identity = await requireAuth(ctx);
  const org = await resolveStoreOrganization(ctx, explicitOrgId);
  let callerMember = await getCallerMembership(ctx, identity.subject, org._id, identity.email);

  const allMembers = await ctx.db
    .query("organizationUsers")
    .withIndex("by_org", (q) => q.eq("organizationId", org._id))
    .collect();
  const nonDeletedMembers = allMembers.filter((m) => m.deletedAt === undefined);

  const tokenRole = (identity as any).role ? String((identity as any).role) : undefined;
  const isTokenAdmin = isAdminRole(tokenRole);

  const isSameEmailMember = Boolean(
    identity.email &&
      allMembers.some(
        (m) =>
          m.deletedAt === undefined &&
          m.email?.toLowerCase() === identity.email!.toLowerCase()
      )
  );

  const isOwnerOrUnowned =
    !org.ownerClerkId ||
    org.ownerClerkId === identity.subject ||
    nonDeletedMembers.length === 0 ||
    isTokenAdmin ||
    isSameEmailMember;

  if (!callerMember && !isOwnerOrUnowned) {
    throw new Error("Forbidden. Active store membership required.");
  }

  if (!callerMember && isOwnerOrUnowned) {
    // Only store owners can be auto-bootstrapped as admin
    if (org.ownerClerkId === identity.subject || !org.ownerClerkId) {
      if ("insert" in ctx.db) {
        const now = Date.now();
        const newId = await (ctx as MutationCtx).db.insert("organizationUsers", {
          organizationId: org._id,
          userId: identity.subject,
          email: identity.email,
          userType: ["admin"],
          status: "active",
          userPermission: {
            admin: { create: true, read: true, update: true, delete: true },
          },
          createdAt: now,
          updatedAt: now,
        });
        callerMember = await ctx.db.get(newId);
      }
    }
  }

  return {
    identity,
    org,
    organization: org,
    callerMember,
    membership: callerMember,
  };
}

export async function requireAdminOrCashier(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
) {
  return await requireMember(ctx, explicitOrgId);
}

// ----------------------------------------------------
// QUERIES
// ----------------------------------------------------

/**
 * Fetches backend role-to-module mapping.
 * Backend role configuration is the source of truth for role -> module access.
 */
export const getRoleModuleMapping = query({
  args: {},
  handler: async () => {
    return ROLE_MODULE_MAPPING;
  },
});
/**
 * Resolves store organization details and verifies calling user is an active Store Admin or Owner.
 * Used by server-side store routes (e.g. /api/staff/create).
 */
export const getStoreAdminContext = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
    userId: v.optional(v.string()),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let subject: string;
    let email: string | undefined = args.email;

    const identity = await ctx.auth.getUserIdentity();
    if (identity) {
      subject = identity.subject;
      email = email || identity.email;
    } else if (args.userId) {
      subject = args.userId;
    } else {
      throw new Error("Unauthenticated. Please provide a valid authentication token.");
    }

    const org = await resolveStoreOrganization(ctx, args.organizationId);
    const callerMember = await getCallerMembership(ctx, subject, org._id, email);

    const allMembers = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();
    const activeAdmins = allMembers.filter(
      (m) => m.deletedAt === undefined && m.userType.some((r) => isAdminRole(r))
    );

    const isStoreOwnerOrUnowned = Boolean(
      !org.ownerClerkId || org.ownerClerkId === subject || activeAdmins.length === 0
    );

    const callerRoles = Array.isArray(callerMember?.userType)
      ? callerMember.userType
      : typeof callerMember?.userType === "string"
        ? [callerMember.userType]
        : [];

    const isMemberAdmin = Boolean(
      callerMember && callerRoles.some((role) => isAdminRole(role))
    );

    const tokenRole = identity && (identity as any).role ? String((identity as any).role) : undefined;
    const isTokenAdmin = isAdminRole(tokenRole);

    if (!isMemberAdmin && !isStoreOwnerOrUnowned && !isTokenAdmin) {
      throw new Error("Forbidden. Admin access required.");
    }

    const storeCurrencyInfo = resolveOrganizationCurrency(org);

    return {
      organizationId: org._id,
      slug: org.slug,
      name: org.name,
      country: org.country,
      defaultCurrency: org.defaultCurrency,
      defaultCurrencySymbol: org.defaultCurrencySymbol,
      organizationTimeZone: org.organizationTimeZone,
      storeCurrency: storeCurrencyInfo.code,
      storeCurrencyInfo,
      callerUserId: callerMember?.userId || subject,
      callerRoles: callerMember?.userType || ["admin"],
    };
  },
});

/**
 * Fetches the active organization membership for the currently authenticated caller
 */
export const getCurrentMembership = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    let org: Doc<"organizations"> | null = null;
    try {
      org = await resolveStoreOrganization(ctx, args.organizationId);
    } catch {
      return null;
    }

    const member = await getCallerMembership(ctx, identity.subject, org._id, identity.email);
    if (member) {
      // Normalize userType if stored as a single string in legacy records
      const normalizedUserType = Array.isArray(member.userType)
        ? member.userType
        : typeof member.userType === "string"
          ? [member.userType]
          : ["admin"];
      const memberStatus = member.status || (member.userType?.includes("admin") ? "active" : "invited");
      return {
        ...member,
        status: memberStatus,
        userType: normalizedUserType,
      };
    }

    // Return owner membership document if authenticated identity matches store ownerClerkId or if store ownerClerkId is unassigned or unclaimed
    const allMembers = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();
    const activeAdmins = allMembers.filter(
      (m) => m.deletedAt === undefined && m.userType.some((r) => isAdminRole(r))
    );
    const isOwnerOrUnowned = !org.ownerClerkId || org.ownerClerkId === identity.subject || activeAdmins.length === 0;
    if (isOwnerOrUnowned) {
      return {
        _id: org._id as any,
        organizationId: org._id,
        userId: identity.subject,
        status: "active",
        userType: ["admin"],
        userPermission: {
          admin: { create: true, read: true, update: true, delete: true },
        },
        createdAt: org.createdAt,
        updatedAt: org.updatedAt,
      };
    }

    return null;
  },
});

/**
 * Fetches a single organization user by document ID
 */
export const get = query({
  args: {
    id: v.id("organizationUsers"),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member || member.deletedAt !== undefined) return null;

    // Caller must be authenticated and belong to the organization
    await requireMember(ctx, member.organizationId);

    return member;
  },
});

/**
 * Fetches an active organization user by Clerk userId
 */
export const getByUserId = query({
  args: {
    userId: v.string(),
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.organizationId);
    await requireMember(ctx, org._id);

    return await getCallerMembership(ctx, args.userId, org._id);
  },
});

/**
 * Returns the live reactive RBAC permission profile for the currently authenticated caller.
 */
export const getMyPermissions = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    let org: Doc<"organizations"> | null = null;
    try {
      org = await resolveStoreOrganization(ctx, args.organizationId);
    } catch {
      return null;
    }

    const member = await getCallerMembership(ctx, identity.subject, org._id, identity.email);
    if (member && (member.status === "inactive" || member.status === "suspended")) {
      return null;
    }

    const allMembers = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();
    const activeAdmins = allMembers.filter(
      (m) =>
        m.deletedAt === undefined &&
        m.status !== "inactive" &&
        m.status !== "suspended" &&
        m.userType.some((r) => isAdminRole(r))
    );
    const isOwner = Boolean(
      org.ownerClerkId === identity.subject ||
        (!org.ownerClerkId && activeAdmins.length === 0)
    );

    if (!member && !isOwner) {
      return null;
    }

    return buildEmployeePermissionProfile({
      userType: member?.userType,
      primaryDesignation: member?.primaryDesignation,
      enabledModules: member?.enabledModules,
      userPermission: member?.userPermission,
      isUnrestrictedAdmin: member?.isUnrestrictedAdmin,
      permissionVersion: member?.permissionVersion,
      isOwner,
    });
  },
});

/**
 * Lists all active members of the store organization.
 * By default, excludes customer-only records (matching staff list PRD semantics).
 */
export const list = query({
  args: {
    organizationId: v.optional(v.id("organizations")),
    includeCustomers: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.organizationId);
    await requireMember(ctx, org._id);

    const members = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    const activeMembers = members.filter((m) => m.deletedAt === undefined);

    if (args.includeCustomers === true) {
      return activeMembers;
    }

    // Exclude records whose only role is 'customer' or 'bot'
    return activeMembers.filter((m) => {
      const nonStaffRoles = m.userType.filter(
        (t) => t !== "customer" && t !== "customer_data" && t !== "bot"
      );
      return nonStaffRoles.length > 0;
    });
  },
});

/**
 * Searches active organization members by userType
 */
export const search = query({
  args: {
    userType: v.optional(v.string()),
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.organizationId);
    await requireMember(ctx, org._id);

    const members = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    let active = members.filter((m) => m.deletedAt === undefined);

    if (args.userType) {
      const targetType = args.userType.trim().toLowerCase();
      active = active.filter((m) => m.userType.includes(targetType));
    }

    return active;
  },
});

// ----------------------------------------------------
// MUTATIONS
// ----------------------------------------------------

/**
 * Creates a new OrganizationUser record (Staff onboarding)
 */
export const create = mutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
    userId: v.string(), // Clerk User ID
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    status: v.optional(v.string()),
    userType: v.array(v.string()),
    userPermission: v.optional(v.any()),
    provisioningToken: v.optional(v.string()),
    timestamp: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!args.userId || !args.userId.trim()) {
      throw new Error("User ID is required");
    }

    if (args.email !== undefined && args.email.trim() !== "") {
      validateEmail(args.email);
    } else if (args.userId.includes("@")) {
      validateEmail(args.userId);
    }

    const org = await resolveStoreOrganization(ctx, args.organizationId);

    // If valid server-to-server provisioning token is provided, authorize directly
    const isProvisioning =
      args.provisioningToken &&
      args.timestamp &&
      process.env.PROVISIONING_SECRET;

    if (isProvisioning) {
      await requireProvisioningAuth(ctx, {
        slug: org.slug,
        provisioningToken: args.provisioningToken,
        timestamp: args.timestamp,
      });
    } else {
      // Authorization: If members already exist, require admin rights.
      // If no active members exist in the store, allow initial bootstrapping.
      const allMembers = await ctx.db
        .query("organizationUsers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect();

      const activeMembers = allMembers.filter((m) => m.deletedAt === undefined);
      if (activeMembers.length > 0) {
        await requireAdmin(ctx, org._id);
      }
    }

    const normalizedTypes = validateAndNormalizeUserTypes(args.userType);
    const now = Date.now();
    const finalPermissions = syncPermissions(
      normalizedTypes,
      args.userPermission
    );
    const rbacMeta = buildRbacMetadata(normalizedTypes);

    // Check for duplicate membership in store (by userId or email)
    const existing = await getCallerMembership(ctx, args.userId.trim(), org._id, args.email);
    if (existing) {
      if (existing.deletedAt !== undefined || existing.status === "inactive") {
        // Reactivate soft-deleted or inactive member
        await ctx.db.patch(existing._id, {
          userId: args.userId.trim(),
          ...(args.firstName !== undefined ? { firstName: args.firstName.trim() } : {}),
          ...(args.lastName !== undefined ? { lastName: args.lastName.trim() } : {}),
          ...(args.email !== undefined ? { email: args.email.trim() } : {}),
          ...(args.phone !== undefined ? { phone: args.phone.trim() } : {}),
          ...(args.avatarUrl !== undefined ? { avatarUrl: args.avatarUrl.trim() } : {}),
          status: args.status || "invited",
          userType: normalizedTypes,
          userPermission: finalPermissions,
          ...buildRbacMetadata(normalizedTypes, existing.permissionVersion),
          deletedAt: undefined,
          updatedAt: now,
        });
        return existing._id;
      }
      throw new Error(
        `User "${args.userId}" is already a member of ${org.name}.`
      );
    }

    const newId = await ctx.db.insert("organizationUsers", {
      organizationId: org._id,
      userId: args.userId.trim(),
      ...(args.firstName !== undefined ? { firstName: args.firstName.trim() } : {}),
      ...(args.lastName !== undefined ? { lastName: args.lastName.trim() } : {}),
      ...(args.email !== undefined ? { email: args.email.trim() } : {}),
      ...(args.phone !== undefined ? { phone: args.phone.trim() } : {}),
      ...(args.avatarUrl !== undefined ? { avatarUrl: args.avatarUrl.trim() } : {}),
      status: args.status || "invited",
      userType: normalizedTypes,
      userPermission: finalPermissions,
      ...rbacMeta,
      createdAt: now,
      updatedAt: now,
    });

    return newId;
  },
});

/**
 * Updates roles and/or custom permissions for an existing member
 */
export const update = mutation({
  args: {
    id: v.id("organizationUsers"),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    userType: v.optional(v.array(v.string())),
    userPermission: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member || member.deletedAt !== undefined) {
      throw new Error("Organization user not found");
    }

    if (args.email !== undefined && args.email.trim() !== "") {
      validateEmail(args.email);
    }

    await requireAdmin(ctx, member.organizationId);

    let updatedTypes = member.userType;
    if (args.userType !== undefined) {
      updatedTypes = validateAndNormalizeUserTypes(args.userType);

      // Sole Admin Protection: If removing admin role, ensure another admin remains
      if (member.userType.includes("admin") && !updatedTypes.includes("admin")) {
        const adminCount = await countActiveAdmins(ctx, member.organizationId);
        if (adminCount <= 1) {
          throw new Error("Cannot remove the sole admin of the organization.");
        }
      }
    }

    const updatedPermissions = syncPermissions(
      updatedTypes,
      args.userPermission !== undefined ? args.userPermission : member.userPermission
    );

    const now = Date.now();
    const patchData: Record<string, any> = {
      userType: updatedTypes,
      userPermission: updatedPermissions,
      ...buildRbacMetadata(updatedTypes, member.permissionVersion),
      updatedAt: now,
    };

    if (args.firstName !== undefined) patchData.firstName = args.firstName.trim();
    if (args.lastName !== undefined) patchData.lastName = args.lastName.trim();
    if (args.email !== undefined) patchData.email = args.email.trim();
    if (args.phone !== undefined) patchData.phone = args.phone.trim();
    if (args.avatarUrl !== undefined) patchData.avatarUrl = args.avatarUrl.trim();

    await ctx.db.patch(args.id, patchData);

    return { success: true };
  },
});

/**
 * Adds new userType roles to an existing organization user
 */
export const addType = mutation({
  args: {
    id: v.id("organizationUsers"),
    types: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member || member.deletedAt !== undefined) {
      throw new Error("Organization user not found");
    }

    await requireAdmin(ctx, member.organizationId);

    const typesToAdd = validateAndNormalizeUserTypes(args.types);
    const combinedTypes = Array.from(new Set([...member.userType, ...typesToAdd]));

    const updatedPermissions = syncPermissions(combinedTypes, member.userPermission);
    const now = Date.now();

    await ctx.db.patch(args.id, {
      userType: combinedTypes,
      userPermission: updatedPermissions,
      ...buildRbacMetadata(combinedTypes, member.permissionVersion),
      updatedAt: now,
    });

    return { success: true, userType: combinedTypes };
  },
});

/**
 * Removes specified userType roles from an existing organization user.
 * If userType becomes empty, soft-deletes the record.
 */
export const removeType = mutation({
  args: {
    id: v.id("organizationUsers"),
    types: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member || member.deletedAt !== undefined) {
      throw new Error("Organization user not found");
    }

    await requireAdmin(ctx, member.organizationId);

    const typesToRemove = new Set(
      args.types.map((t) => (t || "").trim().toLowerCase())
    );

    // Sole Admin Protection
    if (typesToRemove.has("admin") && member.userType.includes("admin")) {
      const adminCount = await countActiveAdmins(ctx, member.organizationId);
      if (adminCount <= 1) {
        throw new Error("Cannot remove the sole admin of the organization.");
      }
    }

    const remainingTypes = member.userType.filter((t) => !typesToRemove.has(t));
    const now = Date.now();

    // Legacy Business Rule: If userType becomes empty, soft-delete the record
    if (remainingTypes.length === 0) {
      await ctx.db.patch(args.id, {
        userType: [],
        deletedAt: now,
        updatedAt: now,
      });
      return { success: true, deleted: true, userType: [] };
    }

    const updatedPermissions = syncPermissions(remainingTypes, member.userPermission);

    await ctx.db.patch(args.id, {
      userType: remainingTypes,
      userPermission: updatedPermissions,
      ...buildRbacMetadata(remainingTypes, member.permissionVersion),
      updatedAt: now,
    });

    return { success: true, deleted: false, userType: remainingTypes };
  },
});

/**
 * Soft deletes an organization user membership.
 * Enforces:
 * 1. Self-Removal Prevention: "Sorry, you can't remove yourself"
 * 2. Sole Admin Protection: "Cannot remove the sole admin of the organization."
 */
export const remove = mutation({
  args: {
    id: v.id("organizationUsers"),
  },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.id);
    if (!member) {
      throw new Error("Organization user not found");
    }

    const { identity } = await requireAdmin(ctx, member.organizationId);

    if (member.deletedAt !== undefined) {
      return { success: true, alreadyDeleted: true };
    }

    // 1. Self-Removal Prevention
    if (member.userId === identity.subject) {
      throw new Error("Sorry, you can't remove yourself");
    }

    // 2. Sole Admin Protection
    if (member.userType.includes("admin")) {
      const adminCount = await countActiveAdmins(ctx, member.organizationId);
      if (adminCount <= 1) {
        throw new Error("Cannot remove the sole admin of the organization.");
      }
    }

    const now = Date.now();
    await ctx.db.patch(args.id, {
      status: "inactive",
      deletedAt: now,
      updatedAt: now,
    });

    return { success: true };
  },
});

/**
 * Server-to-server provisioning mutation: Synchronizes staff from Master POS into this store's Convex deployment.
 * Authenticated via PROVISIONING_SECRET HMAC SHA-256 token.
 */
export const syncStaffFromMaster = mutation({
  args: {
    // Provisioning Authentication Guard
    provisioningToken: v.optional(v.string()),
    timestamp: v.optional(v.number()),

    // Store & Organization Identifiers
    slug: v.string(),
    organizationId: v.optional(v.id("organizations")),

    // Staff Identity & Profile from Master
    defaultClerkId: v.string(), // Default Clerk B User ID (persisted as userId)
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),

    // Master Role & Permissions
    role: v.string(),
    status: v.optional(v.string()),
    userType: v.optional(v.array(v.string())),
    userPermission: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    // 1. Authenticate Master -> Store Server Request via HMAC SHA-256
    await requireProvisioningAuth(ctx, {
      slug: args.slug,
      provisioningToken: args.provisioningToken,
      timestamp: args.timestamp,
    });

    // 2. Resolve Store Organization
    const org = await resolveStoreOrganization(ctx, args.organizationId);

    // 3. Prevent Cross-Store Target Mismatch
    if (org.slug !== args.slug) {
      throw new Error(
        `Store slug mismatch: target store "${org.slug}" does not match provisioning token slug "${args.slug}".`
      );
    }

    if (!args.defaultClerkId || !args.defaultClerkId.trim()) {
      throw new Error("Default Clerk User ID is required for staff synchronization.");
    }

    const defaultClerkId = args.defaultClerkId.trim();

    // 4. Normalize Roles & Permissions
    const rawTypes =
      args.userType && args.userType.length > 0
        ? args.userType
        : [args.role.trim().toLowerCase()];
    const normalizedTypes = validateAndNormalizeUserTypes(rawTypes);
    const finalPermissions = syncPermissions(normalizedTypes, args.userPermission);

    const now = Date.now();

    // 5. Check if Member already exists in this store (by Clerk ID or by Email)
    let existingMember = await ctx.db
      .query("organizationUsers")
      .withIndex("by_user_and_org", (q) =>
        q.eq("userId", defaultClerkId).eq("organizationId", org._id)
      )
      .first();

    if (!existingMember && args.email) {
      const allMembers = await ctx.db
        .query("organizationUsers")
        .withIndex("by_org", (q) => q.eq("organizationId", org._id))
        .collect();
      existingMember = allMembers.find(
        (m) => m.email?.toLowerCase() === args.email?.trim().toLowerCase()
      ) || null;
    }

    if (existingMember) {
      // Idempotent Update / Reactivation
      const wasInactiveOrDeleted =
        existingMember.deletedAt !== undefined || existingMember.status === "inactive";

      const patchData: Record<string, any> = {
        userId: defaultClerkId,
        userType: normalizedTypes,
        userPermission: finalPermissions,
        ...buildRbacMetadata(normalizedTypes, existingMember.permissionVersion),
        status: args.status || "invited",
        deletedAt: undefined,
        updatedAt: now,
      };

      if (args.firstName !== undefined) patchData.firstName = args.firstName.trim();
      if (args.lastName !== undefined) patchData.lastName = args.lastName.trim();
      if (args.email !== undefined) patchData.email = args.email.trim();
      if (args.phone !== undefined) patchData.phone = args.phone.trim();
      if (args.avatarUrl !== undefined) patchData.avatarUrl = args.avatarUrl.trim();

      await ctx.db.patch(existingMember._id, patchData);

      return {
        success: true,
        id: existingMember._id,
        isExisting: true,
        wasReactivated: wasInactiveOrDeleted,
      };
    }

    // 6. Create New OrganizationUser
    const newId = await ctx.db.insert("organizationUsers", {
      organizationId: org._id,
      userId: defaultClerkId,
      ...(args.firstName !== undefined ? { firstName: args.firstName.trim() } : {}),
      ...(args.lastName !== undefined ? { lastName: args.lastName.trim() } : {}),
      ...(args.email !== undefined ? { email: args.email.trim() } : {}),
      ...(args.phone !== undefined ? { phone: args.phone.trim() } : {}),
      ...(args.avatarUrl !== undefined ? { avatarUrl: args.avatarUrl.trim() } : {}),
      status: args.status || "invited",
      userType: normalizedTypes,
      userPermission: finalPermissions,
      ...buildRbacMetadata(normalizedTypes),
      createdAt: now,
      updatedAt: now,
    });

    return {
      success: true,
      id: newId,
      isExisting: false,
      wasReactivated: false,
    };
  },
});

/**
 * Allows an invited staff member to accept their invitation and transition to "active" status.
 */
export const acceptInvitation = mutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const identity = await requireAuth(ctx);
    const org = await resolveStoreOrganization(ctx, args.organizationId);

    const member = await getCallerMembership(
      ctx,
      identity.subject,
      org._id,
      identity.email
    );

    if (!member) {
      throw new Error("No pending invitation found for your account.");
    }

    if (member.deletedAt !== undefined || member.status === "inactive") {
      throw new Error("This store invitation has been revoked.");
    }

    if (
      member.email &&
      identity.email &&
      member.email.trim().toLowerCase() !== identity.email.trim().toLowerCase()
    ) {
      throw new Error(
        "This invitation was issued for a different email address."
      );
    }

    if (member.status === "active" && member.userId === identity.subject) {
      return { success: true, status: "active", alreadyAccepted: true };
    }

    const now = Date.now();
    await ctx.db.patch(member._id, {
      status: "active",
      userId: identity.subject,
      updatedAt: now,
    });

    return { success: true, status: "active", alreadyAccepted: false };
  },
});


/**
 * Ensures any non-admin staff records with missing status are set to "invited"
 */
export const fixPendingInvitations = mutation({
  args: {
    organizationId: v.optional(v.id("organizations")),
  },
  handler: async (ctx, args) => {
    const org = await resolveStoreOrganization(ctx, args.organizationId);
    const members = await ctx.db
      .query("organizationUsers")
      .withIndex("by_org", (q) => q.eq("organizationId", org._id))
      .collect();

    let patchedCount = 0;
    for (const m of members) {
      if (m.deletedAt === undefined && !m.userType?.includes("admin") && !m.status) {
        await ctx.db.patch(m._id, {
          status: "invited",
          updatedAt: Date.now(),
        });
        patchedCount++;
      }
    }
    return { success: true, patchedCount };
  },
});
