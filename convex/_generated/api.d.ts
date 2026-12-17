/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assetResolver from "../assetResolver.js";
import type * as authConfigHelper from "../authConfigHelper.js";
import type * as chefPrepPreferences from "../chefPrepPreferences.js";
import type * as crons from "../crons.js";
import type * as customerQr from "../customerQr.js";
import type * as customers from "../customers.js";
import type * as dashboardCatalog from "../dashboardCatalog.js";
import type * as dashboardDataProviders from "../dashboardDataProviders.js";
import type * as dashboardTypes from "../dashboardTypes.js";
import type * as dashboards from "../dashboards.js";
import type * as deliveryProvider from "../deliveryProvider.js";
import type * as deliverySettings from "../deliverySettings.js";
import type * as deploymentPilot from "../deploymentPilot.js";
import type * as digitalStoreImages from "../digitalStoreImages.js";
import type * as features from "../features.js";
import type * as frontDisplay from "../frontDisplay.js";
import type * as http from "../http.js";
import type * as inventory from "../inventory.js";
import type * as loyalty from "../loyalty.js";
import type * as marketplace from "../marketplace.js";
import type * as menu from "../menu.js";
import type * as menuImport from "../menuImport.js";
import type * as migrateStorageToR2 from "../migrateStorageToR2.js";
import type * as migrateStorageToR2Db from "../migrateStorageToR2Db.js";
import type * as migrations from "../migrations.js";
import type * as orderChannels from "../orderChannels.js";
import type * as orderDeliverStatuses from "../orderDeliverStatuses.js";
import type * as orderDelivers from "../orderDelivers.js";
import type * as orderPaymentSummary from "../orderPaymentSummary.js";
import type * as orderPayments from "../orderPayments.js";
import type * as orders from "../orders.js";
import type * as organizationAssets from "../organizationAssets.js";
import type * as organizationBotTokens from "../organizationBotTokens.js";
import type * as organizationCarouselScreens from "../organizationCarouselScreens.js";
import type * as organizationFeatures from "../organizationFeatures.js";
import type * as organizationLanguages from "../organizationLanguages.js";
import type * as organizationLayouts from "../organizationLayouts.js";
import type * as organizationOrderProcesses from "../organizationOrderProcesses.js";
import type * as organizationPaymentModes from "../organizationPaymentModes.js";
import type * as organizationPrinters from "../organizationPrinters.js";
import type * as organizationQrAnalytics from "../organizationQrAnalytics.js";
import type * as organizationQrCodes from "../organizationQrCodes.js";
import type * as organizationQrCustomerJourney from "../organizationQrCustomerJourney.js";
import type * as organizationQrEventsAndWebhooks from "../organizationQrEventsAndWebhooks.js";
import type * as organizationQrOrderAttribution from "../organizationQrOrderAttribution.js";
import type * as organizationQueueConfigurations from "../organizationQueueConfigurations.js";
import type * as organizationQueues from "../organizationQueues.js";
import type * as organizationSchedulePickups from "../organizationSchedulePickups.js";
import type * as organizationTables from "../organizationTables.js";
import type * as organizationUsers from "../organizationUsers.js";
import type * as organizationWaiters from "../organizationWaiters.js";
import type * as organizations from "../organizations.js";
import type * as paymentGatewayCrypto from "../paymentGatewayCrypto.js";
import type * as paymentGatewayTypes from "../paymentGatewayTypes.js";
import type * as paymentGateways from "../paymentGateways.js";
import type * as paymentMethodNormalizer from "../paymentMethodNormalizer.js";
import type * as paymentModes from "../paymentModes.js";
import type * as postpaidOrderRequests from "../postpaidOrderRequests.js";
import type * as processNotifications from "../processNotifications.js";
import type * as providerPaymentTransfers from "../providerPaymentTransfers.js";
import type * as r2 from "../r2.js";
import type * as r2SignedUrl from "../r2SignedUrl.js";
import type * as razorpay from "../razorpay.js";
import type * as rbac from "../rbac.js";
import type * as reports from "../reports.js";
import type * as reviewerAccess from "../reviewerAccess.js";
import type * as smsProvider from "../smsProvider.js";
import type * as stations from "../stations.js";
import type * as stripe from "../stripe.js";
import type * as surveyAttempts from "../surveyAttempts.js";
import type * as surveyQuestions from "../surveyQuestions.js";
import type * as surveys from "../surveys.js";
import type * as tableAvailability from "../tableAvailability.js";
import type * as taxation from "../taxation.js";
import type * as telemetry from "../telemetry.js";
import type * as userAddresses from "../userAddresses.js";
import type * as voucherAdminAnalytics from "../voucherAdminAnalytics.js";
import type * as voucherAdminCustomers from "../voucherAdminCustomers.js";
import type * as voucherAdminExports from "../voucherAdminExports.js";
import type * as voucherAdminIssued from "../voucherAdminIssued.js";
import type * as voucherAdminOfferAnalytics from "../voucherAdminOfferAnalytics.js";
import type * as voucherAdminSeed from "../voucherAdminSeed.js";
import type * as voucherAdminTransactions from "../voucherAdminTransactions.js";
import type * as voucherAudit from "../voucherAudit.js";
import type * as voucherCashierCustomer from "../voucherCashierCustomer.js";
import type * as voucherCashierHistory from "../voucherCashierHistory.js";
import type * as voucherCashierPurchase from "../voucherCashierPurchase.js";
import type * as voucherCashierRedemption from "../voucherCashierRedemption.js";
import type * as voucherCustomerGifting from "../voucherCustomerGifting.js";
import type * as voucherCustomerIssuance from "../voucherCustomerIssuance.js";
import type * as voucherCustomerOffers from "../voucherCustomerOffers.js";
import type * as voucherCustomerWallet from "../voucherCustomerWallet.js";
import type * as voucherLedger from "../voucherLedger.js";
import type * as voucherModule from "../voucherModule.js";
import type * as voucherOffers from "../voucherOffers.js";
import type * as voucherRedemption from "../voucherRedemption.js";
import type * as voucherSeedOffers from "../voucherSeedOffers.js";
import type * as voucherSharedEngine from "../voucherSharedEngine.js";
import type * as voucherTypes from "../voucherTypes.js";
import type * as voucherValidation from "../voucherValidation.js";
import type * as workstation from "../workstation.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assetResolver: typeof assetResolver;
  authConfigHelper: typeof authConfigHelper;
  chefPrepPreferences: typeof chefPrepPreferences;
  crons: typeof crons;
  customerQr: typeof customerQr;
  customers: typeof customers;
  dashboardCatalog: typeof dashboardCatalog;
  dashboardDataProviders: typeof dashboardDataProviders;
  dashboardTypes: typeof dashboardTypes;
  dashboards: typeof dashboards;
  deliveryProvider: typeof deliveryProvider;
  deliverySettings: typeof deliverySettings;
  deploymentPilot: typeof deploymentPilot;
  digitalStoreImages: typeof digitalStoreImages;
  features: typeof features;
  frontDisplay: typeof frontDisplay;
  http: typeof http;
  inventory: typeof inventory;
  loyalty: typeof loyalty;
  marketplace: typeof marketplace;
  menu: typeof menu;
  menuImport: typeof menuImport;
  migrateStorageToR2: typeof migrateStorageToR2;
  migrateStorageToR2Db: typeof migrateStorageToR2Db;
  migrations: typeof migrations;
  orderChannels: typeof orderChannels;
  orderDeliverStatuses: typeof orderDeliverStatuses;
  orderDelivers: typeof orderDelivers;
  orderPaymentSummary: typeof orderPaymentSummary;
  orderPayments: typeof orderPayments;
  orders: typeof orders;
  organizationAssets: typeof organizationAssets;
  organizationBotTokens: typeof organizationBotTokens;
  organizationCarouselScreens: typeof organizationCarouselScreens;
  organizationFeatures: typeof organizationFeatures;
  organizationLanguages: typeof organizationLanguages;
  organizationLayouts: typeof organizationLayouts;
  organizationOrderProcesses: typeof organizationOrderProcesses;
  organizationPaymentModes: typeof organizationPaymentModes;
  organizationPrinters: typeof organizationPrinters;
  organizationQrAnalytics: typeof organizationQrAnalytics;
  organizationQrCodes: typeof organizationQrCodes;
  organizationQrCustomerJourney: typeof organizationQrCustomerJourney;
  organizationQrEventsAndWebhooks: typeof organizationQrEventsAndWebhooks;
  organizationQrOrderAttribution: typeof organizationQrOrderAttribution;
  organizationQueueConfigurations: typeof organizationQueueConfigurations;
  organizationQueues: typeof organizationQueues;
  organizationSchedulePickups: typeof organizationSchedulePickups;
  organizationTables: typeof organizationTables;
  organizationUsers: typeof organizationUsers;
  organizationWaiters: typeof organizationWaiters;
  organizations: typeof organizations;
  paymentGatewayCrypto: typeof paymentGatewayCrypto;
  paymentGatewayTypes: typeof paymentGatewayTypes;
  paymentGateways: typeof paymentGateways;
  paymentMethodNormalizer: typeof paymentMethodNormalizer;
  paymentModes: typeof paymentModes;
  postpaidOrderRequests: typeof postpaidOrderRequests;
  processNotifications: typeof processNotifications;
  providerPaymentTransfers: typeof providerPaymentTransfers;
  r2: typeof r2;
  r2SignedUrl: typeof r2SignedUrl;
  razorpay: typeof razorpay;
  rbac: typeof rbac;
  reports: typeof reports;
  reviewerAccess: typeof reviewerAccess;
  smsProvider: typeof smsProvider;
  stations: typeof stations;
  stripe: typeof stripe;
  surveyAttempts: typeof surveyAttempts;
  surveyQuestions: typeof surveyQuestions;
  surveys: typeof surveys;
  tableAvailability: typeof tableAvailability;
  taxation: typeof taxation;
  telemetry: typeof telemetry;
  userAddresses: typeof userAddresses;
  voucherAdminAnalytics: typeof voucherAdminAnalytics;
  voucherAdminCustomers: typeof voucherAdminCustomers;
  voucherAdminExports: typeof voucherAdminExports;
  voucherAdminIssued: typeof voucherAdminIssued;
  voucherAdminOfferAnalytics: typeof voucherAdminOfferAnalytics;
  voucherAdminSeed: typeof voucherAdminSeed;
  voucherAdminTransactions: typeof voucherAdminTransactions;
  voucherAudit: typeof voucherAudit;
  voucherCashierCustomer: typeof voucherCashierCustomer;
  voucherCashierHistory: typeof voucherCashierHistory;
  voucherCashierPurchase: typeof voucherCashierPurchase;
  voucherCashierRedemption: typeof voucherCashierRedemption;
  voucherCustomerGifting: typeof voucherCustomerGifting;
  voucherCustomerIssuance: typeof voucherCustomerIssuance;
  voucherCustomerOffers: typeof voucherCustomerOffers;
  voucherCustomerWallet: typeof voucherCustomerWallet;
  voucherLedger: typeof voucherLedger;
  voucherModule: typeof voucherModule;
  voucherOffers: typeof voucherOffers;
  voucherRedemption: typeof voucherRedemption;
  voucherSeedOffers: typeof voucherSeedOffers;
  voucherSharedEngine: typeof voucherSharedEngine;
  voucherTypes: typeof voucherTypes;
  voucherValidation: typeof voucherValidation;
  workstation: typeof workstation;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
