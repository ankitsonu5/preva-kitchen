import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
delete process.env.INSTAGRAM_ACCESS_TOKEN;
delete process.env.INSTAGRAM_TOKEN_EXPIRES_AT;
delete process.env.INSTAGRAM_TOKEN_FILE;

const originalFetch = globalThis.fetch;
const originalNow = Date.now;
let now = Date.now();
Date.now = () => now;

const { dispatch } = await import('../src/index.js');
const { enforceInstagramFeedRateLimit } = await import('../src/lib/instagram-feed.js');

test('an unconfigured Instagram connection returns an explicit empty state', async () => {
  const response = await dispatch({ method: 'GET', path: '/preva-instagram', ip: 'feed-no-token' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { items: [], status: 'unavailable', updatedAt: null });
});

test('official API media is validated, token-renewed, cached, and never exposes the token', async () => {
  const originalToken = 'server-only-original-token-value';
  const renewedToken = 'server-only-renewed-token-value';
  process.env.INSTAGRAM_ACCESS_TOKEN = originalToken;
  process.env.INSTAGRAM_TOKEN_EXPIRES_AT = new Date(now + 6 * 24 * 60 * 60 * 1000).toISOString();

  let graphCalls = 0;
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/refresh_access_token') {
      assert.equal(url.origin, 'https://graph.instagram.com');
      assert.equal(url.searchParams.get('grant_type'), 'ig_refresh_token');
      assert.equal(url.searchParams.get('access_token'), originalToken);
      return {
        ok: true,
        json: async () => ({ access_token: renewedToken, expires_in: 60 * 24 * 60 * 60 })
      };
    }

    graphCalls += 1;
    assert.equal(url.origin, 'https://graph.instagram.com');
    assert.equal(url.pathname, '/v25.0/me/media');
    assert.equal(url.searchParams.get('limit'), '15');
    assert.equal(url.searchParams.get('access_token'), null);
    assert.equal(options.headers.Authorization, `Bearer ${renewedToken}`);
    return {
      ok: true,
      json: async () => ({
        data: [
          {
            id: '1001',
            media_type: 'IMAGE',
            media_url: 'https://scontent.cdninstagram.com/preva-image.jpg',
            thumbnail_url: 'https://scontent.cdninstagram.com/preva-image.jpg',
            permalink: 'https://www.instagram.com/p/preva-image/',
            timestamp: '2026-11-18T12:00:00+0000',
            caption: '<script>caption remains text</script>'
          },
          {
            id: '1002',
            media_type: 'VIDEO',
            media_url: 'https://video.cdninstagram.com/preva-reel.mp4',
            thumbnail_url: 'https://scontent.cdninstagram.com/preva-reel.jpg',
            permalink: 'https://www.instagram.com/reel/preva-reel/',
            timestamp: '2026-11-19T12:00:00+0000',
            caption: 'An actual Reel caption'
          },
          {
            id: '1003',
            media_type: 'CAROUSEL_ALBUM',
            permalink: 'https://www.instagram.com/p/preva-carousel/',
            timestamp: '2026-11-17T12:00:00+0000',
            children: {
              data: [
                {
                  media_type: 'IMAGE',
                  media_url: 'https://scontent.cdninstagram.com/preva-carousel.jpg'
                },
                {
                  media_type: 'VIDEO',
                  media_url: 'https://video.cdninstagram.com/preva-carousel.mp4',
                  thumbnail_url: 'https://scontent.cdninstagram.com/preva-carousel-video.jpg'
                }
              ]
            }
          },
          {
            id: '1004',
            media_type: 'IMAGE',
            media_url: 'https://attacker.example/post.jpg',
            permalink: 'https://www.instagram.com.attacker.example/p/fake/'
          }
        ]
      })
    };
  };

  const response = await dispatch({ method: 'GET', path: '/preva-instagram', ip: 'feed-live' });
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'live');
  assert.deepEqual(response.body.items.map((item) => item.id), ['1002', '1001', '1003']);
  assert.equal(response.body.items[0].type, 'VIDEO');
  assert.equal(response.body.items[2].children.length, 2);
  assert.equal(response.body.items[1].caption, '<script>caption remains text</script>');
  assert.equal(response.body.items.some((item) => item.permalink.includes('attacker')), false);
  assert.equal(JSON.stringify(response.body).includes(originalToken), false);
  assert.equal(JSON.stringify(response.body).includes(renewedToken), false);
  assert.equal(graphCalls, 1);

  const cachedResponse = await dispatch({ method: 'GET', path: '/preva-instagram', ip: 'feed-live' });
  assert.equal(cachedResponse.body.status, 'live');
  assert.equal(graphCalls, 1);

  now += 16 * 60 * 1000;
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/v25.0/me/media');
    assert.equal(options.headers.Authorization, `Bearer ${renewedToken}`);
    graphCalls += 1;
    return {
      ok: true,
      json: async () => ({
        data: [{
          id: '1005',
          media_type: 'IMAGE',
          media_url: 'https://scontent.cdninstagram.com/new-post.jpg',
          permalink: 'https://www.instagram.com/p/new-post/',
          timestamp: '2026-11-19T13:00:00+0000',
          caption: 'New post from the API'
        }]
      })
    };
  };
  const refreshedResponse = await dispatch({ method: 'GET', path: '/preva-instagram', ip: 'feed-live' });
  assert.equal(refreshedResponse.body.status, 'live');
  assert.deepEqual(refreshedResponse.body.items.map((item) => item.id), ['1005']);
  assert.equal(graphCalls, 2);

  now += 16 * 60 * 1000;
  globalThis.fetch = async () => {
    throw new Error('Instagram API unavailable');
  };
  const fallbackResponse = await dispatch({ method: 'GET', path: '/preva-instagram', ip: 'feed-live' });
  assert.equal(fallbackResponse.status, 200);
  assert.equal(fallbackResponse.body.status, 'cached');
  assert.deepEqual(fallbackResponse.body.items.map((item) => item.id), ['1005']);
});

test('the public Instagram endpoint enforces a per-client request limit', async () => {
  for (let index = 0; index < 60; index += 1) {
    enforceInstagramFeedRateLimit('feed-rate-limit');
  }
  assert.throws(
    () => enforceInstagramFeedRateLimit('feed-rate-limit'),
    (error) => error.status === 429
  );
});

test.after(() => {
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
});
