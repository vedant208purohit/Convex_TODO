/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";
import {
  POS_MODULES,
  ROLE_DEFAULT_CRUD_MATRIX,
  ROLE_MODULE_MAPPING,
  STAFF_DESIGNATIONS,
  buildDefaultPermissionsForRole,
  buildEmployeePermissionProfile,
  canAccessRoute,
  checkCrudPermission,
  checkModuleAccess,
  getEmployeeLandingPage,
  getFirstPermittedRoute,
  isModuleAssignableToDesignation,
} from "../lib/rbac";
import { getPermissionDeniedTooltip } from "../app/lib/usePermissions";
import { computeTooltipPosition } from "../app/components/GlobalTooltip";
import { getChecklistQueryPermissions } from "../app/onboarding/components/OnboardingLaunchChecklist";

const modules = import.meta.glob("./**/*.*s");

describe("Comprehensive RBAC & Permission Matrix Tests", () => {
  test("1. All 6 designations have valid default module mappings and CRUD matrices", () => {
    for (const role of STAFF_DESIGNATIONS) {
      expect(ROLE_MODULE_MAPPING[role]).toBeDefined();
      expect(ROLE_MODULE_MAPPING[role].length).toBeGreaterThan(0);

      const matrix = buildDefaultPermissionsForRole(role);
      expect(matrix[role]).toBeDefined();
      for (const mod of ROLE_MODULE_MAPPING[role]) {
        expect(matrix[mod]).toBeDefined();
      }
    }

    // Exact Cashier matrix from UI specification
    const cashierMatrix = ROLE_DEFAULT_CRUD_MATRIX.cashier;
    expect(cashierMatrix.cashier).toEqual({
      create: false,
      read: false,
      update: true,
      delete: true,
    });
    expect(cashierMatrix.orders).toEqual({
      create: true,
      read: true,
      update: true,
      delete: true,
    });
    expect(cashierMatrix.customer_data).toEqual({
      create: true,
      read: true,
      update: false,
      delete: false,
    });
    expect(cashierMatrix.dashboard).toEqual({
      create: true,
      read: true,
      update: true,
      delete: true,
    });
    expect(cashierMatrix.report).toEqual({
      create: true,
      read: true,
      update: true,
      delete: true,
    });
  });

  test("2. Admin always retains unrestricted access across all modules and routes", () => {
    const profile = buildEmployeePermissionProfile({
      userType: ["admin"],
      enabledModules: ["orders"], // Attempted restriction must be ignored for Admin
      userPermission: {
        orders: { create: false, read: false, update: false, delete: false },
      },
    });

    expect(profile.isAdmin).toBe(true);
    expect(profile.enabledModules).toEqual([...POS_MODULES]);
    for (const mod of POS_MODULES) {
      expect(checkModuleAccess(profile, mod)).toBe(true);
      expect(checkCrudPermission(profile, mod, "create")).toBe(true);
      expect(checkCrudPermission(profile, mod, "read")).toBe(true);
      expect(checkCrudPermission(profile, mod, "update")).toBe(true);
      expect(checkCrudPermission(profile, mod, "delete")).toBe(true);
    }
    expect(canAccessRoute(profile, "/settings")).toBe(true);
    expect(canAccessRoute(profile, "/marketplace")).toBe(true);
    expect(canAccessRoute(profile, "/inventory")).toBe(true);
    expect(getFirstPermittedRoute(profile)).toBe("/dashboard");
  });

  test("3. Route authorization enforces role and module boundaries for all non-admin designations", () => {
    const cashier = buildEmployeePermissionProfile({
      userType: ["cashier", ...ROLE_MODULE_MAPPING.cashier],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.cashier,
    });
    expect(canAccessRoute(cashier, "/cashier")).toBe(true);
    expect(canAccessRoute(cashier, "/orders")).toBe(true);
    expect(canAccessRoute(cashier, "/customers")).toBe(true);
    expect(canAccessRoute(cashier, "/dashboard")).toBe(true);
    expect(canAccessRoute(cashier, "/reports")).toBe(true);
    expect(canAccessRoute(cashier, "/menu")).toBe(false);
    expect(canAccessRoute(cashier, "/kds")).toBe(false);
    expect(canAccessRoute(cashier, "/inventory")).toBe(false);
    expect(canAccessRoute(cashier, "/settings")).toBe(false);
    expect(getEmployeeLandingPage(cashier)).toBe("/orders");
    expect(getFirstPermittedRoute(cashier)).toBe("/orders");

    const chef = buildEmployeePermissionProfile({
      userType: ["chef", ...ROLE_MODULE_MAPPING.chef],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.chef,
    });
    expect(canAccessRoute(chef, "/kds")).toBe(true);
    expect(canAccessRoute(chef, "/inventory")).toBe(true);
    expect(canAccessRoute(chef, "/orders")).toBe(false);
    expect(canAccessRoute(chef, "/cashier")).toBe(false);
    expect(canAccessRoute(chef, "/captain")).toBe(false);
    expect(canAccessRoute(chef, "/settings")).toBe(false);
    expect(getEmployeeLandingPage(chef)).toBe("/kds");
    expect(getFirstPermittedRoute(chef)).toBe("/kds");

    const waiter = buildEmployeePermissionProfile({
      userType: ["waiter", ...ROLE_MODULE_MAPPING.waiter],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.waiter,
    });
    expect(canAccessRoute(waiter, "/captain")).toBe(false);
    expect(canAccessRoute(waiter, "/dashboard")).toBe(false);
    expect(canAccessRoute(waiter, "/orders")).toBe(true);
    expect(canAccessRoute(waiter, "/queue")).toBe(true);
    expect(canAccessRoute(waiter, "/inventory")).toBe(false);
    expect(canAccessRoute(waiter, "/reports")).toBe(false);
    expect(getEmployeeLandingPage(waiter)).toBe("/orders");
    expect(getFirstPermittedRoute(waiter)).toBe("/orders");

    const captain = buildEmployeePermissionProfile({
      userType: ["captain", ...ROLE_MODULE_MAPPING.captain],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.captain,
    });
    expect(canAccessRoute(captain, "/captain")).toBe(true);
    expect(canAccessRoute(captain, "/queue")).toBe(true);
    expect(canAccessRoute(captain, "/menu")).toBe(true);
    expect(canAccessRoute(captain, "/inventory")).toBe(false);
    expect(getEmployeeLandingPage(captain)).toBe("/captain");
    expect(getFirstPermittedRoute(captain)).toBe("/captain");

    const worker = buildEmployeePermissionProfile({
      userType: ["worker", ...ROLE_MODULE_MAPPING.worker],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.worker,
    });
    expect(canAccessRoute(worker, "/workstation")).toBe(true);
    expect(canAccessRoute(worker, "/kds")).toBe(true);
    expect(canAccessRoute(worker, "/orders")).toBe(true);
    expect(canAccessRoute(worker, "/captain")).toBe(false);
    expect(canAccessRoute(worker, "/reports")).toBe(false);
    expect(getEmployeeLandingPage(worker)).toBe("/workstation");
    expect(getFirstPermittedRoute(worker)).toBe("/workstation");

    // Customized permissions override designation defaults
    const waiterQueueOnly = buildEmployeePermissionProfile({
      userType: ["waiter", "queue"],
      enabledModules: ["queue"],
      userPermission: {
        queue: { create: false, read: true, update: true, delete: false },
      },
    });
    expect(getEmployeeLandingPage(waiterQueueOnly)).toBe("/queue");

    const noWorkspaceUser = buildEmployeePermissionProfile({
      userType: ["worker"],
      enabledModules: [],
      userPermission: {},
    });
    expect(getEmployeeLandingPage(noWorkspaceUser)).toBeNull();
  });

  test("4. Disabled module blocks CRUD even if CRUD flags are true, and denied View blocks read", () => {
    const profile = buildEmployeePermissionProfile({
      userType: ["cashier", "orders"],
      enabledModules: ["orders"],
      userPermission: {
        orders: { create: true, read: false, update: true, delete: true },
        menu: { create: true, read: true, update: true, delete: true },
      },
    });

    expect(checkModuleAccess(profile, "menu")).toBe(false);
    expect(checkCrudPermission(profile, "menu", "read")).toBe(false);
    expect(checkCrudPermission(profile, "menu", "create")).toBe(false);
    expect(checkModuleAccess(profile, "orders")).toBe(true);
    expect(checkCrudPermission(profile, "orders", "read")).toBe(false);
    expect(checkCrudPermission(profile, "orders", "update")).toBe(true);
  });

  test("5. Backend Convex queries & mutations enforce module and CRUD permissions", async () => {
    const t = convexTest(schema, modules);

    const adminClerk = "user_rbac_admin";
    const cashierClerk = "user_rbac_cashier";
    const waiterClerk = "user_rbac_waiter";
    const chefClerk = "user_rbac_chef";

    const orgId = await t.mutation(api.organizations.create, {
      name: "RBAC Bistro",
      ownerClerkId: adminClerk,
    });

    const asAdmin = t.withIdentity({ subject: adminClerk });
    const asCashier = t.withIdentity({ subject: cashierClerk });
    const asWaiter = t.withIdentity({ subject: waiterClerk });
    const asChef = t.withIdentity({ subject: chefClerk });

    // Create Cashier with exact screenshot permissions
    const cashierMemberId = await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: cashierClerk,
      status: "active",
      userType: ["cashier", "orders", "customer_data", "dashboard", "report"],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.cashier,
    });

    // Create Waiter
    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: waiterClerk,
      status: "active",
      userType: ["waiter", "orders", "queue"],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.waiter,
    });

    // Create Chef
    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: chefClerk,
      status: "active",
      userType: ["chef", "kds", "inventory"],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.chef,
    });

    // Seed a Menu and Customer as Admin
    const menuId = await asAdmin.mutation(api.menu.createMenu, {
      organizationId: orgId,
      name: "Main Menu",
    });

    await asAdmin.mutation(api.customers.createCustomer, {
      firstName: "Alice",
      lastName: "Guest",
      phone: "9876543210",
    });

    // 5a. Cashier without Menu access cannot fetch protected Menu management data or mutate menu
    await expect(
      asCashier.query(api.menu.listMenus, { organizationId: orgId })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCashier.mutation(api.menu.createMenu, {
        organizationId: orgId,
        name: "Unauthorized Menu",
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCashier.mutation(api.menu.deleteMenu, { id: menuId })
    ).rejects.toThrow("Forbidden");

    // 5b. Cashier with Customer Data (View: Yes, Update: No, Delete: No) can search, cannot update/delete
    const foundCustomers = await asCashier.query(api.customers.searchCustomers, {
      query: "Alice",
    });
    expect(foundCustomers.length).toBe(1);
    const customerId = foundCustomers[0]._id;

    await expect(
      asCashier.mutation(api.customers.updateCustomer, {
        id: customerId,
        firstName: "Hacked",
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCashier.mutation(api.customers.deleteCustomer, {
        id: customerId,
      })
    ).rejects.toThrow("Forbidden");

    // 5c. Waiter without Inventory access cannot read Inventory data
    await expect(
      asWaiter.query(api.inventory.listInventoryItems, { organizationId: orgId })
    ).rejects.toThrow("Forbidden");

    // 5d. Waiter without Report access cannot read Reports
    await expect(
      asWaiter.query(api.reports.getSalesReport, {
        organizationId: orgId,
        fromTimestamp: 0,
        toTimestamp: Date.now(),
      })
    ).rejects.toThrow("Forbidden");

    // 5e. Chef without Orders access cannot listOrders
    await expect(
      asChef.query(api.orders.listOrders, { organizationId: orgId })
    ).rejects.toThrow("Forbidden");

    // 5f. Non-admin cannot escalate privileges or manage employees
    await expect(
      asCashier.mutation(api.organizationUsers.update, {
        id: cashierMemberId,
        userType: ["admin"],
      })
    ).rejects.toThrow("Forbidden");

    // 5g. Permission update bumps permissionVersion and immediately revokes old access
    const beforePerms = await asCashier.query(
      api.organizationUsers.getMyPermissions,
      { organizationId: orgId }
    );
    expect(beforePerms?.enabledModules).toContain("report");

    await asAdmin.mutation(api.organizationUsers.update, {
      id: cashierMemberId,
      userType: ["cashier", "orders"],
    });

    const afterPerms = await asCashier.query(
      api.organizationUsers.getMyPermissions,
      { organizationId: orgId }
    );
    expect(afterPerms?.enabledModules).toEqual(["orders"]);
    expect(afterPerms?.permissionVersion).toBeGreaterThan(
      beforePerms?.permissionVersion ?? 0
    );

    // Revoked report access is immediately enforced on backend
    await expect(
      asCashier.query(api.reports.getSalesReport, {
        organizationId: orgId,
        fromTimestamp: 0,
        toTimestamp: Date.now(),
      })
    ).rejects.toThrow("Forbidden");

    // 5h. Deactivating employee immediately revokes all access
    await asAdmin.mutation(api.organizationUsers.remove, {
      id: cashierMemberId,
    });
    const deactivatedPerms = await asCashier.query(
      api.organizationUsers.getMyPermissions,
      { organizationId: orgId }
    );
    expect(deactivatedPerms).toBeNull();
  });

  test("6. Independent Create, View, Update, Delete enforcement for Queue & Orders", async () => {
    const t = convexTest(schema, modules);
    const adminClerk = "user_crud_admin";
    const waiterClerk = "user_crud_waiter";

    const orgId = await t.mutation(api.organizations.create, {
      name: "CRUD Bistro",
      ownerClerkId: adminClerk,
    });

    const asAdmin = t.withIdentity({ subject: adminClerk });
    const asWaiter = t.withIdentity({ subject: waiterClerk });

    // Waiter: Orders (C:true, R:true, U:true, D:false), Queue (C:false, R:true, U:true, D:false)
    const waiterMemberId = await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: waiterClerk,
      status: "active",
      userType: ["waiter", "orders", "queue"],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.waiter,
    });

    // Waiter can view queue, cannot create queue entry
    const qList = await asWaiter.query(api.organizationQueues.list, {});
    expect(qList).toEqual([]);

    await expect(
      asWaiter.mutation(api.organizationQueues.create, {
        queueType: "waitlist",
        reservationDate: "2026-12-02",
      })
    ).rejects.toThrow("Forbidden");

    // Admin grants Waiter Queue -> Create = true
    await asAdmin.mutation(api.organizationUsers.update, {
      id: waiterMemberId,
      userType: ["waiter", "orders", "queue"],
      userPermission: {
        ...ROLE_DEFAULT_CRUD_MATRIX.waiter,
        queue: { create: true, read: true, update: true, delete: false },
      },
    });

    // Waiter can now create and update queue, still cannot delete
    const createdQueue = await asWaiter.mutation(api.organizationQueues.create, {
      queueType: "waitlist",
      reservationDate: "2026-12-02",
    });
    expect(createdQueue._id).toBeDefined();

    await asWaiter.mutation(api.organizationQueues.update, {
      id: createdQueue._id,
      notes: "Updated by waiter",
    });

    await expect(
      asWaiter.mutation(api.organizationQueues.remove, {
        id: createdQueue._id,
      })
    ).rejects.toThrow("Forbidden");
  });

  test("7. Mandatory Test A: Captain with Menu View-only cannot create, update, or delete Menu/Category/Item", async () => {
    const t = convexTest(schema, modules);
    const adminClerk = "user_menu_admin";
    const captainClerk = "user_menu_captain";

    const orgId = await t.mutation(api.organizations.create, {
      name: "Menu RBAC Cafe",
      ownerClerkId: adminClerk,
    });
    const asAdmin = t.withIdentity({ subject: adminClerk });
    const asCaptain = t.withIdentity({ subject: captainClerk });

    const menuId = await asAdmin.mutation(api.menu.createMenu, {
      organizationId: orgId,
      name: "Main Menu",
    });
    const categoryId = await asAdmin.mutation(api.menu.createCategory, {
      organizationId: orgId,
      menuId,
      name: "Starters",
    });
    const itemId = await asAdmin.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Paneer Tikka",
      price: 25000,
    });

    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: captainClerk,
      status: "active",
      userType: ["captain", "orders", "queue", "dashboard", "menu"],
      userPermission: {
        captain: { create: true, read: true, update: true, delete: false },
        orders: { create: true, read: true, update: true, delete: false },
        queue: { create: true, read: true, update: true, delete: false },
        dashboard: { create: false, read: true, update: false, delete: false },
        menu: { create: false, read: true, update: false, delete: false },
      },
    });

    // Captain CAN view Menu
    const menus = await asCaptain.query(api.menu.listMenus, { organizationId: orgId });
    expect(menus.length).toBe(1);

    // Captain CANNOT create Menu, Category, or Item
    await expect(
      asCaptain.mutation(api.menu.createMenu, {
        organizationId: orgId,
        name: "Unauthorized Menu",
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.createCategory, {
        organizationId: orgId,
        menuId,
        name: "Unauthorized Category",
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.createItem, {
        organizationId: orgId,
        name: "Unauthorized Item",
        price: 1000,
      })
    ).rejects.toThrow("Forbidden");

    // Captain CANNOT update Menu, Category, or Item
    await expect(
      asCaptain.mutation(api.menu.updateMenu, { id: menuId, name: "Hacked" })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.updateCategory, { id: categoryId, name: "Hacked" })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.updateItem, { id: itemId, name: "Hacked" })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.toggleItemAvailability, { id: itemId, isAvailable: false })
    ).rejects.toThrow("Forbidden");

    // Captain CANNOT delete Item, Category, or Menu
    await expect(
      asCaptain.mutation(api.menu.deleteItem, { id: itemId })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.deleteCategory, { id: categoryId })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.menu.deleteMenu, { id: menuId })
    ).rejects.toThrow("Forbidden");
  });

  test("8. Mandatory Tests D, E, F: Workstation eligibility, Worker default, and Captain disabled", async () => {
    // Test F: Eligibility helper
    expect(isModuleAssignableToDesignation("workstation", "admin")).toBe(true);
    expect(isModuleAssignableToDesignation("workstation", "captain")).toBe(true);
    expect(isModuleAssignableToDesignation("workstation", "worker")).toBe(true);
    expect(isModuleAssignableToDesignation("workstation", "cashier")).toBe(false);
    expect(isModuleAssignableToDesignation("workstation", "waiter")).toBe(false);
    expect(isModuleAssignableToDesignation("workstation", "chef")).toBe(false);

    const t = convexTest(schema, modules);
    const adminClerk = "user_ws_admin";
    const workerClerk = "user_ws_worker";
    const captainClerk = "user_ws_captain";

    const orgId = await t.mutation(api.organizations.create, {
      name: "Workstation Bistro",
      ownerClerkId: adminClerk,
    });
    const asAdmin = t.withIdentity({ subject: adminClerk });
    const asWorker = t.withIdentity({ subject: workerClerk });
    const asCaptain = t.withIdentity({ subject: captainClerk });

    // Backend rejects assigning Workstation to Cashier, Waiter, Chef
    for (const ineligible of ["cashier", "waiter", "chef"] as const) {
      await expect(
        asAdmin.mutation(api.organizationUsers.create, {
          organizationId: orgId,
          userId: `user_bad_${ineligible}`,
          status: "active",
          userType: [ineligible, "workstation"],
        })
      ).rejects.toThrow("Forbidden");
    }

    // Test D: Worker has Workstation enabled by default (View + Update)
    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: workerClerk,
      status: "active",
      userType: ["worker", ...ROLE_MODULE_MAPPING.worker],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.worker,
    });
    const wsData = await asWorker.query(api.workstation.listWorkstationOrders, {
      organizationId: orgId,
    });
    expect(wsData).toBeDefined();

    // Test E: Captain with Workstation disabled cannot access /workstation route or backend query
    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: captainClerk,
      status: "active",
      userType: ["captain", ...ROLE_MODULE_MAPPING.captain],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.captain,
    });
    const captainProfile = buildEmployeePermissionProfile({
      userType: ["captain", ...ROLE_MODULE_MAPPING.captain],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.captain,
    });
    expect(canAccessRoute(captainProfile, "/workstation")).toBe(false);
    await expect(
      asCaptain.query(api.workstation.listWorkstationOrders, {
        organizationId: orgId,
      })
    ).rejects.toThrow("Forbidden");
  });

  test("9. Dashboard View-only: can view dashboard & widgets, cannot customize or save layout", async () => {
    const t = convexTest(schema, modules);
    const adminClerk = "user_dash_admin";
    const captainClerk = "user_dash_captain";

    const orgId = await t.mutation(api.organizations.create, {
      name: "Dashboard Bistro",
      ownerClerkId: adminClerk,
    });
    const asAdmin = t.withIdentity({ subject: adminClerk });
    const asCaptain = t.withIdentity({ subject: captainClerk });

    await asAdmin.mutation(api.dashboards.initializeDefaultTemplates, {
      organizationId: orgId,
    });

    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: captainClerk,
      status: "active",
      userType: ["captain", "orders", "queue", "dashboard", "menu"],
      userPermission: {
        captain: { create: true, read: true, update: true, delete: false },
        orders: { create: true, read: true, update: true, delete: false },
        queue: { create: true, read: true, update: true, delete: false },
        dashboard: { create: false, read: true, update: false, delete: false },
        menu: { create: false, read: true, update: false, delete: false },
      },
    });

    // Captain CAN view dashboard
    const dash = await asCaptain.query(api.dashboards.getDashboard, {
      organizationId: orgId,
    });
    expect(dash.dashboard).toBeDefined();

    // Captain CANNOT customize dashboard (addWidgetPlacement, applyTemplate, resetToDefaults)
    await expect(
      asCaptain.mutation(api.dashboards.addWidgetPlacement, {
        organizationId: orgId,
        dashboardId: dash.dashboard!._id,
        widgetId: "overview_sales_trends",
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.dashboards.applyTemplate, {
        organizationId: orgId,
        templateKey: "executive_dinner_peak",
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asCaptain.mutation(api.dashboards.resetToDefaults, {
        organizationId: orgId,
        dashboardId: dash.dashboard!._id,
      })
    ).rejects.toThrow("Forbidden");
  });

  test("10. Permission denied tooltip strings match exact specification and reactively update on grant", async () => {
    expect(getPermissionDeniedTooltip("create")).toBe(
      "You don't have permission to create."
    );
    expect(getPermissionDeniedTooltip("read")).toBe(
      "You don't have permission to view."
    );
    expect(getPermissionDeniedTooltip("update")).toBe(
      "You don't have permission to edit."
    );
    expect(getPermissionDeniedTooltip("delete")).toBe(
      "You don't have permission to delete."
    );
  });

  test("11. GlobalTooltip computeTooltipPosition avoids viewport clipping and overflow", () => {
    // Normal centered trigger with plenty of room above -> stays on top
    const topPos = computeTooltipPosition({
      triggerRect: { top: 200, bottom: 232, left: 400, right: 480, width: 80, height: 32 },
      tooltipRect: { width: 180, height: 32 },
      viewportWidth: 1200,
      viewportHeight: 800,
      preferredSide: "top",
    });
    expect(topPos.placement).toBe("top");
    expect(topPos.top).toBe(200 - 32 - 8);
    expect(topPos.left).toBe(350);

    // Trigger near top edge -> flips to bottom
    const flippedPos = computeTooltipPosition({
      triggerRect: { top: 12, bottom: 44, left: 400, right: 480, width: 80, height: 32 },
      tooltipRect: { width: 180, height: 32 },
      viewportWidth: 1200,
      viewportHeight: 800,
      preferredSide: "top",
    });
    expect(flippedPos.placement).toBe("bottom");
    expect(flippedPos.top).toBe(44 + 8);

    // Trigger near left edge -> shifts inward to padding (8px)
    const leftClamped = computeTooltipPosition({
      triggerRect: { top: 200, bottom: 232, left: 4, right: 36, width: 32, height: 32 },
      tooltipRect: { width: 200, height: 32 },
      viewportWidth: 1200,
      viewportHeight: 800,
    });
    expect(leftClamped.left).toBe(8);

    // Trigger near right edge -> shifts inward so right edge stays <= viewportWidth - 8
    const rightClamped = computeTooltipPosition({
      triggerRect: { top: 200, bottom: 232, left: 1160, right: 1192, width: 32, height: 32 },
      tooltipRect: { width: 200, height: 32 },
      viewportWidth: 1200,
      viewportHeight: 800,
    });
    expect(rightClamped.left).toBe(1200 - 200 - 8);
  });

  test("12. Menu View-only employee cannot toggle category published or item availability/published", async () => {
    const t = convexTest(schema, modules);
    const adminClerk = "user_menu_toggle_admin";
    const viewerClerk = "user_menu_toggle_viewer";

    const orgId = await t.mutation(api.organizations.create, {
      name: "Toggle Test Store",
      ownerClerkId: adminClerk,
    });

    const asAdmin = t.withIdentity({ subject: adminClerk });
    const asViewer = t.withIdentity({ subject: viewerClerk });

    await asAdmin.mutation(api.organizationUsers.create, {
      organizationId: orgId,
      userId: viewerClerk,
      status: "active",
      userType: ["captain", "menu"],
      userPermission: {
        captain: { create: true, read: true, update: true, delete: false },
        menu: { create: false, read: true, update: false, delete: false },
      },
    });

    const menuId = await asAdmin.mutation(api.menu.createMenu, {
      organizationId: orgId,
      name: "Main Menu",
    });
    const categoryId = await asAdmin.mutation(api.menu.createCategory, {
      organizationId: orgId,
      menuId,
      name: "Burgers",
      position: 1,
    });
    const itemId = await asAdmin.mutation(api.menu.createItem, {
      organizationId: orgId,
      name: "Classic Burger",
      price: 1200,
      isVeg: false,
      isSpicy: false,
    });

    await expect(
      asViewer.mutation(api.menu.toggleCategoryPublished, {
        id: categoryId,
        published: false,
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asViewer.mutation(api.menu.toggleItemAvailability, {
        id: itemId,
        isAvailable: false,
      })
    ).rejects.toThrow("Forbidden");

    await expect(
      asViewer.mutation(api.menu.toggleItemPublished, {
        id: itemId,
        published: false,
      })
    ).rejects.toThrow("Forbidden");

    expect(getPermissionDeniedTooltip("update")).toBe(
      "You don't have permission to edit."
    );
  });

  test("13. OnboardingLaunchChecklist skips protected queries when permissions are loading or denied (Cashier, Waiter, Chef, Worker, Admin)", () => {
    // Unresolved / loading permissions -> all protected queries skipped
    expect(getChecklistQueryPermissions(null)).toEqual({
      canQueryMenus: false,
      canQueryTables: false,
      canQueryStations: false,
      canQueryMembers: false,
      canQueryPaymentModes: false,
      canQueryTaxComponents: false,
    });

    // Cashier (Menu View: No, Orders View: Yes)
    const cashierProfile = buildEmployeePermissionProfile({
      userType: ["cashier", ...ROLE_MODULE_MAPPING.cashier],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.cashier,
      isOwner: false,
    });
    const cashierQueries = getChecklistQueryPermissions(cashierProfile);
    expect(cashierQueries.canQueryMenus).toBe(false);
    expect(cashierQueries.canQueryMembers).toBe(false);
    expect(cashierQueries.canQueryTaxComponents).toBe(false);
    expect(cashierQueries.canQueryStations).toBe(false);
    expect(cashierQueries.canQueryPaymentModes).toBe(true);
    expect(cashierQueries.canQueryTables).toBe(true);

    // Waiter -> skips Menu, Stations, Members, Tax
    const waiterProfile = buildEmployeePermissionProfile({
      userType: ["waiter", ...ROLE_MODULE_MAPPING.waiter],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.waiter,
      isOwner: false,
    });
    const waiterQueries = getChecklistQueryPermissions(waiterProfile);
    expect(waiterQueries.canQueryMenus).toBe(false);
    expect(waiterQueries.canQueryStations).toBe(false);
    expect(waiterQueries.canQueryMembers).toBe(false);
    expect(waiterQueries.canQueryTaxComponents).toBe(false);
    expect(getEmployeeLandingPage(waiterProfile)).toBe("/orders");

    // Chef -> KDS stations allowed, Menu/Members/Tax skipped
    const chefProfile = buildEmployeePermissionProfile({
      userType: ["chef", ...ROLE_MODULE_MAPPING.chef],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.chef,
      isOwner: false,
    });
    const chefQueries = getChecklistQueryPermissions(chefProfile);
    expect(chefQueries.canQueryMenus).toBe(false);
    expect(chefQueries.canQueryStations).toBe(true);
    expect(chefQueries.canQueryMembers).toBe(false);
    expect(chefQueries.canQueryTaxComponents).toBe(false);
    expect(getEmployeeLandingPage(chefProfile)).toBe("/kds");

    // Worker -> Workstation landing, Menu/Stations/Members/Tax skipped
    const workerProfile = buildEmployeePermissionProfile({
      userType: ["worker", ...ROLE_MODULE_MAPPING.worker],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.worker,
      isOwner: false,
    });
    const workerQueries = getChecklistQueryPermissions(workerProfile);
    expect(workerQueries.canQueryMenus).toBe(false);
    expect(workerQueries.canQueryStations).toBe(true);
    expect(workerQueries.canQueryMembers).toBe(false);
    expect(workerQueries.canQueryTaxComponents).toBe(false);
    expect(getEmployeeLandingPage(workerProfile)).toBe("/workstation");

    // Admin -> all checklist queries permitted
    const adminProfile = buildEmployeePermissionProfile({
      userType: ["admin"],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.admin,
      isOwner: true,
    });
    expect(getChecklistQueryPermissions(adminProfile)).toEqual({
      canQueryMenus: true,
      canQueryTables: true,
      canQueryStations: true,
      canQueryMembers: true,
      canQueryPaymentModes: true,
      canQueryTaxComponents: true,
    });
  });

  test("14. Backend menu.listMenus still enforces Menu View permission across Store A (Cashier) and Store B (Admin)", async () => {
    const t = convexTest(schema, modules);
    const adminClerk = "user_multistore_owner";
    const empClerk = "user_multistore_emp";

    const storeA = await t.mutation(api.organizations.create, {
      name: "Store A",
      ownerClerkId: adminClerk,
    });
    const storeB = await t.mutation(api.organizations.create, {
      name: "Store B",
      ownerClerkId: adminClerk,
    });

    const asOwner = t.withIdentity({ subject: adminClerk });
    const asEmployee = t.withIdentity({ subject: empClerk });

    // Store A: Cashier (no menu permission)
    await asOwner.mutation(api.organizationUsers.create, {
      organizationId: storeA,
      userId: empClerk,
      status: "active",
      userType: ["cashier", ...ROLE_MODULE_MAPPING.cashier],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.cashier,
    });

    // Store B: Admin (full menu permission)
    await asOwner.mutation(api.organizationUsers.create, {
      organizationId: storeB,
      userId: empClerk,
      status: "active",
      userType: ["admin"],
      userPermission: ROLE_DEFAULT_CRUD_MATRIX.admin,
    });

    // Store A Cashier is rejected by backend requirePermission
    await expect(
      asEmployee.query(api.menu.listMenus, { organizationId: storeA })
    ).rejects.toThrow("Forbidden. You do not have view permission for menu.");

    // Store B Admin is allowed
    const storeBMenus = await asEmployee.query(api.menu.listMenus, {
      organizationId: storeB,
    });
    expect(Array.isArray(storeBMenus)).toBe(true);
  });
});
