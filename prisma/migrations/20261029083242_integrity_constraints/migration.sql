-- Database-level integrity guarantees that must hold regardless of application bugs.

ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "variant_stock_nonnegative" CHECK ("stock" >= 0),
  ADD CONSTRAINT "variant_price_positive" CHECK ("priceCents" > 0),
  ADD CONSTRAINT "variant_sale_price_valid" CHECK ("salePriceCents" IS NULL OR ("salePriceCents" > 0 AND "salePriceCents" < "priceCents"));

ALTER TABLE "CartItem"
  ADD CONSTRAINT "cart_item_quantity_range" CHECK ("quantity" BETWEEN 1 AND 99);

ALTER TABLE "Order"
  ADD CONSTRAINT "order_amounts_nonnegative" CHECK ("subtotalCents" >= 0 AND "shippingCents" >= 0 AND "taxCents" >= 0 AND "totalCents" >= 0 AND "refundedCents" >= 0),
  ADD CONSTRAINT "order_total_consistent" CHECK ("totalCents" = "subtotalCents" + "shippingCents" + "taxCents"),
  ADD CONSTRAINT "order_refund_not_exceeding_total" CHECK ("refundedCents" <= "totalCents");

ALTER TABLE "VendorOrder"
  ADD CONSTRAINT "vendor_order_amounts_valid" CHECK ("subtotalCents" >= 0 AND "shippingCents" >= 0 AND "taxCents" >= 0 AND "commissionCents" >= 0 AND "refundedCents" >= 0),
  ADD CONSTRAINT "vendor_order_earnings_consistent" CHECK ("vendorEarningsCents" = "subtotalCents" - "commissionCents" + "shippingCents");

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "order_item_quantity_positive" CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_item_refunded_range" CHECK ("refundedQuantity" >= 0 AND "refundedQuantity" <= "quantity"),
  ADD CONSTRAINT "order_item_line_consistent" CHECK ("lineTotalCents" = "unitPriceCents" * "quantity"),
  ADD CONSTRAINT "order_item_split_consistent" CHECK ("commissionCents" + "vendorEarningsCents" = "lineTotalCents"),
  ADD CONSTRAINT "order_item_rate_range" CHECK ("commissionRateBps" BETWEEN 0 AND 10000);

ALTER TABLE "CommissionRule"
  ADD CONSTRAINT "commission_rate_range" CHECK ("rateBps" BETWEEN 0 AND 10000),
  ADD CONSTRAINT "commission_scope_target" CHECK (
    ("scope" = 'DEFAULT' AND "vendorId" IS NULL AND "categoryId" IS NULL) OR
    ("scope" = 'VENDOR' AND "vendorId" IS NOT NULL AND "categoryId" IS NULL) OR
    ("scope" = 'CATEGORY' AND "categoryId" IS NOT NULL AND "vendorId" IS NULL)
  );

-- Only one active rule per target.
CREATE UNIQUE INDEX "commission_one_active_default" ON "CommissionRule" ("scope") WHERE "scope" = 'DEFAULT' AND "isActive";
CREATE UNIQUE INDEX "commission_one_active_vendor" ON "CommissionRule" ("vendorId") WHERE "scope" = 'VENDOR' AND "isActive";
CREATE UNIQUE INDEX "commission_one_active_category" ON "CommissionRule" ("categoryId") WHERE "scope" = 'CATEGORY' AND "isActive";

ALTER TABLE "Payout"
  ADD CONSTRAINT "payout_amount_positive" CHECK ("amountCents" > 0);

ALTER TABLE "Refund"
  ADD CONSTRAINT "refund_amount_positive" CHECK ("amountCents" > 0);

ALTER TABLE "Review"
  ADD CONSTRAINT "review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "MarketplaceSettings"
  ADD CONSTRAINT "settings_singleton" CHECK ("id" = 1),
  ADD CONSTRAINT "settings_values_valid" CHECK (
    "taxRateBps" BETWEEN 0 AND 10000 AND "shippingFlatPerVendorCents" >= 0 AND "payoutHoldDays" >= 0
    AND "minimumPayoutCents" >= 0 AND "reservationMinutes" BETWEEN 5 AND 1440
  );

-- At most one default address per user.
CREATE UNIQUE INDEX "address_one_default_per_user" ON "Address" ("userId") WHERE "isDefault";

-- Product search (title/description/tags) for catalog discovery.
CREATE INDEX "product_search_idx" ON "Product" USING GIN (to_tsvector('english', "title" || ' ' || "description"));
