# Loyalty & Rewards (`Royal Rewards` / `Royal Points`)

### Master Audit & Complete Test Cases (Easy-to-Read Edition)

> Tip: In Antigravity / VS Code, press **`Ctrl + Shift + V`** anytime to open the formatted Preview view — or read cleanly right here line by line.

Status tags used below:

- `[PASS / AUTOMATED]` — Automated & passing in Vitest (`123/123` in `pos-default`, `14/14` in `pos-user`)
- `[UI / MANUAL CHECK]` — Verified visually in browser (React client interaction / DOM click flow)

---

## Audit Findings Summary (All 5 Gaps Fixed & Verified + Stacking Bonus Fix)

### `AUD-01` — Step 4 `minOrderSpend` stays `1000` if admin skips Step 4 `[FIXED & AUTOMATED]`

- Fix: Added `deriveEffectiveMinOrderSpend` in `LoyaltyWizardContext.tsx` and invoked it inside `saveDraftToBackend` and `LoyaltyRuleStep6View.tsx` so `conditions.minOrderSpend` always stays synced to Step 2 even without opening Step 4.

### `AUD-02` — Step 3 Section 05 (`Exclude Taxes / Service Charges / Packaging Fees`) checkboxes `[FIXED & AUTOMATED]`

- Fix: Added `taxRupees`, `serviceChargeRupees`, `packagingFeeRupees` (`taxPaise` from Cashier & API args) in `evaluateLoyaltyRulePoints` across both repos so checked exclusions subtract fee components in `final_bill` and unchecked exclusions add them in `food_and_drink`.

### `AUD-03` — Step 5/6 `"Schedule for Later"` status `"scheduled"` + Dashboard `Paused` tab `[FIXED & AUTOMATED]`

- Fix: Added `"scheduled"` to `loyalty_rules.status` schema in both repos, updated `activateLoyaltyRule` to persist `"scheduled"` when `scheduleType: "range"` starts in the future, added `resolveEffectiveRuleStatus` (auto-activating scheduled rules at start date/time when `autoActivateOnStart !== false`), and updated `LoyaltyDashboardView.tsx` to display the `Paused` tab + `paused`/`scheduled` badges accurately.

### `AUD-04` — Global budget & per-customer cap recovery after order cancel/refund `[FIXED & AUTOMATED]`

- Fix: Updated `collectRuleAndCustomerLedgerUsage` in both repos to subtract negative order-linked `"adjustment"` ledger rows (`-points`) per `(ruleId, orderId)` so cancelled/fully-refunded orders restore global & per-customer limits cleanly.

### `AUD-05` — Menu Scope (`Categories` / `Items` / `Exclude Items`) + proportional discount `[FIXED & AUTOMATED]`

- Fix: Updated `evaluateLoyaltyRulePoints` in both repos so bill discounts deduct proportionally (`discountOffsetRupees * (eligibleSubtotal / subtotalRupees)`) on item/category-scoped rules when `allowDiscountedOrders: true`.

### Bonus Fix Caught by `STK-08`: Mixed `Paid Orders Only` + Immediate Rules on the Same Order `[FIXED & AUTOMATED]`

- Fix: Updated `settlePendingLoyaltyEarnForOrderInternal` in both repos to check idempotency **per `(ruleId, ruleName)`** rather than per whole `orderId`, so when Offer B (`requireSuccessfulPayment: false`) credits at checkout and Offer A (`true`) is deferred in `pendingLoyaltyEarn`, settling the order to `Paid` credits Offer A cleanly without skipping it or double-crediting Offer B.

---

---

## 0. Marketplace -> Activation -> Loyalty Settings -> Dashboard -> Performance

### `MKT-01` Fresh Marketplace Visit (`Not Installed`) `[PASS / AUTOMATED]`

- Setup: Rewards app is not installed.
- Expected: Marketplace card shows **`Not Installed`** badge and **`Purchase & Install`** button. Drawer shows 8 features & 6 channels. Clicking routes to `/marketplace/loyalty/activation`.

### `MKT-02` Installed, Setup Incomplete (`Start Setup`) `[PASS / AUTOMATED]`

- Setup: App installed (`status: "installed"`), settings not saved yet (`setupMode: "pending_setup"`).
- Expected: Marketplace card shows **`Installed — Setup Required`** and **`Start Setup`** button. Clicking opens **`/marketplace/loyalty/settings`** first (never an empty Dashboard).

### `MKT-03` Activation Screen Paths `[PASS / AUTOMATED]`

- Setup: Admin is on `/marketplace/loyalty/activation` for store `"Spice Garden"`.
- Expected: Store name renders dynamically.
  - Clicking **Start Program Setup** opens `/marketplace/loyalty/settings`.
  - Clicking **Activate & Set Up Later** marks app live (`deferred`) and returns to `/marketplace`.

### `MKT-04` Initial Settings Save Redirect `[PASS / AUTOMATED]`

- Setup: First-time save of Master Settings on `/marketplace/loyalty/settings`.
- Expected: Locks settings, updates Marketplace status to **`Installed — Live`** (`"Open Dashboard"`), and automatically redirects to **`/marketplace/loyalty`** (**Dashboard**).

### `MKT-05` Unconfigured Dashboard Guard `[PASS / AUTOMATED]`

- Setup: Open `/marketplace/loyalty` before saving Master Settings.
- Expected: Shows amber **`Complete Loyalty Settings First`** alert banner with **`Configure Loyalty Settings ->`** button.

### `DSH-01` Dashboard KPI Metrics (`today` / `7d` / `30d` / `month` / `custom`) `[PASS / AUTOMATED]`

