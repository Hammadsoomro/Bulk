import nodemailer from "nodemailer";
import { db } from "@workspace/db";
import { smtpConfigTable, campaignsTable, recipientsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

interface SendJob {
  campaignId: number;
  paused: boolean;
}

const activeJobs = new Map<number, SendJob>();

function buildTransportOptions(cfg: { host: string; port: number; secure: boolean; user: string; password: string; concurrency: number }, pool = false) {
  const opts: Record<string, unknown> = {
    host: cfg.host,
    port: cfg.port,
    auth: { user: cfg.user, pass: cfg.password },
  };

  if (cfg.secure || cfg.port === 465) {
    // Port 465: direct SSL from start
    opts.secure = true;
    opts.tls = { rejectUnauthorized: false };
  } else {
    // Port 587/25: STARTTLS upgrade
    opts.secure = false;
    opts.requireTLS = true;
    opts.tls = { rejectUnauthorized: false };
  }

  if (pool) {
    opts.pool = true;
    opts.maxConnections = cfg.concurrency;
    opts.maxMessages = Infinity;
  }
  return opts;
}

export async function getTransporter() {
  const configs = await db.select().from(smtpConfigTable).limit(1);
  if (!configs.length) throw new Error("No SMTP config found. Please save your SMTP settings first.");
  const cfg = configs[0];
  return nodemailer.createTransport(buildTransportOptions(cfg, true));
}

export async function testConnection(): Promise<{ success: boolean; message: string }> {
  try {
    const configs = await db.select().from(smtpConfigTable).limit(1);
    if (!configs.length) {
      return { success: false, message: "SMTP config not found. Please save your settings first before testing." };
    }
    const cfg = configs[0];
    const transporter = nodemailer.createTransport(buildTransportOptions(cfg, false));
    await transporter.verify();
    transporter.close();
    return { success: true, message: "Connection successful! SMTP is ready." };
  } catch (err: unknown) {
    let message = err instanceof Error ? err.message : String(err);
    if (message.includes("Invalid login") || message.includes("535") || message.includes("Username and Password not accepted")) {
      message = "Authentication failed. For Gmail, you must use an App Password (not your regular password). Go to myaccount.google.com/apppasswords to generate one.";
    } else if (message.includes("ECONNREFUSED")) {
      message = "Connection refused. Check host and port settings.";
    } else if (message.includes("ETIMEDOUT") || message.includes("ENOTFOUND")) {
      message = "Connection timed out. Check your SMTP host name.";
    }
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
