import { mutation, query, QueryCtx, MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { resolveAssetOrStorageUrl } from "./assetResolver";
import { requireAnyModulePermission, requirePermission } from "./rbac";
import type { CrudAction } from "../lib/rbac";

async function enforceMenuPermission(
  ctx: QueryCtx | MutationCtx,
  action: CrudAction,
  organizationId?: Id<"organizations">
) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return;
  await requirePermission(ctx, "menu", action, organizationId);
}

async function enforceMenuOrOrdersRead(
  ctx: QueryCtx | MutationCtx,
  organizationId?: Id<"organizations">
) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return;
  await requireAnyModulePermission(
    ctx,
    ["menu", "orders", "cashier", "captain", "waiter"],
    "read",
    organizationId
  );
}

// ==========================================
// MENU MANAGEMENT MUTATIONS & QUERIES
// ==========================================

export const listMenus = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "read", args.organizationId);
    const menus = await ctx.db
      .query("menus")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    return menus.sort((a, b) => a.position - b.position);
  },
});

export const getMenu = query({
  args: { id: v.id("menus") },
  handler: async (ctx, args) => {
    const menu = await ctx.db.get(args.id);
    if (!menu || menu.deletedAt !== undefined) return null;
    await enforceMenuPermission(ctx, "read", menu.organizationId);
    return menu;
  },
});

