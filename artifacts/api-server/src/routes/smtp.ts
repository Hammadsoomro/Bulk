import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { smtpConfigTable } from "@workspace/db";
import { testConnection } from "../lib/emailEngine.js";

const router: IRouter = Router();

router.get("/smtp-config", async (_req, res) => {
  try {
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
  } catch (error) {
    console.error("GET /smtp-config error:", error);
    return res.status(500).json({ error: "Failed to fetch SMTP config", configured: false });
  }
});

router.post("/smtp-config", async (req, res) => {
  try {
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
  } catch (error) {
    console.error("POST /smtp-config error:", error);
    return res.status(500).json({ error: "Failed to save SMTP config" });
  }
});

router.delete("/smtp-config", async (_req, res) => {
  try {
    await db.delete(smtpConfigTable);
    return res.json({ message: "SMTP config deleted" });
  } catch (error) {
    console.error("DELETE /smtp-config error:", error);
    return res.status(500).json({ error: "Failed to delete SMTP config" });
  }
});

router.post("/smtp-config/test", async (_req, res) => {
  try {
    const result = await testConnection();
    return res.json(result);
  } catch (error) {
    console.error("POST /smtp-config/test error:", error);
    return res.status(500).json({ error: "Test connection failed", success: false, message: error instanceof Error ? error.message : "Unknown error" });
  }
});

export default router;
