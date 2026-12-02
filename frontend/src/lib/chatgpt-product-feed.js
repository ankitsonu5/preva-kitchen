import { FALLBACK_PRODUCTS, OFFICIAL_MENU_ADDITIONS } from '@/data/fallbackMenu';
import { withoutRemovedMenuProducts, getMenuCustomization, getMenuPriceCents, normalizeMenuSelection, getMenuProductDescription } from '@/lib/menu-options';
import { withoutLegacyDuplicates, canonicalMenuSlug } from '@/lib/legacy-dish-slugs';
import { canonicalUrl } from '@/lib/site-url';
import { dishImage } from '@/lib/dish-images';

export const CHATGPT_FEED_HEADERS = [
  'item_id',
  'title',
  'description',
  'url',
  'brand',
  'seller_name',
  'image_url',
  'availability',
  'price',
  'target_countries',
  'store_country',
  'product_category',
  'seller_url',
  'is_eligible_search',
  'is_eligible_checkout',
  'group_id',
  'listing_has_variations',
  'variant_dict',
  'offer_id'
];

function absoluteUrl(value) {
  if (!value) return '';
  try {
    return new URL(value, `${canonicalUrl('/').replace(/\/$/, '')}/`).toString();
  } catch {
    return '';
  }
}

function moneyCents(cents) {
  return `${(Math.max(0, Number(cents) || 0) / 100).toFixed(2)} USD`;
}

function availability(product) {
  if (typeof product?.available === 'boolean') {
    return product.available ? 'in_stock' : 'out_of_stock';
  }
  if (typeof product?.stockRemaining === 'number') {
    return product.stockRemaining > 0 ? 'in_stock' : 'out_of_stock';
  }
  return 'unknown';
}

function categoryPath(category) {
  const value = String(category || 'Restaurant Menu').trim();
  return `Food & Dining > Prepared Foods > ${value}`;
}

function stableItemId(slug) {
  return `PREVA-${String(slug || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function getFallbackProducts(isProduction) {
  if (isProduction) return [];
  return withoutRemovedMenuProducts(withoutLegacyDuplicates([
    ...FALLBACK_PRODUCTS,
    ...OFFICIAL_MENU_ADDITIONS
  ]));
}

export function prepareChatGPTProductFeed(liveProducts, { isProduction = process.env.NODE_ENV === 'production' } = {}) {
  const hasLiveMenu = Array.isArray(liveProducts) && liveProducts.length > 0;
  const source = hasLiveMenu
    ? liveProducts
    : getFallbackProducts(isProduction);

  const deduplicated = new Map();
  for (const product of withoutRemovedMenuProducts(withoutLegacyDuplicates(source))) {
    const slug = canonicalMenuSlug(product?.slug);
    if (slug && !deduplicated.has(slug)) deduplicated.set(slug, { ...product, slug });
  }

  const products = [...deduplicated.values()]
    .filter((product) => product?.orderable !== false)
    .filter((product) => product?.slug || product?.id);

  const parentVariantSlugs = new Set();
  for (const product of products) {
    const config = getMenuCustomization(product.slug, product);
    if (config?.isWings) continue;
    if (config && config.groups?.some((group) => group.options?.some((option) => option.routeSlug))) {
      for (const group of config.groups) {
        for (const option of group.options) {
          if (option.routeSlug) parentVariantSlugs.add(option.routeSlug);
        }
      }
    }
  }

  const rows = [];
  for (const product of products) {
    const canonicalSlug = canonicalMenuSlug(product.slug);
    if (!canonicalSlug) continue;

    // Prefer the parent listing for purchasable variants and omit standalone
    // rows that represent only selected variants of that parent.
    if (parentVariantSlugs.has(canonicalSlug) && products.some((item) => {
      const config = getMenuCustomization(item.slug, item);
      return config && !config.isWings && config.groups?.some((group) =>
        group.options?.some((option) => option.routeSlug === canonicalSlug)
      );
    })) continue;

    const config = getMenuCustomization(canonicalSlug, product);
    const isGenuineVariantProduct = config
      && !config.isWings
      && (
        canonicalSlug === 'preva-quesadillas'
        || canonicalSlug === 'preva-double-smash-burger'
        || canonicalSlug === 'rasta-pasta'
      );

    if (isGenuineVariantProduct) {
      for (const group of config.groups) {
        for (const option of group.options) {
          if (!option.routeSlug && !option.id) continue;
          const selection = { [group.queryKey]: option.id };
          const priceCents = getMenuPriceCents(config, selection);
          const optionSlug = option.routeSlug || `${canonicalSlug}-${option.id}`;
          const titleName = option.productName
            ? `${option.productName}${option.productNameSuffix ? ` ${option.productNameSuffix}` : ''}`
            : `${product.name}${option.label ? ` - ${option.label}` : ''}`;
          rows.push(makeRow({
            itemId: `${stableItemId(canonicalSlug)}-${option.id}`,
            title: titleName,
            description: getMenuProductDescription(product),
            url: `/menu/${encodeURIComponent(optionSlug)}`,
            image: option.image || dishImage(product),
            priceCents,
            availability: availability(product),
            category: product.category,
            groupId: stableItemId(canonicalSlug),
            variations: true,
            variantDict: { [group.label]: option.label }
          }));
        }
      }
      continue;
    }

    const priceCents = getMenuCustomization(canonicalSlug, product)
      ? getMenuPriceCents(getMenuCustomization(canonicalSlug, product), normalizeMenuSelection(getMenuCustomization(canonicalSlug, product), {}, canonicalSlug))
      : (Number.isInteger(product.priceCents)
        ? product.priceCents
        : Math.round(Number.parseFloat(String(product.price || '').replace(/[^\d.]/g, '')) * 100));

    rows.push(makeRow({
      itemId: stableItemId(canonicalSlug),
      title: String(product.name || '').trim(),
      description: getMenuProductDescription(product),
      url: `/menu/${encodeURIComponent(canonicalSlug)}`,
      image: dishImage(product),
      priceCents,
      availability: availability(product),
      category: product.category
    }));
  }

  return rows;
}

function makeRow({
  itemId,
  title,
  description,
  url,
  image,
  priceCents,
  availability: stock,
  category,
  groupId,
  variations = false,
  variantDict
}) {
  return {
    item_id: itemId,
    title: String(title || '').trim(),
    description: String(description || '').trim(),
    url: absoluteUrl(url),
    brand: 'PREVA Kitchen',
    seller_name: 'PREVA Kitchen',
    image_url: absoluteUrl(image),
    availability: stock,
    price: moneyCents(priceCents),
    target_countries: '["US"]',
    store_country: 'US',
    product_category: categoryPath(category),
    seller_url: 'https://prevakitchen.com/',
    is_eligible_search: 'true',
    is_eligible_checkout: 'false',
    group_id: groupId || '',
    listing_has_variations: variations ? 'true' : '',
    variant_dict: variations ? JSON.stringify(variantDict) : '',
    offer_id: itemId
  };
}

export function createChatGPTProductCsv(rows) {
  const unique = new Set();
  for (const row of rows) {
    if (unique.has(row.item_id)) throw new Error(`Duplicate ChatGPT feed item_id: ${row.item_id}`);
    unique.add(row.item_id);
  }

  const header = CHATGPT_FEED_HEADERS.join(',');
  const body = rows.map((row) => CHATGPT_FEED_HEADERS
    .map((field) => csvEscape(row[field]))
    .join(','));
  return `${header}\r\n${body.join('\r\n')}${body.length ? '\r\n' : ''}`;
}