export const createMenu = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    description: v.optional(v.string()),
    isDefault: v.optional(v.boolean()),
    isActive: v.optional(v.boolean()),
    position: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const existingMenus = await ctx.db
      .query("menus")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const isFirstMenu = existingMenus.length === 0;
    const shouldBeDefault = args.isDefault ?? isFirstMenu;

    if (shouldBeDefault && !isFirstMenu) {
      for (const menu of existingMenus) {
        if (menu.isDefault) {
          await ctx.db.patch(menu._id, { isDefault: false, updatedAt: Date.now() });
        }
      }
    }

    const now = Date.now();
    const position = args.position ?? existingMenus.length;

    return await ctx.db.insert("menus", {
      organizationId: args.organizationId,
      name: args.name,
      description: args.description,
      isDefault: shouldBeDefault,
      isActive: args.isActive ?? true,
      position,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const setDefaultMenu = mutation({
  args: {
    id: v.id("menus"),
  },
  handler: async (ctx, args) => {
    const targetMenu = await ctx.db.get(args.id);
    if (!targetMenu || targetMenu.deletedAt !== undefined) {
      throw new Error("Menu not found");
    }
    await enforceMenuPermission(ctx, "update", targetMenu.organizationId);

    const existingMenus = await ctx.db
      .query("menus")
      .withIndex("by_org", (q) => q.eq("organizationId", targetMenu.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const now = Date.now();
    for (const menu of existingMenus) {
      if (menu._id === args.id) {
        await ctx.db.patch(menu._id, { isDefault: true, isActive: true, updatedAt: now });
      } else if (menu.isDefault) {
        await ctx.db.patch(menu._id, { isDefault: false, updatedAt: now });
      }
    }

    return { success: true };
  },
});

export const updateMenu = mutation({
  args: {
    id: v.id("menus"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
    position: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);
    if (!existing || existing.deletedAt !== undefined) {
      throw new Error("Menu not found");
    }
    await enforceMenuPermission(ctx, "update", existing.organizationId);

    const cleanUpdates: Record<string, any> = { updatedAt: Date.now() };
    if (updates.name !== undefined) cleanUpdates.name = updates.name;
    if (updates.description !== undefined) cleanUpdates.description = updates.description;
    if (updates.isActive !== undefined) cleanUpdates.isActive = updates.isActive;
    if (updates.position !== undefined) cleanUpdates.position = updates.position;

    await ctx.db.patch(id, cleanUpdates);
    return await ctx.db.get(id);
  },
});

export const deleteMenu = mutation({
  args: { id: v.id("menus") },
  handler: async (ctx, args) => {
    const menu = await ctx.db.get(args.id);
    if (!menu) throw new Error("Menu not found");
    await enforceMenuPermission(ctx, "delete", menu.organizationId);

    const now = Date.now();
    await ctx.db.patch(args.id, { deletedAt: now, updatedAt: now });

    // Soft delete all categories under this menu
    const categories = await ctx.db
      .query("categories")
      .withIndex("by_menu", (q) => q.eq("menuId", args.id))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    for (const cat of categories) {
      await ctx.db.patch(cat._id, { deletedAt: now, updatedAt: now });

      const catItems = await ctx.db
        .query("categoryItems")
        .withIndex("by_category", (q) => q.eq("categoryId", cat._id))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      for (const ci of catItems) {
        await ctx.db.patch(ci._id, { deletedAt: now });
      }
    }

    return { success: true };
  },
});

// ==========================================
// CATEGORY, ITEM & ITEM TYPE MUTATIONS
// ==========================================

export const createItemType = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    icon: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    return await ctx.db.insert("itemTypes", {
      organizationId: args.organizationId,
      name: args.name,
      icon: args.icon,
      createdAt: Date.now(),
    });
  },
});

export const listItemTypes = query({
  args: {
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    await enforceMenuOrOrdersRead(ctx, args.organizationId);
    return await ctx.db
      .query("itemTypes")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
  },
});

export const ensureDefaultItemTypes = mutation({
  args: {
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const existing = await ctx.db
      .query("itemTypes")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    if (existing.length === 0) {
      const defaults = [
        { name: "Vegetarian", icon: "🟢" },
        { name: "Non-Veg", icon: "🔴" },
        { name: "Vegan", icon: "🌿" },
        { name: "Jain", icon: "🟡" },
        { name: "Contains Egg", icon: "🥚" },
      ];
      const now = Date.now();
      const created = [];
      for (const d of defaults) {
        const id = await ctx.db.insert("itemTypes", {
          organizationId: args.organizationId,
          name: d.name,
          icon: d.icon,
          createdAt: now,
        });
        created.push({ _id: id, name: d.name, icon: d.icon, organizationId: args.organizationId, createdAt: now });
      }
      return created;
    }
    return existing;
  },
});

export const createCategory = mutation({
  args: {
    organizationId: v.id("organizations"),
    menuId: v.id("menus"),
    name: v.string(),
    position: v.optional(v.number()),
    published: v.optional(v.boolean()),
    name_hi: v.optional(v.string()),
    name_gu: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const now = Date.now();
    return await ctx.db.insert("categories", {
      organizationId: args.organizationId,
      menuId: args.menuId,
      name: args.name,
      position: args.position ?? 0,
      published: args.published ?? true,
      name_hi: args.name_hi,
      name_gu: args.name_gu,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const createItem = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    price: v.number(),
    description: v.optional(v.string()),
    published: v.optional(v.boolean()),
    isAvailable: v.optional(v.boolean()),
    isGst: v.optional(v.boolean()),
    taxGroupId: v.optional(v.id("taxGroups")),
    taxMode: v.optional(v.union(v.literal("inclusive"), v.literal("exclusive"))),
    isVeg: v.optional(v.boolean()),
    isSpicy: v.optional(v.boolean()),
    showItemType: v.optional(v.boolean()),
    showQuantity: v.optional(v.boolean()),
    quantity: v.optional(v.number()),
    quantityUnit: v.optional(v.string()),
    skuNumber: v.optional(v.string()),
    markAsBestseller: v.optional(v.boolean()),
    favouriteItem: v.optional(v.boolean()),
    showCalorie: v.optional(v.boolean()),
    calorie: v.optional(v.string()),
    calorieMetric: v.optional(v.string()),
    daysOfUnavailable: v.optional(v.number()),
    servingSize: v.optional(v.string()),
    serving: v.optional(v.number()),
    caloriesPerServing: v.optional(v.string()),
    protein: v.optional(v.string()),
    carbs: v.optional(v.string()),
    fat: v.optional(v.string()),
    fiber: v.optional(v.string()),
    sugar: v.optional(v.string()),
    sodium: v.optional(v.string()),
    showAllergenContents: v.optional(v.boolean()),
    allergens: v.optional(v.array(v.string())),
    nutrients: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          quantity: v.optional(v.string()),
          dailyValue: v.optional(v.string()),
          children: v.optional(
            v.array(
              v.object({
                id: v.string(),
                name: v.string(),
                quantity: v.optional(v.string()),
                dailyValue: v.optional(v.string()),
              })
            )
          ),
        })
      )
    ),
    itemTypeIds: v.optional(v.array(v.id("itemTypes"))),
    imageStorageId: v.optional(v.id("_storage")),
    imageAssetId: v.optional(v.id("organization_assets")),
    threeDModelStorageId: v.optional(v.id("_storage")),
    threeDModelAssetId: v.optional(v.id("organization_assets")),
    threeDModelIosStorageId: v.optional(v.id("_storage")),
    threeDModelIosAssetId: v.optional(v.id("organization_assets")),
    videoStorageId: v.optional(v.id("_storage")),
    videoAssetId: v.optional(v.id("organization_assets")),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const now = Date.now();
    return await ctx.db.insert("items", {
      organizationId: args.organizationId,
      name: args.name,
      price: args.price,
      description: args.description,
      published: args.published ?? true,
      isAvailable: args.isAvailable ?? true,
      isGst: args.isGst ?? false,
      taxGroupId: args.taxGroupId,
      taxMode: args.taxMode,
      isVeg: args.isVeg ?? true,
      isSpicy: args.isSpicy ?? false,
      showItemType: args.showItemType ?? true,
      showQuantity: args.showQuantity ?? false,
      quantity: args.quantity,
      quantityUnit: args.quantityUnit,
      skuNumber: args.skuNumber,
      markAsBestseller: args.markAsBestseller ?? false,
      favouriteItem: args.favouriteItem ?? false,
      showCalorie: args.showCalorie ?? false,
      calorie: args.calorie,
      calorieMetric: args.calorieMetric ?? "kcal",
      daysOfUnavailable: args.daysOfUnavailable ?? 0,
      servingSize: args.servingSize,
      serving: args.serving,
      caloriesPerServing: args.caloriesPerServing,
      protein: args.protein,
      carbs: args.carbs,
      fat: args.fat,
      fiber: args.fiber,
      sugar: args.sugar,
      sodium: args.sodium,
      showAllergenContents: args.showAllergenContents ?? false,
      allergens: args.allergens,
      nutrients: args.nutrients,
      itemTypeIds: args.itemTypeIds,
      imageStorageId: args.imageStorageId,
      imageAssetId: args.imageAssetId,
      threeDModelStorageId: args.threeDModelStorageId,
      threeDModelAssetId: args.threeDModelAssetId,
      threeDModelIosStorageId: args.threeDModelIosStorageId,
      threeDModelIosAssetId: args.threeDModelIosAssetId,
      videoStorageId: args.videoStorageId,
      videoAssetId: args.videoAssetId,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const addCategoryItem = mutation({
  args: {
    organizationId: v.id("organizations"),
    categoryId: v.id("categories"),
    itemId: v.id("items"),
    position: v.optional(v.number()),
    published: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    return await ctx.db.insert("categoryItems", {
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      itemId: args.itemId,
      position: args.position ?? 0,
      published: args.published ?? true,
      createdAt: Date.now(),
    });
  },
});

export const createCustomization = mutation({
  args: {
    organizationId: v.id("organizations"),
    itemId: v.id("items"),
    name: v.string(),
    customizationType: v.union(v.literal("AddOns"), v.literal("Preparations")),
    required: v.optional(v.boolean()),
    maxSelected: v.optional(v.number()),
    position: v.optional(v.number()),
    published: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    return await ctx.db.insert("customizations", {
      organizationId: args.organizationId,
      itemId: args.itemId,
      name: args.name,
      customizationType: args.customizationType,
      required: args.required ?? false,
      maxSelected: args.maxSelected ?? 0,
      position: args.position ?? 0,
      published: args.published ?? true,
      createdAt: Date.now(),
    });
  },
});

export const createCustomizationItem = mutation({
  args: {
    organizationId: v.id("organizations"),
    customizationId: v.id("customizations"),
    name: v.string(),
    price: v.number(),
    isGst: v.optional(v.boolean()),
    taxGroupId: v.optional(v.id("taxGroups")),
    taxMode: v.optional(v.union(v.literal("inclusive"), v.literal("exclusive"))),
    isVeg: v.optional(v.boolean()),
    dietaryType: v.optional(v.string()),
    showQuantity: v.optional(v.boolean()),
    quantity: v.optional(v.number()),
    quantityUnit: v.optional(v.string()),
    description: v.optional(v.string()),
    showCalorie: v.optional(v.boolean()),
    calorie: v.optional(v.string()),
    calorieMetric: v.optional(v.string()),
    daysOfUnavailable: v.optional(v.number()),
    isAvailable: v.optional(v.boolean()),
    position: v.optional(v.number()),
    itemTypeIds: v.optional(v.array(v.id("itemTypes"))),
    imageStorageId: v.optional(v.id("_storage")),
    imageAssetId: v.optional(v.id("organization_assets")),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    return await ctx.db.insert("customizationItems", {
      organizationId: args.organizationId,
      customizationId: args.customizationId,
      name: args.name,
      price: args.price,
      isGst: args.isGst ?? false,
      taxGroupId: args.taxGroupId,
      taxMode: args.taxMode,
      isVeg: args.isVeg ?? true,
      dietaryType: args.dietaryType,
      showQuantity: args.showQuantity ?? false,
      quantity: args.quantity,
      quantityUnit: args.quantityUnit,
      description: args.description,
      showCalorie: args.showCalorie ?? false,
      calorie: args.calorie,
      calorieMetric: args.calorieMetric ?? "kcal",
      daysOfUnavailable: args.daysOfUnavailable ?? 0,
      isAvailable: args.isAvailable ?? true,
      position: args.position ?? 0,
      itemTypeIds: args.itemTypeIds,
      imageStorageId: args.imageStorageId,
      imageAssetId: args.imageAssetId,
      createdAt: Date.now(),
    });
  },
});

export const listAllCustomizations = query({
  args: {
    organizationId: v.id("organizations"),
    currentItemId: v.optional(v.id("items")),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "read", args.organizationId);
    const customizations = await ctx.db
      .query("customizations")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const results: Array<any> = [];
    for (const cust of customizations) {
      // Exclude customizations already belonging to the current item
      if (args.currentItemId && cust.itemId === args.currentItemId) {
        continue;
      }

      // Check if item exists, is active, and is valid
      const item = await ctx.db.get(cust.itemId);
      if (!item || item.deletedAt !== undefined) continue;

      // Only include customizations from items linked to an active category
      const catItem = await ctx.db
        .query("categoryItems")
        .filter((q) =>
          q.and(
            q.eq(q.field("itemId"), item._id),
            q.eq(q.field("deletedAt"), undefined)
          )
        )
        .first();

      if (!catItem) continue;

      const cat = await ctx.db.get(catItem.categoryId);
      if (!cat || cat.deletedAt !== undefined) continue;

      // Count child choice items
      const choices = await ctx.db
        .query("customizationItems")
        .withIndex("by_customization", (q) => q.eq("customizationId", cust._id))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      results.push({
        _id: cust._id,
        name: cust.name,
        customizationType: cust.customizationType,
        required: cust.required,
        maxSelected: cust.maxSelected,
        published: cust.published,
        itemId: cust.itemId,
        itemName: item.name,
        categoryName: cat.name,
        choiceCount: choices.length,
        choices: choices.map((c) => ({
          _id: c._id,
          name: c.name,
          price: c.price,
        })),
      });
    }

    return results;
  },
});

export const copyCustomizationToItem = mutation({
  args: {
    organizationId: v.id("organizations"),
    targetItemId: v.id("items"),
    customizationIds: v.array(v.id("customizations")),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const currentCusts = await ctx.db
      .query("customizations")
      .filter((q) =>
        q.and(
          q.eq(q.field("itemId"), args.targetItemId),
          q.eq(q.field("deletedAt"), undefined)
        )
      )
      .collect();

    let nextPosition = currentCusts.length;
    const createdCustomizationIds: Array<any> = [];

    for (const sourceCustId of args.customizationIds) {
      const sourceCust = await ctx.db.get(sourceCustId);
      if (!sourceCust || sourceCust.deletedAt !== undefined) continue;

      const newCustId = await ctx.db.insert("customizations", {
        organizationId: args.organizationId,
        itemId: args.targetItemId,
        name: sourceCust.name,
        customizationType: sourceCust.customizationType,
        required: sourceCust.required,
        maxSelected: sourceCust.maxSelected,
        position: nextPosition++,
        published: sourceCust.published ?? true,
        createdAt: Date.now(),
      });

      createdCustomizationIds.push(newCustId);

      // Copy child choice items
      const sourceChoices = await ctx.db
        .query("customizationItems")
        .withIndex("by_customization", (q) => q.eq("customizationId", sourceCustId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      for (const choice of sourceChoices) {
        await ctx.db.insert("customizationItems", {
          organizationId: args.organizationId,
          customizationId: newCustId,
          name: choice.name,
          price: choice.price,
          isGst: choice.isGst ?? false,
          showQuantity: choice.showQuantity ?? false,
          quantity: choice.quantity,
          quantityUnit: choice.quantityUnit,
          description: choice.description,
          showCalorie: choice.showCalorie ?? false,
          calorie: choice.calorie,
          calorieMetric: choice.calorieMetric ?? "kcal",
          daysOfUnavailable: choice.daysOfUnavailable ?? 0,
          isAvailable: choice.isAvailable ?? true,
          position: choice.position ?? 0,
          itemTypeIds: choice.itemTypeIds,
          imageStorageId: choice.imageStorageId,
          createdAt: Date.now(),
        });
      }
    }

    return { success: true, createdCustomizationIds };
  },
});

// ==========================================
// ORGANIZATION MENU EXECUTION QUERY (get_organization_menu)
// ==========================================

export const getOrganizationMenu = query({
  args: {
    organizationId: v.id("organizations"),
    menuId: v.optional(v.id("menus")),
    allMenus: v.optional(v.boolean()),
    search: v.optional(v.string()),
    isVeg: v.optional(v.boolean()),
    isSpicy: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const org = await ctx.db.get(args.organizationId);
    if (!org || org.deletedAt !== undefined) {
      return [];
    }
    // 1. Resolve Target Menu / Menus
    let targetMenuId = args.menuId;
    const menuMap = new Map<string, any>();
    let categories: Array<any> = [];

    if (args.allMenus) {
      const orgMenus = await ctx.db
        .query("menus")
        .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      const activeMenus = orgMenus
        .filter((m) => m.isActive !== false)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

      for (const menu of activeMenus) {
        menuMap.set(menu._id, menu);
        const menuCats = await ctx.db
          .query("categories")
          .withIndex("by_menu", (q) => q.eq("menuId", menu._id))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();
        categories.push(...menuCats);
      }

      // Only fallback to by_org if there are NO menus created in the store at all (legacy flat schema)
      if (categories.length === 0 && orgMenus.length === 0) {
        categories = await ctx.db
          .query("categories")
          .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();
      }
    } else {
      if (!targetMenuId) {
        const defaultMenus = await ctx.db
          .query("menus")
          .withIndex("by_org_default", (q) =>
            q.eq("organizationId", args.organizationId).eq("isDefault", true)
          )
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();

        const activeDefault = defaultMenus.find((m) => m.isActive) || defaultMenus[0];
        if (activeDefault) {
          targetMenuId = activeDefault._id;
          menuMap.set(activeDefault._id, activeDefault);
        } else {
          const orgMenus = await ctx.db
            .query("menus")
            .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
            .filter((q) => q.eq(q.field("deletedAt"), undefined))
            .collect();
          const firstActive = orgMenus.find((m) => m.isActive) || orgMenus[0];
          if (firstActive) {
            targetMenuId = firstActive._id;
            menuMap.set(firstActive._id, firstActive);
          }
        }
      } else {
        const m = await ctx.db.get(targetMenuId);
        if (m) menuMap.set(m._id, m);
      }

      // 2. Query Categories for the resolved menu or organization
      if (targetMenuId) {
        categories = await ctx.db
          .query("categories")
          .withIndex("by_menu", (q) => q.eq("menuId", targetMenuId!))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();
      } else {
        // Only query by_org if no menu exists in the system at all
        categories = await ctx.db
          .query("categories")
          .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();
      }
    }

    const activeCategories = categories
      .filter((c) => c.published !== false)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    const isPureVegOrg = org.isVeg === true;

    const resultMenu: Array<any> = [];
    const searchQuery = args.search?.trim().toLowerCase();

    for (const category of activeCategories) {
      // 3. Query Category Items
      const catItems = await ctx.db
        .query("categoryItems")
        .withIndex("by_category", (q) => q.eq("categoryId", category._id))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      const activeCatItems = catItems
        .filter((ci) => ci.published)
        .sort((a, b) => a.position - b.position);

      const serializedItems: Array<any> = [];

      for (const ci of activeCatItems) {
        const item = await ctx.db.get(ci.itemId);
        if (!item || item.deletedAt !== undefined || item.published === false || item.isAvailable === false) continue;

        // Pure Vegetarian Restaurant filter (conservative: only strictly true is allowed)
        if (isPureVegOrg && item.isVeg !== true) continue;

        // Apply attribute filters
        if (args.isVeg !== undefined && item.isVeg !== args.isVeg) continue;
        if (args.isSpicy !== undefined && item.isSpicy !== args.isSpicy) continue;

        // Apply search query filter
        if (searchQuery) {
          const matchName = item.name.toLowerCase().includes(searchQuery);
          const matchDesc = item.description?.toLowerCase().includes(searchQuery) ?? false;
          if (!matchName && !matchDesc) continue;
        }

        // Resolve Image & Media Storage URLs (R2 First, Convex Storage Fallback)
        const imageUrl = await resolveAssetOrStorageUrl(ctx, {
          assetId: item.imageAssetId,
          storageId: item.imageStorageId,
          organizationId: args.organizationId,
        });
        const threeDModelUrl = await resolveAssetOrStorageUrl(ctx, {
          assetId: item.threeDModelAssetId,
          storageId: item.threeDModelStorageId,
          organizationId: args.organizationId,
        });
        const threeDModelIosUrl = await resolveAssetOrStorageUrl(ctx, {
          assetId: item.threeDModelIosAssetId,
          storageId: item.threeDModelIosStorageId,
          organizationId: args.organizationId,
        });
        const videoUrl = await resolveAssetOrStorageUrl(ctx, {
          assetId: item.videoAssetId,
          storageId: item.videoStorageId,
          organizationId: args.organizationId,
        });

        // Resolve Item Types (Veg, Non-Veg, Jain, Vegan, etc.)
        const resolvedItemTypes: Array<any> = [];
        if (item.itemTypeIds) {
          for (const typeId of item.itemTypeIds) {
            const itemTypeObj = await ctx.db.get(typeId);
            if (itemTypeObj && itemTypeObj.deletedAt === undefined) {
              resolvedItemTypes.push({
                id: itemTypeObj._id,
                name: itemTypeObj.name,
                icon: itemTypeObj.icon,
              });
            }
          }
        }

        // Fetch Customizations for Item
        const itemCustomizations = await ctx.db
          .query("customizations")
          .withIndex("by_item", (q) => q.eq("itemId", item._id))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();

        const activeCustomizations = itemCustomizations
          .filter((cust) => cust.published !== false)
          .sort((a, b) => a.position - b.position);

        const serializedCustomizations: Array<any> = [];

        // Fetch Chef Prep Preferences for Item
        const prepJunctions = await ctx.db
          .query("itemChefPrepPreferences")
          .withIndex("by_item", (q) => q.eq("itemId", item._id))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();

        const serializedChefPrepPreferences: Array<any> = [];
        for (const pj of prepJunctions) {
          const pref = await ctx.db.get(pj.preferenceId);
          if (pref && pref.deletedAt === undefined) {
            serializedChefPrepPreferences.push({
              id: pref._id,
              _id: pref._id,
              name: pref.name,
            });
          }
        }
        serializedChefPrepPreferences.sort((a, b) => a.name.localeCompare(b.name));

        for (const cust of activeCustomizations) {
          const custItems = await ctx.db
            .query("customizationItems")
            .withIndex("by_customization", (q) => q.eq("customizationId", cust._id))
            .filter((q) => q.eq(q.field("deletedAt"), undefined))
            .collect();

          const activeCustItems = custItems.filter((ci) => ci.isAvailable !== false);
          const sortedCustItems = activeCustItems.sort((a, b) => a.position - b.position);

          const serializedCustItems: Array<any> = [];
          for (const ciOpt of sortedCustItems) {
            const custOptImgUrl = await resolveAssetOrStorageUrl(ctx, {
              assetId: ciOpt.imageAssetId,
              storageId: ciOpt.imageStorageId,
              organizationId: args.organizationId,
            });

            const custItemTypes: Array<any> = [];
            if (ciOpt.itemTypeIds) {
              for (const typeId of ciOpt.itemTypeIds) {
                const itemTypeObj = await ctx.db.get(typeId);
                if (itemTypeObj && itemTypeObj.deletedAt === undefined) {
                  custItemTypes.push({
                    id: itemTypeObj._id,
                    name: itemTypeObj.name,
                    icon: itemTypeObj.icon,
                  });
                }
              }
            }

            // Resolve Tax Calculation for Customization Item if isGst is true
            let custTaxInfo: any = {
              is_gst: ciOpt.isGst ?? false,
              tax_mode: ciOpt.taxMode || "inclusive",
              total_tax_rate: 0,
              tax_amount: "0.00",
              base_price: (ciOpt.price / 100).toFixed(2),
              final_price: (ciOpt.price / 100).toFixed(2),
              components: [],
            };

            if (ciOpt.isGst) {
              let taxGroup = null;
              if (ciOpt.taxGroupId) {
                taxGroup = await ctx.db.get(ciOpt.taxGroupId);
              }
              if (!taxGroup) {
                const defaultTaxGroups = await ctx.db
                  .query("taxGroups")
                  .withIndex("by_org_default", (q) =>
                    q.eq("organizationId", args.organizationId).eq("isDefault", true)
                  )
                  .collect();
                if (defaultTaxGroups.length > 0) {
                  taxGroup = defaultTaxGroups[0];
                }
              }

              if (taxGroup) {
                const resolvedMode = ciOpt.taxMode || taxGroup.taxMode || "inclusive";
                let totalRate = 0;
                const components: Array<any> = [];

                for (const compId of taxGroup.componentIds) {
                  const comp = await ctx.db.get(compId);
                  if (comp) {
                    components.push(comp);
                    totalRate += comp.rate;
                  }
                }

                const rawPrice = ciOpt.price / 100.0;
                let basePrice = rawPrice;
                let taxAmount = 0;
                let finalPrice = rawPrice;

                if (resolvedMode === "inclusive") {
                  taxAmount = rawPrice * (totalRate / (100 + totalRate));
                  basePrice = rawPrice - taxAmount;
                  finalPrice = rawPrice;
                } else {
                  taxAmount = rawPrice * (totalRate / 100.0);
                  basePrice = rawPrice;
                  finalPrice = rawPrice + taxAmount;
                }

                const compBreakdown = components.map((c) => {
                  const compTaxVal = totalRate > 0 ? taxAmount * (c.rate / totalRate) : 0;
                  return {
                    name: c.name,
                    code: c.code ?? c.name,
                    rate: c.rate,
                    tax_amount: compTaxVal.toFixed(2),
                  };
                });

                custTaxInfo = {
                  is_gst: true,
                  tax_mode: resolvedMode,
                  tax_group_name: taxGroup.name,
                  total_tax_rate: totalRate,
                  tax_amount: taxAmount.toFixed(2),
                  base_price: basePrice.toFixed(2),
                  final_price: finalPrice.toFixed(2),
                  components: compBreakdown,
                };
              }
            }

            serializedCustItems.push({
              id: ciOpt._id,
              name: ciOpt.name,
              price: ciOpt.price,
              display_price: (ciOpt.price / 100).toFixed(2),
              is_gst: ciOpt.isGst ?? false,
              isGst: ciOpt.isGst ?? false,
              is_veg: ciOpt.isVeg,
              dietary_type: ciOpt.dietaryType,
              tax_group_id: ciOpt.taxGroupId,
              taxGroupId: ciOpt.taxGroupId,
              tax_mode: ciOpt.taxMode || custTaxInfo.tax_mode,
              taxMode: ciOpt.taxMode || custTaxInfo.tax_mode,
              tax_info: custTaxInfo,
              show_quantity: ciOpt.showQuantity ?? false,
              quantity: ciOpt.quantity,
              quantity_unit: ciOpt.quantityUnit,
              description: ciOpt.description,
              show_calorie: ciOpt.showCalorie ?? false,
              calorie: ciOpt.calorie,
              calorie_metric: ciOpt.calorieMetric ?? "kcal",
              days_of_unavailable: ciOpt.daysOfUnavailable ?? 0,
              is_available: ciOpt.isAvailable,
              position: ciOpt.position,
              customization_item_image_url: custOptImgUrl ? { original: custOptImgUrl } : {},
              items_item_types: custItemTypes,
            });
          }

          serializedCustomizations.push({
            id: cust._id,
            name: cust.name,
            customization_type: cust.customizationType === "AddOns" ? "Add-Ons" : "Preparations",
            required: cust.required,
            max_selected: cust.maxSelected,
            position: cust.position,
            published: cust.published,
            customization_items: serializedCustItems,
          });
        }

        // Resolve Tax Calculation if is_gst is true
        let taxInfo: any = {
          is_gst: item.isGst,
          tax_mode: item.taxMode || "inclusive",
          total_tax_rate: 0,
          tax_amount: "0.00",
          base_price: (item.price / 100).toFixed(2),
          final_price: (item.price / 100).toFixed(2),
          components: [],
        };

        if (item.isGst) {
          let taxGroup = null;
          if (item.taxGroupId) {
            taxGroup = await ctx.db.get(item.taxGroupId);
          }
          if (!taxGroup) {
            const defaultTaxGroups = await ctx.db
              .query("taxGroups")
              .withIndex("by_org_default", (q) =>
                q.eq("organizationId", args.organizationId).eq("isDefault", true)
              )
              .collect();
            if (defaultTaxGroups.length > 0) {
              taxGroup = defaultTaxGroups[0];
            }
          }

          if (taxGroup) {
            const resolvedMode = item.taxMode || taxGroup.taxMode || "inclusive";
            let totalRate = 0;
            const components: Array<any> = [];

            for (const compId of taxGroup.componentIds) {
              const comp = await ctx.db.get(compId);
              if (comp) {
                components.push(comp);
                totalRate += comp.rate;
              }
            }

            const rawPrice = item.price / 100.0;
            let basePrice = rawPrice;
            let taxAmount = 0;
            let finalPrice = rawPrice;

            if (resolvedMode === "inclusive") {
              taxAmount = rawPrice * (totalRate / (100 + totalRate));
              basePrice = rawPrice - taxAmount;
              finalPrice = rawPrice;
            } else {
              taxAmount = rawPrice * (totalRate / 100.0);
              basePrice = rawPrice;
              finalPrice = rawPrice + taxAmount;
            }

            const compBreakdown = components.map((c) => {
              const compTaxVal = totalRate > 0 ? taxAmount * (c.rate / totalRate) : 0;
              return {
                name: c.name,
                code: c.code ?? c.name,
                rate: c.rate,
                tax_amount: compTaxVal.toFixed(2),
              };
            });

            taxInfo = {
              is_gst: true,
              tax_mode: resolvedMode,
              tax_group_name: taxGroup.name,
              total_tax_rate: totalRate,
              tax_amount: taxAmount.toFixed(2),
              base_price: basePrice.toFixed(2),
              final_price: finalPrice.toFixed(2),
              components: compBreakdown,
            };
          }
        }

        // Format complete item output matching defx-pos v1 OrganizationMenuSerializer
        serializedItems.push({
          category_item_id: ci._id,
          item: {
            id: item._id,
            _id: item._id,
            name: item.name,
            price: item.price,
            display_price: (item.price / 100).toFixed(2),
            description: item.description,
            published: item.published,
            is_available: item.isAvailable,
            is_gst: item.isGst,
            is_veg: item.isVeg,
            is_spicy: item.isSpicy,
            taxGroupId: item.taxGroupId,
            tax_group_id: item.taxGroupId,
            taxMode: item.taxMode || taxInfo.tax_mode,
            tax_mode: item.taxMode || taxInfo.tax_mode,
            show_item_type: item.showItemType,
            show_quantity: item.showQuantity,
            quantity: item.quantity,
            quantity_unit: item.quantityUnit,
            sku_number: item.skuNumber,
            mark_as_bestseller: item.markAsBestseller,
            favourite_item: item.favouriteItem ?? false,
            show_calorie: item.showCalorie,
            calorie: item.calorie,
            calorie_metric: item.calorieMetric ?? "kcal",
            days_of_unavailable: item.daysOfUnavailable ?? 0,
            serving_size: item.servingSize,
            serving: item.serving,
            calories_per_serving: item.caloriesPerServing,
            items_item_types: resolvedItemTypes,
            tax_info: taxInfo,
            chefPrepPreferences: serializedChefPrepPreferences,
            chef_prep_preferences: serializedChefPrepPreferences,
          },
          chefPrepPreferences: serializedChefPrepPreferences,
          chef_prep_preferences: serializedChefPrepPreferences,
          customizations: serializedCustomizations,
          item_image_url: imageUrl,
          item_3d_image_url: threeDModelUrl,
          item_3d_image_for_ios_url: threeDModelIosUrl,
          item_video_url: videoUrl,
        });
      }

      const catMenu = category.menuId ? menuMap.get(category.menuId) : null;
      if (serializedItems.length > 0 || !searchQuery) {
        resultMenu.push({
          category: {
            id: category._id,
            _id: category._id,
            menuId: category.menuId,
            menu_id: category.menuId,
            menuName: catMenu?.name,
            menu_name: catMenu?.name,
            name: category.name,
            name_hi: category.name_hi,
            name_gu: category.name_gu,
            position: category.position,
            published: category.published,
            items: serializedItems,
          },
        });
      }
    }

    // Fallback: If no category-linked items were found AND no menus exist in the store, query all items for the organization directly (legacy flat schema)
    if (resultMenu.length === 0 && !targetMenuId && !args.allMenus) {
      const existingOrgMenus = await ctx.db
        .query("menus")
        .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      if (existingOrgMenus.length === 0) {
        const allOrgItems = await ctx.db
          .query("items")
          .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();

      const directSerializedItems: Array<any> = [];

      for (const item of allOrgItems) {
        if (item.published === false || item.isAvailable === false) continue;
        if (args.isVeg !== undefined && item.isVeg !== args.isVeg) continue;
        if (args.isSpicy !== undefined && item.isSpicy !== args.isSpicy) continue;
        if (searchQuery) {
          const matchName = item.name.toLowerCase().includes(searchQuery);
          const matchDesc = item.description?.toLowerCase().includes(searchQuery) ?? false;
          if (!matchName && !matchDesc) continue;
        }

        const imageUrl = await resolveAssetOrStorageUrl(ctx, {
          assetId: item.imageAssetId,
          storageId: item.imageStorageId,
          organizationId: args.organizationId,
        });

        directSerializedItems.push({
          category_item_id: item._id,
          item: {
            id: item._id,
            name: item.name,
            price: item.price,
            display_price: (item.price / 100).toFixed(2),
            description: item.description,
            published: item.published ?? true,
            is_available: item.isAvailable ?? true,
            is_gst: item.isGst ?? false,
            is_veg: item.isVeg ?? true,
            is_spicy: item.isSpicy ?? false,
            show_quantity: item.showQuantity ?? false,
            quantity: item.quantity,
            quantity_unit: item.quantityUnit,
            sku_number: item.skuNumber,
            mark_as_bestseller: item.markAsBestseller ?? false,
            favourite_item: item.favouriteItem ?? false,
            items_item_types: [],
            tax_info: {
              is_gst: item.isGst ?? false,
              tax_mode: "exclusive",
              total_tax_rate: 0,
              tax_amount: "0.00",
              base_price: (item.price / 100).toFixed(2),
              final_price: (item.price / 100).toFixed(2),
              components: [],
            },
          },
          customizations: [],
          item_image_url: imageUrl,
        });
      }

      if (directSerializedItems.length > 0) {
        resultMenu.push({
          category: {
            id: "all-items",
            name: "All Items",
            position: 0,
            published: true,
            items: directSerializedItems,
          },
        });
      }
      }
    }

    return resultMenu;
  },
});

// ==========================================
// CATEGORY & ITEM MANAGEMENT HANDLERS
// ==========================================

export const listCategories = query({
  args: { menuId: v.id("menus") },
  handler: async (ctx, args) => {
    const menu = await ctx.db.get(args.menuId);
    if (menu) {
      await enforceMenuOrOrdersRead(ctx, menu.organizationId);
    }
    const categories = await ctx.db
      .query("categories")
      .withIndex("by_menu", (q) => q.eq("menuId", args.menuId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    return categories.sort((a, b) => a.position - b.position);
  },
});

export const reorderCategories = mutation({
  args: {
    categoryIds: v.array(v.id("categories")),
  },
  handler: async (ctx, args) => {
    if (args.categoryIds.length > 0) {
      const firstCat = await ctx.db.get(args.categoryIds[0]);
      if (firstCat) await enforceMenuPermission(ctx, "update", firstCat.organizationId);
    }
    for (let i = 0; i < args.categoryIds.length; i++) {
      await ctx.db.patch(args.categoryIds[i], {
        position: i,
        updatedAt: Date.now(),
      });
    }
    return { success: true };
  },
});

export const reorderCategoryItems = mutation({
  args: {
    categoryItemIds: v.array(v.id("categoryItems")),
  },
  handler: async (ctx, args) => {
    if (args.categoryItemIds.length > 0) {
      const firstCi = await ctx.db.get(args.categoryItemIds[0]);
      if (firstCi) await enforceMenuPermission(ctx, "update", firstCi.organizationId);
    }
    for (let i = 0; i < args.categoryItemIds.length; i++) {
      await ctx.db.patch(args.categoryItemIds[i], {
        position: i,
      });
    }
    return { success: true };
  },
});

export const updateCategory = mutation({
  args: {
    id: v.id("categories"),
    name: v.optional(v.string()),
    position: v.optional(v.number()),
    published: v.optional(v.boolean()),
    name_hi: v.optional(v.string()),
    name_gu: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const cat = await ctx.db.get(id);
    if (!cat || cat.deletedAt !== undefined) throw new Error("Category not found");
    await enforceMenuPermission(ctx, "update", cat.organizationId);

    await ctx.db.patch(id, {
      ...updates,
      updatedAt: Date.now(),
    });
    return await ctx.db.get(id);
  },
});

export const toggleCategoryPublished = mutation({
  args: {
    id: v.id("categories"),
    published: v.boolean(),
  },
  handler: async (ctx, args) => {
    const cat = await ctx.db.get(args.id);
    if (!cat || cat.deletedAt !== undefined) throw new Error("Category not found");
    await enforceMenuPermission(ctx, "update", cat.organizationId);

    await ctx.db.patch(args.id, {
      published: args.published,
      updatedAt: Date.now(),
    });
    return { success: true, published: args.published };
  },
});

export const deleteCategory = mutation({
  args: { id: v.id("categories") },
  handler: async (ctx, args) => {
    const cat = await ctx.db.get(args.id);
    if (!cat) throw new Error("Category not found");
    await enforceMenuPermission(ctx, "delete", cat.organizationId);

    const now = Date.now();
    await ctx.db.patch(args.id, { deletedAt: now, updatedAt: now });

    // Soft delete all categoryItems under this category
    const catItems = await ctx.db
      .query("categoryItems")
      .withIndex("by_category", (q) => q.eq("categoryId", args.id))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    for (const ci of catItems) {
      await ctx.db.patch(ci._id, { deletedAt: now });
    }

    return { success: true };
  },
});

export const listCategoryItems = query({
  args: { categoryId: v.id("categories") },
  handler: async (ctx, args) => {
    const cat = await ctx.db.get(args.categoryId);
    if (cat) {
      await enforceMenuOrOrdersRead(ctx, cat.organizationId);
    }
    const catItems = await ctx.db
      .query("categoryItems")
      .withIndex("by_category", (q) => q.eq("categoryId", args.categoryId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const sortedCatItems = catItems.sort((a, b) => a.position - b.position);
    const results: Array<any> = [];

    for (const ci of sortedCatItems) {
      const item = await ctx.db.get(ci.itemId);
      if (!item || item.deletedAt !== undefined) continue;

      const [
        imageUrl,
        threeDModelUrl,
        threeDModelIosUrl,
        videoUrl,
        threeDAsset,
        threeDIosAsset,
        videoAsset,
      ] = await Promise.all([
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.imageAssetId,
          storageId: item.imageStorageId,
          organizationId: item.organizationId,
        }),
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.threeDModelAssetId,
          storageId: item.threeDModelStorageId,
          organizationId: item.organizationId,
        }),
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.threeDModelIosAssetId,
          storageId: item.threeDModelIosStorageId,
          organizationId: item.organizationId,
        }),
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.videoAssetId,
          storageId: item.videoStorageId,
          organizationId: item.organizationId,
        }),
        item.threeDModelAssetId ? ctx.db.get(item.threeDModelAssetId) : null,
        item.threeDModelIosAssetId ? ctx.db.get(item.threeDModelIosAssetId) : null,
        item.videoAssetId ? ctx.db.get(item.videoAssetId) : null,
      ]);

      results.push({
        categoryItemId: ci._id,
        position: ci.position,
        published: ci.published,
        item: {
          ...item,
          displayPrice: (item.price / 100).toFixed(2),
          imageUrl,
          threeDModelUrl,
          threeDModelFileName: (threeDAsset as any)?.fileName || undefined,
          threeDModelIosUrl,
          threeDModelIosFileName: (threeDIosAsset as any)?.fileName || undefined,
          videoUrl,
          videoFileName: (videoAsset as any)?.fileName || undefined,
        },
      });
    }

    return results;
  },
});

export const listAllItems = query({
  args: {
    organizationId: v.id("organizations"),
    categoryId: v.optional(v.id("categories")),
  },
  handler: async (ctx, args) => {
    await enforceMenuOrOrdersRead(ctx, args.organizationId);
    let excludedItemIds = new Set<string>();
    if (args.categoryId) {
      const catItems = await ctx.db
        .query("categoryItems")
        .withIndex("by_category", (q) => q.eq("categoryId", args.categoryId!))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();
      for (const ci of catItems) {
        excludedItemIds.add(ci.itemId);
      }
    }

    const items = await ctx.db
      .query("items")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const results: Array<any> = [];
    for (const item of items) {
      if (excludedItemIds.has(item._id)) continue;

      const catItem = await ctx.db
        .query("categoryItems")
        .filter((q) =>
          q.and(
            q.eq(q.field("itemId"), item._id),
            q.eq(q.field("deletedAt"), undefined)
          )
        )
        .first();

      // Only include items currently linked to a valid active category (skip unlinked/deleted items)
      if (!catItem) continue;

      const cat = await ctx.db.get(catItem.categoryId);
      if (!cat || cat.deletedAt !== undefined) continue;
      const categoryName = cat.name;

      const [
        imageUrl,
        threeDModelUrl,
        threeDModelIosUrl,
        videoUrl,
        threeDAsset,
        threeDIosAsset,
        videoAsset,
      ] = await Promise.all([
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.imageAssetId,
          storageId: item.imageStorageId,
          organizationId: args.organizationId,
        }),
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.threeDModelAssetId,
          storageId: item.threeDModelStorageId,
          organizationId: args.organizationId,
        }),
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.threeDModelIosAssetId,
          storageId: item.threeDModelIosStorageId,
          organizationId: args.organizationId,
        }),
        resolveAssetOrStorageUrl(ctx, {
          assetId: item.videoAssetId,
          storageId: item.videoStorageId,
          organizationId: args.organizationId,
        }),
        item.threeDModelAssetId ? ctx.db.get(item.threeDModelAssetId) : null,
        item.threeDModelIosAssetId ? ctx.db.get(item.threeDModelIosAssetId) : null,
        item.videoAssetId ? ctx.db.get(item.videoAssetId) : null,
      ]);

      results.push({
        ...item,
        displayPrice: (item.price / 100).toFixed(2),
        imageUrl,
        threeDModelUrl,
        threeDModelFileName: (threeDAsset as any)?.fileName || undefined,
        threeDModelIosUrl,
        threeDModelIosFileName: (threeDIosAsset as any)?.fileName || undefined,
        videoUrl,
        videoFileName: (videoAsset as any)?.fileName || undefined,
        categoryName,
      });
    }

    return results;
  },
});

