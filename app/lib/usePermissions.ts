"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  CrudAction,
  EmployeePermissionProfile,
  PosModule,
  buildEmployeePermissionProfile,
  canAccessRoute,
  checkCrudPermission,
  checkModuleAccess,
  getFirstPermittedRoute,
} from "../../lib/rbac";

export const PERMISSION_DENIED_TOOLTIPS: Record<CrudAction, string> = {
  create: "You don't have permission to create.",
  read: "You don't have permission to view.",
  update: "You don't have permission to edit.",
  delete: "You don't have permission to delete.",
};

export function getPermissionDeniedTooltip(action: CrudAction): string {
  return PERMISSION_DENIED_TOOLTIPS[action];
}

export function usePermissions() {
  const organizations = useQuery(api.organizations.list);
  const activeOrg =
    organizations && organizations.length > 0 ? organizations[0] : null;
  const currentMembership = useQuery(
    api.organizationUsers.getCurrentMembership,
    activeOrg ? { organizationId: activeOrg._id } : "skip"
  );

  const isLoading =
    organizations === undefined ||
    (activeOrg !== null && currentMembership === undefined);

  const isOwner = Boolean(
    activeOrg?.ownerClerkId &&
      currentMembership?.userId &&
      currentMembership.userId === activeOrg.ownerClerkId
  );

  const profile: EmployeePermissionProfile | null = useMemo(() => {
    if (!currentMembership) return null;
    if (
      (currentMembership as any).status === "inactive" ||
      (currentMembership as any).status === "suspended"
    ) {
      return null;
    }
    return buildEmployeePermissionProfile({
      userType: currentMembership.userType,
      primaryDesignation: (currentMembership as any).primaryDesignation,
      enabledModules: (currentMembership as any).enabledModules,
      userPermission: currentMembership.userPermission,
      isUnrestrictedAdmin: (currentMembership as any).isUnrestrictedAdmin,
      permissionVersion: (currentMembership as any).permissionVersion,
      isOwner,
    });
  }, [currentMembership, isOwner]);

  return {
    isLoading,
    profile,
    isAdmin: Boolean(profile?.isAdmin),
    designation: profile?.designation ?? null,
    enabledModules: profile?.enabledModules ?? [],
    permissionVersion: profile?.permissionVersion ?? 1,
    hasModuleAccess: (mod: PosModule | string) =>
      checkModuleAccess(profile, mod),
    canAccessModule: (mod: PosModule | string) =>
      checkModuleAccess(profile, mod),
    can: (mod: PosModule | string, action: CrudAction) =>
      checkCrudPermission(profile, mod, action),
    getDeniedTooltip: getPermissionDeniedTooltip,
    canCreate: (mod: PosModule | string) =>
      checkCrudPermission(profile, mod, "create"),
    canView: (mod: PosModule | string) =>
      checkCrudPermission(profile, mod, "read"),
    canUpdate: (mod: PosModule | string) =>
      checkCrudPermission(profile, mod, "update"),
    canDelete: (mod: PosModule | string) =>
      checkCrudPermission(profile, mod, "delete"),
    canAccessRoute: (pathname: string) => canAccessRoute(profile, pathname),
    firstPermittedRoute: getFirstPermittedRoute(profile),
  };
}
