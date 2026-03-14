import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});
export const db = drizzle(pool, { schema });

// Initialize database schema on startup
async function initializeDatabase() {
  try {
    const client = await pool.connect();
    try {
      // Create enum type if it doesn't exist
      await client.query(`
        DO $$ BEGIN
          CREATE TYPE campaign_status AS ENUM ('draft', 'sending', 'paused', 'completed', 'failed');
        EXCEPTION
          WHEN duplicate_object THEN null;
        END $$;
      `);

      // Create tables if they don't exist
      await client.query(`
        CREATE TABLE IF NOT EXISTS campaigns (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          subject TEXT NOT NULL,
          body_html TEXT NOT NULL,
          body_text TEXT,
          reply_to TEXT,
          status campaign_status NOT NULL DEFAULT 'draft',
          total_recipients INTEGER NOT NULL DEFAULT 0,
          sent_count INTEGER NOT NULL DEFAULT 0,
          failed_count INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          started_at TIMESTAMP,
          completed_at TIMESTAMP
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS recipients (
          id SERIAL PRIMARY KEY,
          campaign_id INTEGER NOT NULL,
          email TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          error_message TEXT,
          sent_at TIMESTAMP,
          FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS smtp_config (
          id SERIAL PRIMARY KEY,
          host TEXT NOT NULL,
          port INTEGER NOT NULL,
          secure BOOLEAN NOT NULL DEFAULT false,
          "user" TEXT NOT NULL,
          password TEXT NOT NULL,
          from_name TEXT,
          from_email TEXT NOT NULL,
          concurrency INTEGER NOT NULL DEFAULT 10,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
      `);

      console.log("Database schema initialized successfully");
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Database initialization error:", error);
  }
}

initializeDatabase().catch(console.error);

export * from "./schema";
