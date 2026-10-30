-- CreateTable
CREATE TABLE "ShopConversation" (
    "id" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "productId" TEXT,
    "subject" TEXT NOT NULL DEFAULT 'Shop inquiry',
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageText" TEXT NOT NULL DEFAULT '',
    "buyerUnreadCount" INTEGER NOT NULL DEFAULT 0,
    "vendorUnreadCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorSide" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShopMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShopConversation_buyerId_lastMessageAt_idx" ON "ShopConversation"("buyerId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "ShopConversation_vendorId_lastMessageAt_idx" ON "ShopConversation"("vendorId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "ShopConversation_buyerId_vendorId_key" ON "ShopConversation"("buyerId", "vendorId");

-- CreateIndex
CREATE INDEX "ShopMessage_conversationId_createdAt_idx" ON "ShopMessage"("conversationId", "createdAt");

-- AddForeignKey
ALTER TABLE "ShopConversation" ADD CONSTRAINT "ShopConversation_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopConversation" ADD CONSTRAINT "ShopConversation_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopConversation" ADD CONSTRAINT "ShopConversation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopMessage" ADD CONSTRAINT "ShopMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ShopConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopMessage" ADD CONSTRAINT "ShopMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
