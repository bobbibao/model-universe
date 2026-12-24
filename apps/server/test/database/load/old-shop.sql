CREATE TYPE public.enum_agent_action_status AS ENUM (
    'applied',
    'reverted'
);
CREATE TYPE public.enum_agent_task_status AS ENUM (
    'OPEN',
    'DONE',
    'CANCELLED'
);
CREATE TYPE public.enum_contact_message_status AS ENUM (
    'NEW',
    'HANDLED'
);
CREATE TYPE public.enum_email_verification_purpose AS ENUM (
    'REGISTER',
    'RESET_PASSWORD'
);
CREATE TYPE public."enum_order_paymentMethod" AS ENUM (
    'COD'
);
CREATE TYPE public."enum_order_paymentStatus" AS ENUM (
    'PENDING',
    'PAID'
);
CREATE TYPE public.enum_order_status AS ENUM (
    'PROCESSING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED'
);
CREATE TYPE public."enum_product_inventoryStatus" AS ENUM (
    'available',
    'quarantine',
    'donation_pending',
    'recycle'
);
CREATE TYPE public."enum_product_salesChannel" AS ENUM (
    'web',
    'outlet'
);
CREATE TYPE public."enum_product_source_imageStatus" AS ENUM (
    'verified',
    'reference',
    'placeholder'
);
CREATE TYPE public.enum_return_item_condition AS ENUM (
    'new',
    'open_box',
    'damaged'
);
CREATE TYPE public.enum_return_item_reason AS ENUM (
    'defective',
    'not_as_described',
    'changed_mind',
    'other',
    'wrong_item',
    'missing_accessories',
    'undisclosed_defect',
    'shipping_damage'
);
CREATE TYPE public.enum_return_request_status AS ENUM (
    'REQUESTED',
    'RECEIVED',
    'REJECTED'
);
CREATE TYPE public.enum_user_gender AS ENUM (
    'M',
    'F'
);
CREATE TYPE public.enum_user_role AS ENUM (
    'USER',
    'ADMIN',
    'STAFF'
);
CREATE FUNCTION public.commerce_protect_reward_terms() RETURNS trigger
    LANGUAGE plpgsql
    AS $$ BEGIN IF OLD.source = 'loyalty' THEN IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Issued member rewards cannot be deleted'; END IF; IF ROW(NEW.code,NEW."ownerUserId",NEW."discountPercent",NEW."fixedAmountVnd",NEW."maxDiscountVnd",NEW."minOrderVnd",NEW."startDate",NEW."expirationDate",NEW."usageLimit",NEW."policySnapshot",NEW.source,NEW."isActive") IS DISTINCT FROM ROW(OLD.code,OLD."ownerUserId",OLD."discountPercent",OLD."fixedAmountVnd",OLD."maxDiscountVnd",OLD."minOrderVnd",OLD."startDate",OLD."expirationDate",OLD."usageLimit",OLD."policySnapshot",OLD.source,OLD."isActive") THEN RAISE EXCEPTION 'Issued member reward terms are immutable'; END IF; END IF; IF TG_OP = 'DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE FUNCTION public.commerce_reject_ledger_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$ BEGIN RAISE EXCEPTION 'Commerce ledger entries are append-only'; END $$;
CREATE FUNCTION public.finance_immutable_record() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
        BEGIN RAISE EXCEPTION 'Finance history is append-only; post a reversal or a new revision.'; END; $$;
CREATE FUNCTION public.protect_money_operation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$ BEGIN
          IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Refund records are append-only'; END IF;
          IF ROW(NEW.purpose,NEW."entityId",NEW."amountVnd",NEW."requestedBy",NEW."requestKey",NEW."requestDigest",NEW.details->'account',NEW.details->'accountHash',NEW.details->'reason') IS DISTINCT FROM ROW(OLD.purpose,OLD."entityId",OLD."amountVnd",OLD."requestedBy",OLD."requestKey",OLD."requestDigest",OLD.details->'account',OLD.details->'accountHash',OLD.details->'reason') THEN RAISE EXCEPTION 'Refund terms are immutable'; END IF;
          RETURN NEW; END $$;
CREATE FUNCTION public.protect_payment_source() RETURNS trigger
    LANGUAGE plpgsql
    AS $$ BEGIN
          RAISE EXCEPTION 'Payment sources are append-only';
        END $$;
