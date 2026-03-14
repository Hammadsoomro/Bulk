import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { campaignsTable, recipientsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { startSending, pauseJob, isJobRunning } from "../lib/emailEngine.js";

const router: IRouter = Router();

router.get("/campaigns", async (_req, res) => {
  const campaigns = await db.select().from(campaignsTable).orderBy(campaignsTable.createdAt);
  return res.json(campaigns);
});

router.post("/campaigns", async (req, res) => {
  const { name, subject, bodyHtml, bodyText, replyTo } = req.body;
  const [campaign] = await db
    .insert(campaignsTable)
    .values({ name, subject, bodyHtml, bodyText: bodyText || null, replyTo: replyTo || null })
    .returning();
  return res.status(201).json(campaign);
});

router.get("/campaigns/:id", async (req, res) => {
  const id = Number(req.params.id);
  const campaigns = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id));
  if (!campaigns.length) return res.status(404).json({ message: "Not found" });
  return res.json(campaigns[0]);
});

router.delete("/campaigns/:id", async (req, res) => {
  const id = Number(req.params.id);
  await db.delete(campaignsTable).where(eq(campaignsTable.id, id));
  return res.json({ message: "Deleted" });
});

router.post("/campaigns/:id/send", async (req, res) => {
  const id = Number(req.params.id);
  const campaigns = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id));
  if (!campaigns.length) return res.status(404).json({ message: "Not found" });

  const campaign = campaigns[0];
  if (campaign.status === "sending" && isJobRunning(id)) {
    return res.status(400).json({ message: "Campaign is already sending" });
  }

  if (campaign.totalRecipients === 0) {
    return res.status(400).json({ message: "No recipients added to this campaign" });
  }

  startSending(id);

  const updated = await db
    .update(campaignsTable)
    .set({ status: "sending", startedAt: campaign.startedAt ?? new Date() })
    .where(eq(campaignsTable.id, id))
    .returning();

  return res.json(updated[0]);
});

router.post("/campaigns/:id/pause", async (req, res) => {
  const id = Number(req.params.id);
  pauseJob(id);
  const updated = await db
    .update(campaignsTable)
    .set({ status: "paused" })
    .where(eq(campaignsTable.id, id))
    .returning();
  if (!updated.length) return res.status(404).json({ message: "Not found" });
  return res.json(updated[0]);
});

router.post("/campaigns/:id/recipients", async (req, res) => {
  const id = Number(req.params.id);
  const campaigns = await db.select().from(campaignsTable).where(eq(campaignsTable.id, id));
  if (!campaigns.length) return res.status(404).json({ message: "Not found" });

  const { emails = [], csvData } = req.body;
  let allEmails: string[] = [...emails];

  if (csvData) {
    const lines = csvData.split(/[\r\n]+/).map((l: string) => l.trim()).filter(Boolean);
    for (const line of lines) {
      const parts = line.split(",");
      const firstCol = parts[0].trim().toLowerCase();
      if (firstCol === "email" || firstCol === "emails") continue;
      if (firstCol.includes("@")) allEmails.push(firstCol);
    }
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Don't use Set() - we need to preserve duplicates for batch sending!
  const validEmails = allEmails
    .map((e: string) => e.trim().toLowerCase())
    .filter((e: string) => emailRegex.test(e));

  if (validEmails.length === 0) {
    return res.status(400).json({ message: "No valid emails provided", added: 0, total: campaigns[0].totalRecipients });
  }

  console.log(`📨 Adding recipients to campaign ${id}: received ${allEmails.length} emails, valid: ${validEmails.length}`);

  const rows = validEmails.map((email) => ({ campaignId: id, email }));
  const CHUNK = 500;
  let added = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const inserted = await db.insert(recipientsTable).values(chunk).returning();
    added += inserted.length;
  }

  const newTotal = campaigns[0].totalRecipients + added;
  await db.update(campaignsTable).set({ totalRecipients: newTotal }).where(eq(campaignsTable.id, id));

  console.log(`✅ Campaign ${id}: Successfully added ${added} recipients (total now: ${newTotal})`);
  return res.json({ added, total: newTotal, message: `Added ${added} recipients` });
});

export default router;