- Setup: Place Paid orders (earn + burn), Cancelled orders, and Refunded orders.
- Expected: `activeOffersCount`, `totalPointsGiven` (**subtracts cancelled/refunded reversals**), `customersRewarded`, `pointsUsed`, and `pointsUsedValue` match net ledger totals.

### `DSH-02` Offer CRUD (`Create` / `Duplicate` / `Pause` / `Resume` / `Archive`) `[PASS / AUTOMATED]`

- Actions:
  1. Click **Create New Points Offer** -> opens fresh draft (`?step=1&new=1`).
  2. Click **Duplicate** -> creates `(Copy)` as `draft`.
  3. Toggle **Pause / Activate** -> switches this offer without deactivating other active offers.
  4. **Archive** -> moves offer to `archived` / Expired.

### `DSH-03` Dashboard Status Tabs (`All` / `Active` / `Scheduled` / `Paused` / `Draft` / `Expired`) `[PASS / AUTOMATED]`

- Expected: Paused and scheduled offers show accurate status badges and sit in their matching tabs (see `AUD-03`).

### `DSH-04` Resume Incomplete Draft & Multiple Drafts `[PASS / AUTOMATED]`

- Expected: Incomplete drafts resume to saved `currentStep`; malformed drafts show inline notice; multiple drafts stay separate by `ruleId`.

### `PRF-01` Offer Performance Screen `[PASS / AUTOMATED]`

- Setup: Open `/marketplace/loyalty/performance?ruleId=...` for an active offer.
- Expected: Shows net `pointsGiven`, `pointsUsed`, redemption %, budget progress bar (`maxTotalPoints` / `maxTotalOrders`), and Pause/End actions.

---

---

## 1. Master Loyalty Settings (`Set Points Redemption Rules`)

### `SET-01` First-Time Save (No Balance Reset) `[PASS / AUTOMATED]`

- Input: Set `20 Pts = ₹1.00`, click **Save Redemption Rules**.
- Expected: Saves settings, locks page (`MASTER LOYALTY SETTINGS LOCKED`), adds Audit Log `"Master Loyalty Settings Configured"`. Existing customer points are **not** wiped.

### `SET-02` Unlock, Edit Valuation & Confirm Reset to 0 `[PASS / AUTOMATED]`

- Input: Click **Edit Master Settings** -> **Yes, Unlock** -> change `10 Pts = ₹1.00` -> **Save** -> **Confirm Save & Reset Points to 0**.
- Expected: Updates rules, re-locks page, logs `"Master Loyalty Settings Updated"`, resets **every** customer's `currentBalance` to `0` with `loyalty_ledger` adjustment records.

### `SET-03` Unlock & Cancel Without Saving `[UI / MANUAL CHECK]`

- Input: Unlock settings, edit numbers in UI, click **Cancel & Re-Lock** (or refresh browser).
- Expected: Reverts UI back to saved values, re-locks page, customer point balances stay **unchanged**.

### `SET-04` Reset Defaults `[PASS / AUTOMATED]`

- Input: Click **Reset Defaults** -> confirm reset.
- Expected: Restores `10 Pts = ₹1.00`, `Redemption in Cart = ON`, Min `100 pts`, Tiered `15%/25%/35%`, Rupee Cap `₹500`, all 4 channels ON — and resets all customer points to `0`.

### `SET-05` Master Cart Toggle (`Redemption in Cart & POS`) = OFF `[PASS / AUTOMATED]`

- Input: Turn OFF **Enable Points Redemption in Cart & POS** and save.
- Expected: Sub-Rules A–C dim cleanly. Loyalty section/points are **completely hidden** in both **Cashier POS** and **Customer QR/Online Cart**.

### `SET-06` Master Cart Toggle (`Redemption in Cart & POS`) = ON `[PASS / AUTOMATED]`

- Input: Toggle ON + Rewards installed + at least 1 active earning offer.
- Expected: Loyalty card & points appear cleanly in Cashier Step 2 Right Column and Customer QR/Online Cart.

### `SET-07` Sub-Rule A (`Minimum Points to Redeem = 100`) `[PASS / AUTOMATED]`

- Customer balances tested: `0`, `99`, `100`, `500` pts.
- Expected:
  - `0` and `99`: Not eligible (`"Minimum 100 points required to redeem"`).
  - `100` and `500`: Eligible to redeem.

### `SET-08` Sub-Rule B (`Tiered 15% / 25% / 35%`) + Sub-Rule C (`Max Cap ₹500`) `[PASS / AUTOMATED]`

- Legacy Section 5 min-spend removed; test across bills:
  - Bill `₹250` (< `₹500`) w/ `500 pts` (`10:1`): Tier 1 `15%` = `₹37.50` (`375 pts`). **Does NOT block below ₹500.**
  - Bill `₹1,200` w/ `100 pts` (`20:1`): Allowed `100 pts (₹5.00 OFF)`.
  - Bill `₹3,000` w/ `50,000 pts` (`10:1`): Tier 2 `25%` (`₹750`) capped by ceiling -> **`₹500.00 OFF`**.
  - Bill `₹6,000` w/ `50,000 pts` (`10:1`): Tier 3 `35%` (`₹2,100`) capped by ceiling -> **`₹500.00 OFF`**.

### `SET-09` Sub-Rule B (`Flat 20%`) + Sub-Rule C (`No Additional Limit`) `[PASS / AUTOMATED]`

- Input: Bill `₹4,000` + `20,000 pts` (`10:1`).
- Expected: Full `20% = ₹800.00 OFF` (`8,000 pts`) allowed with no `₹500` cap.

### `SET-10` Section 3 Channels (`POS Counter`, `Table QR`, `Takeaway`, `Delivery`) `[PASS / AUTOMATED]`

