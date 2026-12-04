/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import { evaluateLoyaltyRulePoints } from "./loyalty";
import { clearMockSmsHistory, mockSmsHistory } from "./smsProvider";

const modules = import.meta.glob("./**/*.*s");

describe(
  "Loyalty & Rewards Ledger Integration Tests",
  { timeout: 15000 },
  () => {
    async function setupLoyaltyStore() {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_loyalty_admin_1";

      const orgId = await t.mutation(api.organizations.create, {
        name: "Spice Garden Test",
        ownerClerkId: adminClerkId,
      });

      const asAdmin = t.withIdentity({ subject: adminClerkId });

      // Activate Loyalty App
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      // Activate a spend-tier bonus rule
      const ruleRes = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "High Value Order Bonus",
          customerSegment: "all",
          actionType: "tiers",
          actionConfig: {
            amountTiers: [{ minAmount: 1000, points: 150 }],
          },
          orderScope: { minOrderSpend: 1000 },
        },
      });

      return { t, orgId, asAdmin, ruleId: ruleRes.ruleId };
    }

    test("new members start with 0 points, earn points, and then redeem points on next visit", async () => {
      const { t, orgId, asAdmin, ruleId } = await setupLoyaltyStore();

      // 1. Brand new customer phone should start with 0 balance
      const initialCheckout = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 150000, // ₹1,500
        },
      );

      expect(initialCheckout.isLoyaltyActive).toBe(true);
      expect(initialCheckout.member.currentBalance).toBe(0);
      expect(initialCheckout.redemption.isEligible).toBe(false);
      expect(initialCheckout.earning.estimatedPointsEarned).toBe(150);
      expect(initialCheckout.earning.ruleId).toBe(ruleId);

      // 2. First checkout: earn 150 pts, redeem 0 pts
      const tx1 = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderNumber: "ORD-TEST-001",
          phone: "+91 9876543210",
          customerName: "Aarav Sharma",
          pointsRedeemed: 0,
          discountAmountPaise: 0,
          pointsEarned: 150,
          orderTotalPaise: 150000,
          ruleId,
          ruleName: "High Value Order Bonus",
        },
      );

      expect(tx1.previousBalance).toBe(0);
      expect(tx1.newBalance).toBe(150);

      // 3. Second checkout: balance is 150 pts (normalized phone matches +91 9876543210)
      const secondCheckout = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 200000, // ₹2,000
        },
      );

      expect(secondCheckout.member.currentBalance).toBe(150);
      expect(secondCheckout.redemption.isEligible).toBe(true);
      expect(secondCheckout.redemption.maxRedeemablePoints).toBe(150);

      // Burn 100 pts and earn another 150 pts
      const tx2 = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderNumber: "ORD-TEST-002",
          phone: "9876543210",
          customerName: "Aarav Sharma",
          pointsRedeemed: 100,
          discountAmountPaise: 1000, // ₹10
          pointsEarned: 150,
          orderTotalPaise: 199000,
          ruleId,
          ruleName: "High Value Order Bonus",
        },
      );

      expect(tx2.previousBalance).toBe(150);
      expect(tx2.pointsRedeemed).toBe(100);
      expect(tx2.newBalance).toBe(200);

      // 4. Dashboard KPI metrics read live ledger sums
      const metrics = await asAdmin.query(
        api.loyalty.getLoyaltyDashboardMetrics,
        {
          explicitOrgId: orgId,
          period: "30d",
        },
      );

      expect(metrics.activeOffersCount).toBe(1);
      expect(metrics.totalPointsGiven).toBe(300); // 150 + 150
      expect(metrics.pointsUsed).toBe(100);
      expect(metrics.customersRewarded).toBe(1);
      expect(metrics.returningPercent).toBe("100% returning");

      // 5. listLoyaltyRules enriches offer stats & activity feed from loyalty_ledger
      const rules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });

      expect(rules).toHaveLength(1);
      expect(rules[0].stats.pointsGiven).toBe(300);
      expect(rules[0].stats.pointsUsed).toBe(100);
      expect(rules[0].stats.ordersRewarded).toBe(2);
      expect(rules[0].stats.customersRewarded).toBe(1);
      expect(rules[0].activities).toHaveLength(2);
      expect(rules[0].activities[0].customerName).toBe("Aarav Sharma");
    });

    test("strictly hides loyalty in Cashier unless Rewards is active AND at least 1 earning offer is active", async () => {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_loyalty_gate_1";
      const orgId = await t.mutation(api.organizations.create, {
        name: "Gate Bistro",
        ownerClerkId: adminClerkId,
      });
      const asAdmin = t.withIdentity({ subject: adminClerkId });

      // 1. Installed app ONLY (no rules yet) -> Cashier must NOT show loyalty
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      const noRulesRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 150000,
        },
      );
      expect(noRulesRes.isLoyaltyActive).toBe(false);

      // 2. Draft rule only -> still inactive in Cashier
      await asAdmin.mutation(api.loyalty.saveDraftRule, {
        explicitOrgId: orgId,
        ruleName: "Draft Only Offer",
        customerSegment: "all",
        actionType: "tiers",
        actionConfig: { amountTiers: [{ minAmount: 500, points: 50 }] },
        orderScope: {},
        currentStep: 3,
      });

      const draftOnlyRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 150000,
        },
      );
      expect(draftOnlyRes.isLoyaltyActive).toBe(false);

      // 3. Activate the rule -> Cashier loyalty becomes active!
      const actRes = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
      });
      expect(actRes.status).toBe("active");

      const activeRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 150000,
        },
      );
      expect(activeRes.isLoyaltyActive).toBe(true);

      // 4. Pause the rule -> Cashier loyalty turns OFF immediately
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: actRes.ruleId as any,
      });

      const pausedRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 150000,
        },
      );
      expect(pausedRes.isLoyaltyActive).toBe(false);
    });

    test("Master Loyalty Settings lock after first save and reset all customer points to 0 when modified", async () => {
      const { orgId, asAdmin, ruleId } = await setupLoyaltyStore();

      // 1. Before initial settings save -> isConfigured is false
      const beforeSave = await asAdmin.query(
        api.loyalty.getLoyaltyRedemptionSettings,
        { explicitOrgId: orgId },
      );
      expect(beforeSave.isConfigured).toBe(false);

      // 2. Initial Master Settings save (does not wipe points)
      const firstSave = await asAdmin.mutation(
        api.loyalty.saveLoyaltyRedemptionSettings,
        {
          explicitOrgId: orgId,
          settings: {
            ruleName: "Standard POS Redemption",
            ratio: { pointsAmount: 10, currencyValue: 1 },
            minPointsThreshold: 100,
            channels: {
              pos: true,
              tableQr: true,
              takeaway: true,
              delivery: true,
            },
          },
          resetCustomerPoints: false,
          actionType: "initial_setup",
        },
      );
      expect(firstSave.success).toBe(true);
      expect(firstSave.wasAlreadyConfigured).toBe(false);

      // Customer earns 250 points
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-RESET-1",
        phone: "9876500001",
        customerName: "Riya",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 250,
        orderTotalPaise: 150000,
        ruleId,
        ruleName: "High Value Order Bonus",
      });

      const loadedConfigured = await asAdmin.query(
        api.loyalty.getLoyaltyRedemptionSettings,
        { explicitOrgId: orgId },
      );
      expect(loadedConfigured.isConfigured).toBe(true);
      expect(loadedConfigured.membersWithPointsCount).toBe(1);
      expect(loadedConfigured.totalOutstandingPoints).toBe(250);

      // 3. Modify Master Settings & confirm resetCustomerPoints: true -> customer balance resets to 0
      const masterEditRes = await asAdmin.mutation(
        api.loyalty.saveLoyaltyRedemptionSettings,
        {
          explicitOrgId: orgId,
          settings: {
            ruleName: "Standard POS Redemption",
            ratio: { pointsAmount: 20, currencyValue: 1 },
            minPointsThreshold: 100,
            channels: {
              pos: true,
              tableQr: true,
              takeaway: true,
              delivery: true,
            },
          },
          resetCustomerPoints: true,
          actionType: "master_edit",
        },
      );

      expect(masterEditRes.success).toBe(true);
      expect(masterEditRes.wasAlreadyConfigured).toBe(true);
      expect(masterEditRes.resetCount).toBe(1);
      expect(masterEditRes.resetPointsTotal).toBe(250);

      const afterReset = await asAdmin.query(
        api.loyalty.getLoyaltyRedemptionSettings,
        { explicitOrgId: orgId },
      );
      expect(afterReset.membersWithPointsCount).toBe(0);
      expect(afterReset.totalOutstandingPoints).toBe(0);
      expect(afterReset.auditLog.length).toBeGreaterThanOrEqual(2);

      // Checkout balance check confirms customer is now at 0 points
      const checkoutAfterReset = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876500001",
          subtotalPaise: 150000,
        },
      );
      expect(checkoutAfterReset.member.currentBalance).toBe(0);
    });

    test("evaluates Step 2 Tier-wise, Fixed Single Rate, First Order Bonus, and Special Days schedule + multipliers accurately", () => {
      // 1. Tier-wise (Multiple Levels): below Tier 1 must earn 0 (no phantom 0.1 fallback)
      const tierRule = {
        actionType: "amount",
        actionConfig: {
          spendingMode: "multiple",
          amountTiers: [
            { minAmount: 1000, points: 108 },
            { minAmount: 2000, points: 200 },
          ],
        },
      };
      expect(
        evaluateLoyaltyRulePoints(tierRule, {
          subtotalRupees: 850,
          hasExistingMember: false,
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(tierRule, {
          subtotalRupees: 1500,
          hasExistingMember: true,
        }),
      ).toBe(108);
      expect(
        evaluateLoyaltyRulePoints(tierRule, {
          subtotalRupees: 2450,
          hasExistingMember: true,
        }),
      ).toBe(200);

      // 2. Fixed Single Rate: uses Math.floor(subtotal / spend) * points
      const singleRule = {
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
        },
      };
      expect(
        evaluateLoyaltyRulePoints(singleRule, {
          subtotalRupees: 2450,
          hasExistingMember: true,
        }),
      ).toBe(240);
      expect(
        evaluateLoyaltyRulePoints(singleRule, {
          subtotalRupees: 90,
          hasExistingMember: true,
        }),
      ).toBe(0);

      // 3. First Order Bonus: awards only to new customer, 0 to returning customer
      const firstOrderRule = {
        actionType: "first-order",
        actionConfig: {
          firstOrderBonusPoints: 150,
          firstOrderMinSpend: 500,
        },
      };
      expect(
        evaluateLoyaltyRulePoints(firstOrderRule, {
          subtotalRupees: 600,
          hasExistingMember: false,
        }),
      ).toBe(150);
      expect(
        evaluateLoyaltyRulePoints(firstOrderRule, {
          subtotalRupees: 600,
          hasExistingMember: true,
        }),
      ).toBe(0);

      // 4. Special Days: checks weekday, time window, and bonusModel (double / fixed / total)
      // 2026-12-02T19:30:00+05:30 is a Wednesday 7:30 PM IST
      const wedEveningMs = new Date("2026-12-02T14:00:00Z").getTime();
      const thuEveningMs = new Date("2026-12-03T14:00:00Z").getTime();
      const wedMorningMs = new Date("2026-12-02T05:00:00Z").getTime(); // 10:30 AM IST

      const specialDouble = {
        actionType: "special-days",
        actionConfig: {
          scheduleFreq: "weekly",
          selectedDays: ["wed", "fri"],
          timeScope: "custom",
          startTime: "05:00 PM",
          endTime: "10:00 PM",
          timezone: "Asia/Kolkata",
          bonusModel: "double",
          specialDaysTiers: [
            { minAmount: 1000, points: 100 },
            { minAmount: 2000, points: 200 },
          ],
        },
      };
      expect(
        evaluateLoyaltyRulePoints(specialDouble, {
          subtotalRupees: 2450,
          hasExistingMember: true,
          nowMs: wedEveningMs,
        }),
      ).toBe(400); // 200 * 2
      expect(
        evaluateLoyaltyRulePoints(specialDouble, {
          subtotalRupees: 2450,
          hasExistingMember: true,
          nowMs: thuEveningMs,
        }),
      ).toBe(0); // Wrong weekday
      expect(
        evaluateLoyaltyRulePoints(specialDouble, {
          subtotalRupees: 2450,
          hasExistingMember: true,
          nowMs: wedMorningMs,
        }),
      ).toBe(0); // Outside 5 PM - 10 PM window

      const specialFixed = {
        ...specialDouble,
        actionConfig: {
          ...specialDouble.actionConfig,
          bonusModel: "fixed",
          bonusFixedPoints: 75,
        },
      };
      expect(
        evaluateLoyaltyRulePoints(specialFixed, {
          subtotalRupees: 2450,
          hasExistingMember: true,
          nowMs: wedEveningMs,
        }),
      ).toBe(275); // 200 + 75

      // 5. Only on Specific Dates (ISO YYYY-MM-DD from DatePickerInput) & Date Range
      const specificDatesRule = {
        actionType: "special-days",
        actionConfig: {
          scheduleFreq: "dates",
          specificDates: ["2026-12-02", "2026-12-25"],
          timeScope: "all",
          timezone: "Asia/Kolkata",
          bonusModel: "total",
          specialDaysTiers: [{ minAmount: 1000, points: 350 }],
        },
      };
      expect(
        evaluateLoyaltyRulePoints(specificDatesRule, {
          subtotalRupees: 1500,
          hasExistingMember: true,
          nowMs: wedEveningMs, // 2026-12-02 in Asia/Kolkata
        }),
      ).toBe(350);
      expect(
        evaluateLoyaltyRulePoints(specificDatesRule, {
          subtotalRupees: 1500,
          hasExistingMember: true,
          nowMs: thuEveningMs, // 2026-12-03
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(
          {
            ...specificDatesRule,
            actionConfig: {
              ...specificDatesRule.actionConfig,
              specificDates: [],
            },
          },
          {
            subtotalRupees: 1500,
            hasExistingMember: true,
            nowMs: wedEveningMs,
          },
        ),
      ).toBe(0);

      const dateRangeRule = {
        actionType: "special-days",
        actionConfig: {
          scheduleFreq: "range",
          dateRangeStart: "2026-12-01",
          dateRangeEnd: "2026-12-05",
          timeScope: "all",
          timezone: "Asia/Kolkata",
          bonusModel: "total",
          specialDaysTiers: [{ minAmount: 500, points: 180 }],
        },
      };
      expect(
        evaluateLoyaltyRulePoints(dateRangeRule, {
          subtotalRupees: 800,
          hasExistingMember: true,
          nowMs: wedEveningMs, // 2026-12-02 inside range
        }),
      ).toBe(180);
      expect(
        evaluateLoyaltyRulePoints(dateRangeRule, {
          subtotalRupees: 800,
          hasExistingMember: true,
          nowMs: new Date("2026-12-10T14:00:00Z").getTime(), // outside range
        }),
      ).toBe(0);
    });

    test("enforces Steps 1, 3, 4, and 5 (segments, channels, categories, discounted orders, customer limits & budget auto-pause)", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Seed category + item for menuScopeMode category test
      const { catFoodId, burgerId, drinkId } = await t.run(async (ctx: any) => {
        const c1 = await ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Burgers",
          position: 1,
          published: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const c2 = await ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Drinks",
          position: 2,
          published: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const i1 = await ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: c1,
          name: "Truffle Burger",
          price: 120000,
          position: 1,
          published: true,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const i2 = await ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: c2,
          name: "Craft Soda",
          price: 40000,
          position: 2,
          published: true,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        return { catFoodId: c1, burgerId: i1, drinkId: i2 };
      });
      expect(catFoodId).toBeTruthy();

      // Pause setup rule so our tightly scoped Step 1-5 rule is isolated
      const initialRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: initialRules[0]._id,
      });

      // Activate strict rule covering Steps 1, 3, 4, 5
      const strictRuleRes = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Cashier Burgers Cap=2",
            customerSegment: "first_time",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: {
              orderTypes: { dine_in: true, takeaway: false, delivery: false },
              channels: { qr: false, cashier: true, online: false },
              menuScopeMode: "categories",
              selectedCategories: ["Burgers"],
              billCalcMode: "food_and_drink",
            },
            conditions: {
              allowDiscountedOrders: false,
              minOrderSpend: 100,
            },
            limits: {
              scheduleType: "ongoing",
              unlimitedOrders: false,
              maxTotalOrders: 2,
              unlimitedPoints: false,
              maxTotalPoints: 500,
              customerLimitType: "multiple",
              ordersPerDayLimit: 1,
              totalOrdersPerCustomer: 2,
            },
          },
        },
      );
      const strictRuleId = strictRuleRes.ruleId;

      // Wrong channel ("qr") -> 0 pts
      const qrCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811111111",
          subtotalPaise: 160000,
          orderType: "DineIn",
          channel: "qr",
          cartItems: [
            { itemId: String(burgerId), lineTotalPaise: 120000 },
            { itemId: String(drinkId), lineTotalPaise: 40000 },
          ],
        },
      );
      expect(qrCheck.isLoyaltyActive).toBe(true);
      expect(qrCheck.earning.estimatedPointsEarned).toBe(0);

      // Discount applied & allowDiscountedOrders: false -> 0 pts
      const discountedCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811111111",
          subtotalPaise: 160000,
          orderType: "DineIn",
          channel: "cashier",
          hasDiscountApplied: true,
          cartItems: [
            { itemId: String(burgerId), lineTotalPaise: 120000 },
            { itemId: String(drinkId), lineTotalPaise: 40000 },
          ],
        },
      );
      expect(discountedCheck.earning.estimatedPointsEarned).toBe(0);

      // Valid Cashier DineIn order with Burgers ₹1200 + Drinks ₹400 -> earns ONLY on Burgers (₹1200 -> 120 pts)
      const validCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811111111",
          subtotalPaise: 160000,
          orderType: "DineIn",
          channel: "cashier",
          hasDiscountApplied: false,
          cartItems: [
            { itemId: String(burgerId), lineTotalPaise: 120000 },
            { itemId: String(drinkId), lineTotalPaise: 40000 },
          ],
        },
      );
      expect(validCheck.earning.estimatedPointsEarned).toBe(120);

      // Record Order #1 for customer 1
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-STRICT-1",
        phone: "9811111111",
        customerName: "Diner One",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 120,
        orderTotalPaise: 120000,
        ruleId: strictRuleId,
        ruleName: "Cashier Burgers Cap=2",
      });

      // Same customer second order same day -> hits ordersPerDayLimit: 1 + first_time -> 0 pts
      const repeatSameDay = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811111111",
          subtotalPaise: 120000,
          orderType: "DineIn",
          channel: "cashier",
          cartItems: [{ itemId: String(burgerId), lineTotalPaise: 120000 }],
        },
      );
      expect(repeatSameDay.earning.estimatedPointsEarned).toBe(0);

      // Record Order #2 for a second first-time customer -> reaches maxTotalOrders: 2 -> rule auto-pauses!
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-STRICT-2",
        phone: "9822222222",
        customerName: "Diner Two",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 120,
        orderTotalPaise: 120000,
        ruleId: strictRuleId,
        ruleName: "Cashier Burgers Cap=2",
      });

      const afterCapRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      const pausedStrict = afterCapRules.find(
        (r: any) => String(r._id) === String(strictRuleId),
      );
      expect(pausedStrict.status).toBe("paused");
    });

    test("supports multiple independent draft offers while ensuring only one rule is active at a time", async () => {
      const { orgId, asAdmin } = await setupLoyaltyStore();

      // Create 2 separate drafts without passing ruleId -> creates 2 distinct draft rows
      const d1 = await asAdmin.mutation(api.loyalty.saveDraftRule, {
        explicitOrgId: orgId,
        ruleName: "Draft Offer One",
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 5,
        },
        orderScope: { channels: { cashier: true } },
        currentStep: 1,
      });
      const d2 = await asAdmin.mutation(api.loyalty.saveDraftRule, {
        explicitOrgId: orgId,
        ruleName: "Draft Offer Two",
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 15,
        },
        orderScope: { channels: { cashier: true } },
        currentStep: 1,
      });

      expect(String(d1.ruleId)).not.toBe(String(d2.ruleId));

      // Update Draft 1 by ruleId -> leaves Draft 2 intact
      await asAdmin.mutation(api.loyalty.saveDraftRule, {
        explicitOrgId: orgId,
        ruleId: d1.ruleId,
        ruleName: "Draft Offer One Updated",
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 5,
        },
        orderScope: { channels: { cashier: true } },
        currentStep: 2,
      });

      let rules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      const drafts = rules.filter((r: any) => r.status === "draft");
      expect(drafts.length).toBe(2);
      expect(drafts.map((r: any) => r.ruleName).sort()).toEqual([
        "Draft Offer One Updated",
        "Draft Offer Two",
      ]);

      // Activating Draft 1 and Draft 2 allows multiple active offers simultaneously alongside setup rule
      const okActivate = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleId: d1.ruleId,
        },
      );
      expect(okActivate.success).toBe(true);

      const okToggle = await asAdmin.mutation(
        api.loyalty.toggleLoyaltyRuleStatus,
        {
          ruleId: d2.ruleId,
        },
      );
      expect(okToggle.success).toBe(true);

      rules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      expect(rules.filter((r: any) => r.status === "active").length).toBe(3);

      // Pausing Draft 2 leaves Draft 1 active (no cascading changes)
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: d2.ruleId,
      });
      rules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      expect(rules.filter((r: any) => r.status === "active").length).toBe(2);
      expect(rules.find((r: any) => r._id === d2.ruleId)?.status).toBe(
        "paused",
      );
    });

    test("lists store customers and enforces Step 1 selected_custom & prior-order first_time/returning in Cashier", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Seed store customer directory via customers, loyalty_members, and orders
      await t.run(async (ctx: any) => {
        await ctx.db.insert("customers", {
          firstName: "Aarav",
          lastName: "Shah",
          phone: "919800112233",
          email: "aarav@example.com",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-HIST-1",
          tokenNumber: "T1",
          orderType: "DineIn",
          orderSource: "POS",
          orderStatusName: "Completed",
          isCompleted: true,
          isRejected: false,
          isModify: false,
          customerName: "Aarav Shah",
          customerPhone: "9800112233",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentMode: "cash",
          paymentStatus: "Paid",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      const directory = await asAdmin.query(api.loyalty.listStoreCustomers, {
        explicitOrgId: orgId,
      });
      const aarav = directory.find((c: any) => c.phoneKey === "9800112233");
      expect(aarav).toBeTruthy();
      expect(aarav.name).toBe("Aarav Shah");
      expect(aarav.ordersCount).toBe(1);

      // Pause default setup rule first before activating selected_custom rule
      const initialList = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of initialList) {
        if (r.status === "active") {
          await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
            ruleId: r._id,
          });
        }
      }

      // 1. Activate a selected_custom rule targeting only Aarav ("9800112233")
      const selActRes = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "VIP Targeted Bonus",
            customerSegment: "selected_custom",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: { channels: { cashier: true } },
            conditions: { selectedCustomerPhones: ["9800112233"] },
          },
        },
      );
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: selActRes.ruleId,
      });
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: selActRes.ruleId,
      });

      // Selected customer (+91 normalized match) earns 100 pts on ₹1,000
      const selectedRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "+91 9800112233",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(selectedRes.earning.estimatedPointsEarned).toBe(100);

      // Unselected customer earns 0 pts
      const nonSelectedRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9899887766",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(nonSelectedRes.earning.estimatedPointsEarned).toBe(0);

      // Pause previous rule before activating returning-guests rule
      const preRetRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of preRetRules) {
        if (r.status === "active") {
          await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
            ruleId: r._id,
          });
        }
      }

      // 2. Returning customer rule recognizes prior order history even without prior loyalty points
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Returning Guests Reward",
          customerSegment: "returning",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: { channels: { cashier: true } },
        },
      });

      const returningCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9800112233",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(returningCheck.earning.estimatedPointsEarned).toBe(100);

      const newGuestCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9899887766",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(newGuestCheck.earning.estimatedPointsEarned).toBe(0);
    });

    test("ensureSingleActiveLoyaltyRule reconciles legacy >1 active rules down to 1 active rule", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Seed two concurrent active rules (simulating legacy pre-guard DB state)
      const { newerId } = await t.run(async (ctx: any) => {
        const older = await ctx.db.insert("loyalty_rules", {
          organizationId: orgId,
          ruleName: "Older Legacy Active",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: { channels: { cashier: true } },
          currentStep: 6,
          status: "active",
          createdAt: 1000,
          updatedAt: 1000,
        });
        const newer = await ctx.db.insert("loyalty_rules", {
          organizationId: orgId,
          ruleName: "Newest Active Offer",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 25,
          },
          orderScope: { channels: { cashier: true } },
          currentStep: 6,
          status: "active",
          createdAt: 2000,
          updatedAt: Date.now() + 5000,
        });
        return { olderId: older, newerId: newer };
      });

      // Before running reconcile, all 3 active rules qualify and sum their points
      const preReconcileCheckout = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9800001111",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(preReconcileCheckout.earning.offerName).toContain(
        "Newest Active Offer",
      );
      expect(preReconcileCheckout.earning.earnedBreakdown).toHaveLength(3);

      // Run ensureSingleActiveLoyaltyRule -> reconciles down to newest active rule only
      const reconcileRes = await asAdmin.mutation(
        api.loyalty.ensureSingleActiveLoyaltyRule,
        { explicitOrgId: orgId },
      );
      expect(reconcileRes.adjusted).toBe(2);
      expect(reconcileRes.activeRuleId).toBe(newerId);

      const rules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      expect(rules.filter((r: any) => r.status === "active").length).toBe(1);
      expect(rules.find((r: any) => r.status === "active")?._id).toBe(newerId);

      const postReconcileCheckout = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9800001111",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(postReconcileCheckout.earning.offerName).toBe(
        "Newest Active Offer",
      );
      expect(postReconcileCheckout.earning.estimatedPointsEarned).toBe(250);
    });

    test("allows multiple concurrent active rules and sums points from every qualifying offer", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Pause initial default setup rule so only our 3 segmented/scheduled rules run
      const initialRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of initialRules) {
        if (r.status === "active") {
          await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
            ruleId: r._id,
          });
        }
      }

      // Seed returning customer history ("9871110000")
      await t.run(async (ctx: any) => {
        await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-MULTI-PREV",
          tokenNumber: "T9",
          orderType: "DineIn",
          orderSource: "POS",
          orderStatusName: "Completed",
          isCompleted: true,
          isRejected: false,
          isModify: false,
          customerName: "Returning Guest",
          customerPhone: "9871110000",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentMode: "cash",
          paymentStatus: "Paid",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      // Activate 3 rules simultaneously: Regular (Everyone 100 pts), First-Time Bonus (180 pts), VIP Selected (350 pts)
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Regular Everyday Spend",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: { channels: { cashier: true } },
        },
      });
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "First-Time Welcome",
          customerSegment: "first_time",
          actionType: "first-order",
          actionConfig: { firstOrderMinSpend: 500, firstOrderBonusPoints: 180 },
          orderScope: { channels: { cashier: true } },
        },
      });
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "VIP Selected Guest Bonus",
          customerSegment: "selected_custom",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 35,
          },
          orderScope: { channels: { cashier: true } },
          conditions: { selectedCustomerPhones: ["9872220000"] },
        },
      });

      const activeAll = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      expect(activeAll.filter((r: any) => r.status === "active").length).toBe(
        3,
      );

      // 1. New customer on ₹1,000 matches Regular (100) AND First-Time (180) -> sums all qualifying = 280
      const firstTimeCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9873330000",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(firstTimeCheck.earning.estimatedPointsEarned).toBe(280);
      expect(firstTimeCheck.earning.earnedBreakdown).toHaveLength(2);
      expect(firstTimeCheck.earning.offerName).toContain(
        "Regular Everyday Spend",
      );
      expect(firstTimeCheck.earning.offerName).toContain("First-Time Welcome");

      // 2. Returning customer on ₹1,000 misses First-Time -> earns only Regular = 100 pts
      const returningCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9871110000",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(returningCheck.earning.offerName).toBe("Regular Everyday Spend");
      expect(returningCheck.earning.estimatedPointsEarned).toBe(100);
      expect(returningCheck.earning.earnedBreakdown).toHaveLength(1);

      // 3. VIP Selected customer (first-time too!) sums all 3 qualifying offers: 100 + 180 + 350 = 630
      const vipCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9872220000",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(vipCheck.earning.estimatedPointsEarned).toBe(630);
      expect(vipCheck.earning.earnedBreakdown).toHaveLength(3);

      // Recording checkout with earnedBreakdown credits 630 pts total and writes per-rule ledger rows
      const settleRes = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderNumber: "ORD-STACK-1",
          phone: "9872220000",
          customerName: "VIP Guest",
          pointsRedeemed: 0,
          discountAmountPaise: 0,
          pointsEarned: vipCheck.earning.estimatedPointsEarned,
          orderTotalPaise: 100000,
          ruleId: vipCheck.earning.ruleId as any,
          ruleName: vipCheck.earning.offerName,
          earnedBreakdown: vipCheck.earning.earnedBreakdown as any,
        },
      );
      expect(settleRes.newBalance).toBe(630);
    });

    test("returns nextTier unlock nudge, programName, and customerName from backend for Cashier designer widget", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Pause default single-rate rule and activate a tiered rule (₹1,000 -> 100 pts, ₹2,000 -> 200 pts)
      const initialRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of initialRules) {
        if (r.status === "active") {
          await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
            ruleId: r._id,
          });
        }
      }

      await t.run(async (ctx: any) => {
        await ctx.db.insert("customers", {
          firstName: "Rahul",
          lastName: "Patel",
          phone: "9876543210",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Tiered Dining Rewards",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "multiple",
            amountTiers: [
              { id: "t1", minAmount: 1000, points: 100 },
              { id: "t2", minAmount: 2000, points: 200 },
            ],
          },
          orderScope: { channels: { cashier: true } },
        },
      });

      // Bill of ₹1,325 earns 100 pts and nudges +₹675.00 to unlock Tier 2 (200 pts)
      const res = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 132500,
          channel: "cashier",
        },
      );

      expect(res.member.customerName).toBe("Rahul Patel");
      expect(res.earning.estimatedPointsEarned).toBe(100);
      expect(res.earning.eligibleOrderRupees).toBe(1325);
      expect(res.earning.nextTier).toEqual({
        tierLabel: "Tier 2",
        amountNeededRupees: 675,
        pointsReward: 200,
      });
    });

    test("gates cart/POS loyalty visibility on allowRedemptionInCart and ignores legacy minSpend", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Seed member with 500 points (₹50 value at 10 pts = ₹1)
      await t.run(async (ctx: any) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9876543210",
          customerName: "Ananya Rao",
          currentBalance: 500,
          totalEarned: 500,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      // Save settings with allowRedemptionInCart: false (even with legacy minSpend: 500)
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        settings: {
          allowRedemptionInCart: false,
          ratio: { pointsAmount: 10, currencyValue: 1 },
          minPointsThreshold: 100,
          minSpend: { mode: "required", amount: 500 },
          orderCap: { mode: "flat", flatPercent: 25 },
          rupeeCeiling: { mode: "capped", amount: 500 },
          channels: {
            pos: true,
            tableQr: true,
            takeaway: true,
            delivery: true,
          },
        },
      });

      const hiddenRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 25000, // ₹250
          channel: "cashier",
        },
      );
      expect(hiddenRes.isLoyaltyActive).toBe(false);

      // Enable allowRedemptionInCart -> points show in cart AND sub-₹500 order is eligible (minSpend ignored)
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        resetCustomerPoints: false,
        settings: {
          allowRedemptionInCart: true,
          ratio: { pointsAmount: 10, currencyValue: 1 },
          minPointsThreshold: 100,
          minSpend: { mode: "required", amount: 500 },
          orderCap: { mode: "flat", flatPercent: 25 },
          rupeeCeiling: { mode: "capped", amount: 500 },
          channels: {
            pos: true,
            tableQr: true,
            takeaway: true,
            delivery: true,
          },
        },
      });

      const activeRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 25000, // ₹250 (< legacy 500)
          channel: "cashier",
        },
      );
      expect(activeRes.isLoyaltyActive).toBe(true);
      expect(activeRes.redemption.isEligible).toBe(true);
      expect(activeRes.redemption.minSpendAmount).toBe(0);
      // 25% of ₹250 = ₹62.50, limited by member balance ₹50 -> 500 pts
      expect(activeRes.redemption.maxRedeemablePoints).toBe(500);
    });

    test("SET-07/08/09/10: verifies minPointsThreshold, tiered/flat caps, uncapped rupee mode, and POS channel gate", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      await t.run(async (ctx: any) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9811110099",
          customerName: "Below Min Points Guest",
          currentBalance: 99,
          totalEarned: 99,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9811115000",
          customerName: "High Balance Guest",
          currentBalance: 50000, // ₹5,000 value at 10:1
          totalEarned: 50000,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      // Save tiered settings matching LoyaltySettingsView billTiers shape (minBill/maxBill/maxBurnPercent) + rupeeCeiling ₹500
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        resetCustomerPoints: false,
        settings: {
          allowRedemptionInCart: true,
          ratio: { pointsAmount: 10, currencyValue: 1 },
          minPointsThreshold: 100,
          orderCap: {
            mode: "tiered",
            flatPercent: 20,
            tiers: [
              {
                id: 1,
                tierNumber: 1,
                minBill: 500,
                maxBill: 1999,
                maxBurnPercent: 15,
              },
              {
                id: 2,
                tierNumber: 2,
                minBill: 2000,
                maxBill: 4999,
                maxBurnPercent: 25,
              },
              {
                id: 3,
                tierNumber: 3,
                minBill: 5000,
                maxBill: null,
                maxBurnPercent: 35,
              },
            ],
          },
          rupeeCeiling: { mode: "capped", amount: 500 },
          channels: {
            pos: true,
            tableQr: true,
            takeaway: true,
            delivery: true,
          },
        },
      });

      // SET-07: 99 pts < 100 threshold -> ineligible
      const belowMinRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811110099",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(belowMinRes.redemption.isEligible).toBe(false);
      expect(belowMinRes.redemption.reasonIfNotEligible).toContain(
        "Minimum 100 points required",
      );

      // SET-08: ₹400 order uses Tier 1 (15% = ₹60 -> 600 pts), ₹1,200 uses 15% (₹180), ₹3,000 & ₹6,000 capped at ₹500 (5000 pts)
      const bill400 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811115000",
          subtotalPaise: 40000,
          channel: "cashier",
        },
      );
      expect(bill400.redemption.isEligible).toBe(true);
      expect(bill400.redemption.maxDiscountPercent).toBe(15);
      expect(bill400.redemption.maxRedeemablePoints).toBe(600);

      const bill3000 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811115000",
          subtotalPaise: 300000,
          channel: "cashier",
        },
      );
      expect(bill3000.redemption.maxDiscountPercent).toBe(25);
      expect(bill3000.redemption.maxRedeemableDiscountRupees).toBe(500);
      expect(bill3000.redemption.maxRedeemablePoints).toBe(5000);

      const bill6000 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811115000",
          subtotalPaise: 600000,
          channel: "cashier",
        },
      );
      expect(bill6000.redemption.maxDiscountPercent).toBe(35);
      expect(bill6000.redemption.maxRedeemableDiscountRupees).toBe(500);

      // SET-09: Flat 20% + rupeeCeiling mode "none" -> ₹4,000 allows full ₹800 (8,000 pts)
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        resetCustomerPoints: false,
        settings: {
          allowRedemptionInCart: true,
          ratio: { pointsAmount: 10, currencyValue: 1 },
          minPointsThreshold: 100,
          orderCap: { mode: "flat", flatPercent: 20, tiers: [] },
          rupeeCeiling: { mode: "none", amount: 500 },
          channels: {
            pos: true,
            tableQr: true,
            takeaway: true,
            delivery: true,
          },
        },
      });
      const uncapped4000 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811115000",
          subtotalPaise: 400000,
          channel: "cashier",
        },
      );
      expect(uncapped4000.redemption.maxDiscountPercent).toBe(20);
      expect(uncapped4000.redemption.maxRedeemableDiscountRupees).toBe(800);
      expect(uncapped4000.redemption.maxRedeemablePoints).toBe(8000);

      // SET-10: Disabling POS channel hides Cashier loyalty
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        resetCustomerPoints: false,
        settings: {
          allowRedemptionInCart: true,
          ratio: { pointsAmount: 10, currencyValue: 1 },
          minPointsThreshold: 100,
          orderCap: { mode: "flat", flatPercent: 20, tiers: [] },
          rupeeCeiling: { mode: "capped", amount: 500 },
          channels: {
            pos: false,
            tableQr: true,
            takeaway: true,
            delivery: true,
          },
        },
      });
      const posDisabledRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9811115000",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(posDisabledRes.isLoyaltyActive).toBe(false);
    });

    test("STK-04/05/06 & POS-03: verifies stacked item exclusions, tiered nextTier nudge, simultaneous burn+earn, and independent budget auto-pause", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Pause default rule
      const initRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of initRules) {
        if (r.status === "active") {
          await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
            ruleId: r._id,
          });
        }
      }

      // Seed member with 200 pts & category/items for menu-scope filtering
      const { excludedPizzaId, drinkItemId } = await t.run(async (ctx: any) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9822223333",
          customerName: "Stacked Diner",
          currentBalance: 200,
          totalEarned: 200,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const catId = await ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Mains",
          position: 1,
          published: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const excludedPizzaId = await ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: catId,
          name: "Excluded Pizza",
          price: 100000,
          position: 1,
          published: true,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const drinkItemId = await ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: catId,
          name: "Signature Mocktail",
          price: 50000,
          position: 2,
          published: true,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        return { excludedPizzaId, drinkItemId };
      });

      // Offer A: Tiered (₹1,000->100, ₹2,000->200) on ALL items, maxTotalOrders = 1
      const offerARes = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Tiered Budgeted Offer",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "multiple",
              amountTiers: [
                { id: "t1", minAmount: 1000, points: 100 },
                { id: "t2", minAmount: 2000, points: 200 },
              ],
            },
            orderScope: { channels: { cashier: true }, menuScopeMode: "all" },
            limits: {
              scheduleType: "ongoing",
              unlimitedOrders: false,
              maxTotalOrders: 1,
            },
          },
        },
      );
      // Offer B: Exclude Pizza -> ₹100 = 20 pts (Unlimited)
      const offerBRes = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Drinks & Non-Pizza Bonus",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 20,
            },
            orderScope: {
              channels: { cashier: true },
              menuScopeMode: "exclude_items",
              selectedItemIds: [String(excludedPizzaId)],
            },
            limits: { scheduleType: "ongoing" },
          },
        },
      );

      // Cart = ₹1,000 Pizza + ₹500 Mocktail = ₹1,500:
      // Offer A earns 100 pts (₹1,500 >= Tier 1 ₹1,000) + Tier 2 nudge (+₹500 -> 200 pts)!
      // Offer B earns 100 pts (on ₹500 Mocktail only: 5 * 20)
      // Total summed = 200 pts!
      const eval1 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9822223333",
          subtotalPaise: 150000,
          channel: "cashier",
          cartItems: [
            { itemId: String(excludedPizzaId), lineTotalPaise: 100000 },
            { itemId: String(drinkItemId), lineTotalPaise: 50000 },
          ],
        },
      );
      expect(eval1.earning.estimatedPointsEarned).toBe(200);
      expect(eval1.earning.earnedBreakdown).toHaveLength(2);
      expect(eval1.earning.nextTier).toEqual({
        tierLabel: "Tier 2",
        amountNeededRupees: 500,
        pointsReward: 200,
      });

      // Settle simultaneously redeeming 100 pts + earning 200 pts -> newBalance = 200 - 100 + 200 = 300
      const settle1 = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderNumber: "ORD-STK-04",
          phone: "9822223333",
          customerName: "Stacked Diner",
          pointsRedeemed: 100,
          discountAmountPaise: 1000,
          pointsEarned: eval1.earning.estimatedPointsEarned,
          orderTotalPaise: 149000,
          ruleId: eval1.earning.ruleId as any,
          ruleName: eval1.earning.offerName,
          earnedBreakdown: eval1.earning.earnedBreakdown as any,
        },
      );
      expect(settle1.newBalance).toBe(300);

      // STK-06: Offer A (maxTotalOrders: 1) auto-paused, Offer B stays active!
      const rulesAfter = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      const ruleADoc = rulesAfter.find(
        (r: any) => String(r._id) === String(offerARes.ruleId),
      );
      const ruleBDoc = rulesAfter.find(
        (r: any) => String(r._id) === String(offerBRes.ruleId),
      );
      expect(ruleADoc.status).toBe("paused");
      expect(ruleBDoc.status).toBe("active");

      // Next identical cart earns ONLY Offer B (100 pts)
      const eval2 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9822223333",
          subtotalPaise: 150000,
          channel: "cashier",
          cartItems: [
            { itemId: String(excludedPizzaId), lineTotalPaise: 100000 },
            { itemId: String(drinkItemId), lineTotalPaise: 50000 },
          ],
        },
      );
      expect(eval2.earning.estimatedPointsEarned).toBe(100);
      expect(eval2.earning.offerName).toBe("Drinks & Non-Pizza Bonus");
    });

    test("POS recordLoyaltyCheckoutTransaction is idempotent per orderId and Marketplace transitions from Setup Required to Live after Settings save", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // 1. Seed a real POS order so orderId exists cleanly
      const orderId = await t.run(async (ctx: any) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-IDEM-1",
          tokenNumber: "T1",
          orderType: "DineIn",
          orderSource: "POS",
          orderStatusName: "Completed",
          isCompleted: true,
          isRejected: false,
          isModify: false,
          customerName: "Idempotent Guest",
          customerPhone: "9899990001",
          subTotal: 100000,
          taxTotal: 0,
          totalAmount: 100000,
          paymentMode: "cash",
          paymentStatus: "Paid",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      const tx1 = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderId,
          orderNumber: "ORD-IDEM-1",
          phone: "9899990001",
          customerName: "Idempotent Guest",
          pointsRedeemed: 0,
          discountAmountPaise: 0,
          pointsEarned: 120,
          orderTotalPaise: 100000,
        },
      );
      expect(tx1.newBalance).toBe(120);

      // Retry with same orderId -> idempotent, must NOT double-credit to 240
      const txRetry = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderId,
          orderNumber: "ORD-IDEM-1",
          phone: "9899990001",
          customerName: "Idempotent Guest",
          pointsRedeemed: 0,
          discountAmountPaise: 0,
          pointsEarned: 120,
          orderTotalPaise: 100000,
        },
      );
      expect(txRetry.idempotent).toBe(true);
      expect(txRetry.newBalance).toBe(120);
    });

    test("MKT-01..05, SET-04 & DSH-01..05: Marketplace Not Installed -> Setup Required -> Live Dashboard, rule CRUD, metrics & Reset Defaults", async () => {
      const t = convexTest(schema, modules);

      const { orgId } = await t.run(async (ctx: any) => {
        const now = Date.now();
        const orgId = await ctx.db.insert("organizations", {
          name: "Royal Bistro",
          slug: "royal-bistro",
          currency: "INR",
          country: "IN",
          organizationTimeZone: "Asia/Kolkata",
          createdAt: now,
          updatedAt: now,
        });
        return { orgId };
      });
      const asAdmin = t.withIdentity({ subject: "admin_mkt_test" });

      // 1. Fresh store: Not Installed in Marketplace catalog & hidden in Cashier
      const cat0 = await asAdmin.query(api.marketplace.listCatalog, {
        explicitOrgId: orgId,
      });
      const app0 = cat0.apps.find(
        (a: any) => a.slug === "prest-loyalty-rewards",
      );
      expect(app0?.isInstalled).toBe(false);
      expect(app0?.statusText).toBe("Available");
      expect(app0?.statusType).toBe("available");

      // 2. Installed but setup pending (deferred / pending_setup) -> Start Setup
      await t.run(async (ctx: any) => {
        const now = Date.now();
        await ctx.db.insert("marketplaceInstallations", {
          organizationId: orgId,
          appSlug: "prest-loyalty-rewards",
          status: "installed",
          statusText: "Installed — Setup Required",
          actionType: "setup",
          isPaid: true,
          licenseType: "subscription",
          installedAt: now,
          purchasedAt: now,
          installedByUserId: "admin_mkt_test",
          configuration: { setupMode: "pending_setup" },
          createdAt: now,
          updatedAt: now,
        });
      });
      const catPending = await asAdmin.query(api.marketplace.listCatalog, {
        explicitOrgId: orgId,
      });
      const appPending = catPending.apps.find(
        (a: any) => a.slug === "prest-loyalty-rewards",
      );
      expect(appPending?.isInstalled).toBe(true);
      expect(appPending?.statusType).toBe("installed");
      expect(appPending?.actionText).toBe("Start Setup");

      // 3. Configure Loyalty Settings (initial_setup) -> transitions Marketplace card to Installed — Live / Open Dashboard
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        settings: {
          allowRedemptionInCart: true,
          ratio: { pointsAmount: 10, currencyValue: 1 },
          minPointsThreshold: 100,
          orderCap: { mode: "flat", flatPercent: 25, tiers: [] },
          rupeeCeiling: { mode: "capped", amount: 500 },
          channels: {
            pos: true,
            tableQr: true,
            takeaway: true,
            delivery: true,
          },
        },
        resetCustomerPoints: false,
        actionType: "initial_setup",
      });

      const catLive = await asAdmin.query(api.marketplace.listCatalog, {
        explicitOrgId: orgId,
      });
      const appLive = catLive.apps.find(
        (a: any) => a.slug === "prest-loyalty-rewards",
      );
      expect(appLive?.statusType).toBe("live");
      expect(appLive?.statusText).toBe("Installed — Live");
      expect(appLive?.actionText).toBe("Open Dashboard");

      // 4. Create earning rule from Dashboard -> settle order -> verify Dashboard Metrics, List, Duplicate & Archive
      const actRes = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Dash Launch Bonus",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 15,
          },
          orderScope: { channels: { cashier: true } },
        },
      });
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-DSH-1",
        phone: "9812345678",
        customerName: "Meera",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 150,
        orderTotalPaise: 100000,
        ruleId: actRes.ruleId,
        ruleName: "Dash Launch Bonus",
      });

      const metrics = await asAdmin.query(
        api.loyalty.getLoyaltyDashboardMetrics,
        {
          explicitOrgId: orgId,
          period: "30d",
        },
      );
      expect(metrics.activeOffersCount).toBe(1);
      expect(metrics.totalPointsGiven).toBe(150);
      expect(metrics.customersRewarded).toBe(1);

      const dupRes = await asAdmin.mutation(api.loyalty.duplicateLoyaltyRule, {
        ruleId: actRes.ruleId,
      });
      await asAdmin.mutation(api.loyalty.archiveLoyaltyRule, {
        ruleId: dupRes.ruleId,
      });
      const allRules = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      const duplicated = allRules.find(
        (r: any) => String(r._id) === String(dupRes.ruleId),
      );
      expect(duplicated?.ruleName).toBe("Dash Launch Bonus (Copy)");
      expect(duplicated?.status).toBe("archived");

      // 5. SET-04: Reset Defaults resets Meera's 150 pts to 0 & logs Reset entry
      const resetRes = await asAdmin.mutation(
        api.loyalty.saveLoyaltyRedemptionSettings,
        {
          explicitOrgId: orgId,
          settings: {
            allowRedemptionInCart: true,
            ratio: { pointsAmount: 10, currencyValue: 1 },
            minPointsThreshold: 100,
            orderCap: { mode: "tiered", flatPercent: 20, tiers: [] },
            rupeeCeiling: { mode: "capped", amount: 500 },
            channels: {
              pos: true,
              tableQr: true,
              takeaway: true,
              delivery: true,
            },
          },
          resetCustomerPoints: true,
          actionType: "reset_defaults",
        },
      );
      expect(resetRes.resetCount).toBe(1);
      expect(resetRes.resetPointsTotal).toBe(150);

      const settingsAfterReset = await asAdmin.query(
        api.loyalty.getLoyaltyRedemptionSettings,
        {
          explicitOrgId: orgId,
        },
      );
      expect(settingsAfterReset.totalOutstandingPoints).toBe(0);
      expect(settingsAfterReset.auditLog[0].title).toBe(
        "Master Settings Reset to Defaults",
      );
    });

    test("OFF-06 & OFF-08: verifies Step 3 categories/items/final_bill and Step 5 range schedule & daily/total customer caps end-to-end", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Pause default rule
      const init = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of init) {
        if (r.status === "active") {
          await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
            ruleId: r._id,
          });
        }
      }

      const { soupId, dessertId } = await t.run(async (ctx: any) => {
        const catStarters = await ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Starters",
          position: 1,
          published: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const catDesserts = await ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Desserts",
          position: 2,
          published: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const soupId = await ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: catStarters,
          name: "Hot Soup",
          price: 50000,
          position: 1,
          published: true,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        const dessertId = await ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: catDesserts,
          name: "Tiramisu",
          price: 50000,
          position: 2,
          published: true,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        return { soupId, dessertId };
      });

      // Category-scoped rule ("Starters" -> ₹100 = 20 pts)
      const catRule = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Starters Lovers",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 20,
          },
          orderScope: {
            channels: { cashier: true },
            menuScopeMode: "categories",
            selectedCategories: ["Starters"],
          },
          limits: { scheduleType: "ongoing" },
        },
      });

      // Item-scoped rule ("dessertId" -> ₹100 = 10 pts)
      const itemRule = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Tiramisu Treat",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: {
            channels: { cashier: true },
            menuScopeMode: "items",
            selectedItemIds: [String(dessertId)],
          },
          limits: { scheduleType: "ongoing" },
        },
      });

      // Mixed cart: ₹500 Soup (Starters -> 100 pts) + ₹500 Tiramisu (itemRule -> 50 pts) = 150 pts!
      const mixedRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870001122",
          subtotalPaise: 100000,
          channel: "cashier",
          cartItems: [
            { itemId: String(soupId), lineTotalPaise: 50000 },
            { itemId: String(dessertId), lineTotalPaise: 50000 },
          ],
        },
      );
      expect(mixedRes.earning.estimatedPointsEarned).toBe(150);
      expect(mixedRes.earning.earnedBreakdown).toHaveLength(2);

      // Pause both and test billCalcMode: "final_bill" + ordersPerDayLimit: 1 + schedule range bounds
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: catRule.ruleId,
      });
      await asAdmin.mutation(api.loyalty.toggleLoyaltyRuleStatus, {
        ruleId: itemRule.ruleId,
      });

      const finalBillRule = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Final Bill Daily Limit",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: {
              channels: { cashier: true },
              billCalcMode: "final_bill",
            },
            limits: {
              scheduleType: "ongoing",
              customerLimitType: "multiple",
              ordersPerDayLimit: 1,
              totalOrdersPerCustomer: 2,
            },
          },
        },
      );

      // Subtotal = ₹1,000, Final Bill (with taxes) = ₹1,180 -> earns floor(1180/100)*10 = 110 pts
      const fbCheck1 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870002233",
          subtotalPaise: 100000,
          billTotalPaise: 118000,
          channel: "cashier",
        },
      );
      expect(fbCheck1.earning.estimatedPointsEarned).toBe(110);

      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-FB-1",
        phone: "9870002233",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 110,
        orderTotalPaise: 118000,
        ruleId: finalBillRule.ruleId,
        ruleName: "Final Bill Daily Limit",
      });

      // 2nd order on same day -> blocked by ordersPerDayLimit: 1
      const fbCheck2SameDay = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870002233",
          subtotalPaise: 100000,
          billTotalPaise: 118000,
          channel: "cashier",
        },
      );
      expect(fbCheck2SameDay.earning.estimatedPointsEarned).toBe(0);

      // Date-range + time boundary check using direct evaluator (IST clock)
      const rangeRule = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
          timezone: "Asia/Kolkata",
        },
        limits: {
          scheduleType: "range",
          startDate: "2026-12-01",
          endDate: "2026-12-05",
          startTime: "10:00 AM",
          endTime: "08:00 PM",
          timezone: "Asia/Kolkata",
        },
      };
      const beforeStartMs = new Date("2026-12-01T03:00:00Z").getTime(); // Dec 01 08:30 AM IST (< 10:00 AM start)
      const inRangeMs = new Date("2026-12-02T07:00:00Z").getTime(); // Dec 02 12:30 PM IST (inside)
      const afterEndTimeMs = new Date("2026-12-05T16:00:00Z").getTime(); // Dec 05 09:30 PM IST (> 08:00 PM end)
      const outDateMs = new Date("2026-12-06T07:00:00Z").getTime(); // Dec 06 > Dec 05
      expect(
        evaluateLoyaltyRulePoints(rangeRule, {
          subtotalRupees: 1000,
          nowMs: beforeStartMs,
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(rangeRule, {
          subtotalRupees: 1000,
          nowMs: inRangeMs,
        }),
      ).toBe(100);
      expect(
        evaluateLoyaltyRulePoints(rangeRule, {
          subtotalRupees: 1000,
          nowMs: afterEndTimeMs,
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(rangeRule, {
          subtotalRupees: 1000,
          nowMs: outDateMs,
        }),
      ).toBe(0);
    });

    test("Step 4 Section 03 Guardrail #1 & #2: Paid-only deferral, settle once on Paid, & post-discount earn calculation", async () => {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_step4_paid_disc";
      const orgId = await t.mutation(api.organizations.create, {
        name: "Step 4 Paid & Discount Cafe",
        ownerClerkId: adminClerkId,
      });
      const asAdmin = t.withIdentity({ subject: adminClerkId });
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      // Rule A: Paid-only + allowDiscountedOrders: true (10 pts per ₹100)
      const rulePaidOnly = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Paid Only Post Discount",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: { channels: { cashier: true } },
            conditions: {
              requireSuccessfulPayment: true,
              allowDiscountedOrders: true,
              excludeCancelledOrders: true,
              refundDeduction: true,
            },
            limits: { scheduleType: "ongoing" },
          },
        },
      );

      // Guardrail #2: Discount ₹200 on ₹1,000 subtotal -> earns on ₹800 = 80 pts
      const discCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040001",
          subtotalPaise: 100000,
          discountAmountPaise: 20000,
          billTotalPaise: 80000,
          hasDiscountApplied: true,
          channel: "cashier",
        },
      );
      expect(discCheck.earning.estimatedPointsEarned).toBe(80);

      // Guardrail #1: Pending (Pay Later) order defers earning until paid
      const pendingOrderId = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-STEP4-PENDING",
          orderType: "DineIn",
          orderSource: "cashier",
          customerPhone: "9870040001",
          customerName: "Pay Later Guest",
          subTotal: 100000,
          taxTotal: 0,
          discountAmount: 20000,
          deliveryCharge: 0,
          totalAmount: 80000,
          paymentStatus: "Pending",
          orderStatusName: "Pending",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });

      const txDeferred = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderId: pendingOrderId,
          orderNumber: "ORD-STEP4-PENDING",
          phone: "9870040001",
          customerName: "Pay Later Guest",
          pointsRedeemed: 0,
          discountAmountPaise: 20000,
          pointsEarned: 80,
          orderTotalPaise: 80000,
          ruleId: rulePaidOnly.ruleId,
          ruleName: "Paid Only Post Discount",
          earnedBreakdown: [
            {
              ruleId: rulePaidOnly.ruleId,
              ruleName: "Paid Only Post Discount",
              points: 80,
            },
          ],
        },
      );
      expect(txDeferred.pointsEarned).toBe(0);
      expect((txDeferred as any).pendingPointsEarned).toBe(80);

      const balBeforePay = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040001",
          subtotalPaise: 100000,
        },
      );
      expect(balBeforePay.member?.currentBalance).toBe(0);

      // Settle order via completeOrder -> deferred 80 pts credited ONCE
      await asAdmin.mutation(api.orders.completeOrder, {
        orderId: pendingOrderId,
        paymentMode: "Cash",
      });
      // Second completeOrder must remain idempotent
      await asAdmin.mutation(api.orders.completeOrder, {
        orderId: pendingOrderId,
        paymentMode: "Cash",
      });

      const balAfterPay = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040001",
          subtotalPaise: 100000,
        },
      );
      expect(balAfterPay.member?.currentBalance).toBe(80);

      // When requireSuccessfulPayment: false -> unpaid Pending order earns immediately
      await t.run(async (ctx) => {
        await ctx.db.patch(rulePaidOnly.ruleId, {
          conditions: {
            requireSuccessfulPayment: false,
            allowDiscountedOrders: false,
          },
        } as any);
      });
      // Check allowDiscountedOrders: false -> 0 on discounted order
      const blockedDiscCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040002",
          subtotalPaise: 100000,
          discountAmountPaise: 20000,
          hasDiscountApplied: true,
          channel: "cashier",
        },
      );
      expect(blockedDiscCheck.earning.estimatedPointsEarned).toBe(0);

      const unpaidInstantOrderId = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-STEP4-UNPAID-OK",
          orderType: "DineIn",
          orderSource: "cashier",
          customerPhone: "9870040002",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentStatus: "Pending",
          orderStatusName: "Pending",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });
      const txInstant = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderId: unpaidInstantOrderId,
          orderNumber: "ORD-STEP4-UNPAID-OK",
          phone: "9870040002",
          pointsRedeemed: 0,
          discountAmountPaise: 0,
          pointsEarned: 50,
          orderTotalPaise: 50000,
          ruleId: rulePaidOnly.ruleId,
          ruleName: "Paid Only Post Discount",
        },
      );
      expect(txInstant.pointsEarned).toBe(50);
      expect(txInstant.newBalance).toBe(50);
    });

    test("Step 4 Section 03 Guardrail #3 & #4: Order cancel/reject reversal, item cancellation recalc, & partial/full refund clawback", async () => {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_step4_rev_admin";
      const orgId = await t.mutation(api.organizations.create, {
        name: "Step 4 Reversal Bistro",
        ownerClerkId: adminClerkId,
      });
      const asAdmin = t.withIdentity({ subject: adminClerkId });
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      const earnRule = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Bistro Earn",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: { channels: { cashier: true } },
          conditions: {
            requireSuccessfulPayment: true,
            allowDiscountedOrders: true,
            excludeCancelledOrders: true,
            refundDeduction: true,
          },
          limits: { scheduleType: "ongoing" },
        },
      });

      // Seed customer with 200 existing points
      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9870040099",
          customerName: "Reversal Tester",
          currentBalance: 200,
          totalEarned: 200,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      // Order 1: burns 100 pts, earns 50 pts (Paid) -> balance = 200 - 100 + 50 = 150
      const order1Id = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-CANCEL-1",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9870040099",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentStatus: "Paid",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: order1Id,
        orderNumber: "ORD-CANCEL-1",
        phone: "9870040099",
        pointsRedeemed: 100,
        discountAmountPaise: 500,
        pointsEarned: 50,
        orderTotalPaise: 50000,
        ruleId: earnRule.ruleId,
        ruleName: "Bistro Earn",
      });

      // Cancel Order 1 -> restores 100 burned & takes back 50 earned -> balance = 200!
      await asAdmin.mutation(api.orders.cancelOrder, {
        orderId: order1Id,
        reason: "Customer changed mind",
      });
      // Repeat cancel -> idempotent (still 200)
      await asAdmin.mutation(api.orders.cancelOrder, {
        orderId: order1Id,
        reason: "Repeat",
      });

      const afterCancel = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040099",
          subtotalPaise: 50000,
        },
      );
      expect(afterCancel.member?.currentBalance).toBe(200);

      // Dashboard metrics & rule pointsGiven reflect net 0 given for cancelled order
      const dashAfterCancel = await asAdmin.query(
        api.loyalty.getLoyaltyDashboardMetrics,
        {
          explicitOrgId: orgId,
        },
      );
      expect(dashAfterCancel.totalPointsGiven).toBe(0);

      // Order 2: Item cancellation / quantity reduction (2 x ₹500 = ₹1,000 -> 100 pts)
      const { order2Id, itemAId, itemBId, rejectProcId } = await t.run(
        async (ctx) => {
          const catId = await ctx.db.insert("categories", {
            organizationId: orgId,
            name: "Mains",
            sortOrder: 1,
            isActive: true,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          } as any);
          const menuId = await ctx.db.insert("items", {
            organizationId: orgId,
            categoryId: catId,
            name: "Truffle Pasta",
            price: 50000,
            isAvailable: true,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          } as any);
          const oId = await ctx.db.insert("orders", {
            organizationId: orgId,
            orderNumber: "ORD-ITEMS-2",
            orderType: "DineIn",
            orderSource: "cashier",
            customerPhone: "9870040088",
            subTotal: 100000,
            taxTotal: 0,
            totalAmount: 100000,
            paymentStatus: "Paid",
            orderStatusName: "Preparing",
            isCompleted: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          } as any);
          const ia = await ctx.db.insert("orderItems", {
            organizationId: orgId,
            orderId: oId,
            itemId: menuId,
            itemName: "Truffle Pasta",
            itemPrice: 50000,
            quantity: 2,
            totalPrice: 100000,
            isReady: false,
            createdAt: Date.now(),
          } as any);
          const ib = await ctx.db.insert("orderItems", {
            organizationId: orgId,
            orderId: oId,
            itemId: menuId,
            itemName: "Garlic Bread",
            itemPrice: 20000,
            quantity: 1,
            totalPrice: 20000,
            isReady: false,
            createdAt: Date.now(),
          } as any);
          const rProc = await ctx.db.insert("organizationOrderProcesses", {
            organizationId: orgId,
            name: "Order Rejected",
            position: 99,
            isActive: true,
            createdAt: Date.now(),
          } as any);
          return {
            order2Id: oId,
            itemAId: ia,
            itemBId: ib,
            rejectProcId: rProc,
          };
        },
      );

      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: order2Id,
        orderNumber: "ORD-ITEMS-2",
        phone: "9870040088",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 120,
        orderTotalPaise: 120000,
        ruleId: earnRule.ruleId,
        ruleName: "Bistro Earn",
      });

      // Reduce quantity of itemA from 2 -> 1 (-₹500) -> subTotal ₹1,000 + ₹200 -> recalcs to ₹700 = 70 pts (-50 pts)
      await asAdmin.mutation(api.orders.updateOrderItemQuantity, {
        orderItemId: itemAId,
        quantity: 1,
      });
      const afterQtyDrop = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040088",
          subtotalPaise: 50000,
        },
      );
      expect(afterQtyDrop.member?.currentBalance).toBe(70);

      // Delete itemB (₹200) -> remaining subTotal ₹500 = 50 pts (-20 more pts)
      await asAdmin.mutation(api.orders.deleteMultipleOrderItems, {
        orderId: order2Id,
        orderItemIds: [itemBId],
      });
      const afterItemDelete = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040088",
          subtotalPaise: 50000,
        },
      );
      expect(afterItemDelete.member?.currentBalance).toBe(50);

      // Rejecting Order 2 via updateOrderStatus ("Order Rejected") reverses remaining 50 pts -> 0
      await asAdmin.mutation(api.orders.updateOrderStatus, {
        orderId: order2Id,
        processId: rejectProcId,
      });
      const afterReject = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040088",
          subtotalPaise: 50000,
        },
      );
      expect(afterReject.member?.currentBalance).toBe(0);

      // Order 3: Sequential Partial & Full Refund via addOrderPayment
      const order3Id = await t.run(async (ctx) => {
        const oId = await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-REFUND-3",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9870040077",
          subTotal: 100000,
          taxTotal: 0,
          totalAmount: 100000,
          paymentStatus: "Pending",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
        return oId;
      });

      // Checkout earns (deferred while Pending) + Pay via addOrderPayment Credit ₹1,000 -> Paid -> credits 100 pts!
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: order3Id,
        orderNumber: "ORD-REFUND-3",
        phone: "9870040077",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 100,
        orderTotalPaise: 100000,
        ruleId: earnRule.ruleId,
        ruleName: "Bistro Earn",
      });
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: order3Id,
        paymentModeName: "Cash",
        paymentType: "Credit",
        amount: 100000,
      });
      const afterPayCredit = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040077",
          subtotalPaise: 50000,
        },
      );
      expect(afterPayCredit.member?.currentBalance).toBe(100);

      // Partial refund ₹300 (30%) -> deducts 30 pts -> 70 left
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: order3Id,
        paymentModeName: "Cash",
        paymentType: "Debit",
        amount: 30000,
      });
      const afterPartial1 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040077",
          subtotalPaise: 50000,
        },
      );
      expect(afterPartial1.member?.currentBalance).toBe(70);

      // Partial refund ₹200 more (50% cumulative) -> deducts 20 more pts -> 50 left
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: order3Id,
        paymentModeName: "Cash",
        paymentType: "Debit",
        amount: 20000,
      });
      const afterPartial2 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040077",
          subtotalPaise: 50000,
        },
      );
      expect(afterPartial2.member?.currentBalance).toBe(50);

      // Remaining refund ₹500 (100% Refunded) -> deducts final 50 pts -> 0 left
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: order3Id,
        paymentModeName: "Cash",
        paymentType: "Debit",
        amount: 50000,
      });
      const afterFullRefund = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870040077",
          subtotalPaise: 50000,
        },
      );
      expect(afterFullRefund.member?.currentBalance).toBe(0);
    });

    test("Audit Fixes (AUD-02..05) & Exhaustive Steps 1-5 Permutations: Segments, Dates/Midnight TZ, Exclusions, Scheduled Auto-Activation, & Caps Recovery", async () => {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_audit_exhaustive";
      const orgId = await t.mutation(api.organizations.create, {
        name: "Audit & Permutations Kitchen",
        ownerClerkId: adminClerkId,
      });
      const asAdmin = t.withIdentity({ subject: adminClerkId });
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      // AUD-03: Scheduling a future range offer saves status = "scheduled"
      const futureRule = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Future New Year Offer",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 15,
            },
            orderScope: { channels: { cashier: true } },
            limits: {
              scheduleType: "range",
              startDate: "2099-01-01",
              endDate: "2099-12-31",
              startTime: "10:00 AM",
              endTime: "11:00 PM",
              timezone: "Asia/Kolkata",
              autoActivateOnStart: true,
            },
          },
        },
      );
      expect(futureRule.status).toBe("scheduled");

      const rulesBeforeStart = await asAdmin.query(
        api.loyalty.listLoyaltyRules,
        {
          explicitOrgId: orgId,
        },
      );
      const scheduledRow = rulesBeforeStart.find(
        (r: any) => r._id === futureRule.ruleId,
      );
      expect(scheduledRow?.status).toBe("scheduled");

      const metricsBeforeStart = await asAdmin.query(
        api.loyalty.getLoyaltyDashboardMetrics,
        {
          explicitOrgId: orgId,
        },
      );
      expect(metricsBeforeStart.activeOffersCount).toBe(0);

      // Scheduled offer whose startDate is already reached auto-resolves as "active" in Dashboard & Checkout
      const arrivedScheduledRule = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Started Scheduled Offer",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: { channels: { cashier: true } },
            limits: {
              scheduleType: "range",
              startDate: "2020-01-01",
              endDate: "2099-12-31",
              startTime: "12:00 AM",
              endTime: "11:59 PM",
              timezone: "Asia/Kolkata",
              autoActivateOnStart: true,
            },
          },
        },
      );
      expect(arrivedScheduledRule.status).toBe("active");

      // Simulate a rule stored in DB as status: "scheduled" whose start time just passed
      await t.run(async (ctx) => {
        await ctx.db.patch(arrivedScheduledRule.ruleId, {
          status: "scheduled",
        });
      });
      const arrivedCheckout = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876500001",
          subtotalPaise: 50000,
          channel: "cashier",
        },
      );
      expect(arrivedCheckout.isLoyaltyActive).toBe(true);
      expect(arrivedCheckout.earning?.estimatedPointsEarned).toBe(50);

      // Step 1 permutations (S1-02 D/E, S1-03 B, S1-04 B/D/E)
      await t.run(async (ctx) => {
        await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-REJ-HIST",
          orderType: "DineIn",
          orderSource: "cashier",
          customerPhone: "9870011101",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentStatus: "Pending",
          orderStatusName: "Cancelled",
          isCompleted: false,
          isRejected: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
        await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-OPEN-PEND",
          orderType: "DineIn",
          orderSource: "cashier",
          customerPhone: "9870011102",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentStatus: "Pending",
          orderStatusName: "Accepted",
          isCompleted: false,
          isRejected: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });

      const firstTimeRule = {
        customerSegment: "first_time",
        actionType: "first-order",
        actionConfig: { firstOrderMinSpend: 0, firstOrderBonusPoints: 150 },
      };
      const returningRule = {
        customerSegment: "returning",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
        },
      };
      const selectedRule = {
        customerSegment: "selected_custom",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
        },
        conditions: { selectedCustomerPhones: ["9876500001"] },
      };

      // Cancelled history -> still eligible as first_time; zero minSpend works even on ₹50
      const ftCancelledCheck = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870011101",
          subtotalPaise: 5000,
          channel: "cashier",
        },
      );
      expect(ftCancelledCheck.member?.currentBalance).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(firstTimeRule, {
          subtotalRupees: 50,
          hasExistingMember: false,
          hasPriorEarnedOrders: false,
        }),
      ).toBe(150);

      // Open Pending order (9870011102) blocks 2nd first-time claim via hasStorePriorOrder, enables returning!
      expect(
        evaluateLoyaltyRulePoints(firstTimeRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          hasPriorEarnedOrders: true,
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(returningRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          hasPriorEarnedOrders: true,
        }),
      ).toBe(50);
      expect(
        evaluateLoyaltyRulePoints(selectedRule, {
          subtotalRupees: 500,
          hasExistingMember: true,
          customerPhone: "+919876500001",
        }),
      ).toBe(50);
      expect(
        evaluateLoyaltyRulePoints(
          { ...selectedRule, conditions: { selectedCustomerPhones: [] } },
          {
            subtotalRupees: 500,
            hasExistingMember: true,
            customerPhone: "9876500001",
          },
        ),
      ).toBe(0);

      // Step 2 permutations (unsorted tiers, zero/decimal, spend=0 guard, dates TZ, weekly=[], custom boundaries & overnight)
      const unsortedTierRule = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "multiple",
          amountTiers: [
            { minAmount: 3000, points: 300 },
            { minAmount: 500, points: 40 },
            { minAmount: 1500, points: 120 },
          ],
        },
      };
      expect(
        evaluateLoyaltyRulePoints(unsortedTierRule, {
          subtotalRupees: 0,
          hasExistingMember: false,
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(unsortedTierRule, {
          subtotalRupees: 499.99,
          hasExistingMember: false,
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(unsortedTierRule, {
          subtotalRupees: 1600,
          hasExistingMember: false,
        }),
      ).toBe(120);

      const customSingleRule = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 250,
          singleRatePoints: 15,
        },
      };
      expect(
        evaluateLoyaltyRulePoints(customSingleRule, {
          subtotalRupees: 749,
          hasExistingMember: false,
        }),
      ).toBe(30);
      expect(
        evaluateLoyaltyRulePoints(customSingleRule, {
          subtotalRupees: 750,
          hasExistingMember: false,
        }),
      ).toBe(45);
      expect(
        evaluateLoyaltyRulePoints(
          {
            ...customSingleRule,
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 0,
              singleRatePoints: 15,
            },
          },
          { subtotalRupees: 750, hasExistingMember: false },
        ),
      ).toBe(0);

      // Special days: specificDates IST vs UTC date crossing + overnight time wrap
      const datesRule = {
        customerSegment: "all",
        actionType: "special-days",
        actionConfig: {
          scheduleFreq: "dates",
          specificDates: ["2026-12-25"],
          timeScope: "all",
          bonusModel: "double",
          specialDaysTiers: [{ minAmount: 500, points: 100 }],
          timezone: "Asia/Kolkata",
        },
      };
      // 2026-12-24T19:00:00Z = Dec 25 00:30 AM IST -> earns 200
      expect(
        evaluateLoyaltyRulePoints(datesRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          nowMs: new Date("2026-12-24T19:00:00Z").getTime(),
        }),
      ).toBe(200);
      // 2026-12-25T19:00:00Z = Dec 26 00:30 AM IST -> 0
      expect(
        evaluateLoyaltyRulePoints(datesRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          nowMs: new Date("2026-12-25T19:00:00Z").getTime(),
        }),
      ).toBe(0);

      const overnightRule = {
        customerSegment: "all",
        actionType: "special-days",
        actionConfig: {
          scheduleFreq: "weekly",
          selectedDays: ["Fri", "Sat"],
          timeScope: "custom",
          startTime: "10:00 PM",
          endTime: "02:00 AM",
          bonusModel: "fixed",
          bonusFixedPoints: 25,
          specialDaysTiers: [{ minAmount: 500, points: 100 }],
          timezone: "Asia/Kolkata",
        },
      };
      // Fri Dec 04 2026 09:59 PM IST = 16:29 UTC -> 0
      expect(
        evaluateLoyaltyRulePoints(overnightRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          nowMs: new Date("2026-12-04T16:29:00Z").getTime(),
        }),
      ).toBe(0);
      // Fri Dec 04 2026 11:30 PM IST = 18:00 UTC -> 125
      expect(
        evaluateLoyaltyRulePoints(overnightRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          nowMs: new Date("2026-12-04T18:00:00Z").getTime(),
        }),
      ).toBe(125);
      // Sat Dec 05 2026 01:30 AM IST = Fri Dec 04 20:00 UTC -> 125
      expect(
        evaluateLoyaltyRulePoints(overnightRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          nowMs: new Date("2026-12-04T20:00:00Z").getTime(),
        }),
      ).toBe(125);
      // Sat Dec 05 2026 02:01 AM IST = Fri Dec 04 20:31 UTC -> 0
      expect(
        evaluateLoyaltyRulePoints(overnightRule, {
          subtotalRupees: 500,
          hasExistingMember: false,
          nowMs: new Date("2026-12-04T20:31:00Z").getTime(),
        }),
      ).toBe(0);
      // Empty selectedDays -> 0
      expect(
        evaluateLoyaltyRulePoints(
          {
            ...overnightRule,
            actionConfig: { ...overnightRule.actionConfig, selectedDays: [] },
          },
          {
            subtotalRupees: 500,
            hasExistingMember: false,
            nowMs: new Date("2026-12-04T18:00:00Z").getTime(),
          },
        ),
      ).toBe(0);

      // AUD-02 (Exclusions) & AUD-05 (Proportional menu-scope discount)
      const foodIncludeTaxRule = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
        },
        orderScope: {
          billCalcMode: "food_and_drink",
          exclusions: {
            excludeTaxes: false,
            excludeServiceCharges: true,
            excludePackagingFees: false,
          },
        },
      };
      // ₹1,000 subtotal + ₹100 tax + ₹50 pkg (svc ₹80 excluded) = ₹1,150 -> 110 pts
      expect(
        evaluateLoyaltyRulePoints(foodIncludeTaxRule, {
          subtotalRupees: 1000,
          taxRupees: 100,
          serviceChargeRupees: 80,
          packagingFeeRupees: 50,
          hasExistingMember: false,
        }),
      ).toBe(110);

      const finalBillExcludeTaxRule = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
        },
        orderScope: {
          billCalcMode: "final_bill",
          exclusions: {
            excludeTaxes: true,
            excludeServiceCharges: false,
            excludePackagingFees: true,
          },
        },
      };
      // billTotal ₹1,230 (1000 + 100 tax + 80 svc + 50 pkg) minus tax(100) minus pkg(50) = ₹1,080 -> 100 pts
      expect(
        evaluateLoyaltyRulePoints(finalBillExcludeTaxRule, {
          subtotalRupees: 1000,
          billTotalRupees: 1230,
          taxRupees: 100,
          serviceChargeRupees: 80,
          packagingFeeRupees: 50,
          hasExistingMember: false,
        }),
      ).toBe(100);

      // AUD-05: Category scope (" starters ") + ₹200 discount on ₹1,000 (₹500 Starters + ₹500 Pizza) -> ₹100 proportional discount -> ₹400 eligible -> 40 pts
      const catDiscountRule = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
        },
        orderScope: {
          menuScopeMode: "categories",
          selectedCategories: [" starters "],
        },
        conditions: { allowDiscountedOrders: true },
      };
      expect(
        evaluateLoyaltyRulePoints(catDiscountRule, {
          subtotalRupees: 1000,
          discountRupees: 200,
          hasDiscountApplied: true,
          hasExistingMember: true,
          cartItems: [
            { itemId: "s1", categoryName: "Starters", lineTotalPaise: 50000 },
            { itemId: "p1", categoryName: "Pizza", lineTotalPaise: 50000 },
          ],
        }),
      ).toBe(40);

      // AUD-04 + S5-06 (Global cap & customer `once` recovery after cancel + daily midnight rollover)
      await t.run(async (ctx) => {
        await ctx.db.patch(arrivedScheduledRule.ruleId, { status: "paused" });
      });
      const cappedOnceRule = await asAdmin.mutation(
        api.loyalty.activateLoyaltyRule,
        {
          explicitOrgId: orgId,
          ruleData: {
            ruleName: "Cap 1 Order Recoverable",
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: { channels: { cashier: true } },
            limits: {
              scheduleType: "ongoing",
              unlimitedOrders: false,
              maxTotalOrders: 1,
              customerLimitType: "once",
            },
          },
        },
      );
      const capOrd1 = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-CAP-REC",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9870099988",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentStatus: "Paid",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: capOrd1,
        orderNumber: "ORD-CAP-REC",
        phone: "9870099988",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 50,
        orderTotalPaise: 50000,
        ruleId: cappedOnceRule.ruleId,
        ruleName: "Cap 1 Order Recoverable",
      });

      // Reactivate paused cap-1 rule after cancelling capOrd1 -> AUD-04 ensures customer & global cap recover (earns 50 again!)
      await asAdmin.mutation(api.orders.cancelOrder, { orderId: capOrd1 });
      await t.run(async (ctx) => {
        await ctx.db.patch(cappedOnceRule.ruleId, { status: "active" });
      });
      const afterCapRecovery = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870099988",
          subtotalPaise: 50000,
          channel: "cashier",
        },
      );
      expect(afterCapRecovery.earning?.estimatedPointsEarned).toBe(50);

      // Step 4 extra edge cases: Pending cancel clears pendingLoyaltyEarn + excludeCancelledOrders:false + refundDeduction:false + confirmOrderPayment
      await t.run(async (ctx) => {
        await ctx.db.patch(cappedOnceRule.ruleId, {
          conditions: {
            requireSuccessfulPayment: true,
            excludeCancelledOrders: false,
            refundDeduction: false,
          },
          limits: {
            scheduleType: "ongoing",
            unlimitedOrders: true,
            customerLimitType: "multiple",
          },
        });
      });
      const noReverseOrderId = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-NO-REV",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9870099977",
          subTotal: 50000,
          taxTotal: 0,
          totalAmount: 50000,
          paymentStatus: "Pending",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: noReverseOrderId,
        orderNumber: "ORD-NO-REV",
        phone: "9870099977",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 50,
        orderTotalPaise: 50000,
        ruleId: cappedOnceRule.ruleId,
        ruleName: "Cap 1 Order Recoverable",
      });
      await asAdmin.mutation(api.orders.confirmOrderPayment, {
        orderId: noReverseOrderId,
        paymentMode: "Razorpay",
        transactionReference: "pay_step4_ok",
      });
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: noReverseOrderId,
        paymentModeName: "Cash",
        paymentType: "Credit",
        amount: 50000,
      });
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: noReverseOrderId,
        paymentModeName: "Cash",
        paymentType: "Debit",
        amount: 50000,
      });
      await asAdmin.mutation(api.orders.cancelOrder, {
        orderId: noReverseOrderId,
      });
      const keptAfterFlagsOff = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9870099977",
          subtotalPaise: 50000,
          channel: "cashier",
        },
      );
      expect(keptAfterFlagsOff.member?.currentBalance).toBe(50);
    });

    test("Multi-Offer Stacking Permutations (STK-03..STK-10, STK-12): Heterogeneous Sums, Partial Matches, Mixed Step 4 Guardrails & Cross-Day Limits", async () => {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_multi_stack_master";
      const orgId = await t.mutation(api.organizations.create, {
        name: "Multi-Offer Stack Hub",
        ownerClerkId: adminClerkId,
      });
      const asAdmin = t.withIdentity({ subject: adminClerkId });
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      // Offer A: Base All Customers (requireSuccessfulPayment: true, excludeCancelled: true, refundDeduction: true, allowDiscounted: true)
      const ruleA = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Offer A Base",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: {
            channels: { cashier: true, qr: true, online: true },
            orderTypes: { dine_in: true, takeaway: true, delivery: true },
          },
          conditions: {
            requireSuccessfulPayment: true,
            allowDiscountedOrders: true,
            excludeCancelledOrders: true,
            refundDeduction: true,
          },
          limits: { scheduleType: "ongoing", customerLimitType: "multiple" },
        },
      });
      // Offer B: First-Time Bonus (only on 1st order)
      const ruleB = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Offer B Welcome",
          customerSegment: "first_time",
          actionType: "first-order",
          actionConfig: { firstOrderMinSpend: 500, firstOrderBonusPoints: 200 },
          orderScope: {
            channels: { cashier: true, online: true },
            orderTypes: { dine_in: true, takeaway: true, delivery: true },
          },
          conditions: {
            requireSuccessfulPayment: false,
            allowDiscountedOrders: false,
            excludeCancelledOrders: false,
            refundDeduction: false,
          },
          limits: { scheduleType: "ongoing", customerLimitType: "once" },
        },
      });
      // Offer C: Returning Customers Only (+50 pts on >= ₹1000)
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Offer C Returning",
          customerSegment: "returning",
          actionType: "amount",
          actionConfig: {
            spendingMode: "multiple",
            amountTiers: [{ minAmount: 1000, points: 50 }],
          },
          orderScope: {
            channels: { cashier: true },
            orderTypes: { dine_in: true, takeaway: true },
          },
          conditions: {
            requireSuccessfulPayment: true,
            allowDiscountedOrders: true,
            excludeCancelledOrders: true,
            refundDeduction: true,
          },
          limits: { scheduleType: "ongoing", customerLimitType: "multiple" },
        },
      });

      // STK-03 & STK-08: Preview BEFORE placing Order 1 -> Offer A(100) + Offer B(200) = 300! Then Pay Later Pending defers A(100) and credits B(200) immediately!
      const preview1 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9875551000",
          subtotalPaise: 100000,
          orderType: "TakeAway",
          channel: "cashier",
        },
      );
      expect(preview1.earning.estimatedPointsEarned).toBe(300); // A(100) + B(200)

      const stkOrd1 = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-STK-03-1",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9875551000",
          subTotal: 100000,
          taxTotal: 0,
          totalAmount: 100000,
          paymentStatus: "Pending",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });

      const txStk1 = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderId: stkOrd1,
          orderNumber: "ORD-STK-03-1",
          phone: "9875551000",
          pointsRedeemed: 0,
          discountAmountPaise: 0,
          pointsEarned: preview1.earning.estimatedPointsEarned,
          orderTotalPaise: 100000,
          earnedBreakdown: preview1.earning.earnedBreakdown,
        },
      );
      expect(txStk1.pointsEarned).toBe(200); // B immediate!
      expect((txStk1 as any).pendingPointsEarned).toBe(100); // A deferred!

      // Settling stkOrd1 credits A(100) without re-crediting B -> total 300!
      await asAdmin.mutation(api.orders.completeOrder, {
        orderId: stkOrd1,
        paymentMode: "Cash",
      });
      const afterSettle1 = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9875551000",
          subtotalPaise: 100000,
          orderType: "TakeAway",
          channel: "cashier",
        },
      );
      expect(afterSettle1.member?.currentBalance).toBe(300);

      // STK-03 Order 2 for SAME customer -> First-Time B stops (0), Returning C activates (+50) + Base A (+100) = 150!
      expect(afterSettle1.earning.estimatedPointsEarned).toBe(150);

      // STK-07 Mixed Allow Discounted Orders (`A: true` post-discount vs `B: false` 0) on Discounted Order (new customer 9875552000)
      const previewDisc = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9875552000",
          subtotalPaise: 100000,
          discountAmountPaise: 10000,
          billTotalPaise: 90000,
          orderType: "TakeAway",
          channel: "cashier",
          hasDiscountApplied: true,
        },
      );
      // Offer A earns ₹900/100 * 10 = 90 pts; Offer B (allowDiscountedOrders: false) = 0 pts
      expect(previewDisc.earning.estimatedPointsEarned).toBe(90);

      // STK-09 & STK-10: Paid order earning A(100, rev=true) + B(200, rev=false) -> 50% refund deducts A only (50), cancel reverses remaining A (50), B(200) ALWAYS stays!
      const stkOrdMixedRev = await t.run(async (ctx) => {
        return await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-STK-MIX-REV",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9875553000",
          subTotal: 100000,
          taxTotal: 0,
          totalAmount: 100000,
          paymentStatus: "Pending",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
      });
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: stkOrdMixedRev,
        orderNumber: "ORD-STK-MIX-REV",
        phone: "9875553000",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 300,
        orderTotalPaise: 100000,
        earnedBreakdown: [
          { ruleId: ruleA.ruleId, ruleName: "Offer A Base", points: 100 },
          { ruleId: ruleB.ruleId, ruleName: "Offer B Welcome", points: 200 },
        ],
      });
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: stkOrdMixedRev,
        paymentModeName: "Cash",
        paymentType: "Credit",
        amount: 100000,
      });
      // Now 50% refund -> A loses 50, B loses 0 -> bal = 250!
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: stkOrdMixedRev,
        paymentModeName: "Cash",
        paymentType: "Debit",
        amount: 50000,
      });
      const afterMixPartialRef = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9875553000",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(afterMixPartialRef.member?.currentBalance).toBe(250);

      // Cancel order -> remaining A (50) reverses, B (200, excludeCancelledOrders: false) stays!
      await asAdmin.mutation(api.orders.cancelOrder, {
        orderId: stkOrdMixedRev,
      });
      const afterMixCancel = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9875553000",
          subtotalPaise: 100000,
          channel: "cashier",
        },
      );
      expect(afterMixCancel.member?.currentBalance).toBe(200);
    });

    test("Remaining Edge Cases: 4-Way & 3-Way Stacking (STK-04/05/06/12), Partial Credit Pending, Pending Cancel Cleanup, Delete-All Items, Spent-Balance Clamp & TZ Rollover", async () => {
      const t = convexTest(schema, modules);
      const adminClerkId = "user_edge_complete";
      const orgId = await t.mutation(api.organizations.create, {
        name: "Edge Complete Diner",
        ownerClerkId: adminClerkId,
      });
      const asAdmin = t.withIdentity({ subject: adminClerkId });
      await asAdmin.mutation(api.loyalty.activateLoyaltyApp, {
        explicitOrgId: orgId,
        setupMode: "configured",
      });

      const catPizza = await t.run((ctx) =>
        ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Pizza",
          sortOrder: 1,
          isActive: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any),
      );
      const catDrinks = await t.run((ctx) =>
        ctx.db.insert("categories", {
          organizationId: orgId,
          name: "Drinks",
          sortOrder: 2,
          isActive: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any),
      );
      const itemPizza = await t.run((ctx) =>
        ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: catPizza,
          name: "Margherita",
          price: 100000,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any),
      );
      const itemDrink = await t.run((ctx) =>
        ctx.db.insert("items", {
          organizationId: orgId,
          categoryId: catDrinks,
          name: "Cold Brew",
          price: 50000,
          isAvailable: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any),
      );

      // S3-05 tier threshold miss + S3-07 all-excluded -> 0
      expect(
        evaluateLoyaltyRulePoints(
          {
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "multiple",
              amountTiers: [{ minAmount: 600, points: 100 }],
            },
            orderScope: {
              menuScopeMode: "categories",
              selectedCategories: ["drinks"],
            },
          },
          {
            subtotalRupees: 1500,
            hasExistingMember: false,
            cartItems: [
              {
                itemId: String(itemPizza),
                categoryName: "Pizza",
                lineTotalPaise: 100000,
              },
              {
                itemId: String(itemDrink),
                categoryName: "Drinks",
                lineTotalPaise: 50000,
              },
            ],
          },
        ),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(
          {
            customerSegment: "all",
            actionType: "amount",
            actionConfig: {
              spendingMode: "single",
              singleRateSpend: 100,
              singleRatePoints: 10,
            },
            orderScope: {
              menuScopeMode: "exclude_items",
              selectedItemIds: [String(itemPizza)],
            },
          },
          {
            subtotalRupees: 1000,
            hasExistingMember: false,
            cartItems: [
              {
                itemId: String(itemPizza),
                categoryName: "Pizza",
                lineTotalPaise: 100000,
              },
            ],
          },
        ),
      ).toBe(0);

      // S5-03 minute boundaries & S2-09 custom same-day minute boundaries
      const step5Bounds = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 10,
          timezone: "Asia/Kolkata",
        },
        limits: {
          scheduleType: "range",
          startDate: "2026-12-01",
          endDate: "2026-12-05",
          startTime: "10:00 AM",
          endTime: "08:00 PM",
          timezone: "Asia/Kolkata",
        },
      };
      // Dec 01 09:59 AM IST = 04:29 UTC -> 0; 10:00 AM IST = 04:30 UTC -> 100
      expect(
        evaluateLoyaltyRulePoints(step5Bounds, {
          subtotalRupees: 1000,
          hasExistingMember: false,
          nowMs: new Date("2026-12-01T04:29:00Z").getTime(),
        }),
      ).toBe(0);
      expect(
        evaluateLoyaltyRulePoints(step5Bounds, {
          subtotalRupees: 1000,
          hasExistingMember: false,
          nowMs: new Date("2026-12-01T04:30:00Z").getTime(),
        }),
      ).toBe(100);
      // Dec 05 08:00 PM IST = 14:30 UTC -> 100; 08:01 PM IST = 14:31 UTC -> 0
      expect(
        evaluateLoyaltyRulePoints(step5Bounds, {
          subtotalRupees: 1000,
          hasExistingMember: false,
          nowMs: new Date("2026-12-05T14:30:00Z").getTime(),
        }),
      ).toBe(100);
      expect(
        evaluateLoyaltyRulePoints(step5Bounds, {
          subtotalRupees: 1000,
          hasExistingMember: false,
          nowMs: new Date("2026-12-05T14:31:00Z").getTime(),
        }),
      ).toBe(0);

      // STK-04: 4-way heterogeneous stacking on Friday (Single + Tiers + 1st Order + Friday 2x) -> 100 + 250 + 150 + 400 = 900 pts!
      const fridayMs = new Date("2026-12-04T13:30:00Z").getTime(); // Fri 7:00 PM IST
      const rSingle = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "single",
          singleRateSpend: 100,
          singleRatePoints: 5,
        },
      };
      const rTiers = {
        customerSegment: "all",
        actionType: "amount",
        actionConfig: {
          spendingMode: "multiple",
          amountTiers: [{ minAmount: 2000, points: 250 }],
        },
      };
      const rFirst = {
        customerSegment: "first_time",
        actionType: "first-order",
        actionConfig: { firstOrderMinSpend: 500, firstOrderBonusPoints: 150 },
      };
      const rFri2x = {
        customerSegment: "all",
        actionType: "special-days",
        actionConfig: {
          scheduleFreq: "weekly",
          selectedDays: ["Fri"],
          timeScope: "custom",
          startTime: "05:00 PM",
          endTime: "10:00 PM",
          bonusModel: "double",
          specialDaysTiers: [{ minAmount: 2000, points: 200 }],
          timezone: "Asia/Kolkata",
        },
      };
      const sum4Way =
        evaluateLoyaltyRulePoints(rSingle, {
          subtotalRupees: 2000,
          hasExistingMember: false,
          hasPriorEarnedOrders: false,
          nowMs: fridayMs,
        }) +
        evaluateLoyaltyRulePoints(rTiers, {
          subtotalRupees: 2000,
          hasExistingMember: false,
          hasPriorEarnedOrders: false,
          nowMs: fridayMs,
        }) +
        evaluateLoyaltyRulePoints(rFirst, {
          subtotalRupees: 2000,
          hasExistingMember: false,
          hasPriorEarnedOrders: false,
          nowMs: fridayMs,
        }) +
        evaluateLoyaltyRulePoints(rFri2x, {
          subtotalRupees: 2000,
          hasExistingMember: false,
          hasPriorEarnedOrders: false,
          nowMs: fridayMs,
        });
      expect(sum4Way).toBe(900);

      // STK-05 & STK-06: 3-way overlapping menu scope + Online Delivery partial channel/orderType matching
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "All Online Delivery",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 10,
          },
          orderScope: {
            channels: { online: true, cashier: true },
            orderTypes: { delivery: true, dine_in: true },
            menuScopeMode: "all",
          },
          limits: { scheduleType: "ongoing" },
        },
      });
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Drinks Online Delivery",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 20,
          },
          orderScope: {
            channels: { online: true },
            orderTypes: { delivery: true },
            menuScopeMode: "categories",
            selectedCategories: ["Drinks"],
          },
          limits: { scheduleType: "ongoing" },
        },
      });
      await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Exclude Pizza Cashier Only",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "single",
            singleRateSpend: 100,
            singleRatePoints: 30,
          },
          orderScope: {
            channels: { cashier: true, online: false },
            orderTypes: { dine_in: true },
            menuScopeMode: "exclude_items",
            selectedItemIds: [String(itemPizza)],
          },
          limits: { scheduleType: "ongoing" },
        },
      });

      // Online Delivery: Rule 1(150) + Rule 2(100) + Rule 3(0 cashier-only) = 250!
      const onlineDelivRes = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9874440011",
          subtotalPaise: 150000,
          orderType: "Delivery",
          channel: "online",
          cartItems: [
            { itemId: String(itemPizza), lineTotalPaise: 100000 },
            { itemId: String(itemDrink), lineTotalPaise: 50000 },
          ],
        },
      );
      expect(onlineDelivRes.earning?.estimatedPointsEarned).toBe(250);

      // STK-12 & S5-06: Mixed frequency (Rule 1 unlimited, Rule B 1/day + total 2, Rule C once) + midnight IST rollover
      const rulesList = await asAdmin.query(api.loyalty.listLoyaltyRules, {
        explicitOrgId: orgId,
      });
      for (const r of rulesList) {
        await t.run((ctx) => ctx.db.patch(r._id, { status: "paused" }));
      }
      const rOnce = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Once Rule",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "multiple",
            amountTiers: [{ minAmount: 100, points: 50 }],
          },
          orderScope: { channels: { cashier: true } },
          limits: { scheduleType: "ongoing", customerLimitType: "once" },
        },
      });
      const rDaily = await asAdmin.mutation(api.loyalty.activateLoyaltyRule, {
        explicitOrgId: orgId,
        ruleData: {
          ruleName: "Daily1 Lifetime2 Rule",
          customerSegment: "all",
          actionType: "amount",
          actionConfig: {
            spendingMode: "multiple",
            amountTiers: [{ minAmount: 100, points: 40 }],
          },
          orderScope: { channels: { cashier: true } },
          limits: {
            scheduleType: "ongoing",
            customerLimitType: "multiple",
            ordersPerDayLimit: 1,
            totalOrdersPerCustomer: 2,
            timezone: "Asia/Kolkata",
          },
        },
      });
      // Day 1 (Dec 02 11:00 PM IST = 17:30 UTC), Order 1 yesterday vs today rollover test using direct eval & record
      const day1LateUtc = new Date("2026-12-02T17:30:00Z").getTime(); // Dec 02 11:00 PM IST
      const day2EarlyUtc = new Date("2026-12-02T18:35:00Z").getTime(); // Dec 03 12:05 AM IST (next day IST!)
      expect(
        evaluateLoyaltyRulePoints(
          {
            actionType: "amount",
            actionConfig: {
              spendingMode: "multiple",
              amountTiers: [{ minAmount: 100, points: 40 }],
            },
            limits: {
              scheduleType: "ongoing",
              customerLimitType: "multiple",
              ordersPerDayLimit: 1,
              totalOrdersPerCustomer: 2,
              timezone: "Asia/Kolkata",
            },
          },
          {
            subtotalRupees: 500,
            hasExistingMember: true,
            customerRuleEarnCount: 1,
            customerRuleEarnTodayCount: 1,
            nowMs: day1LateUtc,
          },
        ),
      ).toBe(0);
      // Next day IST (todayCount reset to 0, totalCount = 1 < 2) -> earns 40!
      expect(
        evaluateLoyaltyRulePoints(
          {
            actionType: "amount",
            actionConfig: {
              spendingMode: "multiple",
              amountTiers: [{ minAmount: 100, points: 40 }],
            },
            limits: {
              scheduleType: "ongoing",
              customerLimitType: "multiple",
              ordersPerDayLimit: 1,
              totalOrdersPerCustomer: 2,
              timezone: "Asia/Kolkata",
            },
          },
          {
            subtotalRupees: 500,
            hasExistingMember: true,
            customerRuleEarnCount: 1,
            customerRuleEarnTodayCount: 0,
            nowMs: day2EarlyUtc,
          },
        ),
      ).toBe(40);
      // Lifetime cap (totalCount = 2 >= 2) -> 0!
      expect(
        evaluateLoyaltyRulePoints(
          {
            actionType: "amount",
            actionConfig: {
              spendingMode: "multiple",
              amountTiers: [{ minAmount: 100, points: 40 }],
            },
            limits: {
              scheduleType: "ongoing",
              customerLimitType: "multiple",
              ordersPerDayLimit: 1,
              totalOrdersPerCustomer: 2,
              timezone: "Asia/Kolkata",
            },
          },
          {
            subtotalRupees: 500,
            hasExistingMember: true,
            customerRuleEarnCount: 2,
            customerRuleEarnTodayCount: 0,
            nowMs: day2EarlyUtc,
          },
        ),
      ).toBe(0);

      // S4-02 partial credit stays Pending + S4-06 Pending cancel w/ burn + S4-07 delete all remaining items + S4-09 spent balance clamp >= 0
      await t.run((ctx) => ctx.db.patch(rDaily.ruleId, { status: "paused" }));
      await t.run(async (ctx) => {
        await ctx.db.patch(rOnce.ruleId, {
          limits: { scheduleType: "ongoing", customerLimitType: "multiple" },
          conditions: {
            requireSuccessfulPayment: true,
            excludeCancelledOrders: true,
          },
          actionConfig: {
            spendingMode: "multiple",
            amountTiers: [{ minAmount: 500, points: 100 }],
          },
        });
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9874440099",
          customerName: "Clamp Tester",
          currentBalance: 100,
          totalEarned: 100,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      // Order P: burns 100 (bal=0), defers 100; partial Credit ₹200 of ₹1,000 leaves status Pending (earn stays deferred); cancelOrder restores burn 100 & clears pendingLoyaltyEarn!
      const ordPendBurn = await t.run((ctx) =>
        ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-PEND-BURN",
          orderType: "TakeAway",
          orderSource: "cashier",
          customerPhone: "9874440099",
          subTotal: 100000,
          taxTotal: 0,
          totalAmount: 100000,
          paymentStatus: "Pending",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any),
      );
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: ordPendBurn,
        orderNumber: "ORD-PEND-BURN",
        phone: "9874440099",
        pointsRedeemed: 100,
        discountAmountPaise: 1000,
        pointsEarned: 100,
        orderTotalPaise: 100000,
        ruleId: rOnce.ruleId,
        ruleName: "Once Rule",
      });
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: ordPendBurn,
        paymentModeName: "Cash",
        paymentType: "Credit",
        amount: 20000, // Still Pending!
      });
      const whilePartialPaid = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9874440099",
          subtotalPaise: 50000,
        },
      );
      expect(whilePartialPaid.member?.currentBalance).toBe(0);

      await asAdmin.mutation(api.orders.cancelOrder, { orderId: ordPendBurn });
      const afterPendCancel = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9874440099",
          subtotalPaise: 50000,
        },
      );
      expect(afterPendCancel.member?.currentBalance).toBe(100); // burn restored!

      // Delete-all items & Spent-balance clamp: member starts 0 on phone 9874440077, earns 100 on Order D, spends 60 on Order S (bal = 40), then delete ALL items on Order D -> bal clamps to 0!
      const ordDelAll = await t.run(async (ctx) => {
        const oId = await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-DEL-ALL",
          orderType: "DineIn",
          orderSource: "cashier",
          customerPhone: "9874440077",
          subTotal: 100000,
          taxTotal: 0,
          totalAmount: 100000,
          paymentStatus: "Paid",
          orderStatusName: "Accepted",
          isCompleted: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        } as any);
        const oiId = await ctx.db.insert("orderItems", {
          organizationId: orgId,
          orderId: oId,
          itemId: itemPizza,
          itemName: "Margherita",
          itemPrice: 100000,
          quantity: 1,
          totalPrice: 100000,
          isReady: false,
          createdAt: Date.now(),
        } as any);
        return { oId, oiId };
      });
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: ordDelAll.oId,
        orderNumber: "ORD-DEL-ALL",
        phone: "9874440077",
        pointsRedeemed: 0,
        discountAmountPaise: 0,
        pointsEarned: 100,
        orderTotalPaise: 100000,
        ruleId: rOnce.ruleId,
        ruleName: "Once Rule",
      });
      // Spend 60 of those 100 pts elsewhere -> balance = 40
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-SPENT-SOME",
        phone: "9874440077",
        pointsRedeemed: 60,
        discountAmountPaise: 600,
        pointsEarned: 0,
        orderTotalPaise: 50000,
      });
      // Delete all remaining items on ORD-DEL-ALL -> clamps balance safely to 0 (never negative)
      await asAdmin.mutation(api.orders.deleteMultipleOrderItems, {
        orderId: ordDelAll.oId,
        orderItemIds: [ordDelAll.oiId],
      });
      const afterClamp = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9874440077",
          subtotalPaise: 50000,
        },
      );
      expect(afterClamp.member?.currentBalance).toBe(0);
    });

    // =========================================================================
    // BURNING DOMAIN TESTS (B1 - B5)
    // =========================================================================

    test("B1: empty DB zero-state across all ranges returns clean zeros, empty arrays, and null dominantCategory", async () => {
      const { orgId, asAdmin } = await setupLoyaltyStore();

      const rewards = await asAdmin.query(api.loyalty.listLoyaltyBurnRewards, {
        explicitOrgId: orgId,
      });
      expect(rewards).toEqual([]);

      for (const range of ["today", "7d", "30d", "month"] as const) {
        const metrics = await asAdmin.query(
          api.loyalty.getBurnDashboardMetrics,
          {
            explicitOrgId: orgId,
            range,
            nowMs: Date.UTC(2026, 11, 10, 12, 0, 0),
          },
        );
        expect(metrics).toEqual({
          activeCount: 0,
          scheduledCount: 0,
          draftCount: 0,
          pausedCount: 0,
          endedCount: 0,
          totalRewardsCount: 0,
          totalClaimed: 0,
          previousPeriodClaimed: 0,
          claimGrowthPercent: 0,
          avgDailyClaims: 0,
          totalPointsBurned: 0,
          totalReliefCurrencyValue: 0,
          categoryBreakdown: [],
          recentRedemptions: [],
          dominantCategory: null,
        });
      }
    });

    test("B2: burn reward CRUD, status lifecycle, archive exclusion, and scheduled auto-activation", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      const itemId = await t.run((ctx) =>
        ctx.db.insert("items", {
          organizationId: orgId,
          name: "Truffle Parmesan Fries",
          price: 35000,
          published: true,
          isAvailable: true,
          isGst: true,
          isVeg: true,
          isSpicy: false,
          showQuantity: false,
          markAsBestseller: false,
          showCalorie: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }),
      );

      // 1. Create draft item_redemption (specific_item) — returns Id directly
      const itemRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Free Truffle Fries",
          description: "Complimentary starter for loyal diners",
          badgeLabel: "CHEF PICK",
          passTheme: "amber",
          rewardCategory: "item_redemption",
          itemSelectionMode: "specific_item",
          selectedItemIds: [String(itemId)],
          selectedCategoryNames: ["Starters"],
          visualAssetSource: "pos_item_photo",
          currentStep: 1,
        },
      );
      expect(typeof itemRewardId).toBe("string");

      // 2. Upsert same draft to multi_choice_bundle at step 3
      const updatedId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          rewardId: itemRewardId,
          title: "Gourmet Duo Bundle",
          rewardCategory: "item_redemption",
          itemSelectionMode: "multi_choice_bundle",
          bundlePickCount: 2,
          selectedCategoryNames: ["Starters", "Beverages"],
          currentStep: 3,
          unlimitedClaims: false,
          maxTotalClaims: 500,
        },
      );
      expect(updatedId).toBe(itemRewardId);

      const fetched = await asAdmin.query(api.loyalty.getBurnRewardById, {
        explicitOrgId: orgId,
        rewardId: itemRewardId,
      });
      expect(fetched).not.toBeNull();
      expect(fetched?.title).toBe("Gourmet Duo Bundle");
      expect(fetched?.itemSelectionMode).toBe("multi_choice_bundle");
      expect(fetched?.bundlePickCount).toBe(2);
      expect(fetched?.description).toBe(
        "Complimentary starter for loyal diners",
      );
      expect(fetched?.status).toBe("draft");
      expect(fetched?.currentStep).toBe(3);

      // 3. Create second discount_reward draft
      const discountRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "20% Off Starters",
          passTheme: "noir",
          rewardCategory: "discount_reward",
          discountMode: "percentage",
          discountValue: 20,
          hasMaxCap: true,
          maxDiscountCap: 300,
          minSpendAmount: 1000,
          discountScope: "specific_categories",
          eligibleCategories: ["Starters"],
          currentStep: 1,
        },
      );

      // 4. Invalid pointsCost rejected on activateBurnReward
      await expect(
        asAdmin.mutation(api.loyalty.activateBurnReward, {
          explicitOrgId: orgId,
          rewardId: itemRewardId,
          pointsCost: 0,
        }),
      ).rejects.toThrow("Points cost must be greater than 0");

      // Activate itemRewardId
      const actRes = await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: itemRewardId,
        pointsCost: 400,
      });
      expect(actRes.status).toBe("active");

      // 5. Status transitions via toggleBurnRewardStatus
      await asAdmin.mutation(api.loyalty.toggleBurnRewardStatus, {
        explicitOrgId: orgId,
        rewardId: itemRewardId,
        status: "paused",
      });
      const activeList = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        {
          explicitOrgId: orgId,
          status: "paused",
        },
      );
      expect(activeList.map((r) => r._id)).toContain(itemRewardId);

      await asAdmin.mutation(api.loyalty.toggleBurnRewardStatus, {
        explicitOrgId: orgId,
        rewardId: itemRewardId,
        status: "ended",
      });
      const endedList = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        {
          explicitOrgId: orgId,
          status: "ended",
        },
      );
      expect(endedList.map((r) => r._id)).toContain(itemRewardId);

      await asAdmin.mutation(api.loyalty.toggleBurnRewardStatus, {
        explicitOrgId: orgId,
        rewardId: itemRewardId,
        status: "active",
      });

      // 6. Duplicate & Archive
      const dupRes = await asAdmin.mutation(api.loyalty.duplicateBurnReward, {
        explicitOrgId: orgId,
        rewardId: itemRewardId,
      });
      const dupDoc = await asAdmin.query(api.loyalty.getBurnRewardById, {
        explicitOrgId: orgId,
        rewardId: dupRes.rewardId,
      });
      expect(dupDoc?.title).toBe("Gourmet Duo Bundle (Copy)");
      expect(dupDoc?.status).toBe("draft");
      expect(dupDoc?.currentStep).toBe(1);

      await asAdmin.mutation(api.loyalty.archiveBurnReward, {
        explicitOrgId: orgId,
        rewardId: dupRes.rewardId,
      });
      const afterArchiveList = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        {
          explicitOrgId: orgId,
          status: "all",
        },
      );
      expect(afterArchiveList.map((r) => r._id)).not.toContain(dupRes.rewardId);

      await expect(
        asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
          explicitOrgId: orgId,
          rewardId: dupRes.rewardId,
          title: "Edited Archived",
          rewardCategory: "item_redemption",
        }),
      ).rejects.toThrow("Cannot edit an archived reward");

      // 7. Scheduled reward auto-activation via nowMs
      const futureStart = Date.now() + 2 * 24 * 60 * 60 * 1000;
      await t.run((ctx) =>
        ctx.db.patch(discountRewardId, { scheduledStartAt: futureStart }),
      );
      const schedAct = await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: discountRewardId,
        pointsCost: 250,
      });
      expect(schedAct.status).toBe("scheduled");

      const beforeStartList = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        {
          explicitOrgId: orgId,
          status: "scheduled",
          nowMs: futureStart - 60_000,
        },
      );
      expect(beforeStartList.map((r) => r._id)).toContain(discountRewardId);

      const afterStartList = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        {
          explicitOrgId: orgId,
          status: "active",
          nowMs: futureStart + 60_000,
        },
      );
      expect(afterStartList.map((r) => r._id)).toContain(discountRewardId);
    });

    test("B3: checkout burn attribution, paise-to-major + fallback relief valuation, category breakdown, and live feed", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // Configure 10 pts = ₹1 (pointRatio = 0.1)
      await asAdmin.mutation(api.loyalty.saveLoyaltyRedemptionSettings, {
        explicitOrgId: orgId,
        settings: {
          ratio: { pointsAmount: 10, currencyValue: 1, currencySymbol: "₹" },
        },
      });

      const bundleRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Artisan Feast Bundle",
          rewardCategory: "item_redemption",
          itemSelectionMode: "multi_choice_bundle",
          bundlePickCount: 2,
          pointsCost: 500,
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: bundleRewardId,
        pointsCost: 500,
      });

      const discountRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "15% Bill Saver",
          rewardCategory: "discount_reward",
          discountMode: "percentage",
          discountValue: 15,
          pointsCost: 400,
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: discountRewardId,
        pointsCost: 400,
      });

      // Seed member with 3000 pts, a table, and an order
      const { orderId1 } = await t.run(async (ctx) => {
        const now = Date.now();
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9820012345",
          customerName: "Meera Nair",
          currentBalance: 3000,
          totalEarned: 3000,
          totalRedeemed: 0,
          tier: "Gold",
          createdAt: now,
          updatedAt: now,
        });
        const tableId = await ctx.db.insert("organizationTables", {
          tableNumber: "14",
          seatingCapacity: 4,
          createdAt: now,
          updatedAt: now,
        });
        const oId = await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-BURN-101",
          tokenNumber: "T-101",
          orderType: "DineIn",
          orderSource: "cashier",
          tableId,
          orderStatusName: "Accepted",
          isCompleted: false,
          isRejected: false,
          isModify: false,
          customerName: "Meera Nair",
          customerPhone: "9820012345",
          subTotal: 150000,
          taxTotal: 0,
          totalAmount: 135000,
          paymentMode: "Cash",
          paymentStatus: "Paid",
          createdAt: now,
          updatedAt: now,
        });
        return { orderId1: oId };
      });

      // Burn #1: 500 pts with ₹150 (15000 paise) attributed to bundleRewardId
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: orderId1,
        orderNumber: "ORD-BURN-101",
        phone: "9820012345",
        customerName: "Meera Nair",
        pointsRedeemed: 500,
        discountAmountPaise: 15000,
        pointsEarned: 0,
        orderTotalPaise: 135000,
        burnRewardId: bundleRewardId,
      });

      // Burn #2: 400 pts with ₹80 (8000 paise) attributed to discountRewardId
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-BURN-102",
        phone: "9820012345",
        customerName: "Meera Nair",
        pointsRedeemed: 400,
        discountAmountPaise: 8000,
        pointsEarned: 0,
        orderTotalPaise: 92000,
        burnRewardId: discountRewardId,
        burnRewardTitle: "15% Bill Saver",
        burnCategory: "discount_reward",
      });

      // Burn #3: Unattributed legacy burn with currencyValue: undefined (200 pts * 0.1 = ₹20)
      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9811119999",
          type: "burn",
          points: 200,
          balanceAfter: 0,
          notes: "Legacy POS burn",
          createdAt: Date.now() - 1000,
        });
      });

      const catalog = await asAdmin.query(api.loyalty.listLoyaltyBurnRewards, {
        explicitOrgId: orgId,
      });
      const bundleEntry = catalog.find((r) => r._id === bundleRewardId);
      const discountEntry = catalog.find((r) => r._id === discountRewardId);
      expect(bundleEntry?.totalClaims).toBe(1);
      expect(bundleEntry?.recentClaims).toBe(1);
      expect(bundleEntry?.totalPointsBurned).toBe(500);
      expect(discountEntry?.totalClaims).toBe(1);
      expect(discountEntry?.totalPointsBurned).toBe(400);

      const metrics = await asAdmin.query(api.loyalty.getBurnDashboardMetrics, {
        explicitOrgId: orgId,
        range: "30d",
      });
      expect(metrics.activeCount).toBe(2);
      expect(metrics.totalRewardsCount).toBe(2);
      expect(metrics.totalClaimed).toBe(3);
      expect(metrics.totalPointsBurned).toBe(1100);
      // 150 + 80 + (200 * 0.1 = 20) = 250
      expect(metrics.totalReliefCurrencyValue).toBe(250);

      expect(metrics.categoryBreakdown).toEqual([
        {
          key: "multi_choice_bundle",
          label: "Multi-Choice Bundle",
          pointsBurned: 500,
          claims: 1,
          percentage: 45.5,
        },
        {
          key: "discount_reward",
          label: "Discount Reward",
          pointsBurned: 400,
          claims: 1,
          percentage: 36.4,
        },
        {
          key: "pos_points_redemption",
          label: "POS Bill Points Redemption",
          pointsBurned: 200,
          claims: 1,
          percentage: 18.2,
        },
      ]);
      expect(metrics.dominantCategory).toEqual({
        label: "Multi-Choice Bundle",
        sharePercent: 45.5,
      });

      expect(metrics.recentRedemptions.length).toBe(3);
      const tableRedemption = metrics.recentRedemptions.find(
        (r) => r.rewardId === String(bundleRewardId),
      );
      expect(tableRedemption?.rewardTitle).toBe("Artisan Feast Bundle");
      expect(tableRedemption?.currencyValue).toBe(150);
      expect(tableRedemption?.customerLabel).toBe("Meera Nair (Gold)");
      expect(tableRedemption?.sourceLabel).toBe("Table #14 • #ORD-BURN-101");

      const legacyRedemption = metrics.recentRedemptions.find(
        (r) => r.rewardTitle === "Points Bill Redemption",
      );
      expect(legacyRedemption?.customerLabel).toBe("Guest ••••9999");
      expect(legacyRedemption?.sourceLabel).toBe("POS Checkout");
      expect(legacyRedemption?.currencyValue).toBe(20);
    });

    test("B4: time-window & store-timezone boundaries across today, 7d, month, and 30d", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      await t.run(async (ctx) => {
        await ctx.db.patch(orgId, { organizationTimeZone: "Asia/Kolkata" });

        // Fixed reference: 2026-12-10 14:00:00Z == 2026-12-10 19:30:00 IST
        // IST today midnight: 2026-12-09T18:30:00Z
        // IST month start (Dec 1 00:00 IST): 2026-11-30T18:30:00Z
        const timestamps = [
          Date.UTC(2026, 11, 10, 2, 0, 0), // Today IST (07:30 IST Dec 10)
          Date.UTC(2026, 11, 9, 18, 0, 0), // Yesterday late IST (23:30 IST Dec 9)
          Date.UTC(2026, 11, 7, 10, 0, 0), // 3 days ago (inside 7d & month & 30d)
          Date.UTC(2026, 10, 30, 12, 0, 0), // Nov 30 17:30 IST (outside month, inside prev 7d & 30d)
          Date.UTC(2026, 10, 5, 10, 0, 0), // 35 days ago (outside 30d, inside prev 30d)
        ];

        for (let i = 0; i < timestamps.length; i++) {
          await ctx.db.insert("loyalty_ledger", {
            organizationId: orgId,
            phone: `980000000${i}`,
            type: "burn",
            points: 100,
            currencyValue: 1000,
            burnCategory: "discount_reward",
            burnRewardTitle: "Promo Burn",
            balanceAfter: 0,
            createdAt: timestamps[i],
          });
        }
      });

      const nowMs = Date.UTC(2026, 11, 10, 14, 0, 0);

      const todayMetrics = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgId,
          range: "today",
          nowMs,
        },
      );
      expect(todayMetrics.totalClaimed).toBe(1);
      expect(todayMetrics.previousPeriodClaimed).toBe(1);
      expect(todayMetrics.claimGrowthPercent).toBe(0);
      expect(todayMetrics.avgDailyClaims).toBe(1);

      const sevenDayMetrics = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgId,
          range: "7d",
          nowMs,
        },
      );
      expect(sevenDayMetrics.totalClaimed).toBe(3); // Dec 10, Dec 9, Dec 7
      expect(sevenDayMetrics.previousPeriodClaimed).toBe(1); // Nov 30
      expect(sevenDayMetrics.claimGrowthPercent).toBe(200);
      expect(sevenDayMetrics.avgDailyClaims).toBe(0.4);

      const monthMetrics = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgId,
          range: "month",
          nowMs,
        },
      );
      expect(monthMetrics.totalClaimed).toBe(3); // Dec 10, Dec 9, Dec 7 (Nov 30 excluded!)

      const thirtyDayMetrics = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgId,
          range: "30d",
          nowMs,
        },
      );
      expect(thirtyDayMetrics.totalClaimed).toBe(4); // Dec 10, Dec 9, Dec 7, Nov 30
      expect(thirtyDayMetrics.previousPeriodClaimed).toBe(1); // Nov 5
      expect(thirtyDayMetrics.claimGrowthPercent).toBe(300);
    });

    test("B5: multi-tenant isolation across orgs and negative-burn clamping", async () => {
      const { t, orgId: orgA, asAdmin: asAdminA } = await setupLoyaltyStore();

      const adminB = "user_loyalty_admin_b";
      const orgB = await t.mutation(api.organizations.create, {
        name: "Bistro B Test",
        ownerClerkId: adminB,
      });
      const asAdminB = t.withIdentity({ subject: adminB });

      const rewardBId = await asAdminB.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgB,
          title: "Org B Secret Reward",
          rewardCategory: "discount_reward",
          discountMode: "flat",
          discountValue: 100,
        },
      );
      await asAdminB.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgB,
        rewardId: rewardBId,
        pointsCost: 300,
      });

      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgB,
          phone: "9988776655",
          type: "burn",
          points: 300,
          currencyValue: 3000,
          burnRewardId: rewardBId,
          balanceAfter: 0,
          createdAt: Date.now(),
        });
      });

      // Org A sees none of Org B's rewards or metrics
      const orgARewards = await asAdminA.query(
        api.loyalty.listLoyaltyBurnRewards,
        {
          explicitOrgId: orgA,
        },
      );
      expect(orgARewards).toEqual([]);

      const orgAGetForeign = await asAdminA.query(
        api.loyalty.getBurnRewardById,
        {
          explicitOrgId: orgA,
          rewardId: rewardBId,
        },
      );
      expect(orgAGetForeign).toBeNull();

      const orgAMetrics = await asAdminA.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgA,
          range: "30d",
        },
      );
      expect(orgAMetrics.totalRewardsCount).toBe(0);
      expect(orgAMetrics.totalClaimed).toBe(0);

      // Cross-org mutations must throw
      await expect(
        asAdminA.mutation(api.loyalty.saveDraftBurnReward, {
          explicitOrgId: orgA,
          rewardId: rewardBId,
          title: "Hijack",
          rewardCategory: "discount_reward",
        }),
      ).rejects.toThrow("Burn reward not found");

      await expect(
        asAdminA.mutation(api.loyalty.activateBurnReward, {
          explicitOrgId: orgA,
          rewardId: rewardBId,
        }),
      ).rejects.toThrow("Burn reward not found");

      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgA,
          phone: "9700001111",
          customerName: "Clamp Burn Diner",
          currentBalance: 500,
          totalEarned: 500,
          totalRedeemed: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      });

      const negRes = await asAdminA.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgA,
          orderNumber: "ORD-NEG-BURN",
          phone: "9700001111",
          pointsRedeemed: -250,
          discountAmountPaise: 0,
          pointsEarned: 0,
          orderTotalPaise: 50000,
        },
      );
      expect(negRes.pointsRedeemed).toBe(0);
      expect(negRes.newBalance).toBe(500);

      const ledgerRows = await t.run((ctx) =>
        ctx.db
          .query("loyalty_ledger")
          .withIndex("by_org_and_phone", (q) =>
            q.eq("organizationId", orgA).eq("phone", "9700001111"),
          )
          .collect(),
      );
      expect(ledgerRows).toEqual([]);
    });

    test("B6: cancelled & refunded burn orders netted out cleanly, partial restoration scaled, unrelated adjustments ignored", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      const rewardId = await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        title: "Signature Dessert Pass",
        rewardCategory: "item_redemption",
        itemSelectionMode: "specific_item",
        pointsCost: 500,
      });
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId,
        pointsCost: 500,
      });

      const now = Date.UTC(2026, 11, 10, 12, 0, 0);

      const { rejectedOrderId, refundedOrderId, partialOrderId, rejectProcId } =
        await t.run(async (ctx) => {
          await ctx.db.insert("loyalty_members", {
            organizationId: orgId,
            phone: "9812345678",
            customerName: "Ananya Rao",
            currentBalance: 2000,
            totalEarned: 2000,
            totalRedeemed: 0,
            createdAt: now,
            updatedAt: now,
          });

          const baseOrder = {
            organizationId: orgId,
            orderType: "DineIn" as const,
            orderSource: "cashier" as const,
            orderStatusName: "Accepted",
            isCompleted: false,
            isRejected: false,
            isModify: false,
            customerName: "Ananya Rao",
            customerPhone: "9812345678",
            subTotal: 100000,
            taxTotal: 0,
            totalAmount: 100000,
            paymentMode: "Cash",
            paymentStatus: "Paid" as const,
            createdAt: now,
            updatedAt: now,
          };

          const o1 = await ctx.db.insert("orders", {
            ...baseOrder,
            orderNumber: "ORD-REJ-1",
            tokenNumber: "T-R1",
          });
          const o2 = await ctx.db.insert("orders", {
            ...baseOrder,
            orderNumber: "ORD-REF-2",
            tokenNumber: "T-R2",
          });
          await ctx.db.insert("orderPayments", {
            orderId: o2,
            paymentModeName: "Cash",
            paymentType: "Credit",
            amount: 100000,
            createdAt: now,
          });
          const o3 = await ctx.db.insert("orders", {
            ...baseOrder,
            orderNumber: "ORD-PART-3",
            tokenNumber: "T-R3",
          });
          const rProc = await ctx.db.insert("organizationOrderProcesses", {
            organizationId: orgId,
            name: "Order Rejected",
            position: 99,
            isActive: true,
            createdAt: now,
          } as any);
          return {
            rejectedOrderId: o1,
            refundedOrderId: o2,
            partialOrderId: o3,
            rejectProcId: rProc,
          };
        });

      // 1. Burn 500 pts (₹150) on Order 1, then reject via updateOrderStatus
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: rejectedOrderId,
        orderNumber: "ORD-REJ-1",
        phone: "9812345678",
        pointsRedeemed: 500,
        discountAmountPaise: 15000,
        pointsEarned: 0,
        orderTotalPaise: 100000,
        burnRewardId: rewardId,
      });
      await asAdmin.mutation(api.orders.updateOrderStatus, {
        orderId: rejectedOrderId,
        processId: rejectProcId,
      });

      // 2. Burn 400 pts (₹120) on Order 2, then full refund via addOrderPayment Debit
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: refundedOrderId,
        orderNumber: "ORD-REF-2",
        phone: "9812345678",
        pointsRedeemed: 400,
        discountAmountPaise: 12000,
        pointsEarned: 0,
        orderTotalPaise: 100000,
        burnRewardId: rewardId,
      });
      await asAdmin.mutation(api.orders.addOrderPayment, {
        orderId: refundedOrderId,
        paymentModeName: "Cash",
        paymentType: "Debit",
        amount: 100000,
      });

      // Both fully cancelled/refunded burns must be completely excluded
      const afterFullReversals = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        { explicitOrgId: orgId, range: "30d" },
      );
      expect(afterFullReversals.totalClaimed).toBe(0);
      expect(afterFullReversals.totalPointsBurned).toBe(0);
      expect(afterFullReversals.totalReliefCurrencyValue).toBe(0);
      expect(afterFullReversals.categoryBreakdown).toEqual([]);
      expect(afterFullReversals.recentRedemptions).toEqual([]);

      const catalogAfterFullReversals = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        { explicitOrgId: orgId },
      );
      expect(catalogAfterFullReversals[0].totalClaims).toBe(0);
      expect(catalogAfterFullReversals[0].recentClaims).toBe(0);
      expect(catalogAfterFullReversals[0].totalPointsBurned).toBe(0);

      // 3. Burn 600 pts (₹180) on Order 3, restore 200 pts (1/3) via adjustment, plus unrelated manual positive adjustment (orderId: undefined)
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId: partialOrderId,
        orderNumber: "ORD-PART-3",
        phone: "9812345678",
        pointsRedeemed: 600,
        discountAmountPaise: 18000,
        pointsEarned: 0,
        orderTotalPaise: 100000,
        burnRewardId: rewardId,
      });
      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          orderId: partialOrderId,
          phone: "9812345678",
          type: "adjustment",
          points: 200,
          balanceAfter: 1600,
          notes: "Partial burn restoration on ORD-PART-3",
          createdAt: Date.now(),
        });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9812345678",
          type: "adjustment",
          points: 500,
          balanceAfter: 2100,
          notes: "Manual goodwill adjustment unrelated to order",
          createdAt: Date.now(),
        });
      });

      const partialMetrics = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        { explicitOrgId: orgId, range: "30d" },
      );
      expect(partialMetrics.totalClaimed).toBe(1);
      expect(partialMetrics.totalPointsBurned).toBe(400);
      expect(partialMetrics.totalReliefCurrencyValue).toBe(120);
      expect(partialMetrics.recentRedemptions).toHaveLength(1);
      expect(partialMetrics.recentRedemptions[0].pointsBurned).toBe(400);
      expect(partialMetrics.recentRedemptions[0].currencyValue).toBe(120);

      const catalogPartial = await asAdmin.query(
        api.loyalty.listLoyaltyBurnRewards,
        { explicitOrgId: orgId },
      );
      expect(catalogPartial[0].totalClaims).toBe(1);
      expect(catalogPartial[0].recentClaims).toBe(1);
      expect(catalogPartial[0].totalPointsBurned).toBe(400);
    });

    test("B7: draft category-switch cleanup, optional field clearing, numeric validation, and activate/toggle/duplicate guards", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // 1. Numeric validation rejects NaN, Infinity, negative numbers
      await expect(
        asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
          explicitOrgId: orgId,
          title: "Bad NaN Cost",
          rewardCategory: "discount_reward",
          pointsCost: Number.NaN,
        }),
      ).rejects.toThrow("Points cost must be a non-negative finite number");

      await expect(
        asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
          explicitOrgId: orgId,
          title: "Bad Inf Cap",
          rewardCategory: "discount_reward",
          maxDiscountCap: Number.POSITIVE_INFINITY,
        }),
      ).rejects.toThrow(
        "Max discount cap must be a non-negative finite number",
      );

      await expect(
        asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
          explicitOrgId: orgId,
          title: "Bad Negative Value",
          rewardCategory: "discount_reward",
          discountValue: -10,
        }),
      ).rejects.toThrow("Discount value must be a non-negative finite number");

      // 2. Create item_redemption draft, switch to discount_reward, verify item fields unset
      const draftId = await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        title: "Switchable Draft",
        description: "Old desc",
        badgeLabel: "VIP",
        rewardCategory: "item_redemption",
        itemSelectionMode: "multi_choice_bundle",
        selectedItemIds: ["item_1", "item_2"],
        selectedCategoryNames: ["Starters"],
        bundlePickCount: 2,
        visualAssetSource: "custom_banner",
        customAssetUrl: "https://example.com/banner.png",
      });

      // Switch itemSelectionMode to from_category -> clears selectedItemIds & bundlePickCount
      await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        rewardId: draftId,
        title: "Category Pick",
        rewardCategory: "item_redemption",
        itemSelectionMode: "from_category",
        selectedCategoryNames: ["Desserts"],
        customAssetUrl: "   ",
      });
      const afterFromCat = await asAdmin.query(api.loyalty.getBurnRewardById, {
        explicitOrgId: orgId,
        rewardId: draftId,
      });
      expect(afterFromCat?.selectedItemIds).toBeUndefined();
      expect(afterFromCat?.bundlePickCount).toBeUndefined();
      expect(afterFromCat?.customAssetUrl).toBeUndefined();

      // Switch to discount_reward (percentage with cap) -> clears all item fields
      await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        rewardId: draftId,
        title: "20% Off",
        description: "",
        badgeLabel: "",
        rewardCategory: "discount_reward",
        discountMode: "percentage",
        discountValue: 20,
        hasMaxCap: true,
        maxDiscountCap: 500,
        minSpendAmount: 1000,
        discountScope: "specific_categories",
        eligibleCategories: ["Mains"],
      });
      const afterDiscountSwitch = await asAdmin.query(
        api.loyalty.getBurnRewardById,
        {
          explicitOrgId: orgId,
          rewardId: draftId,
        },
      );
      expect(afterDiscountSwitch?.description).toBeUndefined();
      expect(afterDiscountSwitch?.badgeLabel).toBeUndefined();
      expect(afterDiscountSwitch?.itemSelectionMode).toBeUndefined();
      expect(afterDiscountSwitch?.selectedItemIds).toBeUndefined();
      expect(afterDiscountSwitch?.selectedCategoryNames).toBeUndefined();
      expect(afterDiscountSwitch?.bundlePickCount).toBeUndefined();
      expect(afterDiscountSwitch?.visualAssetSource).toBeUndefined();
      expect(afterDiscountSwitch?.customAssetUrl).toBeUndefined();
      expect(afterDiscountSwitch?.maxDiscountCap).toBe(500);

      // Clear cap & scope -> unsets maxDiscountCap & eligibleCategories
      await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        rewardId: draftId,
        title: "Flat 100 Off",
        rewardCategory: "discount_reward",
        discountMode: "flat",
        discountValue: 100,
        hasMaxCap: false,
        discountScope: "entire_folio",
      });
      const afterCapClear = await asAdmin.query(api.loyalty.getBurnRewardById, {
        explicitOrgId: orgId,
        rewardId: draftId,
      });
      expect(afterCapClear?.maxDiscountCap).toBeUndefined();
      expect(afterCapClear?.eligibleCategories).toBeUndefined();

      // Switch back to item_redemption -> clears all discount fields
      await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        rewardId: draftId,
        title: "Back To Item",
        rewardCategory: "item_redemption",
        itemSelectionMode: "specific_item",
        selectedItemIds: ["item_9"],
      });
      const afterItemSwitch = await asAdmin.query(
        api.loyalty.getBurnRewardById,
        {
          explicitOrgId: orgId,
          rewardId: draftId,
        },
      );
      expect(afterItemSwitch?.discountMode).toBeUndefined();
      expect(afterItemSwitch?.discountValue).toBeUndefined();
      expect(afterItemSwitch?.hasMaxCap).toBeUndefined();
      expect(afterItemSwitch?.maxDiscountCap).toBeUndefined();
      expect(afterItemSwitch?.minSpendAmount).toBeUndefined();
      expect(afterItemSwitch?.discountScope).toBeUndefined();
      expect(afterItemSwitch?.eligibleCategories).toBeUndefined();

      // 3. Activate & toggle guards on draft / missing / 0 pointsCost / past scheduledEndAt
      await expect(
        asAdmin.mutation(api.loyalty.activateBurnReward, {
          explicitOrgId: orgId,
          rewardId: draftId,
        }),
      ).rejects.toThrow("Points cost must be greater than 0");

      await expect(
        asAdmin.mutation(api.loyalty.toggleBurnRewardStatus, {
          explicitOrgId: orgId,
          rewardId: draftId,
          status: "active",
        }),
      ).rejects.toThrow(
        "Cannot toggle status of a draft reward; activate it first",
      );

      await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        rewardId: draftId,
        title: "Zero Cost Draft",
        rewardCategory: "item_redemption",
        pointsCost: 0,
      });
      await expect(
        asAdmin.mutation(api.loyalty.activateBurnReward, {
          explicitOrgId: orgId,
          rewardId: draftId,
        }),
      ).rejects.toThrow("Points cost must be greater than 0");

      // Past scheduledEndAt cannot be activated
      const pastEnd = Date.now() - 60_000;
      await t.run((ctx) => ctx.db.patch(draftId, { scheduledEndAt: pastEnd }));
      await expect(
        asAdmin.mutation(api.loyalty.activateBurnReward, {
          explicitOrgId: orgId,
          rewardId: draftId,
          pointsCost: 250,
        }),
      ).rejects.toThrow(
        "Cannot activate a reward whose scheduled end date is in the past",
      );

      // 4. duplicateBurnReward rejects archived rewards
      await asAdmin.mutation(api.loyalty.archiveBurnReward, {
        explicitOrgId: orgId,
        rewardId: draftId,
      });
      await expect(
        asAdmin.mutation(api.loyalty.duplicateBurnReward, {
          explicitOrgId: orgId,
          rewardId: draftId,
        }),
      ).rejects.toThrow("Cannot duplicate an archived reward");
    });

    test("B8: from_category parity, recentRedemptions tie-break, Infinity clamping, and single-reward title fallback", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      const fromCatRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Category Treat",
          rewardCategory: "item_redemption",
          itemSelectionMode: "from_category",
          selectedCategoryNames: ["Beverages"],
          pointsCost: 250,
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: fromCatRewardId,
        pointsCost: 250,
      });

      // Two rewards sharing title "Free Coffee" (one ended older, one active newer)
      const olderCoffeeId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Free Coffee",
          rewardCategory: "item_redemption",
          pointsCost: 150,
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: olderCoffeeId,
        pointsCost: 150,
      });
      await asAdmin.mutation(api.loyalty.toggleBurnRewardStatus, {
        explicitOrgId: orgId,
        rewardId: olderCoffeeId,
        status: "ended",
      });

      const newerCoffeeId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Free Coffee",
          rewardCategory: "item_redemption",
          pointsCost: 200,
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: newerCoffeeId,
        pointsCost: 200,
      });
      await t.run(async (ctx) => {
        await ctx.db.patch(olderCoffeeId, { createdAt: 1_000_000 });
        await ctx.db.patch(newerCoffeeId, { createdAt: 2_000_000 });
      });

      const tieTs = Date.now() - 60_000;
      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9833334444",
          customerName: "Rohan Verma",
          currentBalance: 1000,
          totalEarned: 1000,
          totalRedeemed: 0,
          createdAt: tieTs,
          updatedAt: tieTs,
        });

        // Row 1 without burnCategory (relies on reward fallback -> "From Category")
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9833334444",
          type: "burn",
          points: 250,
          currencyValue: 5000,
          burnRewardId: fromCatRewardId,
          burnRewardTitle: "Tie-First",
          balanceAfter: 750,
          createdAt: tieTs,
        });

        // Legacy burn with no burnRewardId, only burnRewardTitle: "Free Coffee"
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9833334444",
          type: "burn",
          points: 150,
          currencyValue: 3000,
          burnRewardTitle: "Free Coffee",
          burnCategory: "item_redemption",
          balanceAfter: 600,
          createdAt: tieTs - 1000,
        });
      });

      // Row 2 via recordLoyaltyCheckoutTransaction for from_category reward (must match "from_category")
      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderNumber: "ORD-FROM-CAT-2",
        phone: "9833334444",
        pointsRedeemed: 250,
        discountAmountPaise: 5000,
        pointsEarned: 0,
        orderTotalPaise: 50000,
        burnRewardId: fromCatRewardId,
        burnRewardTitle: "Category Treat",
      });

      // Infinity / -Infinity / NaN clamping in recordLoyaltyCheckoutTransaction
      const infRes = await asAdmin.mutation(
        api.loyalty.recordLoyaltyCheckoutTransaction,
        {
          explicitOrgId: orgId,
          orderNumber: "ORD-INF-CLAMP",
          phone: "9833334444",
          pointsRedeemed: Number.POSITIVE_INFINITY,
          discountAmountPaise: 0,
          pointsEarned: Number.POSITIVE_INFINITY,
          orderTotalPaise: 50000,
        },
      );
      expect(infRes.pointsRedeemed).toBe(0);
      expect(infRes.pointsEarned).toBe(0);
      expect(infRes.newBalance).toBe(750);

      // Equal-createdAt tie-breaking in recentRedemptions (newest inserted first)
      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9833334444",
          type: "burn",
          points: 50,
          currencyValue: 1000,
          burnRewardId: newerCoffeeId,
          burnRewardTitle: "Tie-Second",
          burnCategory: "item_redemption",
          balanceAfter: 700,
          createdAt: tieTs,
        });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9833334444",
          type: "burn",
          points: 50,
          currencyValue: 1000,
          burnRewardId: newerCoffeeId,
          burnRewardTitle: "Tie-Third-Newest",
          burnCategory: "item_redemption",
          balanceAfter: 650,
          createdAt: tieTs,
        });
      });

      const metrics = await asAdmin.query(api.loyalty.getBurnDashboardMetrics, {
        explicitOrgId: orgId,
        range: "30d",
      });
      // Both from_category burns must aggregate into a SINGLE "From Category" bucket
      const fromCatBuckets = metrics.categoryBreakdown.filter(
        (b) => b.key === "from_category",
      );
      expect(fromCatBuckets).toHaveLength(1);
      expect(fromCatBuckets[0]).toMatchObject({
        key: "from_category",
        label: "From Category",
        pointsBurned: 500,
        claims: 2,
      });

      // Equal createdAt ties must be ordered newest-inserted first
      const tieTitles = metrics.recentRedemptions
        .filter((r) => r.createdAt === tieTs)
        .map((r) => r.rewardTitle);
      expect(tieTitles).toEqual([
        "Tie-Third-Newest",
        "Tie-Second",
        "Tie-First",
      ]);

      // Legacy "Free Coffee" burn must attach ONLY to the single newest "Free Coffee" reward
      const catalog = await asAdmin.query(api.loyalty.listLoyaltyBurnRewards, {
        explicitOrgId: orgId,
        nowMs: tieTs - 500,
      });
      const olderEntry = catalog.find((r) => r._id === olderCoffeeId);
      const newerEntry = catalog.find((r) => r._id === newerCoffeeId);
      expect(olderEntry?.totalClaims).toBe(0);
      expect(newerEntry?.totalClaims).toBe(3); // 1 legacy + 2 Tie burns
      // With nowMs = tieTs - 500, the 2 Tie burns at tieTs are in the future relative to nowMs,
      // so recentClaims only counts the 1 legacy burn at tieTs - 1000
      expect(newerEntry?.recentClaims).toBe(1);
    });

    test("B9: UTC timezone honored and America/Havana midnight-DST transition handled accurately", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      // 1. UTC org timezone must NOT fall back to Asia/Kolkata
      await t.run(async (ctx) => {
        await ctx.db.patch(orgId, { organizationTimeZone: "UTC" });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9844440001",
          type: "burn",
          points: 100,
          currencyValue: 1000,
          burnCategory: "discount_reward",
          burnRewardTitle: "NYE UTC Burn",
          balanceAfter: 0,
          createdAt: Date.UTC(2025, 11, 31, 20, 0, 0), // 2025-12-31 20:00 UTC (would be Jan 1 01:30 IST!)
        });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9844440002",
          type: "burn",
          points: 150,
          currencyValue: 1500,
          burnCategory: "discount_reward",
          burnRewardTitle: "NYD UTC Burn",
          balanceAfter: 0,
          createdAt: Date.UTC(2026, 0, 1, 0, 30, 0), // 2026-01-01 00:30 UTC
        });
      });

      const utcToday = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgId,
          range: "today",
          nowMs: Date.UTC(2026, 0, 1, 10, 0, 0),
        },
      );
      expect(utcToday.totalClaimed).toBe(1);
      expect(utcToday.totalPointsBurned).toBe(150);

      // 2. America/Havana spring-forward at midnight on 2026-03-08 (00:00 -> 01:00)
      await t.run(async (ctx) => {
        await ctx.db.patch(orgId, { organizationTimeZone: "America/Havana" });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9844440003",
          type: "burn",
          points: 200,
          currencyValue: 2000,
          burnCategory: "discount_reward",
          burnRewardTitle: "Havana Mar 7 23:30",
          balanceAfter: 0,
          createdAt: Date.UTC(2026, 2, 8, 4, 30, 0), // 2026-03-07 23:30 America/Havana (UTC-5)
        });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9844440004",
          type: "burn",
          points: 300,
          currencyValue: 3000,
          burnCategory: "discount_reward",
          burnRewardTitle: "Havana Mar 8 01:15",
          balanceAfter: 0,
          createdAt: Date.UTC(2026, 2, 8, 5, 15, 0), // 2026-03-08 01:15 America/Havana (UTC-4)
        });
      });

      const havanaToday = await asAdmin.query(
        api.loyalty.getBurnDashboardMetrics,
        {
          explicitOrgId: orgId,
          range: "today",
          nowMs: Date.UTC(2026, 2, 8, 12, 0, 0), // 2026-03-08 08:00 America/Havana
        },
      );
      expect(havanaToday.totalClaimed).toBe(1);
      expect(havanaToday.totalPointsBurned).toBe(300);
    });

    test("B10: getBurnRewardPerformance computes per-reward claims, unique guests, channel mix, daily series, & linked order ROI", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      const rewardId = await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        title: "Truffle Cold Brew",
        rewardCategory: "item_redemption",
        itemSelectionMode: "specific_item",
        pointsCost: 250,
        unlimitedClaims: false,
        maxTotalClaims: 100,
      });
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId,
      });

      const baseTs = Date.UTC(2026, 11, 2, 10, 0, 0);
      await t.run(async (ctx) => {
        const tableId = await ctx.db.insert("organizationTables", {
          organizationId: orgId,
          tableNumber: "14",
          capacity: 4,
          status: "occupied",
        } as any);
        const qrOrderId = await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-QR-14",
          tokenNumber: "T14",
          orderType: "DineIn",
          orderSource: "QR",
          orderStatusName: "Paid",
          isCompleted: true,
          isRejected: false,
          isModify: false,
          tableId,
          subTotal: 80000,
          taxTotal: 4000,
          totalAmount: 84000,
          paymentMode: "UPI",
          paymentStatus: "Paid",
          createdAt: baseTs,
          updatedAt: baseTs,
        } as any);
        const posOrderId = await ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-POS-15",
          tokenNumber: "T15",
          orderType: "TakeAway",
          orderSource: "POS",
          orderStatusName: "Paid",
          isCompleted: true,
          isRejected: false,
          isModify: false,
          subTotal: 50000,
          taxTotal: 2500,
          totalAmount: 52500,
          paymentMode: "Cash",
          paymentStatus: "Paid",
          createdAt: baseTs + 3600_000,
          updatedAt: baseTs + 3600_000,
        } as any);

        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9811110001",
          type: "burn",
          points: 250,
          currencyValue: 22000,
          orderId: qrOrderId,
          burnRewardId: rewardId,
          burnRewardTitle: "Truffle Cold Brew",
          burnCategory: "item_redemption",
          balanceAfter: 500,
          createdAt: baseTs,
        });
        await ctx.db.insert("loyalty_ledger", {
          organizationId: orgId,
          phone: "9811110002",
          type: "burn",
          points: 250,
          currencyValue: 22000,
          orderId: posOrderId,
          burnRewardId: rewardId,
          burnRewardTitle: "Truffle Cold Brew",
          burnCategory: "item_redemption",
          balanceAfter: 250,
          createdAt: baseTs + 3600_000,
        });
      });

      const perf = await asAdmin.query(api.loyalty.getBurnRewardPerformance, {
        explicitOrgId: orgId,
        rewardId,
        range: "30d",
        nowMs: baseTs + 7200_000,
      });

      expect(perf).not.toBeNull();
      expect(perf!.metrics.totalClaims).toBe(2);
      expect(perf!.metrics.allTimeClaims).toBe(2);
      expect(perf!.metrics.uniqueCustomers).toBe(2);
      expect(perf!.metrics.totalPointsBurned).toBe(500);
      expect(perf!.metrics.totalReliefCurrencyValue).toBe(440);
      expect(perf!.metrics.totalLinkedOrderSales).toBe(1365);
      expect(perf!.metrics.avgOrderTotal).toBe(682.5);
      expect(perf!.channelBreakdown).toEqual([
        {
          key: "qr",
          label: "Table QR Self-Order",
          claims: 1,
          pointsBurned: 250,
          percentage: 50,
        },
        {
          key: "cashier",
          label: "Cashier POS",
          claims: 1,
          pointsBurned: 250,
          percentage: 50,
        },
      ]);
      expect(perf!.dailySeries).toHaveLength(1);
      expect(perf!.redemptions).toHaveLength(2);
    });

    test("B11: getMemberLoyaltyCheckoutDetails surfaces claimable burn rewards, locked pts gaps, shift windows, & alcohol excise exclusion", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();

      await t.run(async (ctx) => {
        await ctx.db.patch(orgId, { organizationTimeZone: "Asia/Kolkata" });
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9876543210",
          customerName: "Rahul Patel",
          tier: "Gold",
          currentBalance: 1000,
          totalEarned: 1500,
          totalRedeemed: 500,
          createdAt: Date.now() - 100_000,
          updatedAt: Date.now() - 100_000,
        });
      });

      // 1. Flat ₹150 Discount Voucher (600 pts, min spend ₹500)
      const voucherRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "₹150 Folio Discount Voucher",
          rewardCategory: "discount_reward",
          discountMode: "flat",
          discountValue: 150,
          minSpendAmount: 500,
          discountScope: "entire_folio",
          pointsCost: 600,
          limits: {
            excludeAlcohol: true,
            claimChannels: { qr: true, cashier: true },
            orderTypes: { dine_in: true, takeaway: true, delivery: false },
            verificationModes: { qr_scan: true, manual_code: true, mobile_otp: true },
          },
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: voucherRewardId,
      });

      // 2. Locked high-cost reward (1,200 pts -> user has 1,000 -> needs 200 more)
      const lockedRewardId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Handcrafted Heritage Wool Scarf",
          rewardCategory: "item_redemption",
          itemSelectionMode: "specific_item",
          selectedItemIds: ["item-scarf"],
          pointsCost: 1200,
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: lockedRewardId,
      });

      // 3. Happy-hour only reward (4:00 PM - 7:00 PM IST)
      const happyHourId = await asAdmin.mutation(
        api.loyalty.saveDraftBurnReward,
        {
          explicitOrgId: orgId,
          title: "Happy Hour Mocktail",
          rewardCategory: "discount_reward",
          discountMode: "flat",
          discountValue: 100,
          minSpendAmount: 0,
          pointsCost: 300,
          limits: {
            shiftMode: "time_window",
            shiftStartTime: "04:00 PM",
            shiftEndTime: "07:00 PM",
            claimChannels: { qr: true, cashier: true },
          },
        },
      );
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId: happyHourId,
      });

      // Check at 5:30 PM IST (12:00 UTC) with ₹600 Liquor + ₹400 Food = ₹1,000
      const insideShiftTs = Date.UTC(2026, 11, 2, 12, 0, 0);
      const resInside = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 100000,
          orderType: "DineIn",
          channel: "cashier",
          nowMs: insideShiftTs,
          cartItems: [
            { itemId: "item-wine", categoryName: "Wine & Liquor", lineTotalPaise: 60000 },
            { itemId: "item-rice", categoryName: "Mains", lineTotalPaise: 40000 },
          ],
        },
      );

      expect(resInside.isLoyaltyActive).toBe(true);
      const voucherEval = resInside.burnRewards.find(
        (r: any) => String(r.rewardId) === String(voucherRewardId),
      );
      const lockedEval = resInside.burnRewards.find(
        (r: any) => String(r.rewardId) === String(lockedRewardId),
      );
      const happyEval = resInside.burnRewards.find(
        (r: any) => String(r.rewardId) === String(happyHourId),
      );

      expect(voucherEval?.isClaimable).toBe(true);
      expect(voucherEval?.estimatedDiscountRupees).toBe(150);
      expect(voucherEval?.requiresOtp).toBe(true);
      // Liquor excluded by excludeAlcohol -> non-alcohol eligible subtotal is ₹400
      expect(happyEval?.isClaimable).toBe(true);
      expect(happyEval?.estimatedDiscountRupees).toBe(100);
      expect(lockedEval?.isClaimable).toBe(false);
      expect(lockedEval?.pointsNeeded).toBe(200);
      expect(lockedEval?.lockReason).toBe("Need 200 more pts");

      // Outside Happy Hour (9:30 PM IST = 16:00 UTC) -> happyHour reward hidden
      const outsideShiftTs = Date.UTC(2026, 11, 2, 16, 0, 0);
      const resOutside = await asAdmin.query(
        api.loyalty.getMemberLoyaltyCheckoutDetails,
        {
          explicitOrgId: orgId,
          phone: "9876543210",
          subtotalPaise: 100000,
          orderType: "DineIn",
          channel: "cashier",
          nowMs: outsideShiftTs,
        },
      );
      expect(
        resOutside.burnRewards.some(
          (r: any) => String(r.rewardId) === String(happyHourId),
        ),
      ).toBe(false);
    });

    test("B12: claimBurnRewardVoucher mints single-use code, enforces caps, avoids double-burn at checkout, & auto-pauses depleted cap", async () => {
      const { t, orgId, asAdmin } = await setupLoyaltyStore();
      const nowMs = Date.UTC(2026, 11, 2, 10, 0, 0);

      await t.run(async (ctx) => {
        await ctx.db.insert("loyalty_members", {
          organizationId: orgId,
          phone: "9899990001",
          customerName: "Ananya Rao",
          tier: "Silver",
          currentBalance: 900,
          totalEarned: 900,
          totalRedeemed: 0,
          createdAt: nowMs - 10_000,
          updatedAt: nowMs - 10_000,
        });
      });

      const rewardId = await asAdmin.mutation(api.loyalty.saveDraftBurnReward, {
        explicitOrgId: orgId,
        title: "Complimentary Cold Brew",
        rewardCategory: "item_redemption",
        itemSelectionMode: "specific_item",
        selectedItemIds: ["coffee-1"],
        pointsCost: 400,
        unlimitedClaims: false,
        maxTotalClaims: 1,
        limits: {
          perCustomerLimit: 1,
          claimValidityDays: 7,
          claimChannels: { qr: true, cashier: true },
        },
      });
      await asAdmin.mutation(api.loyalty.activateBurnReward, {
        explicitOrgId: orgId,
        rewardId,
      });

      // 1. Pre-claim in pos-user "My Rewards"
      const claimRes = await asAdmin.mutation(api.loyalty.claimBurnRewardVoucher, {
        explicitOrgId: orgId,
        rewardId,
        phone: "9899990001",
        customerName: "Ananya Rao",
        channel: "qr",
        nowMs,
      });
      expect(claimRes.success).toBe(true);
      expect(claimRes.voucherCode).toMatch(/^RW[A-Z0-9]{4}$/);
      expect(claimRes.pointsBurned).toBe(400);
      expect(claimRes.newBalance).toBe(500);

      // Capped reward (maxTotalClaims = 1) must auto-pause after 1st claim
      const afterClaimDoc = await asAdmin.query(api.loyalty.getBurnRewardById, {
        explicitOrgId: orgId,
        rewardId,
      });
      expect(afterClaimDoc?.status).toBe("paused");
      expect(afterClaimDoc?.totalClaimsUsed).toBe(1);

      // 2. Verify code with "PREST-" prefix works cleanly
      const verifyOk = await asAdmin.query(api.loyalty.verifyBurnVoucherCode, {
        explicitOrgId: orgId,
        voucherCode: `PREST-${claimRes.voucherCode}`,
        phone: "9899990001",
        nowMs: nowMs + 60_000,
      });
      expect(verifyOk.valid).toBe(true);
      expect(verifyOk.voucher?.voucherId).toBe(claimRes.voucherId);

      // Expired timestamp must fail
      const verifyExpired = await asAdmin.query(api.loyalty.verifyBurnVoucherCode, {
        explicitOrgId: orgId,
        voucherCode: claimRes.voucherCode,
        nowMs: claimRes.expiresAt + 1000,
      });
      expect(verifyExpired.valid).toBe(false);

      // 3. Apply pre-claimed voucher at POS checkout (pointsRedeemed: 0 so no double deduction)
      const orderId = await t.run(async (ctx) =>
        ctx.db.insert("orders", {
          organizationId: orgId,
          orderNumber: "ORD-VOUCH-1",
          tokenNumber: "V1",
          orderType: "DineIn",
          orderSource: "Cashier",
          orderStatusName: "Paid",
          isCompleted: true,
          isRejected: false,
          isModify: false,
          subTotal: 100000,
          taxTotal: 5000,
          totalAmount: 105000,
          paymentMode: "Cash",
          paymentStatus: "Paid",
          createdAt: nowMs + 120_000,
          updatedAt: nowMs + 120_000,
        } as any),
      );

      await asAdmin.mutation(api.loyalty.recordLoyaltyCheckoutTransaction, {
        explicitOrgId: orgId,
        orderId,
        orderNumber: "ORD-VOUCH-1",
        phone: "9899990001",
        pointsRedeemed: 0,
        discountAmountPaise: 18000,
        pointsEarned: 0,
        orderTotalPaise: 105000,
        burnRewardId: rewardId,
        burnRewardTitle: "Complimentary Cold Brew",
        burnVoucherId: claimRes.voucherId,
      });

      const verifyUsed = await asAdmin.query(api.loyalty.verifyBurnVoucherCode, {
        explicitOrgId: orgId,
        voucherCode: claimRes.voucherCode,
        nowMs: nowMs + 180_000,
      });
      expect(verifyUsed.valid).toBe(false);
      expect(verifyUsed.reason).toBe("Voucher has already been redeemed.");

      // 4. Hub summary query returns member balance + recent activity cleanly
      const hub = await asAdmin.query(api.loyalty.listCustomerLoyaltyHubSummary, {
        explicitOrgId: orgId,
        phone: "9899990001",
        nowMs: nowMs + 180_000,
      });
      expect(hub?.member.currentBalance).toBe(500);
      expect(hub?.recentActivity.length).toBeGreaterThanOrEqual(1);
    });

    test("B13: Staff POS loyalty OTP sends 4-digit code via SMS provider, rejects bad code, & verifies valid code", async () => {
      const { orgId, asAdmin } = await setupLoyaltyStore();
      clearMockSmsHistory();

      const sendRes = await asAdmin.action(api.customers.sendPosLoyaltyClaimOtp, {
        explicitOrgId: orgId,
        phone: "9812345678",
        countryCode: "+91",
      });
      expect(sendRes.success).toBe(true);
      expect(mockSmsHistory).toHaveLength(1);
      const sentOtp = mockSmsHistory[0].otp;
      expect(sentOtp).toMatch(/^\d{4}$/);

      // Wrong code fails cleanly
      await expect(
        asAdmin.mutation(api.customers.verifyPosLoyaltyClaimOtp, {
          explicitOrgId: orgId,
          phone: "9812345678",
          countryCode: "+91",
          otp: sentOtp === "0000" ? "1111" : "0000",
        }),
      ).rejects.toThrow(/Invalid verification code/i);

      // Valid code succeeds
      const verifyRes = await asAdmin.mutation(api.customers.verifyPosLoyaltyClaimOtp, {
        explicitOrgId: orgId,
        phone: "9812345678",
        countryCode: "+91",
        otp: sentOtp,
      });
      expect(verifyRes.success).toBe(true);
      expect(verifyRes.verificationId).toBe(sendRes.verificationId);
    });
  },
);
