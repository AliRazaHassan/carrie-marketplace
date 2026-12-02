CREATE TABLE "WhatsAppMessage" (
    "id" TEXT PRIMARY KEY,
    "phone" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "outbound" BOOLEAN NOT NULL DEFAULT false,
    "occurredAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "WhatsAppMessage_phone_occurredAt_idx" ON "WhatsAppMessage" ("phone", "occurredAt");
CREATE INDEX "WhatsAppMessage_occurredAt_idx" ON "WhatsAppMessage" ("occurredAt");

CREATE TABLE "WhatsAppDelivery" (
    "messageId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    PRIMARY KEY ("messageId", "status")
);