- Expected: Disabling any channel hides Loyalty ONLY on that channel while leaving all other channels active.

### `SET-11` Section 4 (`Restaurant Billing Conditions`) `Coming Soon` `[PASS / AUTOMATED]`

- Expected: Displays `Coming Soon` badge; all 5 toggle switches are dimmed and disabled.

### `SET-12` Multi-Currency Support (`₹`, `$`, `£`) `[PASS / AUTOMATED]`

- Expected: Settings, Simulator, Receipt, Wizard Steps, and Cashier render the organization's configured currency symbol.

### `SET-13` Remaining Payable Cap Clamping `[PASS / AUTOMATED]`

- Input: Loyalty rules allow `₹300` off, but customer already applied a voucher leaving only `₹120` payable.
- Expected: Max redeemable points clamp to `₹120` so order total never goes below `₹0`.

---

---

## 2. When Should Loyalty Show in Cashier & Online Cart? (`VIS`)

- **`VIS-01` App Not Installed / Uninstalled**: Hidden everywhere. `[PASS / AUTOMATED]`
- **`VIS-02` App Installed + Cart Toggle OFF + Active Offer Exists**: Hidden everywhere. `[PASS / AUTOMATED]`
- **`VIS-03` App Installed + Cart Toggle ON + 0 Active Offers (Draft/Paused/Scheduled/Expired only)**: Hidden everywhere. `[PASS / AUTOMATED]`
- **`VIS-04` App Installed + Cart Toggle ON + Active Offer Exists + Channel OFF**: Hidden on disabled channel, visible on enabled channels. `[PASS / AUTOMATED]`
- **`VIS-05` App Installed + Cart Toggle ON + Active Offer Exists + Channel ON**: **Visible** in Cashier Step 2 Right Column (once customer phone entered) and Customer QR/Online Cart. `[PASS / AUTOMATED]`

---

---

## 3. Wizard Step 1 — Which Customers Qualify (`S1`)

### `S1-01` All Customers (`all`) `[PASS / AUTOMATED]`

- Tested with: brand new customer, returning paid customer, customer who previously redeemed.
- Expected: Everyone qualifies cleanly.

### `S1-02` First-Time Customers Only (`first_time`) `[PASS / AUTOMATED]`

- Case A — Brand new phone (`0` ledger, `0` orders): **Earns points**.
- Case B — Customer with `1` prior paid order: **0 pts**.
- Case C — Customer with ledger `earn` history (`totalEarned > 0`): **0 pts**.
- Case D — Customer whose ONLY previous order was **Cancelled / Rejected** (`isRejected: true`): **Still earns** as First-Time.
- Case E — Customer with an unpaid `Pending` order #1 tries placing Order #2: Blocked from double-claiming First-Time bonus (**0 pts** on Order #2).

### `S1-03` Returning Customers (`returning`) `[PASS / AUTOMATED]`

- Case A — Brand new phone (`0` orders): **0 pts**.
- Case B — Customer has prior POS/QR order in `orders` table (even with 0 point ledger): **Earns**.
- Case C — Customer has `totalEarned > 0`: **Earns**.

### `S1-04` Specific Selected Customers (`selected_custom`) `[PASS / AUTOMATED]`

- Case A — Saved with `+91 98765 00001`, checks out with `9876500001`: **Earns** (last-10-digit normalization).
- Case B — Saved with `9876500001`, checks out with `+919876500001`: **Earns**.
- Case C — Any non-selected phone: **0 pts**.
- Case D — Admin saves rule with `0` customers checked (`selectedCustomerPhones: []`): **0 pts** for everyone.
- Case E — Admin unchecks a previously selected customer & saves: Previously eligible phone immediately gets **0 pts**.

### `S1-05` Loyalty Members Tiers (`loyalty_members`) `[PASS / AUTOMATED]`

- Expected: Marked **`Coming Soon`**, radio disabled in UI.

### `S1-06` Offer Name & Description `[PASS / AUTOMATED]`

- Expected: Custom `ruleName` & `description` persist across draft saves, Step 6 preview, Dashboard, Ledger `ruleName`, and Cashier receipt.

---

---

## 4. Wizard Step 2 — How Customers Earn Points (`S2`)

### `S2-01` Spend More, Earn More — Multiple Tiers (`₹1,000->100`, `₹2,000->200`, `₹3,000->300`) `[PASS / AUTOMATED]`

- Bills:
  - `₹0` -> `0 pts`
  - `₹999` -> `0 pts`
  - `₹999.99` -> `0 pts`
  - `₹1,000` -> `100 pts`
  - `₹1,325` -> `100 pts` (+ Tier 2 nudge `"Add ₹675 for 200 pts"`)
  - `₹2,000` -> `200 pts`
  - `₹4,500` -> `300 pts` (gives highest tier reached within that rule, never adds Tier 1+2+3 together)

### `S2-02` Multiple Tiers — Unsorted & Custom 4th Tier `[PASS / AUTOMATED]`

- Input: Admin adds tiers out of order (`₹3,000->300`, `₹500->40`, `₹1,500->120`).
- Expected: Bill `₹1,600` earns **`120 pts`** (highest matching tier, sorted properly).

### `S2-03` Fixed Rate (`₹100 = 10 pts`) `[PASS / AUTOMATED]`

- Bills: `₹99 -> 0`, `₹100 -> 10`, `₹199 -> 10`, `₹299 -> 20`, `₹1,000 -> 100`.

### `S2-04` Fixed Rate Custom & Zero Spend Guard `[PASS / AUTOMATED]`

- Rate `₹250 = 15 pts`: `₹749 -> 30 pts`, `₹750 -> 45 pts`.
- If `spend = 0`: returns `0 pts` safely (no divide-by-zero).

