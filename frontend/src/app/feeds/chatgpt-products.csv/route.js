import { cmsFetch } from '@/lib/cms';
import { createChatGPTProductCsv, prepareChatGPTProductFeed } from '@/lib/chatgpt-product-feed';

export const dynamic = 'force-dynamic';

export async function GET() {
  const liveProducts = await cmsFetch('/shop/products');
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction && !Array.isArray(liveProducts)) {
    return new Response('Product feed temporarily unavailable\r\n', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  }

  const rows = prepareChatGPTProductFeed(liveProducts, { isProduction });
  const csv = createChatGPTProductCsv(rows);

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