export const addExistingItemToCategory = mutation({
  args: {
    organizationId: v.id("organizations"),
    categoryId: v.id("categories"),
    itemId: v.id("items"),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const existing = await ctx.db
      .query("categoryItems")
      .withIndex("by_category", (q) => q.eq("categoryId", args.categoryId))
      .filter((q) => q.eq(q.field("itemId"), args.itemId))
      .first();

    if (existing) {
      if (existing.deletedAt !== undefined) {
        await ctx.db.patch(existing._id, { deletedAt: undefined, published: true });
      }
      return { success: true, categoryItemId: existing._id };
    }

    const currentItems = await ctx.db
      .query("categoryItems")
      .withIndex("by_category", (q) => q.eq("categoryId", args.categoryId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const categoryItemId = await ctx.db.insert("categoryItems", {
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      itemId: args.itemId,
      position: currentItems.length,
      published: true,
      createdAt: Date.now(),
    });

    return { success: true, categoryItemId };
  },
});

export const toggleItemAvailability = mutation({
  args: {
    id: v.id("items"),
    isAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.deletedAt !== undefined) throw new Error("Item not found");
    await enforceMenuPermission(ctx, "update", item.organizationId);

    await ctx.db.patch(args.id, {
      isAvailable: args.isAvailable,
      daysOfUnavailable: args.isAvailable ? 0 : item.daysOfUnavailable,
      updatedAt: Date.now(),
    });
    return { success: true, isAvailable: args.isAvailable };
  },
});

export const toggleItemPublished = mutation({
  args: {
    id: v.id("items"),
    published: v.boolean(),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.deletedAt !== undefined) throw new Error("Item not found");
    await enforceMenuPermission(ctx, "update", item.organizationId);

    await ctx.db.patch(args.id, {
      published: args.published,
      updatedAt: Date.now(),
    });
    return { success: true, published: args.published };
  },
});