### `S2-05` First-Order Bonus (`Min ₹500 -> 150 pts`) `[PASS / AUTOMATED]`

- New customer `< ₹500` -> `0 pts`
- New customer `= ₹500` -> `150 pts`
- New customer `₹2,500` -> `150 pts`
- Returning customer `₹2,500` -> `0 pts`
- First-order w/ `firstOrderMinSpend = 0` on `₹50` order -> `150 pts`

### `S2-06` Special Days — Weekly (`["Wed", "Fri"]`) `[PASS / AUTOMATED]`

- Tuesday `11:59 PM` -> `0 pts`
- Wednesday `12:01 AM` / Friday `06:00 PM` -> **Earns**
- Empty days `[]` -> `0 pts`

### `S2-07` Special Days — Specific Calendar Dates (`dates`) in Org Timezone (`Asia/Kolkata`) `[PASS / AUTOMATED]`

- Input: `specificDates: ["2026-12-25"]`.
- Test timestamps:
  - `2026-12-24T19:00:00Z` (`12:30 AM Dec 25 IST`) -> **Earns**!
  - `2026-12-25T19:00:00Z` (`12:30 AM Dec 26 IST`) -> **`0 pts`**!

### `S2-08` Special Days — Date Range (`2026-12-20` to `2026-12-25`) `[PASS / AUTOMATED]`

- Inclusive on Dec 20 & Dec 25 (`earns`); Dec 19 & Dec 26 -> `0 pts`.

### `S2-09` Special Days — Time Window (`All Day` vs `Custom` Same-Day vs `Overnight Wrap`) `[PASS / AUTOMATED]`

- `All Day` at `02:00 AM` -> **Earns**
- `Custom` `05:00 PM – 10:00 PM` -> inclusive bounds
- `Custom` **Overnight** `10:00 PM – 02:00 AM`: `09:59 PM -> 0`, `11:30 PM -> earns`, `01:30 AM -> earns`, `02:01 AM -> 0`

### `S2-10` Special Days — Bonus Types (`total` / `double` / `fixed`) `[PASS / AUTOMATED]`

- Base tier `₹1,000 -> 100 pts`:
  - `total` (`1x`) -> `100 pts`
  - `double` (`2x`) -> `200 pts`
  - `fixed` (`+ bonus`) -> `base + bonusFixedPoints`

---

---

## 5. Wizard Step 3 — Which Orders Count (`S3`)

### `S3-01` Order Types (`Dine-In`, `Takeaway`, `Delivery`) `[PASS / AUTOMATED]`

- Rule allows `DineIn` only -> `TakeAway`, `ScheduledPickup`, `Delivery`, `ScheduledDelivery` return `0`.
- Rule allows `Delivery` only -> `Delivery` & `ScheduledDelivery` earn; `DineIn` & `TakeAway` return `0`.

### `S3-02` Ordering Channels (`Cashier`, `QR`, `Online`) `[PASS / AUTOMATED]`

- Rule enables `qr` & `online`, disables `cashier` -> Cashier gets `0`; QR/Online earn. Vice versa works identically.

### `S3-03` Branches (`All Branches` vs `Selected Branches`) `[PASS / AUTOMATED]`

- `Selected Branches` radio shows `Coming Soon` badge; `All Branches` active.

### `S3-04` Menu Scope: All Items `[PASS / AUTOMATED]`

- All food, drinks, and add-ons count toward subtotal.

### `S3-05` Menu Scope: Specific Categories Only `[PASS / AUTOMATED]`

- Cart = `₹400 Starter + ₹600 Pizza` (`₹1,000` total); Rule targets `[" starters "]` (case/space variation):
  - Fixed rate (`₹100 = 10 pts`): earns **`40 pts`** (ignores ₹600 Pizza).
  - Tiered (`Tier >= ₹600`): earns **`0 pts`** (eligible ₹500 < ₹600).

### `S3-06` Menu Scope: Specific Items Only (incl. Add-ons) `[PASS / AUTOMATED]`

- Cart = `Item A (₹200 + ₹50 cheese add-on) × 2` (`₹500`) + `Item B` (`₹500`). Rule targets `[Item A]`.
- Expected: Evaluates strictly on `₹500`.

### `S3-07` Menu Scope: Exclude Items `[PASS / AUTOMATED]`

- Rule excludes `[Alcohol Item]`:
  - Cart = `Alcohol (₹600) + Biryani (₹400)` -> earns on **`₹400`** only.
  - Cart = `Alcohol (₹1,000)` **only** -> eligible subtotal `₹0` -> **`0 pts`**.

### `S3-08` Bill Calculation Basis (`Food & Drink` vs `Final Bill`) `[PASS / AUTOMATED]`

- Subtotal = `₹1,000`, GST/Charges = `₹180`, Final Bill = `₹1,180`:
  - `food_and_drink` uses `₹1,000` (`100 pts` at 10/₹100)
  - `final_bill` uses `₹1,180` (`110 pts` at 10/₹100)

### `S3-09` Exclusions Checkboxes (`Taxes`, `Service Charges`, `Packaging`) (`AUD-02`) `[PASS / AUTOMATED]`

- `food_and_drink` w/ `excludeTaxes: false, excludeServiceCharges: true, excludePackagingFees: false` adds Tax + Packaging only.
- `final_bill` w/ `excludeTaxes: true, excludeServiceCharges: false, excludePackagingFees: true` subtracts Tax + Packaging from Final Bill cleanly.

---

---

## 6. Wizard Step 4 — Guardrails & Bill Rules (`S4`)

