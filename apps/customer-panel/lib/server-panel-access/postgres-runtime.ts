import { registerServerStoreToolsRepository } from '../server-store-tools/runtime.ts';
import {registerServerPlatformCommerceRepository} from '../server-platform-commerce/runtime.ts';
import {createPostgresPlatformCommerceRepository} from '../server-platform-commerce/repository.ts';
import {PostgresOrderEditRepository} from '@celebix/saas-data';
import {registerServerOrderEditRepository} from '../server-order-edit/runtime.ts';
import {createPostgresEmailMarketingConnectionRepository,createPostgresEmailMarketingWebhookRepository,createEmailMarketingProviders} from '@celebix/saas-data';
import {emailMarketingConfiguration} from '../server-email-marketing/config.ts';
import {registerServerEmailMarketingRepository,registerServerEmailMarketingWebhookRepository} from '../server-email-marketing/runtime.ts';
import {PostgresNativeMarketingRepository} from '@celebix/saas-data';
import {nativeMarketingPublicConfiguration,registerServerNativeMarketingRepository} from '../server-native-marketing/runtime.ts';
import "server-only";
import {PostgresLoyaltyRepository} from '@celebix/saas-data';
import {registerServerLoyaltyRepository} from '../server-loyalty/runtime.ts';
import {PostgresStoreToolsRepository,PostgresCommercialPlanRepository} from '@celebix/saas-data';
import {registerServerCommercialPlanRepository} from '../server-commercial-plan/runtime.ts';

import { randomBytes, randomUUID } from "node:crypto";
import process from "node:process";

import {
  PostgresAbandonedCartRepository,
  PostgresBarcodeLabelRepository,
  PostgresAdminDomainRepository,
  PostgresCatalogRepository,
  PostgresCatalogOnboardingRepository,
  PostgresCatalogAdminRepository,
  PostgresMerchantAdminRepository,
  PostgresRestockAdminRepository,
  PostgresStoreEngagementAdminRepository,
  PostgresLuckyWheelAdminRepository,
  PostgresOrderBumpAdminRepository,
  PostgresReviewCollectionRepository,
  PostgresProductPageReviewRepository,
  PostgresMerchantContentRepository,
  PostgresSeoRepository,
  createPostgresGoogleMarketingRepository,
  createPostgresGoogleMerchantRepository,
  PostgresStorePolicyAdminRepository,
  PostgresMerchantProviderProfileRepository,
  PostgresPaymentMethodRepository,
  PostgresPaytrProductInstallmentRepository,
  PostgresAnalyticsRepository,
  PostgresCustomerRepository,
  PostgresInventoryRepository,
  PostgresIyzicoSandboxEvidenceAppRepository,
  PostgresPricingRepository,
  PostgresReferencePricingRepository,
  PostgresPromotionRepository,
  PostgresPublicStorefrontRepository,
  PostgresOrderRepository,
  PostgresInStoreSalesRepository,
  PostgresAccountingRepository,
  PostgresQuickOrderLinkRepository,
  PostgresQuickOrderPrivateRepository,
  PostgresShippingAdminRepository,
  PostgresShippingWorkflowRepository,
  PostgresToshiProviderRepository,
  PostgresToshiConversationRepository,
  PostgresContentAuthoringRepository,
  PostgresContentResourceAuthoringRepository,
  PostgresContentResearchRepository,
  parseMerchantProviderCredentialKeyring,
} from "@celebix/saas-data";
import {
  IYZICO_GENERATED_BUILD_METADATA,
  createAkbankInquiryCompatibleFetch,
  createBoundedProviderTransport,
} from "@celebix/payment-adapters";
import pg from "pg";

import type { CustomerPanelStagingAuthConfig } from "../panel-auth-authority/config.ts";
import {
  createDefaultCustomerPanelCredentialProviderRegistry,
  createDefaultHostedPaymentAdapterRegistry,
  resolveCustomerPanelPaymentActivationMode,
} from "../payment-provider-adapters/default.ts";
import { createPanelSessionPersistenceApproval } from "../panel-session-persistence/activation.ts";
import { createPostgresPanelSessionRepository } from "../panel-session-persistence/postgres-panel-session-repository.ts";
import { createPostgresCrossHostSessionHandoffRepository } from "../cross-host-session-handoff/postgres-repository.ts";
import { createPostgresPanelStoreOptionRepository } from "../panel-store-options/postgres-repository.ts";
import { registerServerAdminHostAuthRuntime } from "../server-admin-host-auth/runtime.ts";
import {createPostgresProductTaxRepository} from '@celebix/saas-data';
import {registerServerProductTaxRepository} from '../server-product-tax/runtime.ts';
import { registerServerCatalogRepository } from "../server-catalog/runtime.ts";
import { registerServerBarcodeLabelRepository } from "../server-barcode-labels/runtime.ts";
import { registerServerCatalogOnboardingRepository } from "../server-catalog-onboarding/runtime.ts";
import { registerServerCatalogAdminRepository } from "../server-catalog-admin/runtime.ts";
import { registerServerLuckyWheelRepository } from "../server-lucky-wheel/runtime.ts";
import { registerServerStoreEngagementRepository } from "../server-store-engagement/runtime.ts";
import { registerServerOrderBumpRepository } from "../server-order-bumps/runtime.ts";
import { registerServerRestockRepository } from "../server-restock/runtime.ts";
import { registerServerReviewCollectionRepository } from "../server-review-collection/runtime.ts";
import { createPostgresFloristSettingsRepository } from "../server-florist-settings/repository.ts";
import { registerServerFloristSettingsRepository } from "../server-florist-settings/runtime.ts";
import { registerServerProductPageReviewRepository } from "../server-product-page-reviews/runtime.ts";
import { registerServerMerchantAdminRepository } from "../server-merchant-admin/runtime.ts";
import { registerServerMerchantContentRepository } from "../server-merchant-content/runtime.ts";
import { registerServerSeoRepository } from "../server-seo/runtime.ts";
import { registerServerGoogleMarketingRepository } from "../server-google-marketing/runtime.ts";
import { googleMarketingConfiguration } from "../server-google-marketing/config.ts";
import {registerServerGoogleMerchantRepository} from '../server-google-merchant/runtime.ts';
import {registerServerTrendyolRuntime} from '../server-trendyol/runtime.ts';
import {createPostgresTrendyolRepository,createPostgresTrendyolWorkflowRepository,TrendyolProvider} from '@celebix/saas-data';
import { merchantContentReady } from "../server-merchant-content/readiness.ts";
import { registerServerStorePolicyRepository } from "../server-store-policy/runtime.ts";
import { registerServerPaymentMethodRepository, registerServerPaytrProductInstallmentRepository } from "../server-payment-methods/runtime.ts";
import { registerServerAnalyticsRepository } from "../server-analytics/runtime.ts";
import { registerServerAbandonedCartRepository } from "../server-abandoned-carts/runtime.ts";
import { registerServerOrderRepository } from "../server-orders/runtime.ts";
import { registerServerInStoreSalesRepository } from "../server-in-store-sales/runtime.ts";
import { registerServerAccountingRepository } from "../server-accounting/runtime.ts";
import { registerServerCustomerRepository } from "../server-customers/runtime.ts";
import { registerServerInventoryRepository } from "../server-inventory/runtime.ts";
import { registerServerIyzicoActivationRuntime } from "../server-iyzico-activation/runtime.ts";
import { registerServerPricingRepository } from "../server-pricing/runtime.ts";
import { registerServerReferencePricingRepository } from "../server-reference-pricing/runtime.ts";
import { registerServerPromotionsRepository } from "../server-promotions/runtime.ts";
import { registerServerProviderExecutionRuntime } from "../server-provider-execution/runtime.ts";
import { registerServerToshiProviderRuntime } from "../server-toshi-providers/runtime.ts";
import { registerServerContentAuthoringRuntime } from "../server-content-authoring/runtime.ts";
import { PostgresToshiCreditRepository } from "@celebix/saas-data";
import { registerServerToshiCreditsRuntime } from "../server-toshi-credits/runtime.ts";
import { registerServerToshiImageAltRuntime } from "../server-toshi-image-alts/runtime.ts";
import { registerServerPolicyAuthoringRuntime } from "../server-policy-authoring/runtime.ts";
import { createPostgresCentralToshiRepository,registerServerCentralToshiRepository } from "../server-toshi-providers/central-repository.ts";
import { registerServerContentResourceAuthoringRuntime } from "../server-content-resource-authoring/runtime.ts";
import { registerServerContentResearchRuntime } from "../server-content-research/runtime.ts";
import { registerServerToshiChatRuntime } from "../server-toshi-chat/runtime.ts";
import { createDefaultShippingAdapter } from "../server-shipping/default.ts";
import { registerServerShippingRuntime } from "../server-shipping/runtime.ts";
import { createToshiProviderAdapterRegistry } from "../toshi-provider-adapters/registry.ts";
import { createPostCommitInvalidatingRepository, DIRECT_SAVE_INVALIDATION } from "../server-cache/invalidation.ts";
import { registerPanelBrandingRepository } from "../server-panel-branding/service.ts";
import {
  QUICK_LINK_SERVER_ENVIRONMENT_FIELDS,
  parseQuickLinkServerConfig,
} from "../server-quick-links/config.ts";
import { registerServerQuickLinksRuntime } from "../server-quick-links/runtime.ts";
import {
  createApprovedStagingServerPanelAccessRuntime,
  type ServerPanelAccessRuntime,
} from "./runtime.ts";