export const setItemUnavailability = mutation({
  args: {
    id: v.id("items"),
    isAvailable: v.boolean(),
    daysOfUnavailable: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.deletedAt !== undefined) throw new Error("Item not found");
    await enforceMenuPermission(ctx, "update", item.organizationId);

    await ctx.db.patch(args.id, {
      isAvailable: args.isAvailable,
      daysOfUnavailable: args.isAvailable ? 0 : (args.daysOfUnavailable ?? 1),
      updatedAt: Date.now(),
    });
    return { success: true, isAvailable: args.isAvailable, daysOfUnavailable: args.daysOfUnavailable ?? 0 };
  },
});

export const updateItem = mutation({
  args: {
    id: v.id("items"),
    name: v.optional(v.string()),
    price: v.optional(v.number()),
    description: v.optional(v.union(v.string(), v.null())),
    published: v.optional(v.boolean()),
    isAvailable: v.optional(v.boolean()),
    isGst: v.optional(v.boolean()),
    taxGroupId: v.optional(v.union(v.id("taxGroups"), v.null())),
    taxMode: v.optional(v.union(v.literal("inclusive"), v.literal("exclusive"))),
    isVeg: v.optional(v.boolean()),
    isSpicy: v.optional(v.boolean()),
    showItemType: v.optional(v.boolean()),
    showQuantity: v.optional(v.boolean()),
    quantity: v.optional(v.union(v.number(), v.null())),
    quantityUnit: v.optional(v.union(v.string(), v.null())),
    skuNumber: v.optional(v.union(v.string(), v.null())),
    markAsBestseller: v.optional(v.boolean()),
    servingSize: v.optional(v.union(v.string(), v.null())),
    serving: v.optional(v.union(v.number(), v.null())),
    caloriesPerServing: v.optional(v.union(v.string(), v.null())),
    calorie: v.optional(v.union(v.string(), v.null())),
    protein: v.optional(v.union(v.string(), v.null())),
    carbs: v.optional(v.union(v.string(), v.null())),
    fat: v.optional(v.union(v.string(), v.null())),
    fiber: v.optional(v.union(v.string(), v.null())),
    sugar: v.optional(v.union(v.string(), v.null())),
    sodium: v.optional(v.union(v.string(), v.null())),
    showAllergenContents: v.optional(v.boolean()),
    allergens: v.optional(v.array(v.string())),
    nutrients: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          quantity: v.optional(v.string()),
          dailyValue: v.optional(v.string()),
          children: v.optional(
            v.array(
              v.object({
                id: v.string(),
                name: v.string(),
                quantity: v.optional(v.string()),
                dailyValue: v.optional(v.string()),
              })
            )
          ),
        })
      )
    ),
    itemTypeIds: v.optional(v.array(v.id("itemTypes"))),
    imageStorageId: v.optional(v.union(v.id("_storage"), v.null())),
    imageAssetId: v.optional(v.union(v.id("organization_assets"), v.null())),
    threeDModelStorageId: v.optional(v.union(v.id("_storage"), v.null())),
    threeDModelAssetId: v.optional(v.union(v.id("organization_assets"), v.null())),
    threeDModelIosStorageId: v.optional(v.union(v.id("_storage"), v.null())),
    threeDModelIosAssetId: v.optional(v.union(v.id("organization_assets"), v.null())),
    videoStorageId: v.optional(v.union(v.id("_storage"), v.null())),
    videoAssetId: v.optional(v.union(v.id("organization_assets"), v.null())),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const item = await ctx.db.get(id);
    if (!item || item.deletedAt !== undefined) throw new Error("Item not found");
    await enforceMenuPermission(ctx, "update", item.organizationId);

    const patch: any = {
      updatedAt: Date.now(),
    };

    for (const [key, val] of Object.entries(updates)) {
      if (val === null) {
        patch[key] = undefined;
      } else if (val !== undefined) {
        patch[key] = val;
      }
    }

    // Explicitly unset storage references when asset IDs are cleared
    if (args.imageAssetId === null) {
      patch.imageAssetId = undefined;
      patch.imageStorageId = undefined;
    }
    if (args.threeDModelAssetId === null) {
      patch.threeDModelAssetId = undefined;
      patch.threeDModelStorageId = undefined;
    }
    if (args.threeDModelIosAssetId === null) {
      patch.threeDModelIosAssetId = undefined;
      patch.threeDModelIosStorageId = undefined;
    }
    if (args.videoAssetId === null) {
      patch.videoAssetId = undefined;
      patch.videoStorageId = undefined;
    }

    await ctx.db.patch(id, patch);
    return await ctx.db.get(id);
  },
});

