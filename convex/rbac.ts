import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import {
  CrudAction,
  EmployeePermissionProfile,
  PosModule,
  buildEmployeePermissionProfile,
  checkCrudPermission,
  checkModuleAccess,
  isAdminRoleTag,
  normalizeUserTypesList,
} from "../lib/rbac";

function getReviewerIssuer(): string | null {
  const raw = process.env.CONVEX_SITE_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

export async function requireAuthIdentity(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error(
      "Unauthenticated. Please provide a valid authentication token."
    );
  }

  // If this token was minted by our reviewer issuer, verify the account is
  // still enabled so `reviewerAccess:disable` revokes active tokens immediately.
  const reviewerIssuer = getReviewerIssuer();
  if (reviewerIssuer && identity.issuer === reviewerIssuer) {
    const access = await ctx.db
      .query("reviewerAccesses")
      .withIndex("by_user_id", (q) => q.eq("userId", identity.subject))
      .first();

    if (!access || access.expiresAt <= Date.now()) {
      throw new Error("Unauthenticated. Reviewer access has been disabled or expired.");
    }
  }

  return identity;
}

export async function resolveOrganization(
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

export async function findCallerMembership(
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
      (m) =>
        m.deletedAt === undefined &&
        m.email?.toLowerCase() === email.toLowerCase()
    );

    if (byEmailField) {
      return byEmailField;
    }
  }

  return null;
}

function isCustomerOnlyMember(member: Doc<"organizationUsers">): boolean {
  const types = normalizeUserTypesList(member.userType);
  if (types.length === 0) return false;
  return types.every((t) => t === "customer" || t === "bot");
}

export async function getCurrentEmployee(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
): Promise<{
  identity: NonNullable<Awaited<ReturnType<QueryCtx["auth"]["getUserIdentity"]>>>;
  org: Doc<"organizations">;
  member: Doc<"organizationUsers"> | null;
  isOwner: boolean;
}> {
  const identity = await requireAuthIdentity(ctx);
  const org = await resolveOrganization(ctx, explicitOrgId);
  const member = await findCallerMembership(
    ctx,
    identity.subject,
    org._id,
    identity.email
  );

  if (member && (member.status === "inactive" || member.status === "suspended")) {
    throw new Error("Forbidden. Your employee account has been deactivated.");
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
      m.userType.some((r) => isAdminRoleTag(r))
  );

  const tokenRole = (identity as any).role
    ? String((identity as any).role)
    : undefined;
  const isTokenAdmin = isAdminRoleTag(tokenRole);

  const isOwner = Boolean(
    org.ownerClerkId === identity.subject ||
      (!org.ownerClerkId && activeAdmins.length === 0) ||
      isTokenAdmin
  );

  if (!member && !isOwner) {
    throw new Error("Forbidden. Active store membership required.");
  }

  if (member && isCustomerOnlyMember(member) && !isOwner) {
    throw new Error("Forbidden. Staff access required.");
  }

  return { identity, org, member, isOwner };
}

export async function getEmployeePermissions(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
): Promise<{
  identity: NonNullable<Awaited<ReturnType<QueryCtx["auth"]["getUserIdentity"]>>>;
  org: Doc<"organizations">;
  member: Doc<"organizationUsers"> | null;
  profile: EmployeePermissionProfile;
}> {
  const { identity, org, member, isOwner } = await getCurrentEmployee(
    ctx,
    explicitOrgId
  );

  const profile = buildEmployeePermissionProfile({
    userType: member?.userType,
    primaryDesignation: member?.primaryDesignation,
    enabledModules: member?.enabledModules,
    userPermission: member?.userPermission,
    isUnrestrictedAdmin: member?.isUnrestrictedAdmin,
    permissionVersion: member?.permissionVersion,
    isOwner,
  });

  return { identity, org, member, profile };
}

export async function isAdmin(
  ctx: QueryCtx | MutationCtx,
  explicitOrgId?: Id<"organizations">
): Promise<boolean> {
  try {
    const { profile } = await getEmployeePermissions(ctx, explicitOrgId);
    return profile.isAdmin;
  } catch {
    return false;
  }
}

export async function hasModuleAccess(
  ctx: QueryCtx | MutationCtx,
  module: PosModule | string,
  explicitOrgId?: Id<"organizations">
): Promise<boolean> {
  try {
    const { profile } = await getEmployeePermissions(ctx, explicitOrgId);
    return checkModuleAccess(profile, module);
  } catch {
    return false;
  }
}

export async function hasPermission(
  ctx: QueryCtx | MutationCtx,
  module: PosModule | string,
  action: CrudAction,
  explicitOrgId?: Id<"organizations">
): Promise<boolean> {
  try {
    const { profile } = await getEmployeePermissions(ctx, explicitOrgId);
    return checkCrudPermission(profile, module, action);
  } catch {
    return false;
  }
}

export async function requireModuleAccess(
  ctx: QueryCtx | MutationCtx,
  module: PosModule | string,
  explicitOrgId?: Id<"organizations">
) {
  const result = await getEmployeePermissions(ctx, explicitOrgId);
  if (!checkModuleAccess(result.profile, module)) {
    throw new Error(
      `Forbidden. You do not have access to the ${module} module.`
    );
  }
  return result;
}

export async function requirePermission(
  ctx: QueryCtx | MutationCtx,
  module: PosModule | string,
  action: CrudAction,
  explicitOrgId?: Id<"organizations">
) {
  const result = await getEmployeePermissions(ctx, explicitOrgId);
  if (!checkCrudPermission(result.profile, module, action)) {
    const actionLabel = action === "read" ? "view" : action;
    throw new Error(
      `Forbidden. You do not have ${actionLabel} permission for ${module}.`
    );
  }
  return result;
}

export async function requireAnyModulePermission(
  ctx: QueryCtx | MutationCtx,
  modules: Array<PosModule | string>,
  action: CrudAction,
  explicitOrgId?: Id<"organizations">
) {
  const result = await getEmployeePermissions(ctx, explicitOrgId);
  const allowed = modules.some((mod) =>
    checkCrudPermission(result.profile, mod, action)
  );
  if (!allowed) {
    const actionLabel = action === "read" ? "view" : action;
    throw new Error(
      `Forbidden. You do not have ${actionLabel} permission for ${modules.join(" or ")}.`
    );
  }
  return result;
}
