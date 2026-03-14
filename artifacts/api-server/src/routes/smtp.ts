import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { smtpConfigTable } from "@workspace/db";
import { testConnection } from "../lib/emailEngine.js";

const router: IRouter = Router();

router.get("/smtp-config", async (_req, res) => {
  const configs = await db.select().from(smtpConfigTable).limit(1);
  if (!configs.length) {
    return res.json({ configured: false });
  }
  const cfg = configs[0];
  return res.json({
    id: cfg.id,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromName: cfg.fromName,
    fromEmail: cfg.fromEmail,
    concurrency: cfg.concurrency,
    configured: true,
  });
});

router.post("/smtp-config", async (req, res) => {
  const { host, port, secure, user, password, fromName, fromEmail, concurrency } = req.body;

  const existing = await db.select().from(smtpConfigTable).limit(1);
  if (existing.length) {
    await db.delete(smtpConfigTable);
  }

  await db.insert(smtpConfigTable).values({
    host,
    port: Number(port),
    secure: Boolean(secure),
    user,
    password,
    fromName: fromName || null,
    fromEmail,
    concurrency: Number(concurrency) || 10,
    updatedAt: new Date(),
  });

  const updated = await db.select().from(smtpConfigTable).limit(1);
  const cfg = updated[0];
  return res.json({
    id: cfg.id,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    fromName: cfg.fromName,
    fromEmail: cfg.fromEmail,
    concurrency: cfg.concurrency,
    configured: true,
  });
});

router.delete("/smtp-config", async (_req, res) => {
  await db.delete(smtpConfigTable);
  return res.json({ message: "SMTP config deleted" });
});

router.post("/smtp-config/test", async (_req, res) => {
  const result = await testConnection();
  return res.json(result);
});

export default router;