export const deleteItem = mutation({
  args: {
    id: v.id("items"),
    categoryId: v.optional(v.id("categories")),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item) return { success: true };
    await enforceMenuPermission(ctx, "delete", item.organizationId);

    const now = Date.now();

    if (args.categoryId) {
      const catItems = await ctx.db
        .query("categoryItems")
        .withIndex("by_category", (q) => q.eq("categoryId", args.categoryId!))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      for (const ci of catItems) {
        if (ci.itemId === args.id) {
          await ctx.db.patch(ci._id, { deletedAt: now });
        }
      }

      // Check if item is still linked to any other active category
      const remainingCatItem = await ctx.db
        .query("categoryItems")
        .filter((q) =>
          q.and(
            q.eq(q.field("itemId"), args.id),
            q.eq(q.field("deletedAt"), undefined)
          )
        )
        .first();

      // If no other category links this item, soft-delete the item and its customizations
      if (!remainingCatItem) {
        const customizations = await ctx.db
          .query("customizations")
          .filter((q) =>
            q.and(
              q.eq(q.field("itemId"), args.id),
              q.eq(q.field("deletedAt"), undefined)
            )
          )
          .collect();
        for (const cust of customizations) {
          const custItems = await ctx.db
            .query("customizationItems")
            .filter((q) =>
              q.and(
                q.eq(q.field("customizationId"), cust._id),
                q.eq(q.field("deletedAt"), undefined)
              )
            )
            .collect();
          for (const ci of custItems) {
            await ctx.db.patch(ci._id, { deletedAt: now });
          }
          await ctx.db.patch(cust._id, { deletedAt: now });
        }
        // Clean up Chef Prep Preference junctions
        const prepJunctions = await ctx.db
          .query("itemChefPrepPreferences")
          .withIndex("by_item", (q) => q.eq("itemId", args.id))
          .filter((q) => q.eq(q.field("deletedAt"), undefined))
          .collect();
        for (const pj of prepJunctions) {
          await ctx.db.patch(pj._id, { deletedAt: now });
        }
        await ctx.db.patch(args.id, { deletedAt: now, updatedAt: now });
      }
    } else {
      // Remove all category associations
      const allCatItems = await ctx.db
        .query("categoryItems")
        .filter((q) =>
          q.and(
            q.eq(q.field("itemId"), args.id),
            q.eq(q.field("deletedAt"), undefined)
          )
        )
        .collect();
      for (const ci of allCatItems) {
        await ctx.db.patch(ci._id, { deletedAt: now });
      }
      const customizations = await ctx.db
        .query("customizations")
        .filter((q) =>
          q.and(
            q.eq(q.field("itemId"), args.id),
            q.eq(q.field("deletedAt"), undefined)
          )
        )
        .collect();
      for (const cust of customizations) {
        const custItems = await ctx.db
          .query("customizationItems")
          .filter((q) =>
            q.and(
              q.eq(q.field("customizationId"), cust._id),
              q.eq(q.field("deletedAt"), undefined)
            )
          )
          .collect();
        for (const ci of custItems) {
          await ctx.db.patch(ci._id, { deletedAt: now });
        }
        await ctx.db.patch(cust._id, { deletedAt: now });
      }
      // Clean up Chef Prep Preference junctions
      const prepJunctions = await ctx.db
        .query("itemChefPrepPreferences")
        .withIndex("by_item", (q) => q.eq("itemId", args.id))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();
      for (const pj of prepJunctions) {
        await ctx.db.patch(pj._id, { deletedAt: now });
      }
      await ctx.db.patch(args.id, { deletedAt: now, updatedAt: now });
    }

    return { success: true };
  },
});

