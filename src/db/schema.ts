import { boolean, customType, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const gifts = pgTable('gifts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  estimatedPrice: text('estimated_price'),
  imageURL: text('image_url'),
  purchaseURL: text('purchase_url'),
  tags: text('tags').array().notNull().default([]),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  isClaimable: boolean('is_claimable').notNull().default(false),
  isClaimed: boolean('is_claimed').notNull().default(false),
});

export type Gift = typeof gifts.$inferSelect;

const bytea = customType<{
  data: Buffer;
  driverData: Buffer | Uint8Array | string;
}>({
  dataType() {
    return 'bytea';
  },
  toDriver(value: Buffer) {
    return value;
  },
  fromDriver(value: Buffer | Uint8Array | string): Buffer {
    if (Buffer.isBuffer(value)) {
      return value;
    }
    if (value instanceof Uint8Array) {
      return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    }
    if (typeof value === 'string' && value.startsWith('\\x')) {
      return Buffer.from(value.slice(2), 'hex');
    }
    return Buffer.from(value);
  },
});

export const giftImages = pgTable('gift_images', {
  id: text('id').primaryKey(),
  contentType: text('content_type').notNull(),
  data: bytea('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type GiftImageRecord = typeof giftImages.$inferSelect;