const { Pool } = pg;
const TIMEOUTS = Object.freeze({
  poolCheckoutMs: 2_000,
  statementMs: 5_000,
  lockMs: 5_000,
  idleTransactionMs: 5_000,
});

async function preflight(pool: pg.Pool, databaseName: string): Promise<void> {
  const client = await pool.connect();
  let transactionActive = false;
  let destroyClient = false;
  try {
    const result = await client.query(`SELECT
      current_setting('server_version_num')::integer AS version_num,
      current_database() AS database_name,
      role.rolsuper AS is_superuser,
      pg_has_role(current_user, 'celebix_saas_identity', 'MEMBER') AS identity_member,
      pg_has_role(current_user, 'celebix_saas_app', 'MEMBER') AS catalog_member,
      pg_has_role(current_user, 'celebix_saas_workflow', 'MEMBER') AS workflow_member,
      pg_has_role(current_user, 'celebix_saas_host_resolver', 'MEMBER') AS host_resolver_member,
      to_regclass('saas.principals') IS NOT NULL
        AND to_regclass('saas.stores') IS NOT NULL
        AND to_regclass('saas.memberships') IS NOT NULL
        AND to_regclass('saas.plans') IS NOT NULL
        AND to_regclass('saas.plan_features') IS NOT NULL
        AND to_regclass('saas.plan_limits') IS NOT NULL
        AND to_regclass('saas.subscriptions') IS NOT NULL
        AND to_regclass('saas.registration_workflows') IS NOT NULL
        AND to_regclass('saas.oidc_transactions') IS NOT NULL
        AND to_regclass('saas.registration_verified_identities') IS NOT NULL
        AND to_regclass('saas.registration_tenant_completions') IS NOT NULL
        AND to_regclass('saas.panel_sessions') IS NOT NULL
        AND to_regclass('saas.panel_session_handoffs') IS NOT NULL
        AND to_regclass('saas.panel_browser_bindings') IS NOT NULL
        AND to_regclass('saas.products') IS NOT NULL
        AND to_regclass('saas.product_variants') IS NOT NULL
        AND to_regclass('saas.catalog_operations') IS NOT NULL AS migrations_001_019,
      to_regclass('saas.orders') IS NOT NULL
        AND to_regclass('saas.order_items') IS NOT NULL
        AND to_regclass('saas.order_events') IS NOT NULL
        AND to_regclass('saas.order_notes') IS NOT NULL
        AND to_regclass('saas.order_operations') IS NOT NULL AS migrations_022,
      to_regclass('saas.order_email_deliveries') IS NOT NULL
        AND to_regprocedure('saas.order_email_admin_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.order_email_admin_retry(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid)') IS NOT NULL AS order_email_repository,
      to_regclass('saas.order_drafts') IS NOT NULL
        AND to_regclass('saas.order_draft_lines') IS NOT NULL
        AND to_regclass('saas.order_draft_operations') IS NOT NULL
        AND to_regclass('saas.manual_order_inventory_commitments') IS NOT NULL AS migrations_078,
      to_regclass('saas.order_archive_operations') IS NOT NULL
        AND to_regclass('saas.order_archive_state') IS NOT NULL
        AND to_regprocedure('saas.orders_get_with_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.orders_get_with_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.orders_archive_eligibility(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.orders_archive_eligibility(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.orders_list_archived(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.orders_list_archived(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,text,bigint,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.orders_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,text,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.orders_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,text,text)','EXECUTE')
        AND to_regprocedure('saas.orders_restore(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,text,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.orders_restore(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,text,text)','EXECUTE') AS order_archive_repository,
      to_regclass('saas.record_deletion_operations') IS NOT NULL
        AND to_regprocedure('saas.order_deletion_impact(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.order_deletion_impact(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.delete_order(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.delete_order(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)','EXECUTE')
        AND to_regprocedure('saas.delete_order_recover(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.delete_order_recover(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)','EXECUTE') AS order_deletion_repository,
      to_regclass('saas.checkout_provider_configs') IS NOT NULL
        AND to_regclass('saas.quick_order_links') IS NOT NULL
        AND to_regclass('saas.quick_order_link_items') IS NOT NULL
        AND to_regclass('saas.quick_order_link_operations') IS NOT NULL
        AND to_regclass('saas.quick_order_redemption_sessions') IS NOT NULL
        AND to_regclass('saas.checkout_payment_attempts') IS NOT NULL
        AND to_regclass('saas.checkout_inventory_reservations') IS NOT NULL
        AND to_regclass('saas.checkout_callback_receipts') IS NOT NULL
        AND to_regclass('saas.checkout_reconciliation_jobs') IS NOT NULL
        AND to_regclass('saas.checkout_reconciliation_run') IS NOT NULL
        AND to_regclass('saas.checkout_reconciliation_receipts') IS NOT NULL
        AND to_regclass('saas.checkout_operations') IS NOT NULL AS migrations_024_026,
      to_regclass('saas.panel_sessions') IS NOT NULL AS sessions,
      to_regclass('saas.admin_domains') IS NOT NULL
        AND to_regclass('saas.cross_host_panel_handoffs') IS NOT NULL
        AND to_regprocedure('saas.resolve_public_admin_brand(text,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.issue_cross_host_panel_handoff(text,text,uuid,uuid,text,text,uuid,text,timestamp with time zone,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.redeem_cross_host_panel_handoff(text,text,text,uuid,uuid,uuid,text,text,timestamp with time zone,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.recover_cross_host_panel_handoff(uuid,text,text,text,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.list_panel_session_store_options(text,text,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.revoke_principal_panel_sessions(text,text,text,timestamp with time zone)') IS NOT NULL AS tenant_admin_auth,
      EXISTS (
        SELECT 1 FROM pg_proc JOIN pg_namespace n ON n.oid=pronamespace
        WHERE n.nspname='saas' AND proname='resolve_panel_session'
      ) AS session_resolver,
      EXISTS (
        SELECT 1 FROM pg_proc JOIN pg_namespace n ON n.oid=pronamespace
        WHERE n.nspname='saas' AND proname='rotate_panel_session'
      ) AS session_rotator,
      EXISTS (
        SELECT 1 FROM pg_proc JOIN pg_namespace n ON n.oid=pronamespace
        WHERE n.nspname='saas' AND proname='revoke_panel_session'
      ) AS session_revoker,
      EXISTS (
        SELECT 1 FROM pg_proc JOIN pg_namespace n ON n.oid=pronamespace
        WHERE n.nspname='saas' AND proname='recover_panel_session_operation'
      ) AS session_recovery,
      to_regprocedure('saas.catalog_get_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.catalog_get_product_details_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,boolean)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_product_details_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,boolean)','EXECUTE')
        AND to_regprocedure('saas.catalog_get_product_preview_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_product_preview_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)','EXECUTE') AS catalog_reader,
      to_regprocedure('saas.catalog_list_products(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,text,integer,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_list_products(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,text,integer,timestamp with time zone,uuid)','EXECUTE') AS catalog_lister,
      to_regprocedure('saas.catalog_list_products_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,text,integer,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_list_products_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,text,integer,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.catalog_list_products_v5(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,text,text,text,uuid,uuid,uuid,text,integer,timestamp with time zone,text,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_list_products_v5(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,text,text,text,uuid,uuid,uuid,text,integer,timestamp with time zone,text,uuid)','EXECUTE')
        AND to_regprocedure('saas.catalog_get_dashboard_summary_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_dashboard_summary_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)','EXECUTE') AS catalog_list_projection,
      to_regprocedure('saas.catalog_list_variant_choices(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)') IS NOT NULL AS catalog_variant_choice_lister,
      to_regprocedure('saas.catalog_create_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,text,text,text,text,text,text,text,text,bigint,bigint,bigint,boolean,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_create_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,text,text,text,text,text,text,text,text,bigint,bigint,bigint,boolean,bigint,jsonb)','EXECUTE') AS catalog_creator,
      to_regprocedure('saas.catalog_update_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,text,text,text,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_update_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,text,text,text,text)','EXECUTE') AS catalog_updater,
      to_regprocedure('saas.catalog_archive_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_archive_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint)','EXECUTE') AS catalog_archiver,
      to_regprocedure('saas.catalog_restore_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_restore_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint)','EXECUTE') AS catalog_restorer,
      to_regprocedure('saas.catalog_create_variant(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,text,text,text,bigint,bigint,bigint,boolean,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_create_variant(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,text,text,text,bigint,bigint,bigint,boolean,bigint,jsonb)','EXECUTE') AS variant_creator,
      to_regprocedure('saas.catalog_update_variant(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,bigint,text,text,text,bigint,bigint,bigint,boolean,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_update_variant(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,bigint,text,text,text,bigint,bigint,bigint,boolean,bigint,jsonb)','EXECUTE') AS variant_updater,
      to_regprocedure('saas.catalog_archive_variant(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,bigint)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_archive_variant(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid,bigint)','EXECUTE') AS variant_archiver,
      to_regprocedure('saas.catalog_recover_operation(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS catalog_recovery,
      to_regclass('saas.record_deletion_operations') IS NOT NULL
        AND to_regprocedure('saas.catalog_product_deletion_impact(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_product_deletion_impact(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.delete_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.delete_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)','EXECUTE')
        AND to_regprocedure('saas.delete_product_recover(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.delete_product_recover(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)','EXECUTE') AS catalog_product_deletion_repository,
      to_regprocedure('saas.catalog_get_product_details(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,boolean)') IS NOT NULL AS catalog_details,
      to_regclass('saas.catalog_product_profiles') IS NOT NULL
        AND to_regclass('saas.catalog_categories') IS NOT NULL
        AND to_regclass('saas.catalog_product_categories') IS NOT NULL
        AND to_regclass('saas.catalog_variant_commerce_profiles') IS NOT NULL
        AND to_regclass('saas.catalog_product_channels') IS NOT NULL
        AND to_regclass('saas.catalog_onboarding_operations') IS NOT NULL
        AND to_regprocedure('saas.catalog_get_onboarding_options(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_onboarding_options(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)','EXECUTE')
        AND to_regprocedure('saas.catalog_get_onboarding_options_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_onboarding_options_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)','EXECUTE')
        AND to_regprocedure('saas.catalog_onboard_product_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid[],jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_onboard_product_v2(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid[],jsonb)','EXECUTE')
        AND to_regprocedure('saas.catalog_onboard_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid[],jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_onboard_product(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,uuid[],jsonb)','EXECUTE')
        AND to_regprocedure('saas.catalog_get_product_editor(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_product_editor(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.catalog_update_merchandising(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_update_merchandising(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,jsonb)','EXECUTE')
        AND to_regprocedure('saas.catalog_publish_after_media(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,integer)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_publish_after_media(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,integer)','EXECUTE')
        AND to_regprocedure('saas.catalog_recover_onboarding_operation(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_recover_onboarding_operation(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)','EXECUTE') AS catalog_onboarding_repository,
      to_regprocedure('saas.catalog_list_categories(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_list_categories(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone)','EXECUTE')
        AND to_regprocedure('saas.catalog_create_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_create_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,jsonb)','EXECUTE')
        AND to_regprocedure('saas.catalog_update_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_update_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,jsonb)','EXECUTE')
        AND to_regprocedure('saas.catalog_archive_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_archive_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint)','EXECUTE')
        AND to_regclass('saas.catalog_category_order_operations') IS NOT NULL
        AND to_regprocedure('saas.guard_catalog_category_order_operation_mutation()') IS NOT NULL
        AND NOT has_function_privilege('public',to_regprocedure('saas.guard_catalog_category_order_operation_mutation()'),'EXECUTE')
        AND EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid=to_regclass('saas.catalog_category_order_operations')
          AND tgname='catalog_category_order_operations_immutable' AND tgfoid=to_regprocedure('saas.guard_catalog_category_order_operation_mutation()')
          AND tgenabled='O' AND tgtype=27 AND NOT tgisinternal)
        AND EXISTS(SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='saas.catalog_categories'::regclass AND attname='image_asset_id' AND NOT attisdropped)
        AND to_regprocedure('saas.catalog_reorder_categories(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_reorder_categories(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,jsonb)','EXECUTE')
        AND to_regprocedure('saas.catalog_recover_category_order(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_recover_category_order(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)','EXECUTE') AS catalog_category_repository,
      to_regclass('saas.catalog_category_product_order_state') IS NOT NULL
        AND to_regclass('saas.catalog_category_product_order_operations') IS NOT NULL
        AND to_regprocedure('saas.catalog_get_category_product_order(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_get_category_product_order(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.catalog_reorder_category_products(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,uuid[])') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_reorder_category_products(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,uuid[])','EXECUTE')
        AND to_regprocedure('saas.catalog_recover_category_product_order(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_recover_category_product_order(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)','EXECUTE') AS catalog_category_product_order_repository,
      to_regprocedure('saas.catalog_category_deletion_impact(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.catalog_category_deletion_impact(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND to_regprocedure('saas.delete_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.delete_category(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)','EXECUTE')
        AND to_regprocedure('saas.delete_category_recover(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.delete_category_recover(uuid,uuid,uuid,uuid,text,bigint,bigint,timestamp with time zone,uuid,text)','EXECUTE') AS catalog_category_deletion_repository,
      to_regprocedure('saas.merchant_action_authority_error(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text)') IS NOT NULL AS merchant_action_authority,
      to_regclass('saas.shipping_provider_profiles') IS NOT NULL
        AND to_regclass('saas.shipping_provider_resources') IS NOT NULL
        AND to_regclass('saas.shipping_shipments') IS NOT NULL
        AND to_regprocedure('saas.shipping_connection_current(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.shipping_connection_setup(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.shipping_connection_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,text,jsonb,text,text,bigint)') IS NOT NULL
        AND to_regprocedure('saas.shipping_validation_claim_job(uuid,text,timestamp with time zone,integer,uuid)') IS NOT NULL
        AND to_regprocedure('saas.shipping_validation_open_credential(uuid,text,uuid,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.shipping_quote_begin(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,jsonb,uuid,text,uuid,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.shipping_shipment_begin(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,text,uuid,uuid,text,uuid,uuid,uuid)') IS NOT NULL
        AND to_regprocedure('saas.shipping_shipment_for_order(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.shipping_fulfillment_claim_job(uuid,text,timestamp with time zone,integer,uuid)') IS NOT NULL
        AND to_regprocedure('saas.shipping_fulfillment_open(uuid,text,uuid,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.shipping_shipment_action_begin(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,bigint,text,uuid,text,uuid)') IS NOT NULL
        AND to_regprocedure('saas.shipping_shipment_action_claim(uuid,text,timestamp with time zone,integer,uuid)') IS NOT NULL
        AND to_regprocedure('saas.shipping_shipment_action_open(uuid,text,uuid,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.shipping_shipment_label_current(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid)') IS NOT NULL AS shipping_repository,
      to_regclass('saas.toshi_provider_configs') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_list_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_connection_identity(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_connect(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,text,jsonb,text,bigint,text,text,jsonb,bigint)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_select_model(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text,text,bigint)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_set_default(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text,bigint)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_revoke(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text,bigint)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_get_authority(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.toshi_provider_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS toshi_provider_repository,
      to_regclass('saas.toshi_conversations') IS NOT NULL
        AND to_regclass('saas.toshi_messages') IS NOT NULL
        AND to_regclass('saas.toshi_generation_operations') IS NOT NULL
        AND to_regclass('saas.toshi_generation_events') IS NOT NULL
        AND to_regprocedure('saas.toshi_conversation_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.toshi_conversation_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.toshi_conversation_begin_turn(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND to_regprocedure('saas.toshi_conversation_complete_turn(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.toshi_conversation_fail_turn(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.toshi_conversation_recover_turn(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.toshi_conversation_begin_turn(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.toshi_conversation_complete_turn(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,jsonb)','EXECUTE') AS toshi_conversation_repository,
      to_regprocedure('saas.merchant_analytics_dashboard(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL AS analytics_dashboard,
      to_regprocedure('saas.orders_get_dashboard_summary(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL AS order_summary,
      to_regprocedure('saas.orders_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL AS order_lister,
      to_regprocedure('saas.orders_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL AS order_reader,
      to_regprocedure('saas.orders_get_neighbors(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL AS order_neighbors,
      to_regprocedure('saas.orders_transition_status(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL AS order_status_transition,
      to_regprocedure('saas.orders_transition_payment(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL AS order_payment_transition,
      to_regprocedure('saas.orders_update_shipping(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,jsonb,jsonb)') IS NOT NULL AS order_shipping_update,
      to_regprocedure('saas.orders_add_note(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,text)') IS NOT NULL AS order_note_adder,
      to_regprocedure('saas.orders_archive_note(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid)') IS NOT NULL AS order_note_archiver,
      to_regprocedure('saas.orders_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS order_recovery,
      to_regprocedure('saas.order_drafts_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,integer,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.order_drafts_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.order_drafts_create(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.order_drafts_update(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.order_drafts_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.order_drafts_convert(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.order_drafts_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS order_draft_repository,
      to_regprocedure('saas.abandoned_carts_summary(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.abandoned_carts_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,text,bigint,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.abandoned_carts_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.abandoned_carts_mark_recovered(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.abandoned_carts_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.abandoned_carts_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.commerce_cart_recovery_link_issue(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,text,integer)') IS NOT NULL
        AND to_regprocedure('saas.commerce_cart_recovery_attempt_record(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,text,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.commerce_cart_recovery_link_issue(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid,uuid,text,integer)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.commerce_cart_recovery_attempt_record(uuid,uuid,uuid,uuid,text,bigint,timestamptz,uuid,uuid,text,text)','EXECUTE')
        AND to_regprocedure('saas.public_cart_mutate_without_customer_identity_v103(text,timestamp with time zone,jsonb,uuid,text,text,timestamp with time zone,uuid,text,text,bigint,uuid,uuid,integer)') IS NOT NULL
        AND to_regprocedure('saas.abandoned_carts_projection(uuid,uuid)') IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM pg_catalog.pg_attribute AS attribute
          WHERE attribute.attrelid = to_regclass('saas.abandoned_carts')
            AND attribute.attname = 'customer_id'
            AND NOT attribute.attisdropped
        )
        AND pg_catalog.strpos(COALESCE((
          SELECT procedure.prosrc
          FROM pg_catalog.pg_proc AS procedure
          WHERE procedure.oid = to_regprocedure('saas.abandoned_carts_projection(uuid,uuid)')
        ), ''), '''firstProductName''') > 0
        AND pg_catalog.strpos(COALESCE((
          SELECT procedure.prosrc
          FROM pg_catalog.pg_proc AS procedure
          WHERE procedure.oid = to_regprocedure('saas.abandoned_carts_projection(uuid,uuid)')
        ), ''), '''customerId''') > 0 AS abandoned_cart_repository,
      to_regprocedure('saas.customers_summary(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.customers_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.customers_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.customers_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,text,text,text,jsonb,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.customers_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.customers_add_note(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.customers_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS customer_repository,
      to_regprocedure('saas.catalog_admin_list_resources(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.catalog_admin_save_resource(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,text,text,text,jsonb,uuid[])') IS NOT NULL
        AND to_regprocedure('saas.catalog_admin_list_reviews(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.catalog_admin_import_products(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,bigint,uuid,text,uuid,text,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.catalog_admin_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS catalog_admin_repository,
      to_regprocedure('saas.merchant_admin_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.merchant_admin_effective_starter_presentation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.merchant_admin_list_events(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.merchant_admin_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,text,jsonb,text)') IS NOT NULL
        AND to_regprocedure('saas.merchant_admin_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.merchant_admin_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS merchant_admin_repository,
      to_regclass('saas.store_policy_pages') IS NOT NULL
        AND to_regprocedure('saas.store_policy_list_admin(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.store_policy_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text,bigint,text,text)') IS NOT NULL
        AND to_regprocedure('saas.store_policy_recover(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS store_policy_repository,
      to_regprocedure('saas.merchant_provider_profile_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text)') IS NOT NULL
        AND to_regprocedure('saas.merchant_provider_profile_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,text,text,jsonb,text,jsonb,text,text,integer,text,integer,text,bigint)') IS NOT NULL
        AND to_regprocedure('saas.merchant_provider_profile_save_verification(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,text,text,jsonb,text,jsonb,text,text,integer,text,integer,bigint)') IS NOT NULL
        AND to_regprocedure('saas.merchant_provider_profile_disable(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.merchant_provider_profile_revoke(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.merchant_provider_profile_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS merchant_provider_profile_repository,
      to_regclass('saas.payment_methods') IS NOT NULL
        AND to_regclass('saas.payment_method_operations') IS NOT NULL
        AND to_regprocedure('saas.payment_method_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.payment_method_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,uuid,text,text,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.payment_method_set_state(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,text)') IS NOT NULL
        AND to_regprocedure('saas.payment_method_reorder(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.payment_method_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS payment_method_repository,
      to_regprocedure('saas.payment_provider_keyed_lifecycle_preflight()') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.payment_provider_keyed_lifecycle_preflight()',
          'EXECUTE'
        ) AS payment_provider_keyed_lifecycle,
      to_regprocedure('saas.iyzico_iframe_tenant_activation_runtime_preflight()') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.iyzico_iframe_tenant_activation_runtime_preflight()',
          'EXECUTE'
        ) AS iyzico_activation_runtime,
      to_regprocedure('saas.quick_order_hosted_payment_authority_preflight()') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.quick_order_hosted_payment_authority_preflight()',
          'EXECUTE'
        ) AS quick_order_hosted_authority,
      to_regprocedure('saas.quick_links_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_create(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid[],uuid[],bigint[],uuid,text,text,text,jsonb,jsonb,text,text,bigint,bigint,bigint,text,text,jsonb,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_create_hosted(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid[],uuid[],bigint[],uuid,text,text[],text,jsonb,text,text,text,jsonb,jsonb,text,text,bigint,bigint,bigint,text,text,jsonb,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_cancel(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_duplicate(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,uuid[],text,text,jsonb,uuid,text)') IS NOT NULL AS quick_link_repository,
      to_regprocedure('saas.quick_links_get_provider_readiness(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_configure_provider(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,text,text,jsonb,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_revoke_provider(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_reveal_credential(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.quick_links_reveal_provider_configuration(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL AS quick_link_private_repository,
      to_regclass('saas.store_analytics_connections') IS NOT NULL
        AND to_regclass('saas.analytics_connection_operations') IS NOT NULL
        AND to_regclass('saas.analytics_delivery_outbox') IS NOT NULL
        AND to_regprocedure('saas.analytics_connection_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.analytics_connection_begin(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid)') IS NOT NULL
        AND to_regprocedure('saas.analytics_connection_activate(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.analytics_connection_disable(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.analytics_connection_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS analytics_repository,
      to_regclass('saas.promotions') IS NOT NULL
        AND to_regclass('saas.promotion_versions') IS NOT NULL
        AND to_regclass('saas.promotion_targets') IS NOT NULL
        AND to_regclass('saas.promotion_code_batches') IS NOT NULL
        AND to_regclass('saas.promotion_codes') IS NOT NULL
        AND to_regclass('saas.promotion_operations') IS NOT NULL
        AND to_regclass('saas.promotion_deletions') IS NOT NULL
        AND to_regclass('saas.promotion_usage_reservations') IS NOT NULL
        AND to_regclass('saas.promotion_redemptions') IS NOT NULL
        AND to_regclass('saas.promotion_audit_events') IS NOT NULL
        AND to_regclass('saas.order_promotion_snapshots') IS NOT NULL
        AND to_regclass('saas.order_discount_allocations') IS NOT NULL
        AND to_regprocedure('saas.promotion_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text[],text[],text[],text[],timestamp with time zone,timestamp with time zone,integer,timestamp with time zone,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text[],text[],text[],text[],timestamp with time zone,timestamp with time zone,integer,timestamp with time zone,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_detail_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_detail_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_delete_impact_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_delete_impact_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_delete_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_delete_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_delete_recover_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_delete_recover_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_create_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,text,jsonb)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_create_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,text,jsonb)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_update_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,jsonb)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_update_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,jsonb)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_lifecycle_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_lifecycle_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_duplicate_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,bigint,text,text[])') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_duplicate_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,bigint,text,text[])',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_simulate_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,jsonb,jsonb)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_simulate_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,jsonb,jsonb)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_conflicts_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_conflicts_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,jsonb)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_margin_check_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,jsonb)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_margin_check_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,bigint,jsonb)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_picker_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,integer,text,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_picker_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,integer,text,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_store_timezone_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_store_timezone_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_storefront_origin_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_storefront_origin_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_picker_resolve_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,uuid[])') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_picker_resolve_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,uuid[])',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_create_code_batch_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,integer,text,integer,integer,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_create_code_batch_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,uuid,integer,text,integer,integer,timestamp with time zone)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_code_batch_status_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_code_batch_status_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_code_batch_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,integer,timestamp with time zone,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_code_batch_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,integer,timestamp with time zone,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_codes_csv_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_codes_csv_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_analytics_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_analytics_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_analytics_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,integer)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_analytics_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,integer)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_overview_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,integer)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_overview_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,integer)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_legacy_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,integer,timestamp with time zone,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_legacy_list_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,integer,timestamp with time zone,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_legacy_resolve_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_legacy_resolve_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)',
          'EXECUTE'
        )
        AND to_regprocedure('saas.promotion_recover_operation_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text)') IS NOT NULL
        AND has_function_privilege(
          'celebix_saas_app',
          'saas.promotion_recover_operation_v1(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text)',
          'EXECUTE'
        ) AS promotion_repository,
      to_regclass('saas.inventory_locations') IS NOT NULL
        AND to_regclass('saas.inventory_balances') IS NOT NULL
        AND to_regclass('saas.inventory_movements') IS NOT NULL
        AND to_regclass('saas.purchase_orders') IS NOT NULL
        AND to_regclass('saas.purchase_order_lines') IS NOT NULL
        AND to_regclass('saas.inventory_operations') IS NOT NULL
        AND to_regclass('saas.inventory_counts') IS NOT NULL
        AND to_regclass('saas.inventory_count_lines') IS NOT NULL
        AND to_regclass('saas.inventory_transfers') IS NOT NULL
        AND to_regclass('saas.inventory_transfer_lines') IS NOT NULL
        AND to_regclass('saas.inventory_location_operations') IS NOT NULL AS inventory_relations,
      to_regprocedure('saas.create_store_default_inventory_location()') IS NOT NULL
        AND EXISTS(
          SELECT 1
          FROM pg_catalog.pg_trigger AS trigger
          WHERE trigger.tgrelid='saas.stores'::pg_catalog.regclass
            AND trigger.tgname='stores_default_inventory_location'
            AND NOT trigger.tgisinternal
            AND trigger.tgenabled='O'
            AND trigger.tgfoid='saas.create_store_default_inventory_location()'::pg_catalog.regprocedure
        ) AS inventory_default_location_lifecycle,
      to_regclass('saas.price_lists') IS NOT NULL
        AND to_regclass('saas.price_list_items') IS NOT NULL
        AND to_regclass('saas.price_list_rules') IS NOT NULL
        AND to_regclass('saas.price_list_operations') IS NOT NULL AS pricing_relations,
      to_regprocedure('saas.inventory_list_locations(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.inventory_list_balances(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.purchasing_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.purchasing_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.purchasing_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,uuid,text,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.purchasing_transition(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND to_regprocedure('saas.purchasing_receive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,uuid,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.inventory_counts_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.inventory_counts_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.inventory_counts_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,uuid,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.inventory_counts_start(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_counts_commit(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_counts_cancel(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_transfers_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.inventory_transfers_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.inventory_transfers_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,uuid,uuid,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.inventory_transfers_dispatch(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_transfers_receive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_transfers_cancel(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.inventory_locations_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text)') IS NOT NULL
        AND to_regprocedure('saas.inventory_locations_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.inventory_locations_recover(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL AS inventory_repository
      ,to_regprocedure('saas.pricing_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.pricing_get(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.pricing_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint,text,jsonb,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.pricing_activate(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.pricing_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.pricing_recover_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND to_regprocedure('saas.pricing_preview(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,uuid[])') IS NOT NULL AS pricing_repository
       ,to_regprocedure('saas.resolve_effective_variant_price(uuid,uuid,text,timestamp with time zone,text)') IS NOT NULL AS pricing_resolver
      ,to_regclass('saas.barcode_label_templates') IS NOT NULL
        AND to_regclass('saas.barcode_print_jobs') IS NOT NULL
        AND to_regclass('saas.barcode_print_job_items') IS NOT NULL
        AND to_regclass('saas.barcode_label_operations') IS NOT NULL
        AND to_regclass('saas.barcode_label_sequences') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_list_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,text,uuid,uuid,uuid,boolean,text,integer,integer,text,integer,uuid)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_template_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_template_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,bigint,text,jsonb,boolean)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_template_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,bigint)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_generate_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_reserve_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_generate_ean13_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.barcode_label_reserve_ean13_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND to_regprocedure('saas.barcode_print_job_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND to_regprocedure('saas.barcode_print_job_create_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,uuid,bigint,text,jsonb,text,text,integer,jsonb)') IS NOT NULL
        AND to_regprocedure('saas.barcode_print_job_get_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_list_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,text,text,uuid,uuid,uuid,boolean,text,integer,integer,text,integer,uuid)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_template_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_template_save(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,bigint,text,jsonb,boolean)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_template_archive(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,bigint)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_generate_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,jsonb)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_reserve_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_generate_ean13_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,jsonb)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_label_reserve_ean13_internal(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_print_job_list(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_print_job_create_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,uuid,uuid,bigint,text,jsonb,text,text,integer,jsonb)','EXECUTE')
        AND has_function_privilege('celebix_saas_app','saas.barcode_print_job_get_v2(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid)','EXECUTE') AS barcode_label_repository
      ,to_regclass('saas.accounting_release_state') IS NOT NULL
        AND to_regclass('saas.accounting_accounts') IS NOT NULL
        AND to_regclass('saas.accounting_receivables') IS NOT NULL
        AND to_regclass('saas.accounting_events') IS NOT NULL
        AND to_regclass('saas.accounting_operations') IS NOT NULL
        AND to_regprocedure('saas.accounting_read(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.accounting_read(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,text,jsonb)','EXECUTE')
        AND to_regprocedure('saas.accounting_mutate(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.accounting_mutate(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,text,jsonb)','EXECUTE')
        AND to_regprocedure('saas.accounting_get_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.accounting_get_operation(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text)','EXECUTE')
        AND to_regprocedure('saas.in_store_sales_bootstrap_v3(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.in_store_sales_bootstrap_v3(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone)','EXECUTE')
        AND to_regprocedure('saas.in_store_sales_create_customer(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,jsonb)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.in_store_sales_create_customer(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,jsonb)','EXECUTE')
        AND to_regprocedure('saas.in_store_sales_complete_v3(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)') IS NOT NULL
        AND has_function_privilege('celebix_saas_app','saas.in_store_sales_complete_v3(uuid,uuid,uuid,uuid,text,bigint,timestamp with time zone,uuid,text,uuid,bigint)','EXECUTE') AS accounting_credit_repository
    FROM pg_roles AS role WHERE role.rolname = current_user`);
    const row = result.rows[0];
    if (
      result.rowCount !== 1 || !row ||
      Math.floor(Number(row.version_num) / 10_000) !== 16 ||
      row.database_name !== databaseName || row.is_superuser !== false ||
      row.identity_member !== true || row.catalog_member !== true || row.workflow_member !== true || row.host_resolver_member !== true || row.migrations_001_019 !== true ||
      row.migrations_022 !== true ||
      row.order_email_repository !== true ||
      row.migrations_078 !== true ||
      row.order_archive_repository !== true ||
      row.order_deletion_repository !== true ||
      row.migrations_024_026 !== true ||
      row.sessions !== true || row.tenant_admin_auth !== true || row.session_resolver !== true || row.session_rotator !== true ||
      row.session_revoker !== true || row.session_recovery !== true || row.catalog_reader !== true ||
      row.catalog_lister !== true || row.catalog_list_projection !== true || row.catalog_variant_choice_lister !== true || row.catalog_creator !== true || row.catalog_updater !== true ||
      row.catalog_archiver !== true || row.catalog_restorer !== true || row.variant_creator !== true || row.variant_updater !== true ||
      row.variant_archiver !== true || row.catalog_recovery !== true || row.catalog_details !== true ||
      row.catalog_product_deletion_repository !== true ||
      row.catalog_onboarding_repository !== true ||
      row.catalog_category_repository !== true ||
      row.catalog_category_product_order_repository !== true ||
      row.catalog_category_deletion_repository !== true ||
      row.merchant_action_authority !== true || row.shipping_repository !== true || row.toshi_provider_repository !== true || row.toshi_conversation_repository !== true || row.analytics_dashboard !== true || row.order_summary !== true || row.order_lister !== true ||
      row.order_reader !== true || row.order_neighbors !== true || row.order_status_transition !== true ||
      row.order_payment_transition !== true || row.order_shipping_update !== true ||
      row.order_note_adder !== true || row.order_note_archiver !== true || row.order_recovery !== true ||
      row.order_draft_repository !== true ||
      row.abandoned_cart_repository !== true ||
      row.customer_repository !== true ||
      row.catalog_admin_repository !== true ||
      row.merchant_admin_repository !== true ||
      row.store_policy_repository !== true ||
      row.merchant_provider_profile_repository !== true ||
      row.payment_method_repository !== true || row.payment_provider_keyed_lifecycle !== true ||
      row.iyzico_activation_runtime !== true ||
      row.quick_order_hosted_authority !== true ||
      row.quick_link_repository !== true || row.quick_link_private_repository !== true ||
      row.analytics_repository !== true ||
      row.promotion_repository !== true ||
      row.inventory_relations !== true || row.inventory_default_location_lifecycle !== true ||
      row.inventory_repository !== true ||
      row.pricing_relations !== true || row.pricing_repository !== true || row.pricing_resolver !== true ||
      row.barcode_label_repository !== true || row.accounting_credit_repository !== true
    ) {
      const failedContracts = Object.entries(row)
        .filter(([field, value]) => !["version_num", "database_name", "is_superuser"].includes(field) && value !== true)
        .map(([field]) => field)
        .sort();
      throw new Error(`server_panel_access_database_contract_preflight_failed:${failedContracts.join(",") || "base"}`);
    }

    await client.query("BEGIN READ ONLY");
    transactionActive = true;
    await client.query("SET LOCAL ROLE celebix_saas_app");
    const activation = await client.query(`SELECT
      saas.built_in_payment_methods_preflight() AS built_in_payment_methods,
      saas.payment_provider_keyed_lifecycle_preflight() AS payment_provider_keyed_lifecycle,
      saas.iyzico_iframe_tenant_activation_runtime_preflight() AS iyzico_activation_runtime,
      saas.quick_order_hosted_payment_authority_preflight() AS quick_order_hosted_authority,
      saas.shipping_provider_preflight() AS shipping_provider`);
    if (
      activation.rowCount !== 1
      || activation.rows[0]?.built_in_payment_methods !== true
      || activation.rows[0]?.payment_provider_keyed_lifecycle !== true
      || activation.rows[0]?.iyzico_activation_runtime !== true
      || activation.rows[0]?.quick_order_hosted_authority !== true
      || activation.rows[0]?.shipping_provider !== true
    ) {
      throw new Error("server_panel_access_database_activation_preflight_failed");
    }
    try {
      await client.query("COMMIT");
      transactionActive = false;
    } catch {
      transactionActive = false;
      destroyClient = true;
      throw new Error("server_panel_access_database_commit_preflight_failed");
    }
  } catch (error) {
    if (transactionActive) {
      try {
        await client.query("ROLLBACK");
      } catch {
        destroyClient = true;
      }
    }
    throw error;
  } finally {
    client.release(destroyClient || undefined);
  }
}

