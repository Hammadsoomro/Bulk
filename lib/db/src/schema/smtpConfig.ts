import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const smtpConfigTable = pgTable("smtp_config", {
  id: serial("id").primaryKey(),
  host: text("host").notNull(),
  port: integer("port").notNull(),
  secure: boolean("secure").notNull().default(false),
  user: text("user").notNull(),
  password: text("password").notNull(),
  fromName: text("from_name"),
  fromEmail: text("from_email").notNull(),
  maskedEmails: text("masked_emails"), // JSON array of alternate from emails
  concurrency: integer("concurrency").notNull().default(10),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertSmtpConfigSchema = createInsertSchema(smtpConfigTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertSmtpConfig = z.infer<typeof insertSmtpConfigSchema>;
export type SmtpConfig = typeof smtpConfigTable.$inferSelect;
