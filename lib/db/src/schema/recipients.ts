import { pgTable, serial, text, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { campaignsTable } from "./campaigns";

export const recipientStatusEnum = pgEnum("recipient_status", ["pending", "sent", "failed"]);

export const recipientsTable = pgTable("recipients", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull().references(() => campaignsTable.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  status: recipientStatusEnum("status").notNull().default("pending"),
  errorMessage: text("error_message"),
  sentAt: timestamp("sent_at"),
});

export type Recipient = typeof recipientsTable.$inferSelect;