export const seedSampleMenu = mutation({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    const existingMenus = await ctx.db
      .query("menus")
      .withIndex("by_org", (q) => q.eq("organizationId", args.organizationId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    if (existingMenus.length > 0) {
      return existingMenus[0]._id;
    }

    const now = Date.now();
    const menuId = await ctx.db.insert("menus", {
      organizationId: args.organizationId,
      name: "Main Menu",
      description: "Default restaurant dining & bar menu",
      isDefault: true,
      isActive: true,
      position: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Seed sample categories
    const viralFoodId = await ctx.db.insert("categories", {
      organizationId: args.organizationId,
      menuId,
      name: "Viral Food",
      position: 0,
      published: true,
      createdAt: now,
      updatedAt: now,
    });

    const startersId = await ctx.db.insert("categories", {
      organizationId: args.organizationId,
      menuId,
      name: "Starters",
      position: 1,
      published: false,
      createdAt: now,
      updatedAt: now,
    });

    const mainsId = await ctx.db.insert("categories", {
      organizationId: args.organizationId,
      menuId,
      name: "Mains",
      position: 2,
      published: true,
      createdAt: now,
      updatedAt: now,
    });

    // Seed sample items for Viral Food
    const item1Id = await ctx.db.insert("items", {
      organizationId: args.organizationId,
      name: "Truffle Umami Burger",
      price: 2400, // $24.00
      description: "Wagyu beef, black truffle aioli, aged cheddar, brioche bun",
      published: true,
      isAvailable: true,
      isVeg: false,
      isSpicy: false,
      isGst: false,
      showQuantity: false,
      showCalorie: false,
      daysOfUnavailable: 0,
      markAsBestseller: true,
      createdAt: now,
      updatedAt: now,
    });

    const item2Id = await ctx.db.insert("items", {
      organizationId: args.organizationId,
      name: "Spicy Tuna Crispy Rice",
      price: 1850, // $18.50
      description: "Sushi grade tuna, jalapeño, sweet soy glaze, scallions",
      published: true,
      isAvailable: true,
      isVeg: false,
      isSpicy: true,
      isGst: false,
      showQuantity: false,
      showCalorie: false,
      daysOfUnavailable: 0,
      markAsBestseller: false,
      createdAt: now,
      updatedAt: now,
    });

    const item3Id = await ctx.db.insert("items", {
      organizationId: args.organizationId,
      name: "Matcha Lava Cake",
      price: 1400, // $14.00
      description: "Warm matcha green tea cake, molten center, vanilla bean gelato",
      published: true,
      isAvailable: false, // SOLD OUT
      isVeg: true,
      isSpicy: false,
      isGst: false,
      showQuantity: false,
      showCalorie: false,
      daysOfUnavailable: 0,
      markAsBestseller: false,
      createdAt: now,
      updatedAt: now,
    });

    // Link items to Viral Food category
    await ctx.db.insert("categoryItems", {
      organizationId: args.organizationId,
      categoryId: viralFoodId,
      itemId: item1Id,
      position: 0,
      published: true,
      createdAt: now,
    });

    await ctx.db.insert("categoryItems", {
      organizationId: args.organizationId,
      categoryId: viralFoodId,
      itemId: item2Id,
      position: 1,
      published: true,
      createdAt: now,
    });

    await ctx.db.insert("categoryItems", {
      organizationId: args.organizationId,
      categoryId: viralFoodId,
      itemId: item3Id,
      position: 2,
      published: true,
      createdAt: now,
    });

    return menuId;
  },
});

export const listCustomizations = query({
  args: { itemId: v.id("items") },
  handler: async (ctx, args) => {
    const parentItem = await ctx.db.get(args.itemId);
    if (parentItem) {
      await enforceMenuOrOrdersRead(ctx, parentItem.organizationId);
    }
    const customizations = await ctx.db
      .query("customizations")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const results = [];
    for (const cust of customizations) {
      const items = await ctx.db
        .query("customizationItems")
        .withIndex("by_customization", (q) => q.eq("customizationId", cust._id))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      results.push({
        ...cust,
        items: items.sort((a, b) => a.position - b.position),
      });
    }

    return results.sort((a, b) => a.position - b.position);
  },
});

export const updateCustomization = mutation({
  args: {
    id: v.id("customizations"),
    name: v.optional(v.string()),
    customizationType: v.optional(v.union(v.literal("AddOns"), v.literal("Preparations"))),
    required: v.optional(v.boolean()),
    maxSelected: v.optional(v.number()),
    published: v.optional(v.boolean()),
    position: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);
    if (!existing || existing.deletedAt !== undefined) throw new Error("Customization not found");
    await enforceMenuPermission(ctx, "update", existing.organizationId);

    await ctx.db.patch(id, updates);
    return await ctx.db.get(id);
  },
});

export const deleteCustomization = mutation({
  args: { id: v.id("customizations") },
  handler: async (ctx, args) => {
    const cust = await ctx.db.get(args.id);
    if (!cust) return { success: true };
    await enforceMenuPermission(ctx, "delete", cust.organizationId);

    const now = Date.now();
    await ctx.db.patch(args.id, { deletedAt: now });

    const items = await ctx.db
      .query("customizationItems")
      .withIndex("by_customization", (q) => q.eq("customizationId", args.id))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    for (const item of items) {
      await ctx.db.patch(item._id, { deletedAt: now });
    }

    return { success: true };
  },
});

export const updateCustomizationItem = mutation({
  args: {
    id: v.id("customizationItems"),
    name: v.optional(v.string()),
    price: v.optional(v.number()),
    description: v.optional(v.union(v.string(), v.null())),
    isGst: v.optional(v.boolean()),
    taxGroupId: v.optional(v.union(v.id("taxGroups"), v.null())),
    taxMode: v.optional(v.union(v.literal("inclusive"), v.literal("exclusive"))),
    isVeg: v.optional(v.boolean()),
    dietaryType: v.optional(v.union(v.string(), v.null())),
    showQuantity: v.optional(v.boolean()),
    quantity: v.optional(v.union(v.number(), v.null())),
    quantityUnit: v.optional(v.union(v.string(), v.null())),
    showCalorie: v.optional(v.boolean()),
    calorie: v.optional(v.union(v.string(), v.null())),
    calorieMetric: v.optional(v.union(v.string(), v.null())),
    isAvailable: v.optional(v.boolean()),
    position: v.optional(v.number()),
    itemTypeIds: v.optional(v.array(v.id("itemTypes"))),
    imageStorageId: v.optional(v.union(v.id("_storage"), v.null())),
    imageAssetId: v.optional(v.union(v.id("organization_assets"), v.null())),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);
    if (!existing || existing.deletedAt !== undefined) throw new Error("Customization item not found");
    await enforceMenuPermission(ctx, "update", existing.organizationId);

    const patch: any = { updatedAt: Date.now() };
    for (const [key, val] of Object.entries(updates)) {
      if (val === null) {
        patch[key] = undefined;
      } else if (val !== undefined) {
        patch[key] = val;
      }
    }

    if (args.imageAssetId === null) {
      patch.imageAssetId = undefined;
      patch.imageStorageId = undefined;
    }

    await ctx.db.patch(id, patch);
    return await ctx.db.get(id);
  },
});

export const deleteCustomizationItem = mutation({
  args: { id: v.id("customizationItems") },
  handler: async (ctx, args) => {
    const choice = await ctx.db.get(args.id);
    if (!choice) return { success: true };
    await enforceMenuPermission(ctx, "delete", choice.organizationId);

    await ctx.db.patch(args.id, { deletedAt: Date.now() });
    return { success: true };
  },
});

export const duplicateItem = mutation({
  args: {
    organizationId: v.id("organizations"),
    itemId: v.id("items"),
    categoryId: v.id("categories"),
    newName: v.string(),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const originalItem = await ctx.db.get(args.itemId);
    if (!originalItem || originalItem.deletedAt !== undefined) {
      throw new Error("Item not found");
    }

    const now = Date.now();
    const { _id, _creationTime, deletedAt, ...itemFields } = originalItem;

    // Create cloned item
    const newItemId = await ctx.db.insert("items", {
      ...itemFields,
      name: args.newName,
      createdAt: now,
      updatedAt: now,
    });

    // Link to category
    await ctx.db.insert("categoryItems", {
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      itemId: newItemId,
      position: 999,
      published: true,
      createdAt: now,
    });

    // Copy customizations & customizationItems
    const customizations = await ctx.db
      .query("customizations")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    for (const cust of customizations) {
      const { _id: custId, _creationTime: cct, deletedAt: cdAt, ...custFields } = cust;
      const newCustId = await ctx.db.insert("customizations", {
        ...custFields,
        itemId: newItemId,
        createdAt: now,
      });

      const custItems = await ctx.db
        .query("customizationItems")
        .withIndex("by_customization", (q) => q.eq("customizationId", custId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      for (const cItem of custItems) {
        const { _id: cItemId, _creationTime: cict, deletedAt: cidAt, ...cItemFields } = cItem;
        await ctx.db.insert("customizationItems", {
          ...cItemFields,
          customizationId: newCustId,
          createdAt: now,
        });
      }
    }

    return newItemId;
  },
});

export const duplicateCustomizationItem = mutation({
  args: {
    organizationId: v.id("organizations"),
    customizationItemId: v.id("customizationItems"),
    newName: v.string(),
  },
  handler: async (ctx, args) => {
    await enforceMenuPermission(ctx, "create", args.organizationId);
    const original = await ctx.db.get(args.customizationItemId);
    if (!original || original.deletedAt !== undefined) {
      throw new Error("Customization item not found");
    }

    const { _id, _creationTime, deletedAt, ...fields } = original;
    const now = Date.now();

    const newId = await ctx.db.insert("customizationItems", {
      ...fields,
      name: args.newName,
      createdAt: now,
    });

    return newId;
  },
});

export const setCustomizationItemUnavailability = mutation({
  args: {
    id: v.id("customizationItems"),
    isAvailable: v.boolean(),
    daysOfUnavailable: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing || existing.deletedAt !== undefined) throw new Error("Customization item not found");
    await enforceMenuPermission(ctx, "update", existing.organizationId);

    await ctx.db.patch(args.id, {
      isAvailable: args.isAvailable,
      daysOfUnavailable: args.daysOfUnavailable ?? 0,
    });
    return await ctx.db.get(args.id);
  },
});

export const reorderCustomizationItems = mutation({
  args: {
    itemIds: v.array(v.id("customizationItems")),
  },
  handler: async (ctx, args) => {
    if (args.itemIds.length > 0) {
      const first = await ctx.db.get(args.itemIds[0]);
      if (first) await enforceMenuPermission(ctx, "update", first.organizationId);
    }
    for (let i = 0; i < args.itemIds.length; i++) {
      await ctx.db.patch(args.itemIds[i], {
        position: i,
      });
    }
    return { success: true };
  },
});

export const reorderCustomizations = mutation({
  args: {
    customizationIds: v.array(v.id("customizations")),
  },
  handler: async (ctx, args) => {
    if (args.customizationIds.length > 0) {
      const first = await ctx.db.get(args.customizationIds[0]);
      if (first) await enforceMenuPermission(ctx, "update", first.organizationId);
    }
    for (let i = 0; i < args.customizationIds.length; i++) {
      await ctx.db.patch(args.customizationIds[i], {
        position: i,
      });
    }
    return { success: true };
  },
});