export async function initializeApprovedStagingServerPanelAccessRuntime(
  config: CustomerPanelStagingAuthConfig,
): Promise<ServerPanelAccessRuntime> {
  const pool = new Pool({
    connectionString: config.database.url,
    max: 10,
    connectionTimeoutMillis: TIMEOUTS.poolCheckoutMs,
    idleTimeoutMillis: 10_000,
    statement_timeout: TIMEOUTS.statementMs,
    lock_timeout: TIMEOUTS.lockMs,
    idle_in_transaction_session_timeout: TIMEOUTS.idleTransactionMs,
    application_name: `celebix-panel-${config.activationId}`,
  });
  pool.on("error", () => undefined);
  try {
    await preflight(pool, config.database.name);
    const typedMerchantContentReady = await merchantContentReady(pool);
    const seoReady = (await pool.query("SELECT to_regprocedure('saas.seo_admin_overview(uuid,uuid,uuid,uuid,text,bigint,timestamptz)') IS NOT NULL AS ready")).rows[0]?.ready === true;
    const googleMarketingReady = (await pool.query("SELECT to_regprocedure('saas.google_marketing_command(uuid,uuid,uuid,uuid,text,bigint,timestamptz,text,jsonb)') IS NOT NULL AS ready")).rows[0]?.ready === true;
    const quickLinksConfig = parseQuickLinkServerConfig(Object.fromEntries(
      QUICK_LINK_SERVER_ENVIRONMENT_FIELDS.map((field) => [field, process.env[field]]),
    ));
    const providerCredentialKeyring = parseMerchantProviderCredentialKeyring(process.env);
    const emailMarketingReady = await pool.query("SELECT to_regprocedure('saas.email_marketing_command(uuid,uuid,uuid,uuid,text,bigint,timestamptz,text,jsonb)') IS NOT NULL AND to_regprocedure('saas.email_marketing_brevo_hook(text,uuid,text,jsonb)') IS NOT NULL AS ready").then(r=>r.rows[0]?.ready===true).catch(()=>false);

    const sessionRepository = createPostgresPanelSessionRepository(
      createPanelSessionPersistenceApproval("approved_staging"),
      {
        pool,
        keys: new Map([[config.keys.sessionKeyId, new Uint8Array(config.keys.session)]]),
        activeKeyId: config.keys.sessionKeyId,
        clock: () => new Date(),
        randomBytes: (size: number) => new Uint8Array(randomBytes(size)),
        timeouts: TIMEOUTS,
        cleanupLimit: 25,
        audit: () => undefined,
      },
    );
    const adminDomainRepository = new PostgresAdminDomainRepository({
      pool,
      clock: () => new Date(),
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const crossHostHandoffRepository = createPostgresCrossHostSessionHandoffRepository(
      createPanelSessionPersistenceApproval("approved_staging"),
      {
        pool,
        handoffKeys: new Map([[config.keys.handoffKeyId, new Uint8Array(config.keys.handoff)]]),
        activeHandoffKeyId: config.keys.handoffKeyId,
        sessionKeys: new Map([[config.keys.sessionKeyId, new Uint8Array(config.keys.session)]]),
        activeSessionKeyId: config.keys.sessionKeyId,
        clock: () => new Date(),
        randomBytes: (size: number) => new Uint8Array(randomBytes(size)),
        timeouts: TIMEOUTS,
        audit: () => undefined,
      },
    );
    const panelStoreOptionRepository = createPostgresPanelStoreOptionRepository(
      createPanelSessionPersistenceApproval("approved_staging"),
      {
        pool,
        keys: new Map([[config.keys.sessionKeyId, new Uint8Array(config.keys.session)]]),
        activeKeyId: config.keys.sessionKeyId,
        clock: () => new Date(),
        timeouts: TIMEOUTS,
      },
    );
    const catalogRepository = new PostgresCatalogRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      generateId: () => randomUUID(),
      audit: () => undefined,
    });
    const barcodeLabelRepository = new PostgresBarcodeLabelRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const catalogOnboardingRepository = new PostgresCatalogOnboardingRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const orderRepository = new PostgresOrderRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      generateId: () => randomUUID(),
      audit: () => undefined,
    });
    const inStoreSalesRepository = new PostgresInStoreSalesRepository({
      pool, role: 'celebix_saas_app', timeouts: TIMEOUTS,
    });
    const abandonedCartRepository = new PostgresAbandonedCartRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const customerRepository = new PostgresCustomerRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const catalogAdminRepository = new PostgresCatalogAdminRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const merchantAdminRepository = new PostgresMerchantAdminRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const storePolicyRepository = new PostgresStorePolicyAdminRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const paymentMethodRepository = new PostgresPaymentMethodRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const providerProfileRepository = new PostgresMerchantProviderProfileRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const shippingAdminRepository = new PostgresShippingAdminRepository({
      pool,
      role: "celebix_saas_app",
      keyring: providerCredentialKeyring,
      generateId: randomUUID,
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const shippingWorkflowRepository = new PostgresShippingWorkflowRepository({
      pool,
      role: "celebix_saas_workflow",
      keyring: providerCredentialKeyring,
      timeouts: TIMEOUTS,
    });
    const toshiProviderRepository = new PostgresToshiProviderRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const toshiConversationRepository = new PostgresToshiConversationRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const toshiProviderAdapters = createToshiProviderAdapterRegistry({
      openai: (input, init) => fetch(input, init),
      gemini: (input, init) => fetch(input, init),
      anthropic: (input, init) => fetch(input, init),
      deepseek: (input, init) => fetch(input, init),
    });
    const iyzicoActivationRepository = new PostgresIyzicoSandboxEvidenceAppRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    if (await iyzicoActivationRepository.activationRuntimePreflight() !== true) {
      throw new Error("server_iyzico_activation_runtime_preflight_failed");
    }
    const hostedPaymentAdapters = createDefaultHostedPaymentAdapterRegistry(
      createBoundedProviderTransport({
        fetch: createAkbankInquiryCompatibleFetch((request) => fetch(request)),
        timeoutMs: 5_000,
        maximumResponseBytes: 262_144,
      }),
    );
    const paymentProviderRegistry = createDefaultCustomerPanelCredentialProviderRegistry(
      hostedPaymentAdapters,
      undefined,
      resolveCustomerPanelPaymentActivationMode(process.env),
    );
    const analyticsRepository = new PostgresAnalyticsRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const inventoryRepository = new PostgresInventoryRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const pricingRepository = new PostgresPricingRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const referencePricingRepository = new PostgresReferencePricingRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      audit: () => undefined,
    });
    const promotionRepository = new PostgresPromotionRepository({
      pool,
      role: "celebix_saas_app",
      timeouts: TIMEOUTS,
      uuid: randomUUID,
      audit: () => undefined,
    });
    const quickLinkRepositoryOptions = {
      pool,
      role: "celebix_saas_app" as const,
      timeouts: TIMEOUTS,
      audit: () => undefined,
    };
    const quickLinkRepository = new PostgresQuickOrderLinkRepository(quickLinkRepositoryOptions);
    const quickLinkPrivateRepository = new PostgresQuickOrderPrivateRepository(quickLinkRepositoryOptions);
    const access = createApprovedStagingServerPanelAccessRuntime(
      sessionRepository,
      config.authority.panelOrigin,
      adminDomainRepository,
    );
    registerPanelBrandingRepository(access, new PostgresPublicStorefrontRepository({
      pool, role: "celebix_saas_host_resolver", timeouts: TIMEOUTS,
    }));
    registerServerAdminHostAuthRuntime(access, {
      ownerOrigin: config.authority.ownerOrigin,
      adminDomains: adminDomainRepository,
      handoffs: crossHostHandoffRepository,
      storeOptions: panelStoreOptionRepository,
      logout: {
        endSessionEndpoint: config.logto.endSessionEndpoint,
        clientId: config.logto.clientId,
        stateKey: new Uint8Array(config.keys.handoff),
      },
    });
    registerServerProductTaxRepository(access, createPostgresProductTaxRepository({pool,timeouts:TIMEOUTS}));
    registerServerCatalogRepository(access, createPostCommitInvalidatingRepository(catalogRepository, {
      createProduct: ["catalog"], updateProduct: ["catalog"], archiveProduct: ["catalog"], restoreProduct: ["catalog"], deleteProduct: [],
      removeProduct: ["catalog"], bulkMutateProducts: ["catalog"], createVariant: ["catalog"], updateVariant: ["catalog"], archiveVariant: ["catalog"],
    }));
    registerServerBarcodeLabelRepository(access, barcodeLabelRepository);
    registerServerCatalogOnboardingRepository(access, createPostCommitInvalidatingRepository(catalogOnboardingRepository, {
      createProduct: ["catalog"], updateMerchandising: ["catalog"], publishAfterMedia: ["catalog"],
      createCategory: ["catalog"], updateCategory: ["catalog"], archiveCategory: ["catalog"], deleteCategory: ["settings"],
      reorderCategoryProducts: ["catalog"], reorderCategories: ["catalog"],
    }));
    registerServerOrderRepository(access, createPostCommitInvalidatingRepository(orderRepository, DIRECT_SAVE_INVALIDATION.orders));
    registerServerOrderEditRepository(access, createPostCommitInvalidatingRepository(new PostgresOrderEditRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS}), {apply:['catalog']}));
    registerServerInStoreSalesRepository(access, createPostCommitInvalidatingRepository(inStoreSalesRepository, {
      prepareSale: ['catalog'], completeSale: ['catalog'], cancelSale: ['catalog'],
    }));
    registerServerStoreToolsRepository(access,new PostgresStoreToolsRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS}));
    registerServerCommercialPlanRepository(access,new PostgresCommercialPlanRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS}));
    registerServerPlatformCommerceRepository(access,createPostgresPlatformCommerceRepository({pool,timeouts:TIMEOUTS,handoffKey:new Uint8Array(config.keys.handoff)}));
    registerServerAccountingRepository(access, createPostCommitInvalidatingRepository(new PostgresAccountingRepository({
      pool,role:'celebix_saas_app',timeouts:TIMEOUTS,
    }),{returnCredit:['catalog']}));
    registerServerAbandonedCartRepository(access, abandonedCartRepository);
    registerServerCustomerRepository(access, customerRepository);
    registerServerCatalogAdminRepository(access, createPostCommitInvalidatingRepository(catalogAdminRepository, {
      saveResource: ["catalog"], archiveResource: ["catalog"], moderateReview: ["catalog"], importProducts: ["catalog"], importProductsV2: ["catalog"], commitImportPreview: ["catalog"],
    }));
    registerServerLuckyWheelRepository(access, createPostCommitInvalidatingRepository(new PostgresLuckyWheelAdminRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }), { save: ["promotions"], deleteCampaign: ["promotions"], revokeCoupons: ["promotions"] }));
    registerServerStoreEngagementRepository(access, new PostgresStoreEngagementAdminRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }));
    registerServerOrderBumpRepository(access, new PostgresOrderBumpAdminRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }));
    registerServerRestockRepository(access, new PostgresRestockAdminRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }));
    registerServerReviewCollectionRepository(access, new PostgresReviewCollectionRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }));
    registerServerFloristSettingsRepository(access, createPostgresFloristSettingsRepository({ pool, timeouts: TIMEOUTS }));
    registerServerProductPageReviewRepository(access, new PostgresProductPageReviewRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }));
    registerServerMerchantAdminRepository(access, createPostCommitInvalidatingRepository(merchantAdminRepository, {
      save: ["catalog", "settings"], archive: ["catalog", "settings"],
    }));
    if (seoReady) {
      registerServerSeoRepository(access, createPostCommitInvalidatingRepository(
        new PostgresSeoRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS, audit: () => undefined }),
        { saveResource: ["catalog", "settings"], saveSettings: ["catalog", "settings"], saveLink: ["settings"] },
      ));
    }
    if (emailMarketingReady) {
      registerServerEmailMarketingWebhookRepository(access, createPostgresEmailMarketingWebhookRepository({pool,timeouts:TIMEOUTS}));
      const emailConfiguration=emailMarketingConfiguration(process.env,providerCredentialKeyring);
      if (emailConfiguration.enabled) {
        registerServerEmailMarketingRepository(access,createPostgresEmailMarketingConnectionRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS,keyring:providerCredentialKeyring,providers:createEmailMarketingProviders({fetch:(url,init)=>globalThis.fetch(url,init),now:()=>new Date()}),uuid:randomUUID}),emailConfiguration.providerAvailability);
      }
    }
    const nativeMarketingConfiguration=nativeMarketingPublicConfiguration(process.env);
    if(nativeMarketingConfiguration){
      const nativeMarketingReady=await pool.query("SELECT to_regprocedure('saas.native_marketing_command(uuid,uuid,uuid,uuid,text,bigint,timestamptz,text,jsonb)') IS NOT NULL AS ready").then(r=>r.rows[0]?.ready===true).catch(()=>false);
      if(nativeMarketingReady)registerServerNativeMarketingRepository(access,new PostgresNativeMarketingRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS}),nativeMarketingConfiguration);
    }
    if (googleMarketingReady) {
      registerServerGoogleMarketingRepository(access, createPostCommitInvalidatingRepository(
        createPostgresGoogleMarketingRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS,configuration:googleMarketingConfiguration(process.env,providerCredentialKeyring)}),
        {apply:['settings'],disconnect:['settings']},
      ));
      const merchantReady=await pool.query("SELECT to_regprocedure('saas.google_merchant_command(uuid,uuid,uuid,uuid,text,bigint,timestamptz,text,jsonb)') IS NOT NULL AS ready").then(r=>r.rows[0]?.ready===true).catch(()=>false);
      if(merchantReady)registerServerGoogleMerchantRepository(access,createPostgresGoogleMerchantRepository({pool,timeouts:TIMEOUTS}));
    }
    const trendyolReady=await pool.query("SELECT to_regprocedure('saas.trendyol_command(uuid,uuid,uuid,uuid,text,bigint,timestamptz,text,jsonb)') IS NOT NULL AS ready").then(r=>r.rows[0]?.ready===true).catch(()=>false);
    if(trendyolReady)registerServerTrendyolRuntime(access,{repository:createPostgresTrendyolRepository({pool,timeouts:TIMEOUTS}),workflow:createPostgresTrendyolWorkflowRepository({pool,timeouts:TIMEOUTS}),keyring:providerCredentialKeyring,provider:new TrendyolProvider()});
    if (typedMerchantContentReady) {
      registerServerMerchantContentRepository(access, createPostCommitInvalidatingRepository(
        new PostgresMerchantContentRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS, audit: () => undefined }),
        { save: ["catalog", "settings"] },
      ));
    }
    registerServerStorePolicyRepository(access, storePolicyRepository);
    registerServerPaymentMethodRepository(access, paymentMethodRepository);
    registerServerPaytrProductInstallmentRepository(
      access,
      new PostgresPaytrProductInstallmentRepository({ pool, role: "celebix_saas_app", timeouts: TIMEOUTS }),
    );
    registerServerProviderExecutionRuntime(
      access,
      providerProfileRepository,
      providerCredentialKeyring,
      paymentProviderRegistry,
      hostedPaymentAdapters,
    );
    registerServerShippingRuntime(
      access,
      shippingAdminRepository,
      shippingWorkflowRepository,
      createDefaultShippingAdapter(),
      randomUUID,
    );
    registerServerToshiProviderRuntime(
      access,
      toshiProviderRepository,
      providerCredentialKeyring,
      toshiProviderAdapters,
    );
    registerServerIyzicoActivationRuntime(
      access,
      iyzicoActivationRepository,
      providerProfileRepository,
      IYZICO_GENERATED_BUILD_METADATA,
    );
    registerServerAnalyticsRepository(access, analyticsRepository);
    registerServerInventoryRepository(access, createPostCommitInvalidatingRepository(inventoryRepository, {
      ...DIRECT_SAVE_INVALIDATION.inventory,
      savePurchaseOrder: ["catalog"], transitionPurchaseOrder: ["catalog"], receivePurchaseOrder: ["catalog"],
      saveCount: ["catalog"], startCount: ["catalog"], commitCount: ["catalog"], cancelCount: ["catalog"],
      saveTransfer: ["catalog"], dispatchTransfer: ["catalog"], receiveTransfer: ["catalog"], cancelTransfer: ["catalog"],
    }));
    registerServerPricingRepository(access, createPostCommitInvalidatingRepository(pricingRepository, {
      ...DIRECT_SAVE_INVALIDATION.pricing,
      save: ["catalog"], activate: ["catalog"], archive: ["catalog"],
    }));
    registerServerReferencePricingRepository(access, createPostCommitInvalidatingRepository(referencePricingRepository, {
      ...DIRECT_SAVE_INVALIDATION.referencePricing,
      activate: ["catalog"], savePolicy: ["catalog"],
    }));
    registerServerPromotionsRepository(access, createPostCommitInvalidatingRepository(promotionRepository, {
      ...DIRECT_SAVE_INVALIDATION.promotions,
      create: ["promotions"],
      update: ["promotions"],
      publish: ["promotions"],
      pause: ["promotions"],
      resume: ["promotions"],
      duplicate: ["promotions"],
      archive: ["promotions"],
    }));
    registerServerLoyaltyRepository(access,new PostgresLoyaltyRepository({pool,role:'celebix_saas_app',timeouts:TIMEOUTS}));
    const toshiCredits = new PostgresToshiCreditRepository({pool,role:"celebix_saas_app",timeouts:TIMEOUTS,audit:()=>undefined});
    registerServerToshiCreditsRuntime(access, toshiCredits);
    registerServerCentralToshiRepository(access, createPostgresCentralToshiRepository({pool,timeouts:TIMEOUTS}));
    registerServerToshiImageAltRuntime(access, {credits:toshiCredits});
    registerServerPolicyAuthoringRuntime(access);
    registerServerContentAuthoringRuntime(access, new PostgresContentAuthoringRepository({pool,role:"celebix_saas_app",timeouts:TIMEOUTS,audit:()=>undefined}));
    if (typedMerchantContentReady) {
      const researchRepository = new PostgresContentResearchRepository({pool,role:"celebix_saas_app",timeouts:TIMEOUTS,audit:()=>undefined});
      registerServerContentResearchRuntime(access, researchRepository);
      registerServerContentResourceAuthoringRuntime(access, new PostgresContentResourceAuthoringRepository({pool,role:"celebix_saas_app",timeouts:TIMEOUTS,audit:()=>undefined}), researchRepository);
    }
    registerServerToshiChatRuntime(access, toshiConversationRepository, {
      catalog: catalogRepository,
      orders: orderRepository,
      customers: customerRepository,
      promotions: promotionRepository,
      analytics: analyticsRepository,
      inventory: inventoryRepository,
    });
    if (quickLinksConfig !== null) {
      registerServerQuickLinksRuntime(access, {
        links: quickLinkRepository,
        privateLinks: quickLinkPrivateRepository,
        methods: paymentMethodRepository,
        keyring: quickLinksConfig.keyring,
        paytrConfiguration: quickLinksConfig.paytrConfiguration,
      });
    }
    return access;
  } catch (error) {
    await pool.end().catch(() => undefined);
    throw error;
  }
}
