import nodemailer from "nodemailer";
import { db } from "@workspace/db";
import { smtpConfigTable, campaignsTable, recipientsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

interface SendJob {
  campaignId: number;
  paused: boolean;
}

const activeJobs = new Map<number, SendJob>();

export async function getTransporter() {
  const configs = await db.select().from(smtpConfigTable).limit(1);
  if (!configs.length) throw new Error("No SMTP config found");
  const cfg = configs[0];
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.password },
    pool: true,
    maxConnections: cfg.concurrency,
    maxMessages: Infinity,
  });
}

export async function testConnection(): Promise<{ success: boolean; message: string }> {
  try {
    const transporter = await getTransporter();
    await transporter.verify();
    return { success: true, message: "Connection successful!" };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, message };
  }
}

export function isJobRunning(campaignId: number): boolean {
  return activeJobs.has(campaignId);
}

export function pauseJob(campaignId: number): void {
  const job = activeJobs.get(campaignId);
  if (job) job.paused = true;
}

export async function startSending(campaignId: number): Promise<void> {
  if (activeJobs.has(campaignId)) return;

  const job: SendJob = { campaignId, paused: false };
  activeJobs.set(campaignId, job);

  try {
    await db
      .update(campaignsTable)
      .set({ status: "sending", startedAt: new Date() })
      .where(eq(campaignsTable.id, campaignId));

    const configs = await db.select().from(smtpConfigTable).limit(1);
    if (!configs.length) throw new Error("No SMTP config");
    const cfg = configs[0];

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.password },
      pool: true,
      maxConnections: cfg.concurrency,
      maxMessages: Infinity,
    });

    const campaigns = await db.select().from(campaignsTable).where(eq(campaignsTable.id, campaignId));
    if (!campaigns.length) throw new Error("Campaign not found");
    const campaign = campaigns[0];

    const fromAddr = cfg.fromName ? `"${cfg.fromName}" <${cfg.fromEmail}>` : cfg.fromEmail;

    const BATCH_SIZE = 100;
    let hasMore = true;

    while (hasMore && !job.paused) {
      const pending = await db
        .select()
        .from(recipientsTable)
        .where(and(eq(recipientsTable.campaignId, campaignId), eq(recipientsTable.status, "pending")))
        .limit(BATCH_SIZE);

      if (pending.length === 0) {
        hasMore = false;
        break;
      }

      const results = await Promise.allSettled(
        pending.map(async (r) => {
          try {
            await transporter.sendMail({
              from: fromAddr,
              to: r.email,
              subject: campaign.subject,
              html: campaign.bodyHtml,
              text: campaign.bodyText ?? undefined,
              replyTo: campaign.replyTo ?? undefined,
            });
            await db
              .update(recipientsTable)
              .set({ status: "sent", sentAt: new Date() })
              .where(eq(recipientsTable.id, r.id));
            return { success: true };
          } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            await db
              .update(recipientsTable)
              .set({ status: "failed", errorMessage })
              .where(eq(recipientsTable.id, r.id));
            return { success: false };
          }
        })
      );

      const successCount = results.filter((r) => r.status === "fulfilled" && (r.value as { success: boolean }).success).length;
      const failCount = results.length - successCount;

      await db
        .update(campaignsTable)
        .set({
          sentCount: campaign.sentCount + successCount,
          failedCount: campaign.failedCount + failCount,
        })
        .where(eq(campaignsTable.id, campaignId));

      const updated = await db.select().from(campaignsTable).where(eq(campaignsTable.id, campaignId));
      if (updated.length) {
        campaign.sentCount = updated[0].sentCount;
        campaign.failedCount = updated[0].failedCount;
      }
    }

    if (!job.paused) {
      await db
        .update(campaignsTable)
        .set({ status: "completed", completedAt: new Date() })
        .where(eq(campaignsTable.id, campaignId));
    } else {
      await db
        .update(campaignsTable)
        .set({ status: "paused" })
        .where(eq(campaignsTable.id, campaignId));
    }

    transporter.close();
  } catch (err) {
    console.error("Campaign send error:", err);
    await db
      .update(campaignsTable)
      .set({ status: "failed" })
      .where(eq(campaignsTable.id, campaignId));
  } finally {
    activeJobs.delete(campaignId);
  }
}
