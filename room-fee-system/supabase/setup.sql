-- Roomly database for Supabase.
-- Creates the schema on first run and checks it on subsequent runs.
-- Table definitions come from Prisma migration 20261211155120_init.
-- The app connects to PostgreSQL with schema=roomly.
BEGIN;

-- Serialize setup runs so two sessions cannot try to create the schema at once.
SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('roomly.setup'));

DO $roomly_setup$
BEGIN
    IF pg_catalog.to_regnamespace('roomly') IS NOT NULL THEN
        RETURN;
    END IF;

    CREATE SCHEMA roomly;
    SET LOCAL search_path TO roomly;

    -- CreateEnum
    CREATE TYPE "CustomerType" AS ENUM ('INTERNAL', 'EXTERNAL');

    -- CreateEnum
    CREATE TYPE "Role" AS ENUM ('REQUESTER', 'BUILDING', 'TRAINING', 'APPROVER', 'FINANCE', 'EXECUTIVE');

    -- CreateEnum
    CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REVIEWING', 'PENDING_APPROVAL', 'AWAITING_CUSTOMER', 'AWAITING_INVOICE', 'AWAITING_PAYMENT', 'PAID', 'USED', 'AWAITING_REFUND', 'CLOSED', 'ROOM_UNAVAILABLE', 'REJECTED', 'CANCELLED');

    -- CreateEnum
    CREATE TYPE "Channel" AS ENUM ('ONLINE', 'WALK_IN', 'MEMO');

    -- CreateEnum
    CREATE TYPE "RoomType" AS ENUM ('MEETING', 'TRAINING', 'LAB', 'DINING');

    -- CreateEnum
    CREATE TYPE "LayoutType" AS ENUM ('MEETING', 'CLASSROOM', 'THEATER', 'GROUP', 'BANQUET');

    -- CreateEnum
    CREATE TYPE "RatePeriod" AS ENUM ('HALF_DAY', 'FULL_DAY');

    -- CreateEnum
    CREATE TYPE "ChargeType" AS ENUM ('ROOM', 'OVERTIME', 'HOUSEKEEPING', 'CONTROLLER', 'ADDON', 'DINING', 'DEPOSIT', 'DISCOUNT');

    -- CreateEnum
    CREATE TYPE "Decision" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'RETURNED');

    -- CreateEnum
    CREATE TYPE "DepositStatus" AS ENUM ('HELD', 'WAIVED', 'REFUNDED', 'DEDUCTED');

    -- CreateTable
    CREATE TABLE roomly."organization" (
        "id" SERIAL NOT NULL,
        "name" TEXT NOT NULL,
        "orgType" "CustomerType" NOT NULL,
        "taxId" TEXT,
        "address" TEXT,

        CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."app_user" (
        "id" SERIAL NOT NULL,
        "orgId" INTEGER,
        "ssoId" TEXT,
        "fullName" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "phone" TEXT,
        "role" "Role" NOT NULL,
        "position" TEXT,

        CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."room" (
        "id" SERIAL NOT NULL,
        "name" TEXT NOT NULL,
        "floor" INTEGER NOT NULL,
        "roomType" "RoomType" NOT NULL,
        "parentRoomId" INTEGER,
        "description" TEXT,
        "photo" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT true,

        CONSTRAINT "room_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."room_layout" (
        "id" SERIAL NOT NULL,
        "roomId" INTEGER NOT NULL,
        "layoutType" "LayoutType" NOT NULL,
        "capacity" INTEGER NOT NULL,
        "photo" TEXT,

        CONSTRAINT "room_layout_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."regulation" (
        "id" SERIAL NOT NULL,
        "title" TEXT NOT NULL,
        "announcedAt" DATE,
        "file" TEXT,
        "isTemporary" BOOLEAN NOT NULL DEFAULT false,

        CONSTRAINT "regulation_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."rate_rule" (
        "id" SERIAL NOT NULL,
        "roomId" INTEGER NOT NULL,
        "regulationId" INTEGER,
        "customerType" "CustomerType" NOT NULL,
        "period" "RatePeriod" NOT NULL,
        "roomPrice" DECIMAL(10,2) NOT NULL,
        "overtimeRate" DECIMAL(10,2) NOT NULL DEFAULT 0,
        "housekeepingFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
        "controllerFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
        "depositAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
        "effectiveFrom" DATE NOT NULL,
        "effectiveTo" DATE,

        CONSTRAINT "rate_rule_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."addon" (
        "id" SERIAL NOT NULL,
        "name" TEXT NOT NULL,
        "unit" TEXT NOT NULL,
        "priceInternal" DECIMAL(10,2) NOT NULL,
        "priceExternal" DECIMAL(10,2) NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,

        CONSTRAINT "addon_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."booking_request" (
        "id" SERIAL NOT NULL,
        "requestNo" TEXT NOT NULL,
        "requesterId" INTEGER,
        "orgId" INTEGER NOT NULL,
        "createdById" INTEGER,
        "channel" "Channel" NOT NULL DEFAULT 'ONLINE',
        "memoNo" TEXT,
        "eventName" TEXT NOT NULL,
        "attendees" INTEGER NOT NULL,
        "contactName" TEXT,
        "contactPhone" TEXT,
        "contactEmail" TEXT,
        "note" TEXT,
        "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
        "isChargeable" BOOLEAN NOT NULL DEFAULT true,
        "roomConfirmedAt" TIMESTAMP(3),
        "priceCheckedAt" TIMESTAMP(3),
        "legacyBookingRef" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,

        CONSTRAINT "booking_request_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."request_item" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "roomId" INTEGER NOT NULL,
        "layoutId" INTEGER,
        "useDate" DATE NOT NULL,
        "startTime" VARCHAR(5) NOT NULL,
        "endTime" VARCHAR(5) NOT NULL,
        "actualStart" VARCHAR(5),
        "actualEnd" VARCHAR(5),

        CONSTRAINT "request_item_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."charge_line" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "itemId" INTEGER,
        "ruleId" INTEGER,
        "chargeType" "ChargeType" NOT NULL,
        "description" TEXT NOT NULL,
        "qty" DECIMAL(10,2) NOT NULL,
        "unitPrice" DECIMAL(10,2) NOT NULL,
        "amount" DECIMAL(12,2) NOT NULL,
        "isAdjustment" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "charge_line_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."request_addon" (
        "requestId" INTEGER NOT NULL,
        "addonId" INTEGER NOT NULL,
        "qty" INTEGER NOT NULL,
        "unitPrice" DECIMAL(10,2) NOT NULL,

        CONSTRAINT "request_addon_pkey" PRIMARY KEY ("requestId","addonId")
    );

    -- CreateTable
    CREATE TABLE roomly."approval_step" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "seq" INTEGER NOT NULL,
        "approverRole" TEXT NOT NULL,
        "approverId" INTEGER,
        "decision" "Decision" NOT NULL DEFAULT 'PENDING',
        "comment" TEXT,
        "decidedAt" TIMESTAMP(3),

        CONSTRAINT "approval_step_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."status_log" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "fromStatus" "RequestStatus",
        "toStatus" "RequestStatus" NOT NULL,
        "changedById" INTEGER,
        "note" TEXT,
        "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "status_log_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."quotation" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "quoteNo" TEXT NOT NULL,
        "version" INTEGER NOT NULL DEFAULT 1,
        "total" DECIMAL(12,2) NOT NULL,
        "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "confirmedAt" TIMESTAMP(3),
        "signedFile" TEXT,

        CONSTRAINT "quotation_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."invoice" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "invoiceNo" TEXT NOT NULL,
        "amount" DECIMAL(12,2) NOT NULL,
        "file" TEXT,
        "issuedById" INTEGER,
        "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "isSupplementary" BOOLEAN NOT NULL DEFAULT false,

        CONSTRAINT "invoice_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."receipt" (
        "id" SERIAL NOT NULL,
        "invoiceId" INTEGER NOT NULL,
        "receiptNo" TEXT NOT NULL,
        "amount" DECIMAL(12,2) NOT NULL,
        "paidAt" TIMESTAMP(3) NOT NULL,
        "file" TEXT,
        "verifiedById" INTEGER,

        CONSTRAINT "receipt_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."deposit" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "amount" DECIMAL(10,2) NOT NULL,
        "status" "DepositStatus" NOT NULL DEFAULT 'HELD',
        "waiverLetter" TEXT,
        "idCardCopy" TEXT,
        "refundedAt" TIMESTAMP(3),

        CONSTRAINT "deposit_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."survey_question" (
        "id" SERIAL NOT NULL,
        "category" TEXT NOT NULL,
        "questionText" TEXT NOT NULL,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "isActive" BOOLEAN NOT NULL DEFAULT true,

        CONSTRAINT "survey_question_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE roomly."survey_response" (
        "id" SERIAL NOT NULL,
        "requestId" INTEGER NOT NULL,
        "questionId" INTEGER NOT NULL,
        "score" INTEGER NOT NULL,
        "comment" TEXT,
        "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "survey_response_pkey" PRIMARY KEY ("id")
    );

    -- CreateIndex
    CREATE UNIQUE INDEX "app_user_ssoId_key" ON "app_user"("ssoId");

    -- CreateIndex
    CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

    -- CreateIndex
    CREATE UNIQUE INDEX "room_layout_roomId_layoutType_key" ON "room_layout"("roomId", "layoutType");

    -- CreateIndex
    CREATE INDEX "rate_rule_roomId_customerType_period_idx" ON "rate_rule"("roomId", "customerType", "period");

    -- CreateIndex
    CREATE UNIQUE INDEX "booking_request_requestNo_key" ON "booking_request"("requestNo");

    -- CreateIndex
    CREATE INDEX "booking_request_status_idx" ON "booking_request"("status");

    -- CreateIndex
    CREATE INDEX "request_item_roomId_useDate_idx" ON "request_item"("roomId", "useDate");

    -- CreateIndex
    CREATE UNIQUE INDEX "approval_step_requestId_seq_key" ON "approval_step"("requestId", "seq");

    -- CreateIndex
    CREATE UNIQUE INDEX "quotation_quoteNo_key" ON "quotation"("quoteNo");

    -- CreateIndex
    CREATE UNIQUE INDEX "invoice_invoiceNo_key" ON "invoice"("invoiceNo");

    -- CreateIndex
    CREATE UNIQUE INDEX "receipt_receiptNo_key" ON "receipt"("receiptNo");

    -- CreateIndex
    CREATE UNIQUE INDEX "deposit_requestId_key" ON "deposit"("requestId");

    -- CreateIndex
    CREATE UNIQUE INDEX "survey_response_requestId_questionId_key" ON "survey_response"("requestId", "questionId");

    -- AddForeignKey
    ALTER TABLE "app_user" ADD CONSTRAINT "app_user_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "room" ADD CONSTRAINT "room_parentRoomId_fkey" FOREIGN KEY ("parentRoomId") REFERENCES "room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "room_layout" ADD CONSTRAINT "room_layout_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "rate_rule" ADD CONSTRAINT "rate_rule_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "rate_rule" ADD CONSTRAINT "rate_rule_regulationId_fkey" FOREIGN KEY ("regulationId") REFERENCES "regulation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "booking_request" ADD CONSTRAINT "booking_request_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "request_item" ADD CONSTRAINT "request_item_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "request_item" ADD CONSTRAINT "request_item_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "request_item" ADD CONSTRAINT "request_item_layoutId_fkey" FOREIGN KEY ("layoutId") REFERENCES "room_layout"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "charge_line" ADD CONSTRAINT "charge_line_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "charge_line" ADD CONSTRAINT "charge_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "request_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "charge_line" ADD CONSTRAINT "charge_line_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "rate_rule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "request_addon" ADD CONSTRAINT "request_addon_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "request_addon" ADD CONSTRAINT "request_addon_addonId_fkey" FOREIGN KEY ("addonId") REFERENCES "addon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "approval_step" ADD CONSTRAINT "approval_step_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "approval_step" ADD CONSTRAINT "approval_step_approverId_fkey" FOREIGN KEY ("approverId") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "status_log" ADD CONSTRAINT "status_log_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "status_log" ADD CONSTRAINT "status_log_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "quotation" ADD CONSTRAINT "quotation_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "invoice" ADD CONSTRAINT "invoice_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "invoice" ADD CONSTRAINT "invoice_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "receipt" ADD CONSTRAINT "receipt_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "receipt" ADD CONSTRAINT "receipt_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "deposit" ADD CONSTRAINT "deposit_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "survey_response" ADD CONSTRAINT "survey_response_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "booking_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "survey_response" ADD CONSTRAINT "survey_response_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "survey_question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- Keep browser clients out of these tables. The server uses the table owner
    -- for the initial Prisma setup, and the schema is outside the Data API.
    ALTER TABLE roomly."organization" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."app_user" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."room" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."room_layout" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."regulation" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."rate_rule" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."addon" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."booking_request" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."request_item" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."charge_line" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."request_addon" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."approval_step" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."status_log" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."quotation" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."invoice" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."receipt" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."deposit" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."survey_question" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE roomly."survey_response" ENABLE ROW LEVEL SECURITY;
END;
$roomly_setup$;

COMMIT;

-- Count only the application tables, even after Prisma adds its migration history.
WITH expected(tablename) AS (
    VALUES
        ('organization'),
        ('app_user'),
        ('room'),
        ('room_layout'),
        ('regulation'),
        ('rate_rule'),
        ('addon'),
        ('booking_request'),
        ('request_item'),
        ('charge_line'),
        ('request_addon'),
        ('approval_step'),
        ('status_log'),
        ('quotation'),
        ('invoice'),
        ('receipt'),
        ('deposit'),
        ('survey_question'),
        ('survey_response')
)
SELECT count(actual.tablename) AS roomly_tables,
       count(*) FILTER (WHERE actual.rowsecurity) AS rls_enabled,
       string_agg(expected.tablename, ', ' ORDER BY expected.tablename)
           FILTER (WHERE actual.tablename IS NULL) AS missing_tables,
       pg_catalog.has_schema_privilege('anon', 'roomly', 'USAGE') AS anon_schema_access,
       pg_catalog.has_schema_privilege('authenticated', 'roomly', 'USAGE') AS authenticated_schema_access
FROM expected
LEFT JOIN pg_catalog.pg_tables AS actual
    ON actual.schemaname = 'roomly' AND actual.tablename = expected.tablename;