CREATE TABLE public.ad_campaign (
    id integer NOT NULL,
    ref character varying(255) NOT NULL,
    "campaignRef" character varying(255),
    platform character varying(255) NOT NULL,
    "externalId" character varying(255),
    status character varying(255) DEFAULT 'paused'::character varying NOT NULL,
    objective character varying(255) DEFAULT 'traffic'::character varying NOT NULL,
    "dailyBudgetVnd" integer NOT NULL,
    "totalBudgetVnd" integer NOT NULL,
    "startsAt" timestamp with time zone,
    "endsAt" timestamp with time zone,
    "activatedAt" timestamp with time zone,
    "linkPath" character varying(255) DEFAULT '/'::character varying NOT NULL,
    creative jsonb DEFAULT '{}'::jsonb NOT NULL,
    "platformData" jsonb DEFAULT '{}'::jsonb NOT NULL,
    "agentActionId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.ad_metric_daily (
    id integer NOT NULL,
    "adRef" character varying(255) NOT NULL,
    platform character varying(255) NOT NULL,
    date date NOT NULL,
    impressions integer DEFAULT 0 NOT NULL,
    clicks integer DEFAULT 0 NOT NULL,
    "spendVnd" integer DEFAULT 0 NOT NULL,
    conversions integer DEFAULT 0 NOT NULL,
    "conversionValueVnd" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.agent_setting (
    key character varying(255) NOT NULL,
    value jsonb NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    "updatedBy" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.category (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.product (
    "ownershipVerifiedAt" timestamp with time zone,
    "ownershipReference" text,
    "partnerId" integer,
    "listingStatus" character varying(255) DEFAULT 'published'::character varying NOT NULL,
    "listingVersion" integer DEFAULT 0 NOT NULL,
    "listingRequestKey" character varying(255),
    "listingRequestDigest" character varying(255),
    "dispatchDays" integer DEFAULT 0 NOT NULL,
    id integer NOT NULL,
    uuid uuid NOT NULL,
    slug character varying(120) NOT NULL,
    name character varying(255) NOT NULL,
    sku character varying(255) NOT NULL,
    description text,
    "brandName" character varying(255) NOT NULL,
    scale character varying(255),
    "modelCode" character varying(255),
    condition character varying(255) DEFAULT 'new'::character varying NOT NULL,
    "assemblyState" character varying(255) DEFAULT 'unassembled'::character varying NOT NULL,
    "conditionPercent" integer,
    "boxCondition" character varying(255),
    "includedAccessories" jsonb DEFAULT '[]'::jsonb NOT NULL,
    defects jsonb DEFAULT '[]'::jsonb NOT NULL,
    "missingAccessories" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "conditionNote" text,
    "parentProductId" integer,
    "modelFamilyId" integer,
    "itemTypeKey" character varying(16) DEFAULT 'new'::character varying NOT NULL,
    "conditionNodeIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "combinationKey" character varying(150),
    "catalogReviewRequired" boolean DEFAULT false NOT NULL,
    "catalogCanonicalId" integer,
    "serviceReferenceEnabled" boolean DEFAULT true NOT NULL,
    "publicationRequiresIntake" boolean DEFAULT false NOT NULL,
    "descriptionEn" text,
    "descriptionVi" text,
    price integer NOT NULL,
    "importPrice" integer DEFAULT 0 NOT NULL,
    "pricingReferenceMemberVnd" integer,
    "targetPriceApprovedAt" timestamp with time zone,
    "pricingReferencePreownedVnd" integer,
    "targetPriceApprovedByUserId" integer,
    "listPriceVerified" boolean DEFAULT true NOT NULL,
    "pricingIssueCount" integer DEFAULT 0 NOT NULL,
    "buybackPriceVnd" integer,
    stock integer DEFAULT 0 NOT NULL,
    sold integer DEFAULT 0 NOT NULL,
    "imageUrl" character varying(255) NOT NULL,
    "isFeatured" boolean DEFAULT false NOT NULL,
    "isArchived" boolean DEFAULT false NOT NULL,
    "inventoryStatus" public."enum_product_inventoryStatus" DEFAULT 'available'::public."enum_product_inventoryStatus" NOT NULL,
    "salesChannel" public."enum_product_salesChannel" DEFAULT 'web'::public."enum_product_salesChannel" NOT NULL,
    "productionDate" timestamp with time zone,
    rating double precision DEFAULT '0'::double precision NOT NULL,
    "reviewCount" integer DEFAULT 0 NOT NULL,
    weight character varying(255),
    dimensions character varying(255),
    packaging jsonb,
    "socialOverlay" jsonb,
    "categoryId" integer,
    "supplierId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.product_discount (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    percent double precision NOT NULL,
    "startsAt" timestamp with time zone NOT NULL,
    "endsAt" timestamp with time zone NOT NULL,
    "revokedAt" timestamp with time zone,
    "agentActionId" integer,
    "campaignRef" character varying(255),
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.stock_import (
    id integer NOT NULL,
    "supplierId" integer NOT NULL,
    "createdBy" integer NOT NULL,
    note text,
    "totalCost" bigint DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.stock_import_item (
    id integer NOT NULL,
    "stockImportId" integer NOT NULL,
    "productId" integer NOT NULL,
    quantity integer NOT NULL,
    "importPrice" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public."order" (
    id integer NOT NULL,
    "userId" integer,
    "salesChannel" character varying(16) DEFAULT 'WEBSITE'::character varying NOT NULL,
    "createdByUserId" integer,
    "directSale" jsonb,
    "directSaleKey" character varying(160),
    status public.enum_order_status DEFAULT 'PROCESSING'::public.enum_order_status NOT NULL,
    "paymentMethod" public."enum_order_paymentMethod" DEFAULT 'COD'::public."enum_order_paymentMethod" NOT NULL,
    "paymentStatus" public."enum_order_paymentStatus" DEFAULT 'PENDING'::public."enum_order_paymentStatus" NOT NULL,
    "requiresCollectionConfirmation" boolean DEFAULT false NOT NULL,
    subtotal integer NOT NULL,
    discount integer DEFAULT 0 NOT NULL,
    "shippingFee" integer DEFAULT 0 NOT NULL,
    tax integer DEFAULT 0 NOT NULL,
    total integer NOT NULL,
    "prepaidVnd" integer DEFAULT 0 NOT NULL,
    "paymentSource" character varying(255),
    "paymentPlan" character varying(255),
    "upfrontDueVnd" integer DEFAULT 0 NOT NULL,
    "fulfillmentMethod" character varying(255),
    "shippingFeePayer" character varying(255),
    "estimatedShippingFeeVnd" integer DEFAULT 0 NOT NULL,
    "provinceId" integer,
    "wardId" integer,
    "provinceCode" character varying(16),
    "districtCode" character varying(16),
    "communeCode" character varying(16),
    "shippingQuote" jsonb,
    latitude double precision,
    longitude double precision,
    "cancelReason" character varying(40),
    "cancelNote" text,
    "cancelledBy" character varying(16),
    "paymentDueAt" timestamp with time zone,
    "cancelledAt" timestamp with time zone,
    "cancelRequest" jsonb,
    "cancellationFeeVnd" integer DEFAULT 0 NOT NULL,
    "freeshipCode" character varying(255),
    "shippingDiscountVnd" integer DEFAULT 0 NOT NULL,
    "pointsUsed" integer DEFAULT 0 NOT NULL,
    meeting jsonb,
    "handoverCode" character varying(8),
    "checkoutKey" character varying(255),
    "checkoutDigest" character varying(64),
    "couponCode" character varying(255),
    "benefitSnapshot" jsonb,
    "recipientName" character varying(255) NOT NULL,
    phone character varying(255) NOT NULL,
    address character varying(255) NOT NULL,
    ward character varying(255),
    district character varying(255),
    city character varying(255) NOT NULL,
    note text,
    "confirmedAt" timestamp with time zone,
    "confirmedByUserId" integer,
    "deliveredAt" timestamp with time zone,
    "utmSource" character varying(255),
    "utmMedium" character varying(255),
    "utmCampaign" character varying(255),
    "utmContent" character varying(255),
    "utmTerm" character varying(255),
    "clickId" character varying(255),
    "clickIdType" character varying(255),
    "landingPath" character varying(255),
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT order_upfront_due_valid CHECK ((("upfrontDueVnd" >= 0) AND ("upfrontDueVnd" <= total) AND (("paymentPlan" IS NULL) OR (("paymentPlan")::text = ANY ((ARRAY['deposit'::character varying, 'full'::character varying])::text[])))))
);
CREATE TABLE public.order_item (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "productId" integer NOT NULL,
    "productName" character varying(255) NOT NULL,
    "imageUrl" character varying(255) NOT NULL,
    quantity integer NOT NULL,
    "unitPrice" integer NOT NULL,
    "modelSnapshot" jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.conversion_event (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    platform character varying(255) NOT NULL,
    "eventId" character varying(255) NOT NULL,
    status character varying(255) NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    error text,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.coupon (
    id integer NOT NULL,
    code character varying(255) NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    "discountPercent" integer NOT NULL,
    "usageLimit" integer,
    "usageCount" integer DEFAULT 0 NOT NULL,
    "startDate" timestamp with time zone NOT NULL,
    "expirationDate" timestamp with time zone NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "minOrderVnd" integer DEFAULT 0 NOT NULL,
    source character varying(255) DEFAULT 'admin'::character varying NOT NULL,
    "agentActionId" integer,
    "campaignRef" character varying(255),
    "ownerUserId" integer,
    "fixedAmountVnd" integer DEFAULT 0 NOT NULL,
    "maxDiscountVnd" integer,
    "reservedOrderId" integer,
    "reservedHoldId" integer,
    "usedAt" timestamp with time zone,
    "policySnapshot" jsonb,
    kind character varying(255) DEFAULT 'standard'::character varying NOT NULL,
    "profitGuard" boolean DEFAULT false NOT NULL,
    "eligibleSkus" jsonb,
    "excludedSkus" jsonb,
    "cartType" character varying(255) DEFAULT 'any'::character varying NOT NULL,
    "budgetVnd" integer,
    "budgetUsedVnd" integer DEFAULT 0 NOT NULL,
    "isPublic" boolean DEFAULT false NOT NULL,
    "templateId" integer,
    "remindersSent" jsonb,
    "benefitType" character varying(16) DEFAULT 'discount'::character varying NOT NULL,
    "maxShippingVnd" integer,
    "requiresClaim" boolean DEFAULT false NOT NULL,
    "claimLimit" integer,
    "claimedCount" integer DEFAULT 0 NOT NULL,
    "minTier" character varying(16),
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT coupon_budget_valid CHECK ((("budgetUsedVnd" >= 0) AND (("budgetVnd" IS NULL) OR ("budgetUsedVnd" <= "budgetVnd"))))
);
CREATE TABLE public.market_competitor (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    website character varying(255),
    notes text,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.market_competitor_campaign (
    id integer NOT NULL,
    "competitorId" integer NOT NULL,
    title character varying(200) NOT NULL,
    category character varying(255),
    "discountPct" double precision,
    "startsAt" timestamp with time zone,
    "endsAt" timestamp with time zone,
    url character varying(255),
    source character varying(255) NOT NULL,
    "observedAt" timestamp with time zone NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.market_competitor_price (
    id integer NOT NULL,
    "competitorId" integer NOT NULL,
    "ourProductId" integer,
    url character varying(255),
    watch boolean DEFAULT false NOT NULL,
    source character varying(255) NOT NULL,
    title character varying(200),
    "priceVnd" integer NOT NULL,
    "observedAt" timestamp with time zone NOT NULL,
    confidence double precision DEFAULT '1'::double precision NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.market_event (
    id integer NOT NULL,
    code character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    "startsOn" date NOT NULL,
    "endsOn" date NOT NULL,
    "leadDays" integer DEFAULT 14 NOT NULL,
    categories jsonb DEFAULT '[]'::jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.market_source (
    name character varying(255) NOT NULL,
    status character varying(255) DEFAULT 'ok'::character varying NOT NULL,
    detail text,
    "lastRunAt" timestamp with time zone,
    "lastSuccessAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.market_trend_point (
    id integer NOT NULL,
    keyword character varying(255) NOT NULL,
    geo character varying(2) DEFAULT 'VN'::character varying NOT NULL,
    date date NOT NULL,
    interest integer NOT NULL,
    source character varying(255) NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.marketing_asset (
    id integer NOT NULL,
    kind character varying(255) NOT NULL,
    url character varying(255) NOT NULL,
    title character varying(255) NOT NULL,
    "productId" integer,
    "uploadedBy" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.marketing_budget_period (
    id integer NOT NULL,
    period character varying(7) NOT NULL,
    "capVnd" integer NOT NULL,
    "reservedVnd" integer DEFAULT 0 NOT NULL,
    "spentVnd" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.marketing_campaign (
    id integer NOT NULL,
    ref character varying(255) NOT NULL,
    kind character varying(255) NOT NULL,
    name character varying(255) DEFAULT ''::character varying NOT NULL,
    channels jsonb DEFAULT '[]'::jsonb NOT NULL,
    objective character varying(255) NOT NULL,
    "threadId" character varying(255),
    status character varying(255) DEFAULT 'draft'::character varying NOT NULL,
    "startsAt" timestamp with time zone,
    "endsAt" timestamp with time zone,
    "budgetVnd" integer DEFAULT 0 NOT NULL,
    "utmCampaign" character varying(255) NOT NULL,
    "agentActionId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.marketing_outcome (
    id integer NOT NULL,
    "threadId" character varying(255) NOT NULL,
    "campaignRef" character varying(255),
    capability character varying(255) NOT NULL,
    verdict character varying(255) NOT NULL,
    "incrementalRevenueVnd" integer DEFAULT 0 NOT NULL,
    "incrementalProfitVnd" integer DEFAULT 0 NOT NULL,
    "spendVnd" integer DEFAULT 0 NOT NULL,
    confidence double precision,
    "measuredAt" timestamp with time zone NOT NULL,
    details jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.marketing_post (
    id integer NOT NULL,
    ref character varying(255) NOT NULL,
    "campaignRef" character varying(255),
    platform character varying(255) DEFAULT 'facebook'::character varying NOT NULL,
    "externalId" character varying(255),
    message text NOT NULL,
    link character varying(255),
    "imageUrl" character varying(255),
    status character varying(255) DEFAULT 'scheduled'::character varying NOT NULL,
    "scheduledAt" timestamp with time zone,
    "publishedAt" timestamp with time zone,
    "removedAt" timestamp with time zone,
    "agentActionId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.post_metric_daily (
    id integer NOT NULL,
    "postRef" character varying(255) NOT NULL,
    date date NOT NULL,
    impressions integer DEFAULT 0 NOT NULL,
    reach integer DEFAULT 0 NOT NULL,
    engagements integer DEFAULT 0 NOT NULL,
    clicks integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.agent_action (
    id integer NOT NULL,
    "idempotencyKey" character varying(255) NOT NULL,
    endpoint character varying(255) NOT NULL,
    "requestHash" character varying(64) NOT NULL,
    "responseBody" jsonb NOT NULL,
    "undoData" jsonb,
    status public.enum_agent_action_status DEFAULT 'applied'::public.enum_agent_action_status NOT NULL,
    "revertedByKey" character varying(255),
    "revertedAt" timestamp with time zone,
    "threadId" character varying(255),
    "runId" character varying(255),
    "optionId" character varying(255),
    "actionId" character varying(255),
    "stepNo" integer,
    "writeClass" character varying(255),
    "approvalMode" character varying(255),
    "approverUserId" integer,
    "grantJti" character varying(255),
    "riskTier" character varying(255),
    "policyVersion" character varying(255),
    "modelProfile" character varying(255),
    "promptVersion" character varying(255),
    "traceId" character varying(255),
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.return_item (
    id integer NOT NULL,
    "returnRequestId" integer NOT NULL,
    "orderItemId" integer NOT NULL,
    quantity integer NOT NULL,
    reason public.enum_return_item_reason NOT NULL,
    condition public.enum_return_item_condition,
    "refundAmount" integer,
    "restockedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public.return_request (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "userId" integer NOT NULL,
    status public.enum_return_request_status DEFAULT 'REQUESTED'::public.enum_return_request_status NOT NULL,
    "customerNote" text,
    "adminNote" text,
    "receivedAt" timestamp with time zone,
    "processedAt" timestamp with time zone,
    "processedBy" integer,
    "resolutionVersion" integer DEFAULT 0 NOT NULL,
    "resolutionStatus" character varying(255),
    "resolutionTerms" jsonb,
    "resolutionInventoryAllocated" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE TABLE public."SequelizeMeta" (
    name character varying(255) NOT NULL
);
CREATE SEQUENCE public.ad_campaign_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.ad_campaign_id_seq OWNED BY public.ad_campaign.id;
CREATE SEQUENCE public.ad_metric_daily_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.ad_metric_daily_id_seq OWNED BY public.ad_metric_daily.id;
CREATE TABLE public.admin_alert (
    id integer NOT NULL,
    "dedupeKey" character varying(255) NOT NULL,
    kind character varying(255) NOT NULL,
    "orderId" integer,
    title character varying(255) NOT NULL,
    content text NOT NULL,
    status character varying(255) DEFAULT 'open'::character varying NOT NULL,
    "resolvedByUserId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.admin_alert_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.admin_alert_id_seq OWNED BY public.admin_alert.id;
CREATE TABLE public.admin_marketing_draft (
    id integer NOT NULL,
    ref character varying(255) NOT NULL,
    "createdBy" integer NOT NULL,
    status character varying(255) DEFAULT 'draft'::character varying NOT NULL,
    input jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.admin_marketing_draft_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.admin_marketing_draft_id_seq OWNED BY public.admin_marketing_draft.id;
CREATE TABLE public.admin_notification (
    id integer NOT NULL,
    subject character varying(255) NOT NULL,
    message text NOT NULL,
    severity character varying(255) DEFAULT 'info'::character varying NOT NULL,
    "dedupeKey" character varying(255),
    recipients integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.admin_notification_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.admin_notification_id_seq OWNED BY public.admin_notification.id;
CREATE SEQUENCE public.agent_action_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.agent_action_id_seq OWNED BY public.agent_action.id;
CREATE TABLE public.agent_approval (
    id integer NOT NULL,
    "threadId" character varying(64) NOT NULL,
    "optionId" character varying(64) NOT NULL,
    "actionsHash" character varying(64) NOT NULL,
    "approverUserId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.agent_approval_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.agent_approval_id_seq OWNED BY public.agent_approval.id;
CREATE TABLE public.agent_setting_audit (
    id integer NOT NULL,
    key character varying(255) NOT NULL,
    "oldValue" jsonb,
    "newValue" jsonb NOT NULL,
    version integer NOT NULL,
    "changedBy" integer,
    reason text,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.agent_setting_audit_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.agent_setting_audit_id_seq OWNED BY public.agent_setting_audit.id;
CREATE TABLE public.agent_task (
    id integer NOT NULL,
    title character varying(255) NOT NULL,
    "assigneeRole" character varying(255) NOT NULL,
    description text,
    "dueAt" timestamp with time zone,
    status public.enum_agent_task_status DEFAULT 'OPEN'::public.enum_agent_task_status NOT NULL,
    "agentActionId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.agent_task_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.agent_task_id_seq OWNED BY public.agent_task.id;
CREATE TABLE public.buyback_event (
    id integer NOT NULL,
    "buybackRequestId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    action character varying(255) NOT NULL,
    details jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.buyback_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.buyback_event_id_seq OWNED BY public.buyback_event.id;
CREATE TABLE public.buyback_payout (
    id integer NOT NULL,
    "buybackRequestId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    "amountVnd" integer NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    reason text NOT NULL,
    direction character varying(16) DEFAULT 'shop_pays'::character varying NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT buyback_payout_amount_valid CHECK (("amountVnd" > 0)),
    CONSTRAINT buyback_payout_direction_valid CHECK (((direction)::text = ANY ((ARRAY['shop_pays'::character varying, 'customer_pays'::character varying])::text[])))
);
CREATE SEQUENCE public.buyback_payout_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.buyback_payout_id_seq OWNED BY public.buyback_payout.id;
CREATE TABLE public.buyback_request (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "requestKey" character varying(255) NOT NULL,
    "requestDigest" character varying(255) NOT NULL,
    status character varying(255) DEFAULT 'submitted'::character varying NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    asset jsonb NOT NULL,
    "preliminaryOffer" jsonb,
    "finalOffer" jsonb,
    "inboundReference" character varying(255),
    inspection text,
    "policyVersion" integer,
    "ownershipTransferredAt" timestamp with time zone,
    "productId" integer,
    "conditionCase" jsonb,
    "conditionCaseStatus" character varying(20),
    "conditionCaseReviewNote" text,
    "referenceProductId" integer,
    "referenceCondition" character varying(16) DEFAULT 'new'::character varying NOT NULL,
    "declaredIssues" jsonb DEFAULT '[]'::jsonb NOT NULL,
    estimate jsonb,
    "inspectedIssues" jsonb,
    comparison jsonb,
    "evidenceRequest" text,
    "reviewRequest" text,
    "returnTerms" jsonb,
    "tradeProductId" integer,
    "tradeQuote" jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.buyback_request_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.buyback_request_id_seq OWNED BY public.buyback_request.id;
CREATE TABLE public.catalog_intake (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "sourceType" character varying(30) NOT NULL,
    "sourceId" character varying(100) NOT NULL,
    quantity integer NOT NULL,
    "unitCostVnd" integer NOT NULL,
    "actorUserId" integer,
    snapshot jsonb DEFAULT '{}'::jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.catalog_intake_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.catalog_intake_id_seq OWNED BY public.catalog_intake.id;
CREATE SEQUENCE public.category_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.category_id_seq OWNED BY public.category.id;
CREATE TABLE public.checkout_session (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "requestKey" character varying(128) NOT NULL,
    payload jsonb NOT NULL,
    "shippingQuote" jsonb,
    attribution jsonb,
    consent jsonb,
    "paymentPlan" character varying(255) NOT NULL,
    "depositVnd" integer,
    "totalVnd" integer NOT NULL,
    "upfrontDueVnd" integer NOT NULL,
    "depositAmountVnd" integer DEFAULT 0 NOT NULL,
    status character varying(255) DEFAULT 'OPEN'::character varying NOT NULL,
    "expiresAt" timestamp with time zone NOT NULL,
    "paidVnd" integer DEFAULT 0 NOT NULL,
    "paymentReference" character varying(255),
    "orderId" integer,
    "failureReason" text,
    "lastCheckedAt" timestamp with time zone,
    "stockHolds" jsonb,
    "holdReleasedAt" timestamp with time zone,
    breakdown jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.checkout_session_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.checkout_session_id_seq OWNED BY public.checkout_session.id;
CREATE TABLE public.commerce_evidence (
    id integer NOT NULL,
    "ownerUserId" integer NOT NULL,
    purpose character varying(255) NOT NULL,
    "entityId" integer,
    "diskKey" character varying(255) NOT NULL,
    "originalName" character varying(255) NOT NULL,
    "mimeType" character varying(255) NOT NULL,
    "sizeBytes" integer NOT NULL,
    sha256 character varying(64) NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.commerce_evidence_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.commerce_evidence_id_seq OWNED BY public.commerce_evidence.id;
CREATE TABLE public.commerce_notification (
    id integer NOT NULL,
    "availableAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "cancelledAt" timestamp with time zone,
    "userId" integer NOT NULL,
    "dedupeKey" character varying(255) NOT NULL,
    kind character varying(255) NOT NULL,
    "entityId" integer NOT NULL,
    details jsonb NOT NULL,
    "readAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.commerce_notification_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.commerce_notification_id_seq OWNED BY public.commerce_notification.id;
CREATE TABLE public.commerce_policy (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    version integer NOT NULL,
    settings jsonb NOT NULL,
    "approvedByUserId" integer NOT NULL,
    reason text NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.commerce_policy_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.commerce_policy_id_seq OWNED BY public.commerce_policy.id;
CREATE TABLE public.condition_node (
    id integer NOT NULL,
    "parentId" integer,
    key character varying(100) NOT NULL,
    "nameVi" character varying(120) NOT NULL,
    "nameEn" character varying(120) NOT NULL,
    description text,
    selectable boolean DEFAULT false NOT NULL,
    "selectionMode" character varying(12) DEFAULT 'multiple'::character varying NOT NULL,
    "itemTypes" jsonb DEFAULT '["preowned"]'::jsonb NOT NULL,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.condition_node_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.condition_node_id_seq OWNED BY public.condition_node.id;
CREATE TABLE public.condition_usage (
    id integer NOT NULL,
    "nodeId" integer NOT NULL,
    "entityType" character varying(20) NOT NULL,
    "entityId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.condition_usage_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.condition_usage_id_seq OWNED BY public.condition_usage.id;
CREATE TABLE public.config (
    id integer NOT NULL,
    "configKey" character varying(255),
    "configValue" text,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.config_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.config_id_seq OWNED BY public.config.id;
CREATE TABLE public.consent_log (
    id integer NOT NULL,
    analytics boolean NOT NULL,
    marketing boolean NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.consent_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.consent_log_id_seq OWNED BY public.consent_log.id;
CREATE TABLE public.contact_message (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(255),
    company character varying(255),
    message text NOT NULL,
    status public.enum_contact_message_status DEFAULT 'NEW'::public.enum_contact_message_status NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.contact_message_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.contact_message_id_seq OWNED BY public.contact_message.id;
CREATE SEQUENCE public.conversion_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.conversion_event_id_seq OWNED BY public.conversion_event.id;
CREATE SEQUENCE public.coupon_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.coupon_id_seq OWNED BY public.coupon.id;
CREATE TABLE public.customer_address (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    label character varying(80) NOT NULL,
    "requestKey" character varying(128) NOT NULL,
    shipping jsonb NOT NULL,
    delivery jsonb,
    version integer DEFAULT 1 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.customer_address_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.customer_address_id_seq OWNED BY public.customer_address.id;
CREATE TABLE public.email_verification (
    id integer NOT NULL,
    email character varying(255) NOT NULL,
    purpose public.enum_email_verification_purpose NOT NULL,
    "otpHash" character varying(255) NOT NULL,
    "expiresAt" timestamp with time zone NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    "verifiedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.email_verification_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.email_verification_id_seq OWNED BY public.email_verification.id;
CREATE TABLE public.finance_config_audit (
    id integer NOT NULL,
    "costTypeId" integer NOT NULL,
    snapshot jsonb NOT NULL,
    "actorUserId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.finance_config_audit_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.finance_config_audit_id_seq OWNED BY public.finance_config_audit.id;
CREATE TABLE public.finance_cost_type (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    category character varying(20) NOT NULL,
    basis character varying(20) NOT NULL,
    "unitCostVnd" bigint NOT NULL,
    unit character varying(30) NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    "deletedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.finance_cost_type_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.finance_cost_type_id_seq OWNED BY public.finance_cost_type.id;
CREATE TABLE public.finance_expense (
    id integer NOT NULL,
    "costTypeId" integer NOT NULL,
    "orderId" integer,
    "reversesId" integer,
    "requestKey" character varying(100) NOT NULL,
    "requestDigest" character varying(64) NOT NULL,
    "incurredAt" timestamp with time zone NOT NULL,
    "nameSnapshot" character varying(100) NOT NULL,
    "categorySnapshot" character varying(20) NOT NULL,
    "basisSnapshot" character varying(20) NOT NULL,
    "typeVersion" integer NOT NULL,
    "unitSnapshot" character varying(30) DEFAULT ''::character varying NOT NULL,
    quantity numeric(14,3) NOT NULL,
    "unitCostVnd" bigint NOT NULL,
    "amountVnd" bigint NOT NULL,
    note text NOT NULL,
    "actorUserId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.finance_expense_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.finance_expense_id_seq OWNED BY public.finance_expense.id;
CREATE TABLE public.finance_order_review (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    version integer NOT NULL,
    items jsonb NOT NULL,
    "costsReviewed" boolean NOT NULL,
    note text NOT NULL,
    "actorUserId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.finance_order_review_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.finance_order_review_id_seq OWNED BY public.finance_order_review.id;
CREATE TABLE public.listing_qc_review (
    id integer NOT NULL,
    "buybackRequestId" integer NOT NULL,
    "productId" integer NOT NULL,
    checks jsonb NOT NULL,
    result character varying(16) NOT NULL,
    notes text NOT NULL,
    "reviewerUserId" integer NOT NULL,
    "reviewedAt" timestamp with time zone NOT NULL,
    "listingDigest" character varying(64) NOT NULL,
    "invalidatedAt" timestamp with time zone,
    "invalidatedReason" text,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.listing_qc_review_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.listing_qc_review_id_seq OWNED BY public.listing_qc_review.id;
CREATE TABLE public.loyalty_claim (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    status character varying(255) DEFAULT 'submitted'::character varying NOT NULL,
    "transactionReference" character varying(255) NOT NULL,
    "transactionDate" timestamp with time zone NOT NULL,
    "claimedVnd" integer NOT NULL,
    "recognizedVnd" integer,
    "verifiedReference" character varying(255),
    note text,
    "reviewReason" text,
    "reviewedByUserId" integer,
    "reviewedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.loyalty_claim_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.loyalty_claim_id_seq OWNED BY public.loyalty_claim.id;
CREATE TABLE public.loyalty_gift (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "titleEn" character varying(255) NOT NULL,
    "titleVi" character varying(255) NOT NULL,
    "pointsCost" integer NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdByUserId" integer,
    "policyVersion" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.loyalty_gift_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.loyalty_gift_id_seq OWNED BY public.loyalty_gift.id;
CREATE TABLE public.loyalty_ledger (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    "sourceReference" character varying(255) NOT NULL,
    kind character varying(255) NOT NULL,
    "balanceDelta" integer NOT NULL,
    "lifetimeDelta" integer DEFAULT 0 NOT NULL,
    "usedDelta" integer DEFAULT 0 NOT NULL,
    "policyVersion" integer NOT NULL,
    reason text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.loyalty_ledger_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.loyalty_ledger_id_seq OWNED BY public.loyalty_ledger.id;
CREATE TABLE public.loyalty_redemption (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "requestKey" character varying(255) NOT NULL,
    "rewardKey" character varying(255) NOT NULL,
    "pointsCost" integer NOT NULL,
    "rewardSnapshot" jsonb NOT NULL,
    "couponId" integer,
    "giftProductId" integer,
    status character varying(255) DEFAULT 'issued'::character varying NOT NULL,
    shipping jsonb,
    "fulfillmentReference" text,
    "fulfilledByUserId" integer,
    "fulfilledAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT loyalty_redemption_cost_valid CHECK (("pointsCost" > 0))
);
CREATE SEQUENCE public.loyalty_redemption_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.loyalty_redemption_id_seq OWNED BY public.loyalty_redemption.id;
CREATE SEQUENCE public.market_competitor_campaign_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.market_competitor_campaign_id_seq OWNED BY public.market_competitor_campaign.id;
CREATE SEQUENCE public.market_competitor_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.market_competitor_id_seq OWNED BY public.market_competitor.id;
CREATE SEQUENCE public.market_competitor_price_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.market_competitor_price_id_seq OWNED BY public.market_competitor_price.id;
CREATE SEQUENCE public.market_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.market_event_id_seq OWNED BY public.market_event.id;
CREATE SEQUENCE public.market_trend_point_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.market_trend_point_id_seq OWNED BY public.market_trend_point.id;
CREATE SEQUENCE public.marketing_asset_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.marketing_asset_id_seq OWNED BY public.marketing_asset.id;
CREATE TABLE public.marketing_budget_entry (
    id integer NOT NULL,
    "periodId" integer NOT NULL,
    "adRef" character varying(255),
    kind character varying(255) NOT NULL,
    "amountVnd" integer NOT NULL,
    "agentActionId" integer,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.marketing_budget_entry_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.marketing_budget_entry_id_seq OWNED BY public.marketing_budget_entry.id;
CREATE SEQUENCE public.marketing_budget_period_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.marketing_budget_period_id_seq OWNED BY public.marketing_budget_period.id;
CREATE SEQUENCE public.marketing_campaign_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.marketing_campaign_id_seq OWNED BY public.marketing_campaign.id;
CREATE SEQUENCE public.marketing_outcome_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.marketing_outcome_id_seq OWNED BY public.marketing_outcome.id;
CREATE SEQUENCE public.marketing_post_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.marketing_post_id_seq OWNED BY public.marketing_post.id;
CREATE TABLE public.model_family (
    id integer NOT NULL,
    "identityKey" character varying(64) NOT NULL,
    name character varying(255) NOT NULL,
    "brandName" character varying(255) NOT NULL,
    "modelCode" character varying(255),
    scale character varying(255),
    "partnerId" integer,
    identity jsonb DEFAULT '{}'::jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.model_family_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.model_family_id_seq OWNED BY public.model_family.id;
CREATE TABLE public.money_operation (
    id integer NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    purpose character varying(255) NOT NULL,
    "entityId" integer NOT NULL,
    "amountVnd" bigint NOT NULL,
    "requestedBy" integer NOT NULL,
    "approvedBy" integer,
    "requestKey" character varying(255) NOT NULL,
    "requestDigest" character varying(255) NOT NULL,
    status character varying(255) DEFAULT 'requested'::character varying NOT NULL,
    details jsonb NOT NULL,
    "providerReference" character varying(255),
    "providerEventKey" character varying(255),
    "completedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT money_operation_valid CHECK ((("amountVnd" > 0) AND (version >= 0) AND ((status)::text = ANY ((ARRAY['requested'::character varying, 'approved'::character varying, 'completed'::character varying, 'rejected'::character varying, 'reconciliation'::character varying])::text[]))))
);
CREATE SEQUENCE public.money_operation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.money_operation_id_seq OWNED BY public.money_operation.id;
CREATE TABLE public.notification_delivery (
    id integer NOT NULL,
    "scheduledAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    channel character varying(255) NOT NULL,
    "sourceType" character varying(255) NOT NULL,
    "sourceId" integer NOT NULL,
    recipient character varying(255) NOT NULL,
    subject character varying(255) NOT NULL,
    body text NOT NULL,
    status character varying(255) DEFAULT 'pending'::character varying NOT NULL,
    "attemptCount" integer DEFAULT 0 NOT NULL,
    "providerMessageId" character varying(255),
    "lastError" text,
    "sentAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.notification_delivery_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.notification_delivery_id_seq OWNED BY public.notification_delivery.id;
CREATE SEQUENCE public.order_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_id_seq OWNED BY public."order".id;
CREATE SEQUENCE public.order_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_item_id_seq OWNED BY public.order_item.id;
CREATE TABLE public.order_package_plan (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    version integer NOT NULL,
    status character varying(16) DEFAULT 'PROPOSED'::character varying NOT NULL,
    plan jsonb,
    problem jsonb,
    alternatives jsonb DEFAULT '[]'::jsonb NOT NULL,
    "estimatedProductIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "chargedFeeVnd" integer DEFAULT 0 NOT NULL,
    "inputsDigest" character varying(64) NOT NULL,
    "createdByUserId" integer,
    note text,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.order_package_plan_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_package_plan_id_seq OWNED BY public.order_package_plan.id;
CREATE TABLE public.order_payment_link (
    id integer NOT NULL,
    "reservationId" integer,
    "orderId" integer,
    "checkoutSessionId" integer,
    provider character varying(255) DEFAULT 'payos'::character varying NOT NULL,
    "providerOrderCode" bigint NOT NULL,
    "amountVnd" integer NOT NULL,
    "paymentLinkId" character varying(255),
    "checkoutUrl" text,
    "qrCode" text,
    "bankBin" character varying(255),
    "accountNumber" character varying(255),
    "accountName" character varying(255),
    description character varying(255),
    status character varying(255) DEFAULT 'PENDING'::character varying NOT NULL,
    "expiresAt" timestamp with time zone,
    "paidAt" timestamp with time zone,
    reference character varying(255),
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.order_payment_link_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_payment_link_id_seq OWNED BY public.order_payment_link.id;
CREATE TABLE public.order_prepayment (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    kind character varying(255) NOT NULL,
    "amountVnd" integer NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    reason text NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    CONSTRAINT order_prepayment_amount_valid_v2 CHECK ((("amountVnd" > 0) AND ((kind)::text = ANY ((ARRAY['receipt'::character varying, 'topup'::character varying, 'refund'::character varying])::text[]))))
);
CREATE SEQUENCE public.order_prepayment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_prepayment_id_seq OWNED BY public.order_prepayment.id;
CREATE TABLE public.order_receipt (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "confirmedByUserId" integer NOT NULL,
    "amountVnd" integer NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    reason text NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    CONSTRAINT order_receipt_amount_valid CHECK (("amountVnd" > 0))
);
CREATE SEQUENCE public.order_receipt_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_receipt_id_seq OWNED BY public.order_receipt.id;
CREATE TABLE public.order_refund (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    "merchandiseVnd" integer NOT NULL,
    "shippingVnd" integer DEFAULT 0 NOT NULL,
    "taxVnd" integer DEFAULT 0 NOT NULL,
    reason text NOT NULL,
    "lineRefunds" jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    CONSTRAINT order_refund_valid CHECK ((("merchandiseVnd" >= 0) AND ("shippingVnd" >= 0) AND ("taxVnd" >= 0) AND ((("merchandiseVnd" + "shippingVnd") + "taxVnd") > 0)))
);
CREATE SEQUENCE public.order_refund_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_refund_id_seq OWNED BY public.order_refund.id;
CREATE TABLE public.order_shipment (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "createdByUserId" integer,
    carrier character varying(255) DEFAULT 'SUPERAI'::character varying NOT NULL,
    "carrierId" integer,
    "carrierName" character varying(255),
    "carrierCode" character varying(255),
    mode character varying(255) NOT NULL,
    "requestKey" character varying(255) NOT NULL,
    "carrierOrderId" character varying(255),
    "trackingNumber" character varying(255),
    "trackingUrl" character varying(255),
    "recipientSnapshot" jsonb NOT NULL,
    "packageSnapshot" jsonb NOT NULL,
    "shippingFeeVnd" integer NOT NULL,
    "feePayer" character varying(255) NOT NULL,
    "codAmountVnd" integer NOT NULL,
    "productBalanceVnd" integer NOT NULL,
    status character varying(255) DEFAULT 'CREATED'::character varying NOT NULL,
    "failureReason" text,
    "carrierStatus" character varying(255),
    "expectedDeliveryAt" timestamp with time zone,
    "lastSyncedAt" timestamp with time zone,
    "labelPrintedAt" timestamp with time zone,
    "printBatchId" integer,
    "printCount" integer DEFAULT 0 NOT NULL,
    "packagePlanId" integer,
    "parcelIndex" integer DEFAULT 1 NOT NULL,
    "parcelCount" integer DEFAULT 1 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT order_shipment_amounts_valid CHECK ((("codAmountVnd" >= 0) AND ("shippingFeeVnd" >= 0) AND ("productBalanceVnd" >= 0)))
);
CREATE TABLE public.order_shipment_event (
    id integer NOT NULL,
    "shipmentId" integer NOT NULL,
    "providerEventId" character varying(255) NOT NULL,
    status character varying(255) NOT NULL,
    applied boolean NOT NULL,
    reason text,
    "carrierStatus" character varying(255),
    "actorUserId" integer,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.order_shipment_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_shipment_event_id_seq OWNED BY public.order_shipment_event.id;
CREATE SEQUENCE public.order_shipment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.order_shipment_id_seq OWNED BY public.order_shipment.id;
CREATE TABLE public.partner_event (
    id integer NOT NULL,
    "partnerId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    action character varying(255) NOT NULL,
    details jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.partner_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.partner_event_id_seq OWNED BY public.partner_event.id;
CREATE TABLE public.partner_guarantee (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "partnerId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    "listingVersion" integer NOT NULL,
    "productValueVnd" integer NOT NULL,
    "requiredVnd" integer NOT NULL,
    terms jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT partner_guarantee_amount_valid CHECK ((("productValueVnd" > 0) AND ("requiredVnd" > 0) AND ("listingVersion" > 0)))
);
CREATE SEQUENCE public.partner_guarantee_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.partner_guarantee_id_seq OWNED BY public.partner_guarantee.id;
CREATE TABLE public.partner_guarantee_payment (
    id integer NOT NULL,
    "guaranteeId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    kind character varying(255) NOT NULL,
    "amountVnd" integer NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    reason text NOT NULL,
    "bankSnapshot" jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT partner_guarantee_payment_amount_valid CHECK ((("amountVnd" > 0) AND ((kind)::text = ANY ((ARRAY['receipt'::character varying, 'refund'::character varying])::text[]))))
);
CREATE SEQUENCE public.partner_guarantee_payment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.partner_guarantee_payment_id_seq OWNED BY public.partner_guarantee_payment.id;
CREATE TABLE public.partner_listing_event (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "partnerId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    version integer NOT NULL,
    action character varying(255) NOT NULL,
    details jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.partner_listing_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.partner_listing_event_id_seq OWNED BY public.partner_listing_event.id;
CREATE TABLE public.partner_media (
    id integer NOT NULL,
    "ownerUserId" integer NOT NULL,
    url character varying(255) NOT NULL,
    sha256 character varying(255) NOT NULL,
    "originalName" character varying(255) NOT NULL,
    "publicationConsentAt" timestamp with time zone NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.partner_media_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.partner_media_id_seq OWNED BY public.partner_media.id;
CREATE TABLE public.partner_profile (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "requestKey" character varying(255) NOT NULL,
    "requestDigest" character varying(255) NOT NULL,
    status character varying(255) DEFAULT 'submitted'::character varying NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    application jsonb NOT NULL,
    "currentEvidenceIds" jsonb NOT NULL,
    "identityVerifiedAt" timestamp with time zone,
    "bankVerifiedAt" timestamp with time zone,
    "pendingBankChange" jsonb,
    "maxListings" integer,
    "maxListingValueVnd" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.partner_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.partner_profile_id_seq OWNED BY public.partner_profile.id;
CREATE TABLE public.pawn_contract (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "requestKey" character varying(255) NOT NULL,
    "requestDigest" character varying(255) NOT NULL,
    status character varying(255) DEFAULT 'submitted'::character varying NOT NULL,
    version integer DEFAULT 0 NOT NULL,
    asset jsonb NOT NULL,
    terms jsonb,
    governance jsonb DEFAULT '{}'::jsonb NOT NULL,
    "contractReference" character varying(255),
    "contractEvidenceIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
    "custodyAt" timestamp with time zone,
    "custodyReference" character varying(255),
    "disbursedAt" timestamp with time zone,
    "dueAt" timestamp with time zone,
    "paidAt" timestamp with time zone,
    "handbackAt" timestamp with time zone,
    "disposedAt" timestamp with time zone,
    "disposalStatement" jsonb,
    "disposalSettledAt" timestamp with time zone,
    "productId" integer,
    "conditionCase" jsonb,
    "conditionCaseStatus" character varying(20),
    "conditionCaseReviewNote" text,
    "extensionRequest" jsonb,
    "referenceProductId" integer,
    "referenceCondition" character varying(16) DEFAULT 'new'::character varying NOT NULL,
    "webQuote" jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.pawn_contract_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.pawn_contract_id_seq OWNED BY public.pawn_contract.id;
CREATE TABLE public.pawn_disposal_entry (
    id integer NOT NULL,
    "pawnContractId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    kind character varying(255) NOT NULL,
    "amountVnd" bigint NOT NULL,
    "costsVnd" bigint DEFAULT 0 NOT NULL,
    "orderItemId" integer,
    "receiptId" integer,
    "prepaymentId" integer,
    "externalReference" character varying(255),
    reason text NOT NULL,
    statement jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    CONSTRAINT pawn_disposal_entry_amount_valid_v2 CHECK ((("costsVnd" >= 0) AND ((((kind)::text = 'sale'::text) AND ("amountVnd" >= 0) AND ("orderItemId" IS NOT NULL) AND (("receiptId" IS NOT NULL) OR ("prepaymentId" IS NOT NULL)) AND (statement IS NOT NULL) AND ("externalReference" IS NULL)) OR (((kind)::text = 'sale_revision'::text) AND ("costsVnd" = 0) AND ("orderItemId" IS NOT NULL) AND (("receiptId" IS NOT NULL) OR ("prepaymentId" IS NOT NULL)) AND (statement IS NOT NULL) AND ("externalReference" IS NULL)) OR (((kind)::text = ANY ((ARRAY['repayment'::character varying, 'surplus'::character varying])::text[])) AND ("amountVnd" > 0) AND ("costsVnd" = 0) AND ("orderItemId" IS NULL) AND ("receiptId" IS NULL) AND ("prepaymentId" IS NULL) AND ("externalReference" IS NOT NULL)))))
);
CREATE SEQUENCE public.pawn_disposal_entry_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.pawn_disposal_entry_id_seq OWNED BY public.pawn_disposal_entry.id;
CREATE TABLE public.pawn_event (
    id integer NOT NULL,
    "pawnContractId" integer NOT NULL,
    "actorUserId" integer,
    action character varying(255) NOT NULL,
    details jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.pawn_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.pawn_event_id_seq OWNED BY public.pawn_event.id;
CREATE TABLE public.pawn_payment (
    id integer NOT NULL,
    "pawnContractId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    kind character varying(255) NOT NULL,
    "creditAppliedVnd" bigint DEFAULT 0 NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    "amountVnd" bigint NOT NULL,
    "principalVnd" bigint NOT NULL,
    "interestVnd" bigint NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    reason text NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT pawn_payment_amount_valid CHECK ((("amountVnd" > 0) AND ("principalVnd" >= 0) AND ("interestVnd" >= 0) AND ("creditAppliedVnd" >= 0) AND ((((kind)::text = 'disbursement'::text) AND ("amountVnd" = "principalVnd") AND ("interestVnd" = 0) AND ("creditAppliedVnd" = 0)) OR (((kind)::text = 'redemption'::text) AND (("amountVnd" + "creditAppliedVnd") = ("principalVnd" + "interestVnd")) AND ("creditAppliedVnd" <= "interestVnd")) OR (((kind)::text = ANY ((ARRAY['extension_credit'::character varying, 'credit_refund'::character varying])::text[])) AND ("principalVnd" = 0) AND ("interestVnd" = 0) AND ("creditAppliedVnd" = 0)))))
);
CREATE SEQUENCE public.pawn_payment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.pawn_payment_id_seq OWNED BY public.pawn_payment.id;
CREATE TABLE public.payment_source (
    id integer NOT NULL,
    provider character varying(255) DEFAULT 'payos'::character varying NOT NULL,
    "linkId" integer NOT NULL,
    reference character varying(255) NOT NULL,
    "amountVnd" integer NOT NULL,
    "bankBin" character varying(255),
    "bankName" character varying(255),
    "accountNumber" character varying(255),
    "accountName" character varying(255),
    "verifiedBy" character varying(255) NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT payment_source_valid CHECK ((("amountVnd" > 0) AND (("verifiedBy")::text = ANY ((ARRAY['payos_webhook'::character varying, 'payos_api'::character varying])::text[]))))
);
CREATE SEQUENCE public.payment_source_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.payment_source_id_seq OWNED BY public.payment_source.id;
CREATE SEQUENCE public.post_metric_daily_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.post_metric_daily_id_seq OWNED BY public.post_metric_daily.id;
CREATE TABLE public.product_condition_type (
    id integer NOT NULL,
    key character varying(40) NOT NULL,
    "nameVi" character varying(80) NOT NULL,
    "nameEn" character varying(80) NOT NULL,
    "descriptionVi" text,
    "descriptionEn" text,
    "skuSuffix" character varying(8) NOT NULL,
    "sortOrder" integer DEFAULT 100 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "isSystem" boolean DEFAULT false NOT NULL,
    "uniqueUnit" boolean DEFAULT false NOT NULL,
    "requiresMissingAccessories" boolean DEFAULT false NOT NULL,
    "requiresDefects" boolean DEFAULT false NOT NULL,
    "createdByUserId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.product_condition_type_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_condition_type_id_seq OWNED BY public.product_condition_type.id;
CREATE TABLE public.product_cost_profile (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    version integer NOT NULL,
    "buyInVnd" integer NOT NULL,
    "repairVnd" integer DEFAULT 0 NOT NULL,
    "packagingVnd" integer DEFAULT 0 NOT NULL,
    "handlingVnd" integer DEFAULT 0 NOT NULL,
    "shippingSubsidyVnd" integer DEFAULT 0 NOT NULL,
    "fixedFeeVnd" integer DEFAULT 0 NOT NULL,
    "expectedReturnVnd" integer DEFAULT 0 NOT NULL,
    status character varying(16) DEFAULT 'DRAFT'::character varying NOT NULL,
    reason text NOT NULL,
    "proposedByUserId" integer NOT NULL,
    "approvedByUserId" integer,
    "approvedAt" timestamp with time zone,
    "retiredByUserId" integer,
    "retiredAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.product_cost_profile_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_cost_profile_id_seq OWNED BY public.product_cost_profile.id;
CREATE SEQUENCE public.product_discount_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_discount_id_seq OWNED BY public.product_discount.id;
CREATE SEQUENCE public.product_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_id_seq OWNED BY public.product.id;
CREATE TABLE public.product_image (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    url character varying(255) NOT NULL,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.product_image_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_image_id_seq OWNED BY public.product_image.id;
CREATE TABLE public.product_price_approval (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    version integer NOT NULL,
    "listPriceVnd" integer NOT NULL,
    "referenceMemberVnd" integer,
    proof text NOT NULL,
    status character varying(16) DEFAULT 'DRAFT'::character varying NOT NULL,
    reason text NOT NULL,
    "proposedByUserId" integer NOT NULL,
    "approvedByUserId" integer,
    "approvedAt" timestamp with time zone,
    "retiredByUserId" integer,
    "retiredAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.product_price_approval_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_price_approval_id_seq OWNED BY public.product_price_approval.id;
CREATE TABLE public.product_source (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "catalogKey" character varying(255) NOT NULL,
    "manufacturerSku" character varying(255),
    "variantName" character varying(255),
    "productType" character varying(255),
    "imageStatus" public."enum_product_source_imageStatus" NOT NULL,
    "imageSourceUrl" text,
    "imageSearchUrl" text,
    "retailerSku" character varying(255),
    verification character varying(255),
    "sourceUrl" text,
    "priceSource" text,
    notes text,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.product_source_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.product_source_id_seq OWNED BY public.product_source.id;
CREATE TABLE public.promotion_audit (
    id integer NOT NULL,
    "actorUserId" integer,
    "entityType" character varying(255) NOT NULL,
    "entityId" integer NOT NULL,
    action character varying(255) NOT NULL,
    "oldValue" jsonb,
    "newValue" jsonb,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.promotion_audit_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.promotion_audit_id_seq OWNED BY public.promotion_audit.id;
CREATE TABLE public.promotion_reconciliation (
    id integer NOT NULL,
    day character varying(10) NOT NULL,
    report jsonb NOT NULL,
    "problemCount" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.promotion_reconciliation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.promotion_reconciliation_id_seq OWNED BY public.promotion_reconciliation.id;
CREATE TABLE public.recommendation_event (
    id integer NOT NULL,
    "userId" integer,
    "sessionKey" character varying(64) NOT NULL,
    "eventType" character varying(32) NOT NULL,
    "productId" integer,
    "sourceProductId" integer,
    "categoryId" integer,
    "searchQuery" character varying(120),
    strategy character varying(32),
    surface character varying(32),
    "dwellMs" integer,
    "priceVnd" integer,
    metadata jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.recommendation_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.recommendation_event_id_seq OWNED BY public.recommendation_event.id;
CREATE TABLE public.reservation (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "productId" integer NOT NULL,
    "productName" character varying(255) NOT NULL,
    "imageUrl" character varying(255) NOT NULL,
    quantity integer NOT NULL,
    "unitPriceVnd" integer NOT NULL,
    "totalVnd" integer NOT NULL,
    "paidVnd" integer DEFAULT 0 NOT NULL,
    status character varying(255) DEFAULT 'awaiting_payment'::character varying NOT NULL,
    "startedAt" timestamp with time zone,
    "expiresAt" timestamp with time zone,
    "extensionDays" integer DEFAULT 0 NOT NULL,
    "inventoryAllocated" boolean DEFAULT false NOT NULL,
    shipping jsonb,
    "deliveryMethod" character varying(255),
    "orderId" integer,
    "requestKey" character varying(255) NOT NULL,
    "policyVersion" integer NOT NULL,
    "ruleVersion" character varying(255) DEFAULT 'legacy'::character varying NOT NULL,
    "acceptedTerms" jsonb,
    "originalMerchandiseVnd" integer DEFAULT 0 NOT NULL,
    "discountVnd" integer DEFAULT 0 NOT NULL,
    "benefitSnapshot" jsonb,
    "couponId" integer,
    "couponBudgetVnd" integer DEFAULT 0 NOT NULL,
    "couponReserved" boolean DEFAULT false NOT NULL,
    "depositTransferredVnd" integer DEFAULT 0 NOT NULL,
    "depositTransferredAt" timestamp with time zone,
    "reconciliationRequired" boolean DEFAULT false NOT NULL,
    disputed boolean DEFAULT false NOT NULL,
    "paymentReversed" boolean DEFAULT false NOT NULL,
    "modelSnapshot" jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT reservation_amounts_valid CHECK (((quantity > 0) AND ("unitPriceVnd" > 0) AND ("totalVnd" > 0) AND ("paidVnd" >= 0) AND ("paidVnd" <= "totalVnd") AND ("extensionDays" >= 0)))
);
CREATE TABLE public.reservation_event (
    id integer NOT NULL,
    "reservationId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    action character varying(255) NOT NULL,
    reason text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.reservation_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.reservation_event_id_seq OWNED BY public.reservation_event.id;
CREATE SEQUENCE public.reservation_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.reservation_id_seq OWNED BY public.reservation.id;
CREATE TABLE public.reservation_payment (
    id integer NOT NULL,
    "reservationId" integer NOT NULL,
    "confirmedByUserId" integer NOT NULL,
    "amountVnd" integer NOT NULL,
    "externalReference" character varying(255) NOT NULL,
    kind character varying(255) DEFAULT 'receipt'::character varying NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    reason text NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT reservation_payment_valid CHECK ((("amountVnd" > 0) AND ((kind)::text = ANY ((ARRAY['receipt'::character varying, 'unallocated_receipt'::character varying, 'refund'::character varying, 'refund_request'::character varying, 'refund_approved'::character varying, 'reversal'::character varying, 'forfeit'::character varying])::text[]))))
);
CREATE SEQUENCE public.reservation_payment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.reservation_payment_id_seq OWNED BY public.reservation_payment.id;
CREATE TABLE public.restock_subscription (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "productId" integer NOT NULL,
    active boolean DEFAULT true NOT NULL,
    cycle integer DEFAULT 1 NOT NULL,
    "notifiedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.restock_subscription_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.restock_subscription_id_seq OWNED BY public.restock_subscription.id;
CREATE TABLE public.return_event (
    id integer NOT NULL,
    "returnRequestId" integer NOT NULL,
    "actorUserId" integer NOT NULL,
    action character varying(255) NOT NULL,
    details jsonb NOT NULL,
    "productId" integer,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.return_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.return_event_id_seq OWNED BY public.return_event.id;
CREATE SEQUENCE public.return_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.return_item_id_seq OWNED BY public.return_item.id;
CREATE SEQUENCE public.return_request_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.return_request_id_seq OWNED BY public.return_request.id;
CREATE TABLE public.review (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "userId" integer NOT NULL,
    rating integer NOT NULL,
    title character varying(255) NOT NULL,
    content text,
    location character varying(255),
    media jsonb DEFAULT '[]'::jsonb,
    tags jsonb DEFAULT '[]'::jsonb,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.review_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.review_id_seq OWNED BY public.review.id;
CREATE TABLE public.sale_campaign (
    id integer NOT NULL,
    key character varying(255) NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    kind character varying(255) NOT NULL,
    "startsAt" timestamp with time zone NOT NULL,
    "endsAt" timestamp with time zone,
    "revokedAt" timestamp with time zone,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    "createdByUserId" integer,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.sale_campaign_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.sale_campaign_id_seq OWNED BY public.sale_campaign.id;
CREATE TABLE public.shipment_print_batch (
    id integer NOT NULL,
    "createdByUserId" integer NOT NULL,
    "shipmentIds" jsonb NOT NULL,
    size character varying(16) DEFAULT 'A6'::character varying NOT NULL,
    "labelCount" integer NOT NULL,
    "reprintCount" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.shipment_print_batch_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.shipment_print_batch_id_seq OWNED BY public.shipment_print_batch.id;
CREATE TABLE public.shipping_carton (
    id integer NOT NULL,
    code character varying(32) NOT NULL,
    name character varying(80) NOT NULL,
    "innerLengthCm" integer NOT NULL,
    "innerWidthCm" integer NOT NULL,
    "innerHeightCm" integer NOT NULL,
    "outerLengthCm" integer NOT NULL,
    "outerWidthCm" integer NOT NULL,
    "outerHeightCm" integer NOT NULL,
    "tareWeightGram" integer NOT NULL,
    "costVnd" integer DEFAULT 0 NOT NULL,
    "maxLoadGram" integer DEFAULT 20000 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.shipping_carton_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.shipping_carton_id_seq OWNED BY public.shipping_carton.id;
CREATE TABLE public.sop_checklist_item (
    id integer NOT NULL,
    "sopId" character varying(255) NOT NULL,
    text text NOT NULL,
    "agentActionId" integer,
    "removedAt" timestamp with time zone,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.sop_checklist_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.sop_checklist_item_id_seq OWNED BY public.sop_checklist_item.id;
CREATE SEQUENCE public.stock_import_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.stock_import_id_seq OWNED BY public.stock_import.id;
CREATE SEQUENCE public.stock_import_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.stock_import_item_id_seq OWNED BY public.stock_import_item.id;
CREATE TABLE public.supplier (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    "contactName" character varying(255),
    "contactPhone" character varying(255),
    "contactEmail" character varying(255),
    website character varying(255),
    logo character varying(255),
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.supplier_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.supplier_id_seq OWNED BY public.supplier.id;
CREATE TABLE public."user" (
    id integer NOT NULL,
    email character varying(255) NOT NULL,
    "passwordHash" character varying(255) NOT NULL,
    "googleSubject" character varying(255),
    "sessionVersion" integer DEFAULT 0 NOT NULL,
    "firstName" character varying(255) NOT NULL,
    "lastName" character varying(255) NOT NULL,
    phone character varying(255),
    address text,
    gender public.enum_user_gender,
    role public.enum_user_role DEFAULT 'USER'::public.enum_user_role NOT NULL,
    "commerceScopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
    avatar character varying(255),
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.user_id_seq OWNED BY public."user".id;
CREATE TABLE public.voucher_claim (
    id integer NOT NULL,
    "couponId" integer NOT NULL,
    "userId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.voucher_claim_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.voucher_claim_id_seq OWNED BY public.voucher_claim.id;
CREATE TABLE public.wishlist_item (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    "productId" integer NOT NULL,
    "createdAt" timestamp with time zone NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL
);
CREATE SEQUENCE public.wishlist_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.wishlist_item_id_seq OWNED BY public.wishlist_item.id;
ALTER TABLE ONLY public.ad_campaign ALTER COLUMN id SET DEFAULT nextval('public.ad_campaign_id_seq'::regclass);
ALTER TABLE ONLY public.ad_metric_daily ALTER COLUMN id SET DEFAULT nextval('public.ad_metric_daily_id_seq'::regclass);
ALTER TABLE ONLY public.admin_alert ALTER COLUMN id SET DEFAULT nextval('public.admin_alert_id_seq'::regclass);
ALTER TABLE ONLY public.admin_marketing_draft ALTER COLUMN id SET DEFAULT nextval('public.admin_marketing_draft_id_seq'::regclass);
ALTER TABLE ONLY public.admin_notification ALTER COLUMN id SET DEFAULT nextval('public.admin_notification_id_seq'::regclass);
ALTER TABLE ONLY public.agent_action ALTER COLUMN id SET DEFAULT nextval('public.agent_action_id_seq'::regclass);
ALTER TABLE ONLY public.agent_approval ALTER COLUMN id SET DEFAULT nextval('public.agent_approval_id_seq'::regclass);
ALTER TABLE ONLY public.agent_setting_audit ALTER COLUMN id SET DEFAULT nextval('public.agent_setting_audit_id_seq'::regclass);
ALTER TABLE ONLY public.agent_task ALTER COLUMN id SET DEFAULT nextval('public.agent_task_id_seq'::regclass);
ALTER TABLE ONLY public.buyback_event ALTER COLUMN id SET DEFAULT nextval('public.buyback_event_id_seq'::regclass);
ALTER TABLE ONLY public.buyback_payout ALTER COLUMN id SET DEFAULT nextval('public.buyback_payout_id_seq'::regclass);
ALTER TABLE ONLY public.buyback_request ALTER COLUMN id SET DEFAULT nextval('public.buyback_request_id_seq'::regclass);
ALTER TABLE ONLY public.catalog_intake ALTER COLUMN id SET DEFAULT nextval('public.catalog_intake_id_seq'::regclass);
ALTER TABLE ONLY public.category ALTER COLUMN id SET DEFAULT nextval('public.category_id_seq'::regclass);
ALTER TABLE ONLY public.checkout_session ALTER COLUMN id SET DEFAULT nextval('public.checkout_session_id_seq'::regclass);
ALTER TABLE ONLY public.commerce_evidence ALTER COLUMN id SET DEFAULT nextval('public.commerce_evidence_id_seq'::regclass);
ALTER TABLE ONLY public.commerce_notification ALTER COLUMN id SET DEFAULT nextval('public.commerce_notification_id_seq'::regclass);
ALTER TABLE ONLY public.commerce_policy ALTER COLUMN id SET DEFAULT nextval('public.commerce_policy_id_seq'::regclass);
ALTER TABLE ONLY public.condition_node ALTER COLUMN id SET DEFAULT nextval('public.condition_node_id_seq'::regclass);
ALTER TABLE ONLY public.condition_usage ALTER COLUMN id SET DEFAULT nextval('public.condition_usage_id_seq'::regclass);
ALTER TABLE ONLY public.config ALTER COLUMN id SET DEFAULT nextval('public.config_id_seq'::regclass);
ALTER TABLE ONLY public.consent_log ALTER COLUMN id SET DEFAULT nextval('public.consent_log_id_seq'::regclass);
ALTER TABLE ONLY public.contact_message ALTER COLUMN id SET DEFAULT nextval('public.contact_message_id_seq'::regclass);
ALTER TABLE ONLY public.conversion_event ALTER COLUMN id SET DEFAULT nextval('public.conversion_event_id_seq'::regclass);
ALTER TABLE ONLY public.coupon ALTER COLUMN id SET DEFAULT nextval('public.coupon_id_seq'::regclass);
ALTER TABLE ONLY public.customer_address ALTER COLUMN id SET DEFAULT nextval('public.customer_address_id_seq'::regclass);
ALTER TABLE ONLY public.email_verification ALTER COLUMN id SET DEFAULT nextval('public.email_verification_id_seq'::regclass);
ALTER TABLE ONLY public.finance_config_audit ALTER COLUMN id SET DEFAULT nextval('public.finance_config_audit_id_seq'::regclass);
ALTER TABLE ONLY public.finance_cost_type ALTER COLUMN id SET DEFAULT nextval('public.finance_cost_type_id_seq'::regclass);
ALTER TABLE ONLY public.finance_expense ALTER COLUMN id SET DEFAULT nextval('public.finance_expense_id_seq'::regclass);
ALTER TABLE ONLY public.finance_order_review ALTER COLUMN id SET DEFAULT nextval('public.finance_order_review_id_seq'::regclass);
ALTER TABLE ONLY public.listing_qc_review ALTER COLUMN id SET DEFAULT nextval('public.listing_qc_review_id_seq'::regclass);
ALTER TABLE ONLY public.loyalty_claim ALTER COLUMN id SET DEFAULT nextval('public.loyalty_claim_id_seq'::regclass);
ALTER TABLE ONLY public.loyalty_gift ALTER COLUMN id SET DEFAULT nextval('public.loyalty_gift_id_seq'::regclass);
ALTER TABLE ONLY public.loyalty_ledger ALTER COLUMN id SET DEFAULT nextval('public.loyalty_ledger_id_seq'::regclass);
ALTER TABLE ONLY public.loyalty_redemption ALTER COLUMN id SET DEFAULT nextval('public.loyalty_redemption_id_seq'::regclass);
ALTER TABLE ONLY public.market_competitor ALTER COLUMN id SET DEFAULT nextval('public.market_competitor_id_seq'::regclass);
ALTER TABLE ONLY public.market_competitor_campaign ALTER COLUMN id SET DEFAULT nextval('public.market_competitor_campaign_id_seq'::regclass);
ALTER TABLE ONLY public.market_competitor_price ALTER COLUMN id SET DEFAULT nextval('public.market_competitor_price_id_seq'::regclass);
ALTER TABLE ONLY public.market_event ALTER COLUMN id SET DEFAULT nextval('public.market_event_id_seq'::regclass);
ALTER TABLE ONLY public.market_trend_point ALTER COLUMN id SET DEFAULT nextval('public.market_trend_point_id_seq'::regclass);
ALTER TABLE ONLY public.marketing_asset ALTER COLUMN id SET DEFAULT nextval('public.marketing_asset_id_seq'::regclass);
ALTER TABLE ONLY public.marketing_budget_entry ALTER COLUMN id SET DEFAULT nextval('public.marketing_budget_entry_id_seq'::regclass);
ALTER TABLE ONLY public.marketing_budget_period ALTER COLUMN id SET DEFAULT nextval('public.marketing_budget_period_id_seq'::regclass);
ALTER TABLE ONLY public.marketing_campaign ALTER COLUMN id SET DEFAULT nextval('public.marketing_campaign_id_seq'::regclass);
ALTER TABLE ONLY public.marketing_outcome ALTER COLUMN id SET DEFAULT nextval('public.marketing_outcome_id_seq'::regclass);
ALTER TABLE ONLY public.marketing_post ALTER COLUMN id SET DEFAULT nextval('public.marketing_post_id_seq'::regclass);
ALTER TABLE ONLY public.model_family ALTER COLUMN id SET DEFAULT nextval('public.model_family_id_seq'::regclass);
ALTER TABLE ONLY public.money_operation ALTER COLUMN id SET DEFAULT nextval('public.money_operation_id_seq'::regclass);
ALTER TABLE ONLY public.notification_delivery ALTER COLUMN id SET DEFAULT nextval('public.notification_delivery_id_seq'::regclass);
ALTER TABLE ONLY public."order" ALTER COLUMN id SET DEFAULT nextval('public.order_id_seq'::regclass);
ALTER TABLE ONLY public.order_item ALTER COLUMN id SET DEFAULT nextval('public.order_item_id_seq'::regclass);
ALTER TABLE ONLY public.order_package_plan ALTER COLUMN id SET DEFAULT nextval('public.order_package_plan_id_seq'::regclass);
ALTER TABLE ONLY public.order_payment_link ALTER COLUMN id SET DEFAULT nextval('public.order_payment_link_id_seq'::regclass);
ALTER TABLE ONLY public.order_prepayment ALTER COLUMN id SET DEFAULT nextval('public.order_prepayment_id_seq'::regclass);
ALTER TABLE ONLY public.order_receipt ALTER COLUMN id SET DEFAULT nextval('public.order_receipt_id_seq'::regclass);
ALTER TABLE ONLY public.order_refund ALTER COLUMN id SET DEFAULT nextval('public.order_refund_id_seq'::regclass);
ALTER TABLE ONLY public.order_shipment ALTER COLUMN id SET DEFAULT nextval('public.order_shipment_id_seq'::regclass);
ALTER TABLE ONLY public.order_shipment_event ALTER COLUMN id SET DEFAULT nextval('public.order_shipment_event_id_seq'::regclass);
ALTER TABLE ONLY public.partner_event ALTER COLUMN id SET DEFAULT nextval('public.partner_event_id_seq'::regclass);
ALTER TABLE ONLY public.partner_guarantee ALTER COLUMN id SET DEFAULT nextval('public.partner_guarantee_id_seq'::regclass);
ALTER TABLE ONLY public.partner_guarantee_payment ALTER COLUMN id SET DEFAULT nextval('public.partner_guarantee_payment_id_seq'::regclass);
ALTER TABLE ONLY public.partner_listing_event ALTER COLUMN id SET DEFAULT nextval('public.partner_listing_event_id_seq'::regclass);
ALTER TABLE ONLY public.partner_media ALTER COLUMN id SET DEFAULT nextval('public.partner_media_id_seq'::regclass);
ALTER TABLE ONLY public.partner_profile ALTER COLUMN id SET DEFAULT nextval('public.partner_profile_id_seq'::regclass);
ALTER TABLE ONLY public.pawn_contract ALTER COLUMN id SET DEFAULT nextval('public.pawn_contract_id_seq'::regclass);
ALTER TABLE ONLY public.pawn_disposal_entry ALTER COLUMN id SET DEFAULT nextval('public.pawn_disposal_entry_id_seq'::regclass);
ALTER TABLE ONLY public.pawn_event ALTER COLUMN id SET DEFAULT nextval('public.pawn_event_id_seq'::regclass);
ALTER TABLE ONLY public.pawn_payment ALTER COLUMN id SET DEFAULT nextval('public.pawn_payment_id_seq'::regclass);
ALTER TABLE ONLY public.payment_source ALTER COLUMN id SET DEFAULT nextval('public.payment_source_id_seq'::regclass);
ALTER TABLE ONLY public.post_metric_daily ALTER COLUMN id SET DEFAULT nextval('public.post_metric_daily_id_seq'::regclass);
ALTER TABLE ONLY public.product ALTER COLUMN id SET DEFAULT nextval('public.product_id_seq'::regclass);
ALTER TABLE ONLY public.product_condition_type ALTER COLUMN id SET DEFAULT nextval('public.product_condition_type_id_seq'::regclass);
ALTER TABLE ONLY public.product_cost_profile ALTER COLUMN id SET DEFAULT nextval('public.product_cost_profile_id_seq'::regclass);
ALTER TABLE ONLY public.product_discount ALTER COLUMN id SET DEFAULT nextval('public.product_discount_id_seq'::regclass);
ALTER TABLE ONLY public.product_image ALTER COLUMN id SET DEFAULT nextval('public.product_image_id_seq'::regclass);
ALTER TABLE ONLY public.product_price_approval ALTER COLUMN id SET DEFAULT nextval('public.product_price_approval_id_seq'::regclass);
ALTER TABLE ONLY public.product_source ALTER COLUMN id SET DEFAULT nextval('public.product_source_id_seq'::regclass);
ALTER TABLE ONLY public.promotion_audit ALTER COLUMN id SET DEFAULT nextval('public.promotion_audit_id_seq'::regclass);
ALTER TABLE ONLY public.promotion_reconciliation ALTER COLUMN id SET DEFAULT nextval('public.promotion_reconciliation_id_seq'::regclass);
ALTER TABLE ONLY public.recommendation_event ALTER COLUMN id SET DEFAULT nextval('public.recommendation_event_id_seq'::regclass);
ALTER TABLE ONLY public.reservation ALTER COLUMN id SET DEFAULT nextval('public.reservation_id_seq'::regclass);
ALTER TABLE ONLY public.reservation_event ALTER COLUMN id SET DEFAULT nextval('public.reservation_event_id_seq'::regclass);
ALTER TABLE ONLY public.reservation_payment ALTER COLUMN id SET DEFAULT nextval('public.reservation_payment_id_seq'::regclass);
ALTER TABLE ONLY public.restock_subscription ALTER COLUMN id SET DEFAULT nextval('public.restock_subscription_id_seq'::regclass);
ALTER TABLE ONLY public.return_event ALTER COLUMN id SET DEFAULT nextval('public.return_event_id_seq'::regclass);
ALTER TABLE ONLY public.return_item ALTER COLUMN id SET DEFAULT nextval('public.return_item_id_seq'::regclass);
ALTER TABLE ONLY public.return_request ALTER COLUMN id SET DEFAULT nextval('public.return_request_id_seq'::regclass);
ALTER TABLE ONLY public.review ALTER COLUMN id SET DEFAULT nextval('public.review_id_seq'::regclass);
ALTER TABLE ONLY public.sale_campaign ALTER COLUMN id SET DEFAULT nextval('public.sale_campaign_id_seq'::regclass);
ALTER TABLE ONLY public.shipment_print_batch ALTER COLUMN id SET DEFAULT nextval('public.shipment_print_batch_id_seq'::regclass);
ALTER TABLE ONLY public.shipping_carton ALTER COLUMN id SET DEFAULT nextval('public.shipping_carton_id_seq'::regclass);
ALTER TABLE ONLY public.sop_checklist_item ALTER COLUMN id SET DEFAULT nextval('public.sop_checklist_item_id_seq'::regclass);
ALTER TABLE ONLY public.stock_import ALTER COLUMN id SET DEFAULT nextval('public.stock_import_id_seq'::regclass);
ALTER TABLE ONLY public.stock_import_item ALTER COLUMN id SET DEFAULT nextval('public.stock_import_item_id_seq'::regclass);
ALTER TABLE ONLY public.supplier ALTER COLUMN id SET DEFAULT nextval('public.supplier_id_seq'::regclass);
ALTER TABLE ONLY public."user" ALTER COLUMN id SET DEFAULT nextval('public.user_id_seq'::regclass);
ALTER TABLE ONLY public.voucher_claim ALTER COLUMN id SET DEFAULT nextval('public.voucher_claim_id_seq'::regclass);
ALTER TABLE ONLY public.wishlist_item ALTER COLUMN id SET DEFAULT nextval('public.wishlist_item_id_seq'::regclass);
ALTER TABLE ONLY public."SequelizeMeta"
    ADD CONSTRAINT "SequelizeMeta_pkey" PRIMARY KEY (name);
ALTER TABLE ONLY public.ad_campaign
    ADD CONSTRAINT ad_campaign_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.ad_campaign
    ADD CONSTRAINT ad_campaign_ref_key UNIQUE (ref);
ALTER TABLE ONLY public.ad_metric_daily
    ADD CONSTRAINT ad_metric_daily_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.admin_alert
    ADD CONSTRAINT admin_alert_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.admin_marketing_draft
    ADD CONSTRAINT admin_marketing_draft_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.admin_marketing_draft
    ADD CONSTRAINT admin_marketing_draft_ref_key UNIQUE (ref);
ALTER TABLE ONLY public.admin_notification
    ADD CONSTRAINT admin_notification_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.agent_action
    ADD CONSTRAINT "agent_action_idempotencyKey_key" UNIQUE ("idempotencyKey");
ALTER TABLE ONLY public.agent_action
    ADD CONSTRAINT agent_action_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.agent_approval
    ADD CONSTRAINT agent_approval_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.agent_setting_audit
    ADD CONSTRAINT agent_setting_audit_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.agent_setting
    ADD CONSTRAINT agent_setting_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.agent_task
    ADD CONSTRAINT agent_task_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyback_event
    ADD CONSTRAINT buyback_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyback_payout
    ADD CONSTRAINT "buyback_payout_buybackRequestId_key" UNIQUE ("buybackRequestId");
ALTER TABLE ONLY public.buyback_payout
    ADD CONSTRAINT "buyback_payout_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.buyback_payout
    ADD CONSTRAINT buyback_payout_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyback_request
    ADD CONSTRAINT buyback_request_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.catalog_intake
    ADD CONSTRAINT catalog_intake_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.category
    ADD CONSTRAINT category_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.category
    ADD CONSTRAINT category_slug_key UNIQUE (slug);
ALTER TABLE ONLY public.checkout_session
    ADD CONSTRAINT checkout_session_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.commerce_evidence
    ADD CONSTRAINT "commerce_evidence_diskKey_key" UNIQUE ("diskKey");
ALTER TABLE ONLY public.commerce_evidence
    ADD CONSTRAINT commerce_evidence_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.commerce_notification
    ADD CONSTRAINT commerce_notification_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.commerce_policy
    ADD CONSTRAINT commerce_policy_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.condition_node
    ADD CONSTRAINT condition_node_key_key UNIQUE (key);
ALTER TABLE ONLY public.condition_node
    ADD CONSTRAINT condition_node_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.condition_usage
    ADD CONSTRAINT condition_usage_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.config
    ADD CONSTRAINT config_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.consent_log
    ADD CONSTRAINT consent_log_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.contact_message
    ADD CONSTRAINT contact_message_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.conversion_event
    ADD CONSTRAINT conversion_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.coupon
    ADD CONSTRAINT coupon_code_key UNIQUE (code);
ALTER TABLE ONLY public.coupon
    ADD CONSTRAINT coupon_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.customer_address
    ADD CONSTRAINT customer_address_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.email_verification
    ADD CONSTRAINT email_verification_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.finance_config_audit
    ADD CONSTRAINT finance_config_audit_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.finance_cost_type
    ADD CONSTRAINT finance_cost_type_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT finance_expense_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT "finance_expense_requestKey_key" UNIQUE ("requestKey");
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT "finance_expense_reversesId_key" UNIQUE ("reversesId");
ALTER TABLE ONLY public.finance_order_review
    ADD CONSTRAINT finance_order_review_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.listing_qc_review
    ADD CONSTRAINT listing_qc_review_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.loyalty_claim
    ADD CONSTRAINT loyalty_claim_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.loyalty_claim
    ADD CONSTRAINT "loyalty_claim_verifiedReference_key" UNIQUE ("verifiedReference");
ALTER TABLE ONLY public.loyalty_gift
    ADD CONSTRAINT loyalty_gift_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.loyalty_ledger
    ADD CONSTRAINT loyalty_ledger_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.loyalty_ledger
    ADD CONSTRAINT "loyalty_ledger_sourceReference_key" UNIQUE ("sourceReference");
ALTER TABLE ONLY public.loyalty_redemption
    ADD CONSTRAINT loyalty_redemption_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.market_competitor_campaign
    ADD CONSTRAINT market_competitor_campaign_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.market_competitor
    ADD CONSTRAINT market_competitor_name_key UNIQUE (name);
ALTER TABLE ONLY public.market_competitor
    ADD CONSTRAINT market_competitor_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.market_competitor_price
    ADD CONSTRAINT market_competitor_price_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.market_event
    ADD CONSTRAINT market_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.market_source
    ADD CONSTRAINT market_source_pkey PRIMARY KEY (name);
ALTER TABLE ONLY public.market_trend_point
    ADD CONSTRAINT market_trend_point_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_asset
    ADD CONSTRAINT marketing_asset_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_budget_entry
    ADD CONSTRAINT marketing_budget_entry_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_budget_period
    ADD CONSTRAINT marketing_budget_period_period_key UNIQUE (period);
ALTER TABLE ONLY public.marketing_budget_period
    ADD CONSTRAINT marketing_budget_period_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_campaign
    ADD CONSTRAINT marketing_campaign_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_campaign
    ADD CONSTRAINT marketing_campaign_ref_key UNIQUE (ref);
ALTER TABLE ONLY public.marketing_outcome
    ADD CONSTRAINT marketing_outcome_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_post
    ADD CONSTRAINT marketing_post_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.marketing_post
    ADD CONSTRAINT marketing_post_ref_key UNIQUE (ref);
ALTER TABLE ONLY public.model_family
    ADD CONSTRAINT "model_family_identityKey_key" UNIQUE ("identityKey");
ALTER TABLE ONLY public.model_family
    ADD CONSTRAINT model_family_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.money_operation
    ADD CONSTRAINT money_operation_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.money_operation
    ADD CONSTRAINT "money_operation_providerEventKey_key" UNIQUE ("providerEventKey");
ALTER TABLE ONLY public.money_operation
    ADD CONSTRAINT "money_operation_providerReference_key" UNIQUE ("providerReference");
ALTER TABLE ONLY public.notification_delivery
    ADD CONSTRAINT notification_delivery_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."order"
    ADD CONSTRAINT "order_directSaleKey_key" UNIQUE ("directSaleKey");
ALTER TABLE ONLY public.order_item
    ADD CONSTRAINT order_item_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_package_plan
    ADD CONSTRAINT order_package_plan_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_payment_link
    ADD CONSTRAINT order_payment_link_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."order"
    ADD CONSTRAINT order_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_prepayment
    ADD CONSTRAINT "order_prepayment_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.order_prepayment
    ADD CONSTRAINT order_prepayment_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_receipt
    ADD CONSTRAINT "order_receipt_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.order_receipt
    ADD CONSTRAINT "order_receipt_orderId_key" UNIQUE ("orderId");
ALTER TABLE ONLY public.order_receipt
    ADD CONSTRAINT order_receipt_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_refund
    ADD CONSTRAINT "order_refund_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.order_refund
    ADD CONSTRAINT order_refund_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_shipment_event
    ADD CONSTRAINT order_shipment_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_shipment
    ADD CONSTRAINT order_shipment_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_shipment
    ADD CONSTRAINT "order_shipment_trackingNumber_key" UNIQUE ("trackingNumber");
ALTER TABLE ONLY public.partner_event
    ADD CONSTRAINT partner_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.partner_guarantee_payment
    ADD CONSTRAINT "partner_guarantee_payment_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.partner_guarantee_payment
    ADD CONSTRAINT partner_guarantee_payment_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.partner_guarantee
    ADD CONSTRAINT partner_guarantee_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.partner_listing_event
    ADD CONSTRAINT partner_listing_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.partner_media
    ADD CONSTRAINT partner_media_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.partner_media
    ADD CONSTRAINT partner_media_url_key UNIQUE (url);
ALTER TABLE ONLY public.partner_profile
    ADD CONSTRAINT partner_profile_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.pawn_contract
    ADD CONSTRAINT "pawn_contract_contractReference_key" UNIQUE ("contractReference");
ALTER TABLE ONLY public.pawn_contract
    ADD CONSTRAINT "pawn_contract_custodyReference_key" UNIQUE ("custodyReference");
ALTER TABLE ONLY public.pawn_contract
    ADD CONSTRAINT pawn_contract_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT "pawn_disposal_entry_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT pawn_disposal_entry_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.pawn_event
    ADD CONSTRAINT pawn_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.pawn_payment
    ADD CONSTRAINT "pawn_payment_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.pawn_payment
    ADD CONSTRAINT pawn_payment_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.payment_source
    ADD CONSTRAINT payment_source_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.post_metric_daily
    ADD CONSTRAINT post_metric_daily_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_combinationKey_key" UNIQUE ("combinationKey");
ALTER TABLE ONLY public.product_condition_type
    ADD CONSTRAINT product_condition_type_key_key UNIQUE (key);
ALTER TABLE ONLY public.product_condition_type
    ADD CONSTRAINT product_condition_type_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product_cost_profile
    ADD CONSTRAINT product_cost_profile_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product_discount
    ADD CONSTRAINT product_discount_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product_image
    ADD CONSTRAINT product_image_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product
    ADD CONSTRAINT product_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product_price_approval
    ADD CONSTRAINT product_price_approval_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product
    ADD CONSTRAINT product_sku_key UNIQUE (sku);
ALTER TABLE ONLY public.product
    ADD CONSTRAINT product_slug_key UNIQUE (slug);
ALTER TABLE ONLY public.product_source
    ADD CONSTRAINT "product_source_catalogKey_key" UNIQUE ("catalogKey");
ALTER TABLE ONLY public.product_source
    ADD CONSTRAINT product_source_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.product_source
    ADD CONSTRAINT "product_source_productId_key" UNIQUE ("productId");
ALTER TABLE ONLY public.product
    ADD CONSTRAINT product_uuid_key UNIQUE (uuid);
ALTER TABLE ONLY public.promotion_audit
    ADD CONSTRAINT promotion_audit_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.promotion_reconciliation
    ADD CONSTRAINT promotion_reconciliation_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.recommendation_event
    ADD CONSTRAINT recommendation_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.reservation_event
    ADD CONSTRAINT reservation_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.reservation
    ADD CONSTRAINT "reservation_orderId_key" UNIQUE ("orderId");
ALTER TABLE ONLY public.reservation_payment
    ADD CONSTRAINT "reservation_payment_externalReference_key" UNIQUE ("externalReference");
ALTER TABLE ONLY public.reservation_payment
    ADD CONSTRAINT reservation_payment_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.reservation
    ADD CONSTRAINT reservation_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.restock_subscription
    ADD CONSTRAINT restock_subscription_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.return_event
    ADD CONSTRAINT return_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.return_item
    ADD CONSTRAINT return_item_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.return_request
    ADD CONSTRAINT return_request_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.review
    ADD CONSTRAINT review_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.sale_campaign
    ADD CONSTRAINT sale_campaign_key_key UNIQUE (key);
ALTER TABLE ONLY public.sale_campaign
    ADD CONSTRAINT sale_campaign_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.shipment_print_batch
    ADD CONSTRAINT shipment_print_batch_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.shipping_carton
    ADD CONSTRAINT shipping_carton_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.sop_checklist_item
    ADD CONSTRAINT sop_checklist_item_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_import_item
    ADD CONSTRAINT stock_import_item_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_import
    ADD CONSTRAINT stock_import_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.supplier
    ADD CONSTRAINT supplier_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_email_key UNIQUE (email);
ALTER TABLE ONLY public."user"
    ADD CONSTRAINT "user_googleSubject_key" UNIQUE ("googleSubject");
ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.voucher_claim
    ADD CONSTRAINT voucher_claim_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.wishlist_item
    ADD CONSTRAINT wishlist_item_pkey PRIMARY KEY (id);
CREATE UNIQUE INDEX ad_metric_daily_ad_ref_date ON public.ad_metric_daily USING btree ("adRef", date);
CREATE UNIQUE INDEX admin_alert_dedupe_key ON public.admin_alert USING btree ("dedupeKey");
CREATE INDEX admin_alert_status_created_at ON public.admin_alert USING btree (status, "createdAt");
CREATE INDEX agent_approval_option ON public.agent_approval USING btree ("threadId", "optionId");
CREATE INDEX buyback_payout_bank_reference_lookup ON public.buyback_payout USING btree (upper(("externalReference")::text));
CREATE INDEX buyback_request_user_id_created_at ON public.buyback_request USING btree ("userId", "createdAt");
CREATE UNIQUE INDEX buyback_request_user_id_request_key ON public.buyback_request USING btree ("userId", "requestKey");
CREATE INDEX catalog_intake_product_id ON public.catalog_intake USING btree ("productId");
CREATE UNIQUE INDEX catalog_intake_source_type_source_id ON public.catalog_intake USING btree ("sourceType", "sourceId");
CREATE INDEX checkout_session_status_expires_at ON public.checkout_session USING btree (status, "expiresAt");
CREATE UNIQUE INDEX checkout_session_user_id_request_key ON public.checkout_session USING btree ("userId", "requestKey");
CREATE INDEX commerce_evidence_owner_user_id_purpose_entity_id ON public.commerce_evidence USING btree ("ownerUserId", purpose, "entityId");
CREATE UNIQUE INDEX commerce_notification_dedupe_key ON public.commerce_notification USING btree ("dedupeKey");
CREATE INDEX commerce_notification_user_id_created_at ON public.commerce_notification USING btree ("userId", "createdAt");
CREATE UNIQUE INDEX commerce_policy_name_version ON public.commerce_policy USING btree (name, version);
CREATE INDEX condition_node_parent_id_sort_order ON public.condition_node USING btree ("parentId", "sortOrder");
CREATE UNIQUE INDEX condition_usage_node_id_entity_type_entity_id ON public.condition_usage USING btree ("nodeId", "entityType", "entityId");
CREATE UNIQUE INDEX conversion_event_order_id_platform ON public.conversion_event USING btree ("orderId", platform);
CREATE UNIQUE INDEX customer_address_user_id_request_key ON public.customer_address USING btree ("userId", "requestKey");
CREATE UNIQUE INDEX finance_cost_type_live_name ON public.finance_cost_type USING btree (name) WHERE ("deletedAt" IS NULL);
CREATE INDEX finance_delivered_idx ON public."order" USING btree ("deliveredAt") WHERE (status = 'DELIVERED'::public.enum_order_status);
CREATE INDEX finance_expense_incurred_at ON public.finance_expense USING btree ("incurredAt");
CREATE INDEX finance_expense_order_id ON public.finance_expense USING btree ("orderId");
CREATE INDEX finance_import_product_idx ON public.stock_import_item USING btree ("productId");
CREATE INDEX finance_order_created_idx ON public."order" USING btree ("createdAt");
CREATE INDEX finance_order_items_idx ON public.order_item USING btree ("orderId");
CREATE UNIQUE INDEX finance_order_review_order_id_version ON public.finance_order_review USING btree ("orderId", version);
CREATE INDEX finance_prepayment_created_idx ON public.order_prepayment USING btree ("createdAt");
CREATE INDEX finance_receipt_created_idx ON public.order_receipt USING btree ("createdAt");
CREATE INDEX finance_refund_created_idx ON public.order_refund USING btree ("createdAt");
CREATE INDEX finance_reservation_payment_created_idx ON public.reservation_payment USING btree ("createdAt");
CREATE INDEX finance_restock_date_idx ON public.return_item USING btree ("restockedAt") WHERE ("restockedAt" IS NOT NULL);
CREATE INDEX hold_payment_link_idx ON public.order_payment_link USING btree ("reservationId");
CREATE INDEX listing_qc_review_buyback_request_id_id ON public.listing_qc_review USING btree ("buybackRequestId", id);
CREATE INDEX listing_qc_review_product_id ON public.listing_qc_review USING btree ("productId");
CREATE UNIQUE INDEX loyalty_redemption_user_id_request_key ON public.loyalty_redemption USING btree ("userId", "requestKey");
CREATE UNIQUE INDEX market_event_code_starts_on ON public.market_event USING btree (code, "startsOn");
CREATE UNIQUE INDEX market_trend_point_keyword_geo_date ON public.market_trend_point USING btree (keyword, geo, date);
CREATE INDEX money_operation_purpose_entity_id_status ON public.money_operation USING btree (purpose, "entityId", status);
CREATE UNIQUE INDEX money_operation_request_key ON public.money_operation USING btree ("requestKey");
CREATE INDEX notification_delivery_source_type_source_id ON public.notification_delivery USING btree ("sourceType", "sourceId");
CREATE INDEX notification_delivery_status_updated_at ON public.notification_delivery USING btree (status, "updatedAt");
CREATE INDEX notification_due_idx ON public.notification_delivery USING btree (status, "scheduledAt");
CREATE UNIQUE INDEX order_direct_sale_key ON public."order" USING btree ("directSaleKey") WHERE ("directSaleKey" IS NOT NULL);
CREATE UNIQUE INDEX order_package_plan_order_id_version ON public.order_package_plan USING btree ("orderId", version);
CREATE INDEX order_payment_link_checkout_session_id ON public.order_payment_link USING btree ("checkoutSessionId");
CREATE INDEX order_payment_link_order_id ON public.order_payment_link USING btree ("orderId");
CREATE UNIQUE INDEX order_payment_link_provider_order_code ON public.order_payment_link USING btree ("providerOrderCode");
CREATE INDEX order_prepayment_bank_reference_lookup ON public.order_prepayment USING btree (upper(("externalReference")::text));
CREATE INDEX order_prepayment_order_id ON public.order_prepayment USING btree ("orderId");
CREATE UNIQUE INDEX order_prepayment_order_kind_once ON public.order_prepayment USING btree ("orderId", kind) WHERE ((kind)::text = ANY ((ARRAY['receipt'::character varying, 'refund'::character varying])::text[]));
CREATE INDEX order_receipt_bank_reference_lookup ON public.order_receipt USING btree (upper(("externalReference")::text));
CREATE INDEX order_refund_bank_reference_lookup ON public.order_refund USING btree (upper(("externalReference")::text));
CREATE UNIQUE INDEX order_shipment_event_provider_event_id ON public.order_shipment_event USING btree ("providerEventId");
CREATE INDEX order_shipment_event_shipment_id ON public.order_shipment_event USING btree ("shipmentId");
CREATE UNIQUE INDEX order_shipment_one_active_parcel ON public.order_shipment USING btree ("orderId", "parcelIndex") WHERE ((status)::text <> ALL ((ARRAY['CANCELLED'::character varying, 'RETURNED'::character varying])::text[]));
CREATE INDEX order_shipment_order_id ON public.order_shipment USING btree ("orderId");
CREATE UNIQUE INDEX order_shipment_request_key ON public.order_shipment USING btree ("requestKey");
CREATE UNIQUE INDEX order_user_checkout_key ON public."order" USING btree ("userId", "checkoutKey");
CREATE INDEX partner_guarantee_payment_bank_reference_lookup ON public.partner_guarantee_payment USING btree (upper(("externalReference")::text));
CREATE UNIQUE INDEX partner_guarantee_payment_guarantee_id_kind ON public.partner_guarantee_payment USING btree ("guaranteeId", kind);
CREATE UNIQUE INDEX partner_guarantee_product_id_listing_version ON public.partner_guarantee USING btree ("productId", "listingVersion");
CREATE UNIQUE INDEX partner_profile_user_id ON public.partner_profile USING btree ("userId");
CREATE INDEX pawn_contract_status_due_at ON public.pawn_contract USING btree (status, "dueAt");
CREATE INDEX pawn_contract_user_id_created_at ON public.pawn_contract USING btree ("userId", "createdAt");
CREATE UNIQUE INDEX pawn_contract_user_id_request_key ON public.pawn_contract USING btree ("userId", "requestKey");
CREATE INDEX pawn_disposal_entry_bank_reference_lookup ON public.pawn_disposal_entry USING btree (upper(("externalReference")::text));
CREATE INDEX pawn_disposal_entry_pawn_contract_id_id ON public.pawn_disposal_entry USING btree ("pawnContractId", id);
CREATE UNIQUE INDEX pawn_disposal_original_sale_unique ON public.pawn_disposal_entry USING btree ("orderItemId") WHERE ((kind)::text = 'sale'::text);
CREATE INDEX pawn_payment_bank_reference_lookup ON public.pawn_payment USING btree (upper(("externalReference")::text));
CREATE UNIQUE INDEX pawn_payment_pawn_contract_id ON public.pawn_payment USING btree ("pawnContractId") WHERE ((kind)::text = 'disbursement'::text);
CREATE INDEX payment_source_link_id ON public.payment_source USING btree ("linkId");
CREATE UNIQUE INDEX payment_source_provider_reference ON public.payment_source USING btree (provider, reference);
CREATE UNIQUE INDEX post_metric_daily_post_ref_date ON public.post_metric_daily USING btree ("postRef", date);
CREATE INDEX product_condition ON public.product USING btree (condition);
CREATE INDEX product_condition_nodes_gin ON public.product USING gin ("conditionNodeIds");
CREATE INDEX product_cost_profile_product_id_status ON public.product_cost_profile USING btree ("productId", status);
CREATE UNIQUE INDEX product_cost_profile_product_id_version ON public.product_cost_profile USING btree ("productId", version);
CREATE INDEX product_family_lookup ON public.product USING btree ("modelFamilyId", "partnerId");
CREATE UNIQUE INDEX product_partner_request_unique ON public.product USING btree ("partnerId", "listingRequestKey") WHERE ("partnerId" IS NOT NULL);
CREATE INDEX product_price_approval_product_id_status ON public.product_price_approval USING btree ("productId", status);
CREATE UNIQUE INDEX product_price_approval_product_id_version ON public.product_price_approval USING btree ("productId", version);
CREATE INDEX promotion_audit_entity_type_entity_id ON public.promotion_audit USING btree ("entityType", "entityId");
CREATE UNIQUE INDEX promotion_reconciliation_day ON public.promotion_reconciliation USING btree (day);
CREATE INDEX recommendation_event_product_type_idx ON public.recommendation_event USING btree ("productId", "eventType", "createdAt");
CREATE INDEX recommendation_event_session_created_idx ON public.recommendation_event USING btree ("sessionKey", "createdAt");
CREATE INDEX recommendation_event_type_created_idx ON public.recommendation_event USING btree ("eventType", "createdAt");
CREATE INDEX recommendation_event_user_created_idx ON public.recommendation_event USING btree ("userId", "createdAt");
CREATE INDEX reservation_payment_bank_reference_lookup ON public.reservation_payment USING btree (upper(("externalReference")::text));
CREATE INDEX reservation_status_expires_at ON public.reservation USING btree (status, "expiresAt");
CREATE INDEX reservation_user_id_created_at ON public.reservation USING btree ("userId", "createdAt");
CREATE UNIQUE INDEX reservation_user_id_request_key ON public.reservation USING btree ("userId", "requestKey");
CREATE INDEX restock_subscription_active_id ON public.restock_subscription USING btree (active, id);
CREATE UNIQUE INDEX restock_subscription_user_id_product_id ON public.restock_subscription USING btree ("userId", "productId");
CREATE INDEX shipment_print_batch_created_at ON public.shipment_print_batch USING btree ("createdAt");
CREATE UNIQUE INDEX shipping_carton_code ON public.shipping_carton USING btree (code);
CREATE UNIQUE INDEX user_google_subject_key ON public."user" USING btree ("googleSubject");
CREATE UNIQUE INDEX voucher_claim_coupon_id_user_id ON public.voucher_claim USING btree ("couponId", "userId");
CREATE UNIQUE INDEX wishlist_item_user_id_product_id ON public.wishlist_item USING btree ("userId", "productId");
CREATE TRIGGER buyback_event_immutable BEFORE DELETE OR UPDATE ON public.buyback_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER buyback_payout_immutable BEFORE DELETE OR UPDATE ON public.buyback_payout FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER commerce_policy_immutable BEFORE DELETE OR UPDATE ON public.commerce_policy FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER coupon_reward_terms_immutable BEFORE DELETE OR UPDATE ON public.coupon FOR EACH ROW EXECUTE FUNCTION public.commerce_protect_reward_terms();
CREATE TRIGGER finance_config_audit_immutable BEFORE DELETE OR UPDATE ON public.finance_config_audit FOR EACH ROW EXECUTE FUNCTION public.finance_immutable_record();
CREATE TRIGGER finance_expense_immutable BEFORE DELETE OR UPDATE ON public.finance_expense FOR EACH ROW EXECUTE FUNCTION public.finance_immutable_record();
CREATE TRIGGER finance_order_review_immutable BEFORE DELETE OR UPDATE ON public.finance_order_review FOR EACH ROW EXECUTE FUNCTION public.finance_immutable_record();
CREATE TRIGGER loyalty_ledger_immutable BEFORE DELETE OR UPDATE ON public.loyalty_ledger FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER money_operation_protected BEFORE DELETE OR UPDATE ON public.money_operation FOR EACH ROW EXECUTE FUNCTION public.protect_money_operation();
CREATE TRIGGER order_prepayment_immutable BEFORE DELETE OR UPDATE ON public.order_prepayment FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER order_receipt_immutable BEFORE DELETE OR UPDATE ON public.order_receipt FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER order_refund_immutable BEFORE DELETE OR UPDATE ON public.order_refund FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER order_shipment_event_immutable BEFORE DELETE OR UPDATE ON public.order_shipment_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER partner_event_immutable BEFORE DELETE OR UPDATE ON public.partner_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER partner_guarantee_immutable BEFORE DELETE OR UPDATE ON public.partner_guarantee FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER partner_guarantee_payment_immutable BEFORE DELETE OR UPDATE ON public.partner_guarantee_payment FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER partner_listing_event_immutable BEFORE DELETE OR UPDATE ON public.partner_listing_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER partner_media_immutable BEFORE DELETE OR UPDATE ON public.partner_media FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER pawn_disposal_entry_immutable BEFORE DELETE OR UPDATE ON public.pawn_disposal_entry FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER pawn_event_immutable BEFORE DELETE OR UPDATE ON public.pawn_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER pawn_payment_immutable BEFORE DELETE OR UPDATE ON public.pawn_payment FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER payment_source_protected BEFORE DELETE OR UPDATE ON public.payment_source FOR EACH ROW EXECUTE FUNCTION public.protect_payment_source();
CREATE TRIGGER promotion_audit_immutable BEFORE DELETE OR UPDATE ON public.promotion_audit FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER reservation_event_immutable BEFORE DELETE OR UPDATE ON public.reservation_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER reservation_payment_immutable BEFORE DELETE OR UPDATE ON public.reservation_payment FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
CREATE TRIGGER return_event_immutable BEFORE DELETE OR UPDATE ON public.return_event FOR EACH ROW EXECUTE FUNCTION public.commerce_reject_ledger_mutation();
ALTER TABLE ONLY public.ad_campaign
    ADD CONSTRAINT "ad_campaign_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.agent_task
    ADD CONSTRAINT "agent_task_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_event
    ADD CONSTRAINT "buyback_event_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_event
    ADD CONSTRAINT "buyback_event_buybackRequestId_history_fk" FOREIGN KEY ("buybackRequestId") REFERENCES public.buyback_request(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_payout
    ADD CONSTRAINT "buyback_payout_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_payout
    ADD CONSTRAINT "buyback_payout_buybackRequestId_history_fk" FOREIGN KEY ("buybackRequestId") REFERENCES public.buyback_request(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_request
    ADD CONSTRAINT "buyback_request_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_request
    ADD CONSTRAINT "buyback_request_tradeProductId_history_fk" FOREIGN KEY ("tradeProductId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.buyback_request
    ADD CONSTRAINT "buyback_request_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.catalog_intake
    ADD CONSTRAINT "catalog_intake_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.commerce_evidence
    ADD CONSTRAINT "commerce_evidence_ownerUserId_history_fk" FOREIGN KEY ("ownerUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.commerce_notification
    ADD CONSTRAINT "commerce_notification_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.commerce_policy
    ADD CONSTRAINT "commerce_policy_approvedByUserId_history_fk" FOREIGN KEY ("approvedByUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.condition_node
    ADD CONSTRAINT "condition_node_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES public.condition_node(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.condition_usage
    ADD CONSTRAINT "condition_usage_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES public.condition_node(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.coupon
    ADD CONSTRAINT "coupon_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.coupon
    ADD CONSTRAINT "coupon_ownerUserId_history_fk" FOREIGN KEY ("ownerUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.coupon
    ADD CONSTRAINT "coupon_reservedOrderId_history_fk" FOREIGN KEY ("reservedOrderId") REFERENCES public."order"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.customer_address
    ADD CONSTRAINT "customer_address_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_config_audit
    ADD CONSTRAINT "finance_config_audit_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_config_audit
    ADD CONSTRAINT "finance_config_audit_costTypeId_fkey" FOREIGN KEY ("costTypeId") REFERENCES public.finance_cost_type(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT "finance_expense_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT "finance_expense_costTypeId_fkey" FOREIGN KEY ("costTypeId") REFERENCES public.finance_cost_type(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT "finance_expense_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_expense
    ADD CONSTRAINT "finance_expense_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES public.finance_expense(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_order_review
    ADD CONSTRAINT "finance_order_review_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.finance_order_review
    ADD CONSTRAINT "finance_order_review_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.listing_qc_review
    ADD CONSTRAINT "listing_qc_review_buybackRequestId_history_fk" FOREIGN KEY ("buybackRequestId") REFERENCES public.buyback_request(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.listing_qc_review
    ADD CONSTRAINT "listing_qc_review_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.listing_qc_review
    ADD CONSTRAINT "listing_qc_review_reviewerUserId_history_fk" FOREIGN KEY ("reviewerUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_claim
    ADD CONSTRAINT "loyalty_claim_reviewedByUserId_history_fk" FOREIGN KEY ("reviewedByUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_claim
    ADD CONSTRAINT "loyalty_claim_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_gift
    ADD CONSTRAINT "loyalty_gift_createdByUserId_history_fk" FOREIGN KEY ("createdByUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_gift
    ADD CONSTRAINT "loyalty_gift_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_ledger
    ADD CONSTRAINT "loyalty_ledger_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_ledger
    ADD CONSTRAINT "loyalty_ledger_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_redemption
    ADD CONSTRAINT "loyalty_redemption_couponId_history_fk" FOREIGN KEY ("couponId") REFERENCES public.coupon(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_redemption
    ADD CONSTRAINT "loyalty_redemption_fulfilledByUserId_history_fk" FOREIGN KEY ("fulfilledByUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_redemption
    ADD CONSTRAINT "loyalty_redemption_giftProductId_history_fk" FOREIGN KEY ("giftProductId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.loyalty_redemption
    ADD CONSTRAINT "loyalty_redemption_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.market_competitor_campaign
    ADD CONSTRAINT "market_competitor_campaign_competitorId_fkey" FOREIGN KEY ("competitorId") REFERENCES public.market_competitor(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.market_competitor_price
    ADD CONSTRAINT "market_competitor_price_competitorId_fkey" FOREIGN KEY ("competitorId") REFERENCES public.market_competitor(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.market_competitor_price
    ADD CONSTRAINT "market_competitor_price_ourProductId_fkey" FOREIGN KEY ("ourProductId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.marketing_asset
    ADD CONSTRAINT "marketing_asset_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.marketing_budget_entry
    ADD CONSTRAINT "marketing_budget_entry_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.marketing_budget_entry
    ADD CONSTRAINT "marketing_budget_entry_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES public.marketing_budget_period(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.marketing_campaign
    ADD CONSTRAINT "marketing_campaign_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.marketing_post
    ADD CONSTRAINT "marketing_post_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.money_operation
    ADD CONSTRAINT money_operation_requester_fk FOREIGN KEY ("requestedBy") REFERENCES public."user"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.money_operation
    ADD CONSTRAINT money_operation_reviewer_fk FOREIGN KEY ("approvedBy") REFERENCES public."user"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public."order"
    ADD CONSTRAINT "order_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES public."user"(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_item
    ADD CONSTRAINT "order_item_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.order_item
    ADD CONSTRAINT "order_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_prepayment
    ADD CONSTRAINT "order_prepayment_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_prepayment
    ADD CONSTRAINT "order_prepayment_orderId_history_fk" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_receipt
    ADD CONSTRAINT order_receipt_actor_history_fk FOREIGN KEY ("confirmedByUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_receipt
    ADD CONSTRAINT order_receipt_order_history_fk FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_refund
    ADD CONSTRAINT "order_refund_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.order_refund
    ADD CONSTRAINT "order_refund_orderId_history_fk" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public."order"
    ADD CONSTRAINT "order_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_event
    ADD CONSTRAINT "partner_event_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_event
    ADD CONSTRAINT "partner_event_partnerId_history_fk" FOREIGN KEY ("partnerId") REFERENCES public.partner_profile(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_guarantee
    ADD CONSTRAINT "partner_guarantee_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_guarantee
    ADD CONSTRAINT "partner_guarantee_partnerId_history_fk" FOREIGN KEY ("partnerId") REFERENCES public.partner_profile(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_guarantee_payment
    ADD CONSTRAINT "partner_guarantee_payment_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_guarantee_payment
    ADD CONSTRAINT "partner_guarantee_payment_guaranteeId_history_fk" FOREIGN KEY ("guaranteeId") REFERENCES public.partner_guarantee(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_guarantee
    ADD CONSTRAINT "partner_guarantee_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_listing_event
    ADD CONSTRAINT "partner_listing_event_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_listing_event
    ADD CONSTRAINT "partner_listing_event_partnerId_history_fk" FOREIGN KEY ("partnerId") REFERENCES public.partner_profile(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_listing_event
    ADD CONSTRAINT "partner_listing_event_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_media
    ADD CONSTRAINT "partner_media_ownerUserId_history_fk" FOREIGN KEY ("ownerUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.partner_profile
    ADD CONSTRAINT "partner_profile_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_contract
    ADD CONSTRAINT "pawn_contract_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_contract
    ADD CONSTRAINT "pawn_contract_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT "pawn_disposal_entry_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT "pawn_disposal_entry_orderItemId_history_fk" FOREIGN KEY ("orderItemId") REFERENCES public.order_item(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT "pawn_disposal_entry_pawnContractId_history_fk" FOREIGN KEY ("pawnContractId") REFERENCES public.pawn_contract(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT "pawn_disposal_entry_prepaymentId_history_fk" FOREIGN KEY ("prepaymentId") REFERENCES public.order_prepayment(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_disposal_entry
    ADD CONSTRAINT "pawn_disposal_entry_receiptId_history_fk" FOREIGN KEY ("receiptId") REFERENCES public.order_receipt(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_event
    ADD CONSTRAINT "pawn_event_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_event
    ADD CONSTRAINT "pawn_event_pawnContractId_history_fk" FOREIGN KEY ("pawnContractId") REFERENCES public.pawn_contract(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_payment
    ADD CONSTRAINT "pawn_payment_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.pawn_payment
    ADD CONSTRAINT "pawn_payment_pawnContractId_history_fk" FOREIGN KEY ("pawnContractId") REFERENCES public.pawn_contract(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.payment_source
    ADD CONSTRAINT payment_source_link_fk FOREIGN KEY ("linkId") REFERENCES public.order_payment_link(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_catalogCanonicalId_fkey" FOREIGN KEY ("catalogCanonicalId") REFERENCES public.product(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES public.category(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.product_discount
    ADD CONSTRAINT "product_discount_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.product_discount
    ADD CONSTRAINT "product_discount_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.product_image
    ADD CONSTRAINT "product_image_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_modelFamilyId_fkey" FOREIGN KEY ("modelFamilyId") REFERENCES public.model_family(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_parentProductId_fkey" FOREIGN KEY ("parentProductId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_partnerId_history_fk" FOREIGN KEY ("partnerId") REFERENCES public.partner_profile(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.product_source
    ADD CONSTRAINT "product_source_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.product
    ADD CONSTRAINT "product_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES public.supplier(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.reservation_event
    ADD CONSTRAINT "reservation_event_actorUserId_history_fk" FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.reservation_event
    ADD CONSTRAINT "reservation_event_reservationId_history_fk" FOREIGN KEY ("reservationId") REFERENCES public.reservation(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.reservation
    ADD CONSTRAINT "reservation_orderId_history_fk" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.reservation_payment
    ADD CONSTRAINT "reservation_payment_confirmedByUserId_history_fk" FOREIGN KEY ("confirmedByUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.reservation_payment
    ADD CONSTRAINT "reservation_payment_reservationId_history_fk" FOREIGN KEY ("reservationId") REFERENCES public.reservation(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.reservation
    ADD CONSTRAINT "reservation_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.reservation
    ADD CONSTRAINT "reservation_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.restock_subscription
    ADD CONSTRAINT "restock_subscription_productId_history_fk" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.restock_subscription
    ADD CONSTRAINT "restock_subscription_userId_history_fk" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_event
    ADD CONSTRAINT return_event_actor_history_fk FOREIGN KEY ("actorUserId") REFERENCES public."user"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_event
    ADD CONSTRAINT return_event_product_history_fk FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_event
    ADD CONSTRAINT return_event_request_history_fk FOREIGN KEY ("returnRequestId") REFERENCES public.return_request(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_item
    ADD CONSTRAINT "return_item_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES public.order_item(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_item
    ADD CONSTRAINT "return_item_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES public.return_request(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.return_request
    ADD CONSTRAINT "return_request_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES public."order"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_request
    ADD CONSTRAINT "return_request_processedBy_fkey" FOREIGN KEY ("processedBy") REFERENCES public."user"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.return_request
    ADD CONSTRAINT "return_request_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.review
    ADD CONSTRAINT "review_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.review
    ADD CONSTRAINT "review_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.sop_checklist_item
    ADD CONSTRAINT "sop_checklist_item_agentActionId_fkey" FOREIGN KEY ("agentActionId") REFERENCES public.agent_action(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.stock_import
    ADD CONSTRAINT "stock_import_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES public."user"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.stock_import_item
    ADD CONSTRAINT "stock_import_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.stock_import_item
    ADD CONSTRAINT "stock_import_item_stockImportId_fkey" FOREIGN KEY ("stockImportId") REFERENCES public.stock_import(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.stock_import
    ADD CONSTRAINT "stock_import_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES public.supplier(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.wishlist_item
    ADD CONSTRAINT "wishlist_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES public.product(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.wishlist_item
    ADD CONSTRAINT "wishlist_item_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."user"(id) ON UPDATE CASCADE ON DELETE CASCADE;
INSERT INTO public."SequelizeMeta" VALUES ('2026-09-30-01-agent-settings');
INSERT INTO public."SequelizeMeta" VALUES ('2026-09-30-02-attribution-and-consent');
INSERT INTO public."SequelizeMeta" VALUES ('2026-09-30-03-promotion-columns');
INSERT INTO public."SequelizeMeta" VALUES ('2026-09-30-04-marketing-tables');
INSERT INTO public."SequelizeMeta" VALUES ('2026-09-30-05-market-tables');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-01-06-agent-action-audit');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-01-07-marketing-details');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-02-01-agent-approval');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-07-01-admin-marketing-drafts');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-01-gunpla-catalog');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-02-reservations');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-03-policy-and-condition-snapshots');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-04-private-evidence-and-reminders');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-05-reservation-ledger-integrity');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-06-checkout-idempotency');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-07-loyalty-ledger-and-owned-rewards');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-08-verified-order-refunds');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-09-order-benefit-snapshot');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-10-issued-reward-integrity');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-11-gift-configuration-audit');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-12-commerce-history-references');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-13-verified-cod-collection');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-14-model-return-reasons');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-15-agreed-support-resolutions');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-16-support-replacement-history');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-17-buyback-custody-payout-intake');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-18-pawn-custody-and-money');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-19-archive-mismatched-demo-media');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-20-archive-legacy-apparel-catalog');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-21-private-partner-verification');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-22-partner-catalog-ownership');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-23-partner-listing-moderation');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-08-24-partner-guarantee-ledger');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-09-25-partner-bank-review');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-09-26-customer-discovery-tools');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-09-27-pawn-disposal-accounting');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-11-28-product-source');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-11-29-checkout-prepayment');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-11-30-pawn-sale-prepayment');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-16-31-deposit-delivery-vouchers-buyback-v2');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-17-32-ghn-delivery-payos');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-18-33-superai-checkout-sessions');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-18-34-cancellation-reasons-deposit-amount');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-19-35-shipment-print-batches');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-19-36-stock-holds-payment-deadline');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-19-37-merge-duplicate-addresses');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-20-auth-recovery-google');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-20-store-sale-campaigns');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-20-38-package-optimizer');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-20-39-cancellation-fee');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-21-40-promotions-hub');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-23-41-buyback-table-v5');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-23-42-catalog-owner-defaults');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-23-43-pricing-approvals-and-reconciliation');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-44-product-conditions');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-45-owner-catalog');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-46-purge-legacy-apparel');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-47-target-price-and-b17');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-48-listing-qc-and-trade');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-47-admin-direct-sales');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-25-49-product-condition-types');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-26-50-three-prices-from-s');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-26-51-pawn-web-quote');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-26-52-buyback-price-is-s-minus-margin');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-26-53-preowned-reference-and-service-condition');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-27-54-product-condition-tree');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-27-55-condition-case-review-and-publication');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-27-56-smart-product-recommendations');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-27-57-finance-workspace');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-27-58-finance-cost-catalog-deletion');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-27-59-product-condition-percent');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-28-60-pawn-and-hold-ledgers');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-28-61-notification-scheduling-defaults');
INSERT INTO public."SequelizeMeta" VALUES ('2026-10-30-62-review-media-tags-loyalty-rewards');
INSERT INTO public."SequelizeMeta" VALUES ('2026-11-05-63-purge-apparel-demo-data');
INSERT INTO public."SequelizeMeta" VALUES ('2026-11-06-64-payment-source');
INSERT INTO public."SequelizeMeta" VALUES ('2026-12-02-65-product-social-overlay');
INSERT INTO public."SequelizeMeta" VALUES ('2026-12-03-66-order-confirmation');
INSERT INTO public."SequelizeMeta" VALUES ('2026-12-03-67-staff-role');
INSERT INTO public."SequelizeMeta" VALUES ('2026-12-12-68-customer-contact-from-orders');
INSERT INTO public."SequelizeMeta" VALUES ('2026-12-12-69-superai-accepted-is-awaiting-pickup');
INSERT INTO public."SequelizeMeta" VALUES ('2026-12-13-70-checkout-breakdown');