### `S4-01` Section 01 `minOrderSpend` Sync When Skipping Step 4 (`AUD-01`) `[PASS / AUTOMATED]`

- `deriveEffectiveMinOrderSpend` derives exact Level 1 threshold automatically from Step 2 when saving/activating from any step.

### `S4-02` Guardrail #1: Paid Orders Only (`requireSuccessfulPayment: true`) `[PASS / AUTOMATED]`

- Pay Later / `Pending` order placed:
  - Immediately after placement: `pointsEarned = 0`, `pendingLoyaltyEarn` stored on order, `burn` (if any) applied cleanly.
  - Partial `Credit` payment that leaves `paymentStatus = "Pending"`: points remain deferred.
  - Order marked `Paid` via `completeOrder`, `addOrderPayment`, or `confirmOrderPayment`: deferred points credit **once** and `pendingLoyaltyEarn` clears.
  - Retrying settlement: **idempotent**, no double points.

### `S4-03` Guardrail #1 OFF (`requireSuccessfulPayment: false`) `[PASS / AUTOMATED]`

- Pay Later / `Pending` order earns points **immediately** at order creation.

### `S4-04` Guardrail #2: Discounted Orders = OFF (`allowDiscountedOrders: false`) `[PASS / AUTOMATED]`

- Customer uses loyalty points OR promo/gift voucher (`hasDiscountApplied: true`):
  - Earning drops to **`0 pts`**.
  - Redemption button/discount stays **active** (never resets or flickers).

### `S4-05` Guardrail #2: Discounted Orders = ON (`allowDiscountedOrders: true`) (`AUD-05`) `[PASS / AUTOMATED]`

- Order subtotal `₹1,000`, discount `₹200` (`₹800` net):
  - `food_and_drink` -> calculates on `₹800` = **`80 pts`**.
  - `final_bill` -> calculates on post-discount `billTotal`.
  - With `menuScopeMode: "categories"` (`₹500 Starters + ₹500 Pizza`) -> proportional discount `-₹100` -> evaluates on `₹400` (`40 pts`).

### `S4-06` Guardrail #3: Cancelled / Rejected Orders (`excludeCancelledOrders: true`) `[PASS / AUTOMATED]`

- Paid order cancelled via `cancelOrder` or `updateOrderStatus` (`"Cancelled"` / `"Order Rejected"`): `-50` earned removed, `+100` burned restored, repeat cancel is idempotent, Dashboard `totalPointsGiven` nets to `0`.
- Unpaid `Pending` order (with `pendingLoyaltyEarn` + `burn`) cancelled: `pendingLoyaltyEarn` cleared + `+100` burned restored.

### `S4-07` Guardrail #3: Item Removal & Quantity Reduction (`excludeCancelledOrders: true`) `[PASS / AUTOMATED]`

- Paid order `₹1,200` (`2×₹500 Pasta + ₹200 Bread -> 120 pts`):
  - Reduce Pasta qty `2 -> 1` (`updateOrderItemQuantity`): recalculates `₹700 -> 70 pts`, deducts `50 pts`.
  - Delete Bread (`deleteMultipleOrderItems`): recalculates `₹500 -> 50 pts`, deducts `20 pts`.
  - Delete ALL remaining items (`0` items left): behaves like full cancel (reverses all earned).

### `S4-08` Guardrail #3 OFF (`excludeCancelledOrders: false`) `[PASS / AUTOMATED]`

- Cancel/reject Paid order when checkbox is OFF -> customer **keeps** earned points.

### `S4-09` Customer Already Spent Earned Points Before Cancel `[PASS / AUTOMATED]`

- Customer starts `0`, earns `100` on Order #1, burns `60` on Order #2 (`bal = 40`), then all items on Order #1 are removed -> clamps balance cleanly to **`0`** (never negative).

### `S4-10` Guardrail #4: Refunded Orders (`refundDeduction: true`) `[PASS / AUTOMATED]`

- Paid `₹1,000` order (`earned 100 pts`, `burned 50 pts`):
  - Sequential partial refunds (`30% -> 50%`) deduct exact cumulative proportional points.
  - Final full refund (`Refunded` 100%) deducts remaining earned points **AND restores `50` burned pts**.

### `S4-11` Guardrail #4 OFF (`refundDeduction: false`) `[PASS / AUTOMATED]`

- Full `Refunded` when checkbox is OFF -> earned points remain with customer.

---

---

## 7. Wizard Step 5 — Dates, Global Budgets & Customer Limits (`S5`)

### `S5-01` `scheduleType: "immediate"` `[PASS / AUTOMATED]`

- Active right away regardless of past `startDate`.

### `S5-02` `scheduleType: "ongoing"` `[PASS / AUTOMATED]`

- Ignores start/end dates; always active.

### `S5-03` `scheduleType: "range"` Date + Time Bounds (`Asia/Kolkata`) `[PASS / AUTOMATED]`

- Range `2026-12-01 10:00 AM` to `2026-12-05 08:00 PM`:
  - Nov 30 & Dec 01 `09:59 AM` -> `0 pts`
  - Dec 01 `10:00 AM` & Dec 05 `08:00 PM` -> **Earns**
  - Dec 05 `08:01 PM` & Dec 06 -> `0 pts`

### `S5-04` Global Budget Caps (`maxTotalOrders` / `maxTotalPoints`) & Recovery (`AUD-04`) `[PASS / AUTOMATED]`

- Offer hitting `maxTotalOrders` or `maxTotalPoints` auto-pauses to `status: "paused"`.
- Cancelling/fully refunding a capped order restores global & per-customer eligibility.

### `S5-05` Customer Limit: `Once Per Customer` (`once`) `[PASS / AUTOMATED]`

