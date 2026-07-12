import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';
import path from 'path';
import fs from 'fs';

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'app.db');
const sqlite = new Database(dbPath);

sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });

export function initDb() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      product_url TEXT NOT NULL DEFAULT '',
      average_price REAL NOT NULL,
      discount_percent REAL NOT NULL DEFAULT 10,
      current_price REAL,
      lowest_price_seen REAL,
      status TEXT NOT NULL DEFAULT 'watching',
      auto_buy_enabled INTEGER NOT NULL DEFAULT 1,
      purchased_at TEXT,
      purchased_price REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      price REAL NOT NULL,
      checked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      price_paid REAL NOT NULL,
      purchased_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'success',
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      price REAL NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      read INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      polling_interval_normal_ms INTEGER NOT NULL DEFAULT 1800000,
      polling_interval_promo_ms INTEGER NOT NULL DEFAULT 300000,
      promo_mode_enabled INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'JPY'
    );

    INSERT OR IGNORE INTO settings (id) VALUES (1);
  `);

  // Migrate old column names (polling_interval_normal_minutes -> polling_interval_normal_ms)
  const cols = (sqlite.prepare("PRAGMA table_info(settings)").all() as { name: string }[]).map(
    (c) => c.name
  );
  if (cols.includes('polling_interval_normal_minutes') && !cols.includes('polling_interval_normal_ms')) {
    sqlite.exec(`
      ALTER TABLE settings RENAME COLUMN polling_interval_normal_minutes TO polling_interval_normal_ms;
    `);
    // Convert stored minutes values to ms
    sqlite.exec(`UPDATE settings SET polling_interval_normal_ms = polling_interval_normal_ms * 60000;`);
  }
  if (cols.includes('polling_interval_promo_minutes') && !cols.includes('polling_interval_promo_ms')) {
    sqlite.exec(`
      ALTER TABLE settings RENAME COLUMN polling_interval_promo_minutes TO polling_interval_promo_ms;
    `);
    sqlite.exec(`UPDATE settings SET polling_interval_promo_ms = polling_interval_promo_ms * 60000;`);
  }
}

