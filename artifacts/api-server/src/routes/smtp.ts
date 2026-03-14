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
    const maskedEmails = cfg.maskedEmails ? JSON.parse(cfg.maskedEmails) : [];
    return res.json({
      id: cfg.id,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: cfg.user,
      fromName: cfg.fromName,
      fromEmail: cfg.fromEmail,
      maskedEmails,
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
    const { host, port, secure, user, password, fromName, fromEmail, maskedEmails, concurrency } = req.body;

    // Validation
    if (!host || !user || !password || !fromEmail) {
      return res.status(400).json({ error: "Missing required fields: host, user, password, fromEmail" });
    }

    const portNum = Number(port);
    if (isNaN(portNum) || portNum < 1 || portNum > 65535) {
      return res.status(400).json({ error: "Invalid port number" });
    }

    const concurrencyNum = Math.max(1, Math.min(100, Number(concurrency) || 10));

    // Validate and parse masked emails
    let maskedEmailsJson = null;
    if (maskedEmails && Array.isArray(maskedEmails)) {
      const validMasked = maskedEmails.filter((e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e).trim()));
      if (validMasked.length > 0) {
        maskedEmailsJson = JSON.stringify(validMasked);
      }
    }

    const existing = await db.select().from(smtpConfigTable).limit(1);
    if (existing.length) {
      await db.delete(smtpConfigTable);
    }

    const inserted = await db
      .insert(smtpConfigTable)
      .values({
        host: String(host).trim(),
        port: portNum,
        secure: Boolean(secure),
        user: String(user).trim(),
        password: String(password),
        fromName: fromName ? String(fromName).trim() : null,
        fromEmail: String(fromEmail).trim(),
        maskedEmails: maskedEmailsJson,
        concurrency: concurrencyNum,
      })
      .returning();

    if (!inserted.length) {
      return res.status(500).json({ error: "Failed to insert SMTP config" });
    }

    const cfg = inserted[0];
    const parsedMaskedEmails = cfg.maskedEmails ? JSON.parse(cfg.maskedEmails) : [];
    return res.json({
      id: cfg.id,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      user: cfg.user,
      fromName: cfg.fromName,
      fromEmail: cfg.fromEmail,
      maskedEmails: parsedMaskedEmails,
      concurrency: cfg.concurrency,
      configured: true,
    });
  } catch (error) {
    console.error("POST /smtp-config error:", error);
    const errorMsg = error instanceof Error ? error.message : "Failed to save SMTP config";
    return res.status(500).json({ error: errorMsg });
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