- Earns on 1st qualifying order for this rule; 2nd order gets `0` from this rule.

### `S5-06` Customer Limit: `Orders Per Day` (`1`) + `Total Orders Per Customer` (`2`) `[PASS / AUTOMATED]`

- Same IST day -> `0 pts`; next IST day after midnight (`12:05 AM IST`) -> **Earns** (`total = 1 < 2`); lifetime count `2` reached -> `0 pts`.

### `S5-07` Scheduled Status (`Schedule for Later` vs `Activate Now`) (`AUD-03`) `[PASS / AUTOMATED]`

- Future-start `"range"` saves as `status: "scheduled"` (`activeOffersCount` excludes it until start); once start date/time arrives, `resolveEffectiveRuleStatus` activates it automatically in Dashboard & Checkout.

---

---

## 8. Wizard Step 6 — Check & Start (`S6`)

- **`S6-01` Summary Accuracy**: Review page shows exact Segment, Calculation, Channels, Order Types, Menu Scope, Bill Basis, Guardrails, Schedule, Limits, & Sample Scenarios matching Steps 1–5. `[PASS / AUTOMATED]`
- **`S6-02` Multiple Active Offers Allowed**: Creating/activating Offer #2 while Offer #1 is running succeeds cleanly without disabling Offer #1. `[PASS / AUTOMATED]`
- **`S6-03` Draft Isolation (`?new=1` vs `?ruleId=...`)**: Multiple drafts never overwrite each other's settings. `[PASS / AUTOMATED]`

---

---

## 9. Multi-Offer Stacking Permutations (`STK`)

When multiple offers are `active` simultaneously, **every offer whose conditions match sums its points into the customer's total earned points**:

### `STK-01` All 3 Active Offers Match (`Base + 1st Order + VIP`) `[PASS / AUTOMATED]`

- Sums `100 + 180 + 350 =` **`630 pts`**; writes **3 separate `earn` rows** in ledger.

### `STK-02` Subset Match (Only 2 of 3 Offers Match) `[PASS / AUTOMATED]`

- New non-VIP customer: Sums `A(100) + B(180) + C(0) =` **`280 pts`** (`2 earn rows`).

### `STK-03` First-Time -> Returning Hand-Off Across 2 Orders `[PASS / AUTOMATED]`

- Order 1 (`₹1,000`): `A(100) + B(200) + C(0) =` **`300 pts`**.
- Order 2 (`₹1,000`): `A(100) + B(0) + C(50) =` **`150 pts`** (Total balance **`450 pts`**).

### `STK-04` 4-Way Heterogeneous Stacking (`Single + Tiers + 1st Order + Special Day 2x`) `[PASS / AUTOMATED]`

- Friday `7:00 PM IST`, `₹2,000`: `100 + 250 + 150 + 400 =` **`900 pts`**.

### `STK-05` Overlapping Menu Scopes (`All` + `Categories` + `Exclude Items`) `[PASS / AUTOMATED]`

- Sums each offer over its qualifying cart slice (`All(150) + Drinks(100) = 250 pts` on Online Delivery).

### `STK-06` Partial Match Across Channels & Order Types `[PASS / AUTOMATED]`

- Online Delivery order matches Online Delivery offers and skips Cashier-only / Dine-In-only offers cleanly.

### `STK-07` Mixed `Allow Discounted Orders` (`true` vs `false`) on Discounted Order `[PASS / AUTOMATED]`

- Discount applied (`₹100` off `₹1,000`): Offer A (`true`) calculates post-discount **`90 pts`**; Offer B (`false`) = **`0 pts`** -> **`90 pts`** total.

### `STK-08` Mixed `Paid Orders Only` (`true` vs `false`) on Unpaid `Pending` Order `[PASS / AUTOMATED]`

- Offer B (`false`) credits **`+200 pts` immediately**, Offer A (`true`) stores **`100 pts` in `pendingLoyaltyEarn`**; when order becomes `Paid`, **per-rule settlement** credits **`+100 pts`** (total **`300 pts`**) without skipping Offer A or double-crediting Offer B.

### `STK-09` Mixed `Cancel Reversal` (`true` vs `false`) `[PASS / AUTOMATED]`

- Order earned `A(100, rev=true) + B(200, rev=false)` -> cancelling reverses A only, customer keeps **`200 pts`**.

### `STK-10` Mixed `Refund Reversal` (`true` vs `false`) `[PASS / AUTOMATED]`

- 50% refund deducts `A` (`50 pts`) and leaves `B` (`200 pts`) untouched -> balance `250 pts`.

### `STK-11` Mixed Global Budget Auto-Pause (`Offer A cap = 1`, `Offer B unlimited`) `[PASS / AUTOMATED]`

- Order 1 earns `A + B` -> Offer A pauses (`paused`); Offer B stays `active` for Order 2.

### `STK-12` Mixed Customer Frequency (`A: once`, `B: 1/day + 2 max`, `C: unlimited`) Across Days `[PASS / AUTOMATED]`

- Enforces `once`, midnight IST rollover for daily limit, and lifetime cap independently per rule.

### `STK-13` Stacked Tiered Next-Tier Unlock Nudge `[PASS / AUTOMATED]`

- Flat Offer A (`100 pts`) + Tiered Offer B (`₹1,000->100`, `₹2,000->200`) still surfaces Offer B's Tier 2 unlock nudge.

---

---

## 10. Cashier POS (`pos-default`) & Customer QR/Online (`pos-user`) End-to-End

