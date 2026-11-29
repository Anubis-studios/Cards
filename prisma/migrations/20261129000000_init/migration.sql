-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('BUYER', 'SUPPLIER', 'ADMIN');

-- CreateEnum
CREATE TYPE "TCGGame" AS ENUM ('POKEMON', 'MAGIC_THE_GATHERING', 'YUGIOH', 'DISNEY_LORCANA');

-- CreateEnum
CREATE TYPE "SupplierOnboardingStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'RESTRICTED', 'ACTIVE', 'REJECTED', 'DISABLED');

-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('SINGLE', 'GRADED_SLAB', 'SEALED', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "CardCondition" AS ENUM ('NM', 'LP', 'MP', 'HP', 'DMG');

-- CreateEnum
CREATE TYPE "GradingCompany" AS ENUM ('PSA', 'BGS', 'CGC', 'ACE');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'PAYMENT_PROCESSING', 'PAID', 'PARTIALLY_FULFILLED', 'FULFILLED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FAILED');

-- CreateEnum
CREATE TYPE "FulfilmentStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY_TO_DISPATCH', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED', 'FAILED');

-- CreateTable
CREATE TABLE "Users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'BUYER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Suppliers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "business_name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "stripe_account_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "onboarding_status" "SupplierOnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "dispatch_sla_hours" INTEGER NOT NULL DEFAULT 48,
    "stripe_charges_enabled" BOOLEAN NOT NULL DEFAULT false,
    "stripe_payouts_enabled" BOOLEAN NOT NULL DEFAULT false,
    "stripe_transfers_enabled" BOOLEAN NOT NULL DEFAULT false,
    "stripe_details_submitted" BOOLEAN NOT NULL DEFAULT false,
    "payout_hold" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterCards" (
    "id" TEXT NOT NULL,
    "tcg_game" "TCGGame" NOT NULL,
    "set_code" TEXT NOT NULL,
    "card_number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MasterCards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierOffers" (
    "id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "supplier_sku" TEXT,
    "master_card_id" TEXT,
    "product_type" "ProductType" NOT NULL,
    "title" TEXT NOT NULL,
    "supplier_price_pence" INTEGER NOT NULL,
    "buyer_price_pence" INTEGER NOT NULL,
    "stock_quantity" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "condition" "CardCondition",
    "finish" TEXT,
    "language" TEXT NOT NULL DEFAULT 'EN',
    "grading_company" "GradingCompany",
    "grade_score" TEXT,
    "cert_number" TEXT,
    "custom_photos" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierOffers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Orders" (
    "id" TEXT NOT NULL,
    "buyer_id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "total_buyer_pence" INTEGER NOT NULL,
    "platform_markup_pence" INTEGER NOT NULL DEFAULT 0,
    "shipping_pence" INTEGER NOT NULL DEFAULT 0,
    "shipping_address" JSONB NOT NULL,
    "stripe_payment_intent_id" TEXT,
    "transfer_group" TEXT,
    "checkout_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItems" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "offer_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_pence" INTEGER NOT NULL,
    "supplier_unit_price_pence" INTEGER NOT NULL,
    "platform_markup_pence" INTEGER NOT NULL,
    "product_title_snapshot" TEXT NOT NULL,
    "condition_snapshot" TEXT,

    CONSTRAINT "OrderItems_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FulfilmentOrders" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "status" "FulfilmentStatus" NOT NULL DEFAULT 'PENDING',
    "carrier" TEXT,
    "tracking_number" TEXT,
    "tracking_url" TEXT,
    "insurance_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "dispatched_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FulfilmentOrders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierTransfers" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "amount_pence" INTEGER NOT NULL,
    "stripe_transfer_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierTransfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StripeWebhookEvents" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StripeWebhookEvents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefundRecords" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "stripe_refund_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "amount_pence" INTEGER NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefundRecords_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Users_email_key" ON "Users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Suppliers_user_id_key" ON "Suppliers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Suppliers_slug_key" ON "Suppliers"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Suppliers_stripe_account_id_key" ON "Suppliers"("stripe_account_id");

-- CreateIndex
CREATE INDEX "MasterCards_title_idx" ON "MasterCards"("title");

-- CreateIndex
CREATE UNIQUE INDEX "MasterCards_tcg_game_set_code_card_number_key" ON "MasterCards"("tcg_game", "set_code", "card_number");

-- CreateIndex
CREATE INDEX "SupplierOffers_supplier_id_is_active_idx" ON "SupplierOffers"("supplier_id", "is_active");

-- CreateIndex
CREATE INDEX "SupplierOffers_product_type_is_active_idx" ON "SupplierOffers"("product_type", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierOffers_supplier_id_supplier_sku_key" ON "SupplierOffers"("supplier_id", "supplier_sku");

-- CreateIndex
CREATE UNIQUE INDEX "Orders_stripe_payment_intent_id_key" ON "Orders"("stripe_payment_intent_id");

-- CreateIndex
CREATE UNIQUE INDEX "Orders_transfer_group_key" ON "Orders"("transfer_group");

-- CreateIndex
CREATE UNIQUE INDEX "Orders_checkout_key_key" ON "Orders"("checkout_key");

-- CreateIndex
CREATE INDEX "Orders_buyer_id_created_at_idx" ON "Orders"("buyer_id", "created_at");

-- CreateIndex
CREATE INDEX "Orders_status_created_at_idx" ON "Orders"("status", "created_at");

-- CreateIndex
CREATE INDEX "OrderItems_order_id_idx" ON "OrderItems"("order_id");

-- CreateIndex
CREATE INDEX "OrderItems_offer_id_idx" ON "OrderItems"("offer_id");

-- CreateIndex
CREATE INDEX "FulfilmentOrders_supplier_id_status_idx" ON "FulfilmentOrders"("supplier_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "FulfilmentOrders_order_id_supplier_id_key" ON "FulfilmentOrders"("order_id", "supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierTransfers_stripe_transfer_id_key" ON "SupplierTransfers"("stripe_transfer_id");

-- CreateIndex
CREATE INDEX "SupplierTransfers_supplier_id_status_idx" ON "SupplierTransfers"("supplier_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierTransfers_order_id_supplier_id_key" ON "SupplierTransfers"("order_id", "supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "StripeWebhookEvents_event_id_key" ON "StripeWebhookEvents"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "RefundRecords_stripe_refund_id_key" ON "RefundRecords"("stripe_refund_id");

-- CreateIndex
CREATE UNIQUE INDEX "RefundRecords_idempotency_key_key" ON "RefundRecords"("idempotency_key");

-- CreateIndex
CREATE INDEX "RefundRecords_order_id_created_at_idx" ON "RefundRecords"("order_id", "created_at");

-- AddForeignKey
ALTER TABLE "Suppliers" ADD CONSTRAINT "Suppliers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierOffers" ADD CONSTRAINT "SupplierOffers_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "Suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierOffers" ADD CONSTRAINT "SupplierOffers_master_card_id_fkey" FOREIGN KEY ("master_card_id") REFERENCES "MasterCards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Orders" ADD CONSTRAINT "Orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItems" ADD CONSTRAINT "OrderItems_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItems" ADD CONSTRAINT "OrderItems_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "SupplierOffers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FulfilmentOrders" ADD CONSTRAINT "FulfilmentOrders_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FulfilmentOrders" ADD CONSTRAINT "FulfilmentOrders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "Suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierTransfers" ADD CONSTRAINT "SupplierTransfers_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierTransfers" ADD CONSTRAINT "SupplierTransfers_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "Suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRecords" ADD CONSTRAINT "RefundRecords_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

