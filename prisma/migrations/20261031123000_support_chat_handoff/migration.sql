-- CreateEnum
CREATE TYPE "SupportConversationStatus" AS ENUM ('NEW', 'AI_HANDLING', 'WAITING_AGENT', 'ASSIGNED', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "SupportChannel" AS ENUM ('WEB', 'WHATSAPP');

-- AlterTable
ALTER TABLE "AiConversation" ADD COLUMN     "channel" "SupportChannel" NOT NULL DEFAULT 'WEB',
ADD COLUMN     "status" "SupportConversationStatus" NOT NULL DEFAULT 'AI_HANDLING',
ADD COLUMN     "assignedAdminId" TEXT,
ADD COLUMN     "supportTicketId" TEXT,
ADD COLUMN     "subject" TEXT NOT NULL DEFAULT 'Shopping chat',
ADD COLUMN     "lastMessageText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "adminUnreadCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "customerUnreadCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "internalNotes" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AiMessage" ADD COLUMN     "deliveryStatus" TEXT NOT NULL DEFAULT 'SENT';

-- CreateTable
CREATE TABLE "ChatAttachment" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT,
    "uploadedById" TEXT,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiConversation_status_updatedAt_idx" ON "AiConversation"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "AiConversation_assignedAdminId_status_idx" ON "AiConversation"("assignedAdminId", "status");

-- CreateIndex
CREATE INDEX "AiConversation_adminUnreadCount_idx" ON "AiConversation"("adminUnreadCount");

-- CreateIndex
CREATE INDEX "ChatAttachment_conversationId_createdAt_idx" ON "ChatAttachment"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "ChatAttachment_messageId_idx" ON "ChatAttachment"("messageId");

-- AddForeignKey
ALTER TABLE "AiConversation" ADD CONSTRAINT "AiConversation_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiConversation" ADD CONSTRAINT "AiConversation_supportTicketId_fkey" FOREIGN KEY ("supportTicketId") REFERENCES "SupportTicket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AiConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatAttachment" ADD CONSTRAINT "ChatAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "AiMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
