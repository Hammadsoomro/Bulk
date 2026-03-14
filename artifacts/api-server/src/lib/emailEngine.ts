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

    // Parse masked emails if available, otherwise use primary email
    let maskedEmailList: string[] = [cfg.fromEmail];
    if (cfg.maskedEmails) {
      try {
        maskedEmailList = JSON.parse(cfg.maskedEmails);
        if (!Array.isArray(maskedEmailList) || maskedEmailList.length === 0) {
          maskedEmailList = [cfg.fromEmail];
        }
      } catch {
        maskedEmailList = [cfg.fromEmail];
      }
    }

    const BATCH_SIZE = 100;
    let hasMore = true;
    let emailIndex = 0;
    let batchNum = 0;
    let totalProcessed = 0;

    console.log(`🚀 Starting campaign ${campaignId} send with masked emails: ${maskedEmailList.length > 1 ? maskedEmailList.join(", ") : maskedEmailList[0]}`);

    while (hasMore && !job.paused) {
      batchNum++;

      const pending = await db
        .select()
        .from(recipientsTable)
        .where(and(eq(recipientsTable.campaignId, campaignId), eq(recipientsTable.status, "pending")))
        .limit(BATCH_SIZE);

      if (pending.length === 0) {
        console.log(`✅ Campaign ${campaignId}: No more pending recipients`);
        hasMore = false;
        break;
      }

      console.log(`📤 Campaign ${campaignId} Batch #${batchNum}: Processing ${pending.length} emails (total so far: ${totalProcessed})`);

      const results = await Promise.allSettled(
        pending.map(async (r) => {
          try {
            // Rotate through masked emails for each recipient
            const maskedEmail = maskedEmailList[emailIndex % maskedEmailList.length];
            emailIndex++;

            const fromAddr = cfg.fromName ? `"${cfg.fromName}" <${maskedEmail}>` : maskedEmail;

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
            return { success: true, email: r.email };
          } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            console.error(`❌ Failed to send to ${r.email}: ${errorMessage}`);
            await db
              .update(recipientsTable)
              .set({ status: "failed", errorMessage })
              .where(eq(recipientsTable.id, r.id));
            return { success: false, email: r.email, error: errorMessage };
          }
        })
      );

      const successCount = results.filter((r) => r.status === "fulfilled" && (r.value as { success: boolean }).success).length;
      const failCount = results.length - successCount;
      totalProcessed += results.length;

      console.log(`✨ Campaign ${campaignId} Batch #${batchNum}: ✅ ${successCount} sent, ❌ ${failCount} failed`);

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

      // Small delay between batches to prevent overwhelming the SMTP server
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (!job.paused) {
      const final = await db.select().from(campaignsTable).where(eq(campaignsTable.id, campaignId));
      console.log(`🎉 Campaign ${campaignId} COMPLETED: ${final[0]?.sentCount || 0} sent, ${final[0]?.failedCount || 0} failed`);
      await db
        .update(campaignsTable)
        .set({ status: "completed", completedAt: new Date() })
        .where(eq(campaignsTable.id, campaignId));
    } else {
      const final = await db.select().from(campaignsTable).where(eq(campaignsTable.id, campaignId));
      console.log(`⏸️  Campaign ${campaignId} PAUSED: ${final[0]?.sentCount || 0} sent, ${final[0]?.failedCount || 0} failed`);
      await db
        .update(campaignsTable)
        .set({ status: "paused" })
        .where(eq(campaignsTable.id, campaignId));
    }

    transporter.close();
  } catch (err) {
    console.error(`🔴 Campaign ${campaignId} ERROR:`, err);
    await db
      .update(campaignsTable)
      .set({ status: "failed" })
      .where(eq(campaignsTable.id, campaignId));
  } finally {
    activeJobs.delete(campaignId);
  }
}