- **`POS-01` Cashier Step 2 Right Column Card**: Hidden until customer phone entered; displays `Auto-Calculated Order Benefit`, balance, `Yes, Apply` / `No, Keep Points`, and earning/next-tier footer. `[PASS / AUTOMATED]`
- **`POS-02` Cashier Toggle Sync & Post-Discount Earn**: Clicking `Yes, Apply` stays selected through Convex refetch, adds discount row in Step 2 Order Summary & Bottom Bar, and updates earning to post-discount bill (`discountAmountPaise` + `taxPaise`). `[UI / MANUAL CHECK]` + `[PASS / AUTOMATED]`
- **`POS-03` Cashier Step 2 Pay Later vs Step 3 Pay Now**: Step 3 Left Panel has no duplicate toggle card (keeps discount line); Pay Later defers `requireSuccessfulPayment` points until paid, Pay Now credits immediately. `[PASS / AUTOMATED]`
- **`QR-01` Customer Cart Phone Prompt**: Without phone (`hasValidPhone: false`), shows `"Add your mobile number to view balance & redeem points."` + Add Phone button. `[PASS / AUTOMATED]`
- **`QR-02` Customer Cart Voucher Conflict**: When `allowWithGiftCards: false` and promo voucher is applied, disables point redemption; when `true`, allows both clamped cleanly. `[PASS / AUTOMATED]`
- **`QR-03` Customer Order Lifecycle Reversals**: Confirming online payment (`confirmOrderPayment` / `addOrderPayment`) settles deferred points once; `updateOrderStatus` (`"Rejected"`), `cancelOrder`, item removal, and partial/full refund reverse/claw back cleanly. `[PASS / AUTOMATED]`

---

---

## 11. Burning Rewards Catalog & 6-Step Burn Wizard (`BRN` & `B1`–`B9`)

> Covers Admin **Earning | Burning** Dashboard (`LoyaltyBurnDashboardView.tsx`), **6-Step Burning Reward Wizard** (`/marketplace/loyalty/rewards/create`), designer-vs-production audit corrections, and `convex/loyalty.ts` burning CRUD/metrics/ledger integration.

### 11A. Burning Catalog Dashboard (`BRN-DSH`)

- **`BRN-DSH-01` Tab Switching & URL Sync (`earning` vs `burning`)** `[PASS / AUTOMATED]`
  - Clicking **Burning** switches dashboard to `LoyaltyBurnDashboardView` and updates URL to `?tab=burning`.
  - Clicking **Earning** switches back to `?tab=earning`.
- **`BRN-DSH-02` Empty State & Dynamic Metrics Cards (`B1`, `B4`, `B9`)** `[PASS / AUTOMATED]`
  - Fresh store renders zeroed metrics (`0` Claims, `0` Points Burned, `0` Relief Currency Value, empty `categoryBreakdown` and `recentRedemptions`, `dominantCategory: null`).
  - Time filters (`today`, `7d`, `month`, `30d`) calculate growth % and daily averages strictly in store timezone (`UTC`, `Asia/Kolkata`, DST transitions like `America/Havana`).
- **`BRN-DSH-03` Live Catalog Actions (`Toggle Status`, `Duplicate`, `Archive`, `Resume Draft`)** `[PASS / AUTOMATED]`
  - Pausing/activating/ending updates `toggleBurnRewardStatus` (blocking draft activation until `activateBurnReward` runs with `pointsCost > 0`).
  - `duplicateBurnReward` clones into a clean `draft` at Step 1 (`"<Title> (Copy)"`).
  - `archiveBurnReward` excludes reward from catalog and rejects further edits.
  - Clicking `+ Create New Reward` navigates to `/marketplace/loyalty/rewards/create?step=1&new=1`; clicking `Resume` on a draft navigates to `?step=<currentStep>&rewardId=<id>`.

### 11B. 6-Step Burn Wizard UI & Backend Sync (`BRN-WIZ`)

