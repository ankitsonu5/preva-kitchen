import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { tooManyRequests } from '../router.js';

const GRAPH_ORIGIN = 'https://graph.instagram.com';
const FEED_CACHE_MS = 15 * 60 * 1000;
const FAILURE_RETRY_MS = 60 * 1000;
const STALE_CACHE_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12 * 1000;
const TOKEN_REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_REFRESH_RETRY_MS = 15 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 60;

let accessToken = '';
let tokenExpiresAt = 0;
let tokenFilePath = '';
let credentialsLoaded = false;
let credentialLoadError = false;
let credentialWarningLogged = false;
let feedRequest = null;
let tokenRefresh = null;
let nextTokenRefreshAttempt = 0;
let lastAttemptAt = 0;
let lastAttemptSucceeded = false;
let lastSuccessAt = 0;
let hasSuccessfulFetch = false;
let cachedItems = [];
const rateBuckets = new Map();

function isAllowedMediaUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowedHost = host === 'cdninstagram.com' ||
      host.endsWith('.cdninstagram.com') ||
      host === 'fbcdn.net' ||
      host.endsWith('.fbcdn.net');
    return url.protocol === 'https:' && !url.username && !url.password && allowedHost
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function isInstagramPermalink(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (host === 'instagram.com' || host.endsWith('.instagram.com'))
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function normalizeChild(raw) {
  const type = ['IMAGE', 'VIDEO'].includes(raw?.media_type) ? raw.media_type : '';
  const url = isAllowedMediaUrl(raw?.media_url);
  if (!type || !url) return null;
  return {
    type,
    url,
    thumbnail: isAllowedMediaUrl(raw?.thumbnail_url) || (type === 'IMAGE' ? url : '')
  };
}

export function normalizeInstagramMedia(raw) {
  if (!raw || !/^\d+$/.test(String(raw.id || ''))) return null;
  const type = ['IMAGE', 'VIDEO', 'CAROUSEL_ALBUM'].includes(raw.media_type)
    ? raw.media_type
    : '';
  const permalink = isInstagramPermalink(raw.permalink);
  if (!type || !permalink) return null;

  const children = Array.isArray(raw.children?.data)
    ? raw.children.data.slice(0, 10).map(normalizeChild).filter(Boolean)
    : [];
  const url = isAllowedMediaUrl(raw.media_url);
  const thumbnail = isAllowedMediaUrl(raw.thumbnail_url) || (type === 'IMAGE' ? url : '');
  if (type === 'CAROUSEL_ALBUM' ? children.length === 0 : !url) return null;

  const timestamp = typeof raw.timestamp === 'string' && Number.isFinite(Date.parse(raw.timestamp))
    ? new Date(raw.timestamp).toISOString()
    : '';

  return {
    id: String(raw.id),
    type,
    url,
    thumbnail,
    caption: typeof raw.caption === 'string' ? raw.caption.slice(0, 2400) : '',
    timestamp,
    permalink,
    children
  };
}

function parseExpiry(value) {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function tokenFileContent(data) {
  if (typeof data?.access_token !== 'string' || data.access_token.length < 20 || data.access_token.length > 4096) {
    throw new Error('Instagram token file has an invalid access token.');
  }
  const expiresAt = parseExpiry(data.expires_at);
  if (!expiresAt) throw new Error('Instagram token file has an invalid expiry.');
  return { token: data.access_token, expiresAt };
}

async function loadCredentials() {
  if (!credentialsLoaded) {
    credentialsLoaded = true;
    tokenFilePath = String(process.env.INSTAGRAM_TOKEN_FILE || '').trim()
      ? path.resolve(String(process.env.INSTAGRAM_TOKEN_FILE).trim())
      : '';

    if (tokenFilePath) {
      try {
        const file = await readFile(tokenFilePath, 'utf8');
        const credential = tokenFileContent(JSON.parse(file));
        accessToken = credential.token;
        tokenExpiresAt = credential.expiresAt;
      } catch {
        credentialLoadError = true;
        console.error('[instagram] The configured server-side token file could not be loaded.');
      }
    } else {
      accessToken = String(process.env.INSTAGRAM_ACCESS_TOKEN || '').trim();
      tokenExpiresAt = parseExpiry(process.env.INSTAGRAM_TOKEN_EXPIRES_AT);
    }
  }

  if (!credentialLoadError && !accessToken && !tokenFilePath) {
    accessToken = String(process.env.INSTAGRAM_ACCESS_TOKEN || '').trim();
    tokenExpiresAt = parseExpiry(process.env.INSTAGRAM_TOKEN_EXPIRES_AT);
  }

  if (accessToken && !tokenExpiresAt && !credentialWarningLogged) {
    credentialWarningLogged = true;
    console.warn('[instagram] Automatic token renewal needs INSTAGRAM_TOKEN_EXPIRES_AT or a token file with expires_at.');
  }

  return { accessToken, expiresAt: tokenExpiresAt, invalid: credentialLoadError };
}

async function requestWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function persistTokenFile(token, expiresAt) {
  if (!tokenFilePath) return;
  const directory = path.dirname(tokenFilePath);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporaryPath = `${tokenFilePath}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`;
  let handle;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    await handle.writeFile(JSON.stringify({
      access_token: token,
      expires_at: new Date(expiresAt).toISOString()
    }), 'utf8');
    await handle.sync();
    await handle.close();
    handle = null;
    await rename(temporaryPath, tokenFilePath);
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await unlink(temporaryPath).catch(() => {});
    throw error;
  }
}

async function renewTokenIfNeeded(now) {
  const credential = await loadCredentials();
  if (
    credential.invalid ||
    !credential.accessToken ||
    !credential.expiresAt ||
    credential.expiresAt - now > TOKEN_REFRESH_WINDOW_MS ||
    now < nextTokenRefreshAttempt
  ) return;

  if (!tokenRefresh) {
    tokenRefresh = (async () => {
      const url = new URL('/refresh_access_token', GRAPH_ORIGIN);
      url.searchParams.set('grant_type', 'ig_refresh_token');
      url.searchParams.set('access_token', credential.accessToken);
      const response = await requestWithTimeout(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Meta token renewal failed with HTTP ${response.status}.`);
      const data = await response.json();
      const renewedToken = typeof data?.access_token === 'string' ? data.access_token : '';
      const expiresIn = Number(data?.expires_in);
      if (renewedToken.length < 20 || renewedToken.length > 4096 || !Number.isFinite(expiresIn) || expiresIn <= 0) {
        throw new Error('Meta token renewal returned an invalid response.');
      }

      const renewedExpiry = Date.now() + expiresIn * 1000;
      accessToken = renewedToken;
      tokenExpiresAt = renewedExpiry;
      nextTokenRefreshAttempt = 0;
      try {
        await persistTokenFile(accessToken, tokenExpiresAt);
      } catch {
        console.error('[instagram] Token renewal succeeded but could not be saved to the configured token file.');
      }
    })().finally(() => {
      tokenRefresh = null;
    });
  }

  try {
    await tokenRefresh;
  } catch (error) {
    nextTokenRefreshAttempt = Date.now() + TOKEN_REFRESH_RETRY_MS;
    const failure = error?.name === 'AbortError'
      ? 'request timed out'
      : error?.message?.match(/HTTP \d+/)?.[0] || 'request failed';
    console.error(`[instagram] Official token renewal failed (${failure}).`);
  }
}

async function fetchLatestMedia(token) {
  const version = String(process.env.INSTAGRAM_GRAPH_VERSION || 'v25.0').trim();
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Instagram Graph API version is invalid.');

  const url = new URL(`/${version}/me/media`, GRAPH_ORIGIN);
  url.searchParams.set(
    'fields',
    'id,media_type,media_url,thumbnail_url,permalink,timestamp,caption,children{media_type,media_url,thumbnail_url}'
  );
  url.searchParams.set('limit', '15');
  const response = await requestWithTimeout(url, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`
    }
  });
  if (!response.ok) throw new Error(`Instagram Graph API returned HTTP ${response.status}.`);

  const data = await response.json();
  if (!Array.isArray(data?.data)) throw new Error('Instagram Graph API returned an invalid feed.');
  return data.data
    .map(normalizeInstagramMedia)
    .filter(Boolean)
    .sort((left, right) => (Date.parse(right.timestamp) || 0) - (Date.parse(left.timestamp) || 0));
}

function response(status, now) {
  const hasFreshCache = hasSuccessfulFetch && now - lastSuccessAt <= STALE_CACHE_MS;
  if (status === 'unavailable' && hasFreshCache) status = 'cached';
  return {
    items: hasFreshCache ? cachedItems : [],
    status,
    updatedAt: hasFreshCache ? new Date(lastSuccessAt).toISOString() : null
  };
}

export async function getInstagramFeed() {
  const now = Date.now();
  if (hasSuccessfulFetch && lastAttemptSucceeded && now - lastAttemptAt < FEED_CACHE_MS) {
    return response('live', now);
  }
  if (hasSuccessfulFetch && !lastAttemptSucceeded && now - lastAttemptAt < FAILURE_RETRY_MS) {
    return response('cached', now);
  }
  if (feedRequest) {
    await feedRequest;
    return response(lastAttemptSucceeded ? 'live' : 'unavailable', Date.now());
  }

  feedRequest = (async () => {
    const credential = await loadCredentials();
    if (credential.invalid || !credential.accessToken) {
      lastAttemptAt = Date.now();
      lastAttemptSucceeded = false;
      return;
    }

    await renewTokenIfNeeded(Date.now());
    try {
      cachedItems = await fetchLatestMedia(accessToken);
      lastSuccessAt = Date.now();
      lastAttemptAt = lastSuccessAt;
      hasSuccessfulFetch = true;
      lastAttemptSucceeded = true;
    } catch (error) {
      lastAttemptAt = Date.now();
      lastAttemptSucceeded = false;
      const failure = error?.name === 'AbortError'
        ? 'request timed out'
        : error?.message?.match(/HTTP \d+/)?.[0] || 'request failed';
      console.error(`[instagram] Feed request failed (${failure}).`);
    }
  })().finally(() => {
    feedRequest = null;
  });

  await feedRequest;
  return response(lastAttemptSucceeded ? 'live' : 'unavailable', Date.now());
}

export function enforceInstagramFeedRateLimit(ip) {
  const key = String(ip || 'unknown');
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((timestamp) => now - timestamp < RATE_WINDOW_MS);
  if (hits.length >= RATE_LIMIT) {
    throw tooManyRequests('Instagram feed request limit exceeded. Please try again later.');
  }
  if (!rateBuckets.has(key) && rateBuckets.size >= 10000) {
    rateBuckets.delete(rateBuckets.keys().next().value);
  }
  hits.push(now);
  rateBuckets.set(key, hits);
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, timestamps] of rateBuckets) {
    const fresh = timestamps.filter((timestamp) => now - timestamp < RATE_WINDOW_MS);
    if (fresh.length) rateBuckets.set(ip, fresh);
    else rateBuckets.delete(ip);
  }
}, 60 * 1000).unref();

setInterval(() => {
  renewTokenIfNeeded(Date.now()).catch(() => {
    console.error('[instagram] Scheduled token renewal could not be completed.');
  });
}, 24 * 60 * 60 * 1000).unref();
