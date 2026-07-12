import { sqliteTable, text, real, integer } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  imageUrl: text('image_url').notNull().default(''),
  productUrl: text('product_url').notNull().default(''),
  averagePrice: real('average_price').notNull(),
  discountPercent: real('discount_percent').notNull().default(10),
  currentPrice: real('current_price'),
  lowestPriceSeen: real('lowest_price_seen'),
  status: text('status', { enum: ['watching', 'buying', 'purchased', 'paused', 'error'] }).notNull().default('watching'),
  autoBuyEnabled: integer('auto_buy_enabled', { mode: 'boolean' }).notNull().default(true),
  purchasedAt: text('purchased_at'),
  purchasedPrice: real('purchased_price'),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
});

export const priceHistory = sqliteTable('price_history', {
  id: integer('id', { mode: 'number' }).primaryKey({ autoIncrement: true }),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  price: real('price').notNull(),
  checkedAt: text('checked_at').notNull().default(sql`(datetime('now'))`),
});

export const purchaseHistory = sqliteTable('purchase_history', {
  id: integer('id', { mode: 'number' }).primaryKey({ autoIncrement: true }),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  pricePaid: real('price_paid').notNull(),
  purchasedAt: text('purchased_at').notNull().default(sql`(datetime('now'))`),
  status: text('status').notNull().default('success'),
  notes: text('notes'),
});

export const notifications = sqliteTable('notifications', {
  id: integer('id', { mode: 'number' }).primaryKey({ autoIncrement: true }),
  productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  price: real('price').notNull(),
  message: text('message').notNull(),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  read: integer('read', { mode: 'boolean' }).notNull().default(false),
});

export const settings = sqliteTable('settings', {
  id: integer('id', { mode: 'number' }).primaryKey({ autoIncrement: true }),
  pollingIntervalNormalMs: integer('polling_interval_normal_ms').notNull().default(1800000),
  pollingIntervalPromoMs: integer('polling_interval_promo_ms').notNull().default(300000),
  promoModeEnabled: integer('promo_mode_enabled', { mode: 'boolean' }).notNull().default(false),
  currency: text('currency').notNull().default('JPY'),
});

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type PriceHistory = typeof priceHistory.$inferSelect;
export type PurchaseHistory = typeof purchaseHistory.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Settings = typeof settings.$inferSelect;