- **`BRN-WIZ-01` Step 1 — Item Redemption (`item_redemption`)** `[PASS / AUTOMATED]`
  - Card 1 strictly renders **Item Redemption** (never designer's `"Free Food or Drink"`).
  - Supports 3 fulfillment modes: `specific_item`, `from_category`, and `multi_choice_bundle` (`bundlePickCount` stepper).
  - Catalog & categories sync live from `api.menu.getOrganizationMenu` (with fallback catalog if menu unseeded); `Visual Pass Asset` supports `pos_item_photo` or `custom_banner` URL; wallet pass previews update live in `noir` / `amber` / `emerald` / `navy`.
- **`BRN-WIZ-02` Step 1 — Discount Reward (`discount_reward`) & Alcohol Excise Guardrail** `[PASS / AUTOMATED]`
  - Supports `percentage` (`%` rate + optional `Enable Cap` `maxDiscountCap`) and `flat` (`currencySymbol` resolved dynamically via `resolveOrganizationCurrency`).
  - `minSpendAmount` sets minimum bill spend; `discountScope` switches `entire_folio` vs `specific_categories` with `Alcohol State Excise Exclusion` (`limits.excludeAlcohol`) enforcement toggle.
  - Switching between `item_redemption` and `discount_reward` strips opposite-category fields cleanly in both `buildSaveDraftBurnPayload` and `saveDraftBurnReward` (`B7`).
- **`BRN-WIZ-03` Step 2 — Reward Details & Presentation (`Reward Identity & Thumbnail Media`)** `[PASS / AUTOMATED]`
  - Public Reward Name (`75`-char limit counter), Reward Tagline / Subtitle, Customer-Facing Description, Reward Thumbnail Media (`pos_item_photo` vs `custom_banner` via **Change Photo -> Upload Banner**), and Pass Finish sync live to Wallet Pass Preview and Convex (`saveDraftBurnReward`).
- **`BRN-WIZ-04` Step 3 — Points Required (`How Many Points Are Needed?`) & Kitchen Margin** `[PASS / AUTOMATED]`
  - Points threshold input (`PTS` / Royal Loyalty Units), `-50` / `+50` steppers, range slider (`50`–`5000`), quick presets (`500`–`2,000`, `Custom`), Master ratio valuation (`pointsToCurrency`), summed menu benefit (`computeCoveredMenuValue`), Diner Value Multiplier, and Item Redemption `Kitchen Cost & Food Margin` % meter.
- **`BRN-WIZ-05` Step 4 — Availability & Limits (`When Can Customers Get This Reward?`)** `[PASS / AUTOMATED]`
  - Audience Eligibility (`all`, `loyalty_members`, `first_time`, `returning`, `vip_tiers`, `selected_custom` via `listStoreCustomers`), Total Reward Quantity (`unlimitedClaims` vs capped `maxTotalClaims` + pool utilization bar), Customer Claim Limit (`Unlimited`, `Once Only`, `Custom Limit` + `resetCadence` pills & `perOrderLimit`), `immediate` vs `scheduled` dates (`scheduledStartAt`, `scheduledEndAt`), interactive 7-day selector matrix (`All Days` / `Weekdays Only` / `Weekends Only` / `Custom`), and Shift Period (`all_day` vs `time_window` `shiftStartTime`–`shiftEndTime`).
- **`BRN-WIZ-06` Step 5 — Redemption & Validity (`How Can Customers Use This Reward?`)** `[PASS / AUTOMATED]`
  - Claim channels (`qr`, `cashier`), order types (`dine_in`, `takeaway`, `delivery`), voucher claim validity presets (`same_day`/`3`/`7`/`15`/`30` days + `Custom` day input with Validity Simulation timeline SVG), POS verification modes (`qr_scan`, `manual_code`, `mobile_otp`), `excludeAlcohol` + `allowStackingWithEarn` guardrails, and live Customer Mobile Claimed Pass QR preview.
- **`BRN-WIZ-07` Step 6 — Review, Pre-Publish Analytics & Publish Reward (`activateBurnReward`)** `[PASS / AUTOMATED]`
  - Summarizes Steps 1–5 with per-step `Edit` links (`Edit Type`, `Edit Details`, Steps 3–5), `System Verification & Launch Readiness` dynamic 6-item checklist, `Cashier POS Terminal Receipt View`, `Projected Campaign Analytics`, Publish confirmation modal -> `Confirm & Publish` -> `"Reward Published!"` with `View Reward Analytics` and `Return to Loyalty Hub`.
- **`BRN-ANL-01` Per-Reward Burning Analytics (`/marketplace/loyalty/rewards/performance/[id]`)** `[PASS / AUTOMATED]`
  - `LoyaltyBurnDashboardView` reward title click and `View Analytics` menu action navigate to `LoyaltyBurnRewardPerformanceView`, displaying KPIs (Total Claims, Unique Customers, Points Burned, Bill Relief Given, Avg Linked Order Bill), Daily Redemption Velocity bars, Supply Cap Utilization, Channel Mix (`qr` vs `cashier`), Configured Rules, and searchable Customer Redemption Activity ledger.

### 11C. Convex Burning Ledger, Reversals & Isolation (`B1`–`B10`)

- **`B1`–`B5`** `[PASS / AUTOMATED]`: Empty dashboard zero-state, full CRUD/scheduled auto-activation lifecycle, paise-to-major + fallback ratio relief valuation, store-timezone date boundaries, multi-tenant org isolation, and negative-burn clamping (`pointsRedeemed: -250 -> 0`).
- **`B6` Full Order Cancel/Reject + Refund Netting & Partial Restoration** `[PASS / AUTOMATED]`:
  - Rejected (`updateOrderStatus` -> `Order Rejected`) and 100% refunded (`addOrderPayment` Debit) burn orders net to `0` claims / `0` points burned across catalog and dashboard.
  - Partial point restoration adjustment scales currency relief cleanly while manual goodwill adjustments (`orderId: undefined`) are ignored.
- **`B7`–`B9` Field Cleanup, `from_category` Parity, Tie-Break & DST Rollovers** `[PASS / AUTOMATED]`:
  - Rejects `NaN`/`Infinity`/negative numeric inputs; enforces draft category cleanup; aggregates `from_category` burns under `"From Category"`; orders equal-timestamp ledger rows newest-first; respects `UTC` and `America/Havana` midnight DST.
- **`B10` Per-Reward Analytics (`getBurnRewardPerformance`)** `[PASS / AUTOMATED]`:
  - Computes real net claims, unique customer count, points burned, bill relief currency value, linked order gross sales (`avgOrderTotal`), QR vs Cashier channel split, and timezone-grouped `dailySeries`.

### 11D. Known Checkout End-to-End Scope Note (Audit Finding)

- **Admin <-> Convex Sync (`100% Complete`)**: Creating, saving drafts, hydrating, duplicating, pausing, archiving, scheduling, and viewing claim/relief metrics for `loyalty_burn_rewards` are fully synced and tested.
- **POS Cashier / Customer QR (`pos-user`) Catalog Selection (`Pending Checkout Phase`)**: `recordLoyaltyCheckoutTransaction` already logs `burnRewardId`, `burnRewardTitle`, and `burnCategory` into `loyalty_ledger`, **however** `getMemberLoyaltyCheckoutDetails` currently returns only Master Settings raw-point bill discount quotes (`redemption.maxRedeemablePoints`) and does not yet surface or enforce specific `loyalty_burn_rewards` vouchers (e.g., picking an Item Redemption / Discount Reward voucher at POS Step 2 or QR cart and auto-pausing `maxTotalClaims` on burn).
