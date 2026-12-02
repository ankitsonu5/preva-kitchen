import { describe, expect, it } from 'vitest';
import {
  CHATGPT_FEED_HEADERS,
  createChatGPTProductCsv,
  prepareChatGPTProductFeed
} from '../../src/lib/chatgpt-product-feed.js';
import { FALLBACK_PRODUCTS } from '../../src/data/fallbackMenu.js';

describe('ChatGPT product feed', () => {
  it('creates one stable, unique row per eligible fallback menu item', () => {
    const rows = prepareChatGPTProductFeed(FALLBACK_PRODUCTS, { isProduction: false });
    expect(rows.length).toBeGreaterThan(30);
    expect(new Set(rows.map((row) => row.item_id)).size).toBe(rows.length);

    const csv = createChatGPTProductCsv(rows);
    expect(csv.startsWith(CHATGPT_FEED_HEADERS.join(','))).toBe(true);
    expect(csv).toContain('"[""US""]"');
  });

  it('uses known availability and absolute HTTPS URLs', () => {
    const rows = prepareChatGPTProductFeed(FALLBACK_PRODUCTS, { isProduction: false });
    for (const row of rows) {
      expect(['in_stock', 'out_of_stock', 'pre_order', 'backorder', 'unknown']).toContain(row.availability);
      expect(row.url).toMatch(/^https:\/\/prevakitchen\.com\/menu\//);
      expect(row.image_url).toMatch(/^https:\/\/prevakitchen\.com\/asset\//);
      expect(row.price).toMatch(/^\d+\.\d{2} USD$/);
    }
  });

  it('marks unavailable live products out of stock and excludes non-orderable products', () => {
    const rows = prepareChatGPTProductFeed([
      { id: '1', slug: 'available-item', name: 'Available', category: 'Sides', priceCents: 500, available: true, orderable: true, image: '/asset/test.webp' },
      { id: '2', slug: 'sold-out', name: 'Sold Out', category: 'Sides', priceCents: 500, available: false, orderable: true, image: '/asset/test.webp' },
      { id: '3', slug: 'not-orderable', name: 'Not Orderable', category: 'Sides', priceCents: 500, available: true, orderable: false, image: '/asset/test.webp' }
    ], { isProduction: true });

    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.title === 'Sold Out').availability).toBe('out_of_stock');
  });

  it('rejects duplicate item IDs', () => {
    expect(() => createChatGPTProductCsv([
      { ...prepareChatGPTProductFeed(FALLBACK_PRODUCTS, { isProduction: false })[0] },
      { ...prepareChatGPTProductFeed(FALLBACK_PRODUCTS, { isProduction: false })[0] }
    ])).toThrow(/Duplicate ChatGPT feed item_id/);
  });
});
