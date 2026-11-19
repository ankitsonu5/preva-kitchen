import { get, result } from '../router.js';
import { enforceInstagramFeedRateLimit, getInstagramFeed } from '../lib/instagram-feed.js';

get('/preva-instagram', async ({ ip }) => {
  enforceInstagramFeedRateLimit(ip);
  const feed = await getInstagramFeed();
  return result(feed, {
    headers: {
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      'X-Content-Type-Options': 'nosniff'
    }
  });
});
