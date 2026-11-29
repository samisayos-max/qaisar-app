import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { db } from './db.ts';

export interface TvChannelItem {
  id: string;
  dbId?: number;
  name: string;
  category: string;
  categoryLabel: string;
  language: 'ara' | 'global';
  country: string;
  quality: string;
  logoUrl: string;
  streamUrl: string;
  requiresProxy: boolean;
  isFeatured: boolean;
  isCustom: boolean;
}

interface InternalChannelEntry extends TvChannelItem {
  httpReferrer: string;
  httpUserAgent: string;
}

const ARABIC_PLAYLIST_URL = 'https://iptv-org.github.io/iptv/languages/ara.m3u';
const GLOBAL_PLAYLIST_URL = 'https://iptv-org.github.io/iptv/index.m3u';
const CACHE_TTL_MS = 30 * 60 * 1000;

const BLOCKED_GROUP_REGEX = /(xxx|adult|porn|erotic|18\+)/i;

const CATEGORY_MAP: Array<{ match: RegExp; key: string; label: string }> = [
  { match: /sport|football|soccer|كرة|رياض/i, key: 'sports', label: 'رياضة' },
  { match: /news|أخبار|إخبار|اخبار/i, key: 'news', label: 'أخبار' },
  { match: /movie|film|cinema|أفلام|افلام|سينما/i, key: 'movies', label: 'أفلام' },
  { match: /series|drama|مسلسل|دراما/i, key: 'series', label: 'مسلسلات ودراما' },
  { match: /kid|child|cartoon|animation|أطفال|اطفال|كارتون/i, key: 'kids', label: 'أطفال' },
  { match: /document|science|nature|history|وثائق/i, key: 'documentary', label: 'وثائقيات' },
  { match: /relig|quran|islam|christian|دين|قرآن|اسلام/i, key: 'religious', label: 'دينية' },
  { match: /music|song|أغاني|موسيقى/i, key: 'music', label: 'موسيقى' },
  { match: /business|econom|finance|اقتصاد|أعمال/i, key: 'business', label: 'اقتصاد وأعمال' },
  { match: /educat|cultur|تعليم|ثقاف/i, key: 'education', label: 'تعليم وثقافة' },
  { match: /entertain|family|comedy|lifestyle|منوع|ترفيه|عائل/i, key: 'entertainment', label: 'منوعات وترفيه' },
];

export const TV_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'كل التصنيفات' },
  { key: 'news', label: 'أخبار' },
  { key: 'sports', label: 'رياضة' },
  { key: 'movies', label: 'أفلام' },
  { key: 'series', label: 'مسلسلات ودراما' },
  { key: 'kids', label: 'أطفال' },
  { key: 'documentary', label: 'وثائقيات' },
  { key: 'religious', label: 'دينية' },
  { key: 'music', label: 'موسيقى' },
  { key: 'entertainment', label: 'منوعات وترفيه' },
  { key: 'business', label: 'اقتصاد وأعمال' },
  { key: 'education', label: 'تعليم وثقافة' },
  { key: 'general', label: 'عامة' },
];

function normalizeCategory(rawGroup: string): { key: string; label: string } {
  const first = rawGroup.split(';')[0]?.trim() || '';
  for (const item of CATEGORY_MAP) {
    if (item.match.test(rawGroup)) {
      return { key: item.key, label: item.label };
    }
  }
  if (!first || /undefined/i.test(first)) {
    return { key: 'general', label: 'عامة' };
  }
  return { key: 'general', label: 'عامة' };
}

function makeChannelId(streamUrl: string): string {
  return crypto.createHash('sha1').update(streamUrl).digest('hex').slice(0, 16);
}

function extractAttr(line: string, attr: string): string {
  const re = new RegExp(`${attr}="([^"]*)"`, 'i');
  const m = line.match(re);
  return m ? m[1].trim() : '';
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (/^fe[89ab]/i.test(normalized)) return true;
    if (normalized.startsWith('ff')) return true;
    return false;
  }
  return true;
}

const DNS_CACHE_TTL_MS = 120 * 1000;
const dnsSafetyCache = new Map<string, { safe: boolean; reason?: string; expiresAt: number }>();

export async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('رابط البث غير صالح.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('يُسمح فقط ببروتوكول HTTP أو HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.lan')
  ) {
    throw new Error('نطاق البث غير مسموح به.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('عنوان الخادم الداخلي غير مسموح به.');
    }
    return parsed;
  }

  const now = Date.now();
  const cachedDns = dnsSafetyCache.get(host);
  if (cachedDns && cachedDns.expiresAt > now) {
    if (!cachedDns.safe) {
      throw new Error(cachedDns.reason || 'عنوان الخادم المحجوز غير مسموح به.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved || resolved.length === 0) {
    throw new Error('تعذر حل نطاق البث الفضائي.');
  }
  for (const addr of resolved) {
    if (isPrivateOrReservedIp(addr.address)) {
      if (dnsSafetyCache.size > 5000) {
        const firstKey = dnsSafetyCache.keys().next().value;
        if (firstKey) dnsSafetyCache.delete(firstKey);
      }
      dnsSafetyCache.set(host, {
        safe: false,
        reason: 'عنوان الخادم المحجوز غير مسموح به.',
        expiresAt: now + 30_000,
      });
      throw new Error('عنوان الخادم المحجوز غير مسموح به.');
    }
  }

  if (dnsSafetyCache.size > 5000) {
    const firstKey = dnsSafetyCache.keys().next().value;
    if (firstKey) dnsSafetyCache.delete(firstKey);
  }
  dnsSafetyCache.set(host, { safe: true, expiresAt: now + DNS_CACHE_TTL_MS });
  return parsed;
}

export function isBasicSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.lan')
    ) {
      return false;
    }
    if (net.isIP(host) && isPrivateOrReservedIp(host)) return false;
    return true;
  } catch {
    return false;
  }
}

function parseM3uContent(
  rawText: string,
  language: 'ara' | 'global'
): InternalChannelEntry[] {
  const lines = rawText.split(/\r?\n/);
  const result: InternalChannelEntry[] = [];

  let pendingInfo = '';
  let pendingReferrer = '';
  let pendingUserAgent = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      pendingInfo = line;
      pendingReferrer = extractAttr(line, 'http-referrer');
      pendingUserAgent = extractAttr(line, 'http-user-agent');
      continue;
    }

    if (line.startsWith('#EXTVLCOPT:')) {
      const opt = line.slice('#EXTVLCOPT:'.length).trim();
      if (opt.toLowerCase().startsWith('http-referrer=')) {
        pendingReferrer = opt.slice('http-referrer='.length).trim();
      } else if (opt.toLowerCase().startsWith('http-user-agent=')) {
        pendingUserAgent = opt.slice('http-user-agent='.length).trim();
      }
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    if (pendingInfo && isBasicSafeHttpUrl(line)) {
      const groupTitle = extractAttr(pendingInfo, 'group-title');
      if (BLOCKED_GROUP_REGEX.test(groupTitle)) {
        pendingInfo = '';
        pendingReferrer = '';
        pendingUserAgent = '';
        continue;
      }

      const tvgId = extractAttr(pendingInfo, 'tvg-id');
      const logoUrl = extractAttr(pendingInfo, 'tvg-logo');
      const commaIdx = pendingInfo.lastIndexOf(',');
      const rawName = commaIdx >= 0 ? pendingInfo.slice(commaIdx + 1).trim() : '';

      if (rawName && !/\[Not 24\/7\]/i.test(rawName)) {
        const qualityMatch = rawName.match(/(?:\(|\[|\b)(4K|UHD|FHD|HD|\d{3,4}p)(?:\)|\]|\b)/i);
        const quality = qualityMatch ? qualityMatch[1].toUpperCase() : '';
        const cleanName = rawName
          .replace(/\[Geo-blocked\]/gi, '')
          .replace(/\(\d{3,4}p\)/gi, '')
          .trim();

        const countryMatch = tvgId.match(/\.([a-z]{2})(?:@|$)/i);
        const country = countryMatch ? countryMatch[1].toUpperCase() : '';
        const { key: catKey, label: catLabel } = normalizeCategory(groupTitle);
        const safeLogo = isBasicSafeHttpUrl(logoUrl) ? logoUrl : '';
        const isHttpStream = line.toLowerCase().startsWith('http://');

        result.push({
          id: makeChannelId(line),
          name: cleanName || rawName,
          category: catKey,
          categoryLabel: catLabel,
          language,
          country,
          quality,
          logoUrl: safeLogo,
          streamUrl: line,
          requiresProxy: isHttpStream || Boolean(pendingReferrer) || Boolean(pendingUserAgent),
          isFeatured: false,
          isCustom: false,
          httpReferrer: pendingReferrer,
          httpUserAgent: pendingUserAgent,
        });
      }
    }

    pendingInfo = '';
    pendingReferrer = '';
    pendingUserAgent = '';
  }

  return result;
}

// In-memory directory cache + SSRF host allowlist
let cachedRemoteChannels: InternalChannelEntry[] = [];
let cachedMergedCatalog: InternalChannelEntry[] = [];
let catalogDirty = true;
let lastFetchAttemptAt = 0;
let lastSuccessFetchAt = 0;
let inflightRefresh: Promise<void> | null = null;

const allowedStreamHosts = new Set<string>();
const channelById = new Map<string, InternalChannelEntry>();

export function invalidateTvCatalogCache(): void {
  catalogDirty = true;
}

function registerAllowedHost(hostname: string): void {
  const clean = hostname.toLowerCase().trim();
  if (!clean) return;
  if (allowedStreamHosts.size > 20000) {
    const first = allowedStreamHosts.values().next().value;
    if (first) allowedStreamHosts.delete(first);
  }
  allowedStreamHosts.add(clean);
}

function getDbChannels(): InternalChannelEntry[] {
  const rows = db
    .prepare(
      `SELECT id, name, category, language, country, logo_url, stream_url, http_referrer, http_user_agent, is_featured, is_active, sort_order
       FROM tv_channels
       WHERE is_active = 1
       ORDER BY is_featured DESC, sort_order ASC, id DESC`
    )
    .all() as Array<{
    id: number;
    name: string;
    category: string;
    language: string;
    country: string;
    logo_url: string;
    stream_url: string;
    http_referrer: string;
    http_user_agent: string;
    is_featured: number;
  }>;

  return rows
    .filter((r) => isBasicSafeHttpUrl(r.stream_url))
    .map((r) => {
      const cat = normalizeCategory(r.category);
      const id = makeChannelId(r.stream_url);
      return {
        id,
        dbId: r.id,
        name: r.name,
        category: TV_CATEGORIES.some((c) => c.key === r.category) ? r.category : cat.key,
        categoryLabel:
          TV_CATEGORIES.find((c) => c.key === r.category)?.label || cat.label,
        language: r.language === 'global' ? 'global' : 'ara',
        country: r.country || '',
        quality: 'HD',
        logoUrl: isBasicSafeHttpUrl(r.logo_url) ? r.logo_url : '',
        streamUrl: r.stream_url,
        requiresProxy:
          r.stream_url.toLowerCase().startsWith('http://') ||
          Boolean(r.http_referrer) ||
          Boolean(r.http_user_agent),
        isFeatured: r.is_featured === 1,
        isCustom: r.is_featured === 0,
        httpReferrer: r.http_referrer || '',
        httpUserAgent: r.http_user_agent || '',
      };
    });
}

function channelSpeedScore(ch: InternalChannelEntry): number {
  let score = 0;
  if (!ch.requiresProxy && ch.streamUrl.toLowerCase().startsWith('https://')) score += 4;
  if (isHighQualityChannel(ch)) score += 2;
  if (ch.logoUrl) score += 1;
  return score;
}

function ensureCatalogIndices(): InternalChannelEntry[] {
  if (!catalogDirty && cachedMergedCatalog.length > 0) {
    return cachedMergedCatalog;
  }

  const dbList = getDbChannels();
  const merged: InternalChannelEntry[] = [];
  const seenUrls = new Set<string>();
  channelById.clear();

  const sortedRemote =
    cachedRemoteChannels.length > 0
      ? [...cachedRemoteChannels].sort((a, b) => channelSpeedScore(b) - channelSpeedScore(a))
      : [];

  for (const item of [...dbList, ...sortedRemote]) {
    const urlKey = item.streamUrl.trim();
    if (seenUrls.has(urlKey)) continue;
    seenUrls.add(urlKey);
    merged.push(item);
    channelById.set(item.id, item);
    try {
      registerAllowedHost(new URL(item.streamUrl).hostname);
    } catch {
      // ignore invalid
    }
  }
  cachedMergedCatalog = merged;
  catalogDirty = false;
  return merged;
}

async function fetchPlaylistText(url: string, timeoutMs = 10000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CaesarTV/1.0',
        Accept: '*/*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshTvCatalog(force = false): Promise<void> {
  const now = Date.now();
  const emptyRetryWindowMs = 15 * 1000;
  if (!force) {
    if (cachedRemoteChannels.length > 0 && now - lastFetchAttemptAt < CACHE_TTL_MS) {
      return;
    }
    if (cachedRemoteChannels.length === 0 && now - lastFetchAttemptAt < emptyRetryWindowMs) {
      return;
    }
  }
  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    lastFetchAttemptAt = Date.now();
    try {
      const [araRes, globalRes] = await Promise.allSettled([
        fetchPlaylistText(ARABIC_PLAYLIST_URL, 8000),
        fetchPlaylistText(GLOBAL_PLAYLIST_URL, 12000),
      ]);

      const parsedAra =
        araRes.status === 'fulfilled' ? parseM3uContent(araRes.value, 'ara') : [];
      const parsedGlobal =
        globalRes.status === 'fulfilled' ? parseM3uContent(globalRes.value, 'global') : [];

      if (parsedAra.length > 0 || parsedGlobal.length > 0) {
        const combined: InternalChannelEntry[] = [];
        const seen = new Set<string>();
        for (const ch of [...parsedAra, ...parsedGlobal]) {
          if (seen.has(ch.streamUrl)) continue;
          seen.add(ch.streamUrl);
          combined.push(ch);
        }
        cachedRemoteChannels = combined;
        lastSuccessFetchAt = Date.now();
        catalogDirty = true;
      }
    } catch {
      // Keep stale cache or DB fallback gracefully
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

function isHighQualityChannel(ch: InternalChannelEntry): boolean {
  if (ch.isFeatured) return true;
  const q = (ch.quality || '').toUpperCase();
  if (q === '4K' || q === 'UHD' || q === 'FHD' || q === 'HD' || q === '1080P' || q === '720P') {
    return true;
  }
  const num = Number.parseInt(q.replace(/\D/g, ''), 10);
  if (Number.isFinite(num) && num >= 720) return true;
  return /\b(HD|FHD|UHD|4K|1080p|720p)\b/i.test(ch.name);
}

export async function queryTvChannels(params: {
  scope?: string;
  category?: string;
  quality?: string;
  q?: string;
  page?: number;
  limit?: number;
  forceRefresh?: boolean;
}): Promise<{
  channels: TvChannelItem[];
  total: number;
  page: number;
  totalPages: number;
  countsByScope: { arabic: number; all: number; featured: number };
  countsByCategory: Record<string, number>;
  lastUpdatedAt: string | null;
}> {
  if (params.forceRefresh) {
    await refreshTvCatalog(true);
  } else if (cachedRemoteChannels.length === 0) {
    await refreshTvCatalog(false);
  } else if (Date.now() - lastFetchAttemptAt >= CACHE_TTL_MS) {
    void refreshTvCatalog(false);
  }

  const allChannels = ensureCatalogIndices();

  const arabicList = allChannels.filter((c) => c.language === 'ara');
  const featuredList = allChannels.filter((c) => c.isFeatured || c.isCustom);

  const scope = params.scope === 'all' || params.scope === 'featured' ? params.scope : 'arabic';
  const scopeBase =
    scope === 'all' ? allChannels : scope === 'featured' ? featuredList : arabicList;

  const qualityMode = params.quality === 'hd' ? 'hd' : 'all';
  const qualityBase =
    qualityMode === 'hd' ? scopeBase.filter((c) => isHighQualityChannel(c)) : scopeBase;

  const countsByCategory: Record<string, number> = { all: qualityBase.length };
  for (const ch of qualityBase) {
    countsByCategory[ch.category] = (countsByCategory[ch.category] ?? 0) + 1;
  }

  const catFilter = params.category && params.category !== 'all' ? params.category : '';
  const query = (params.q || '').trim().toLowerCase();

  let filtered = qualityBase;
  if (catFilter) {
    filtered = filtered.filter((c) => c.category === catFilter);
  }
  if (query) {
    filtered = filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.categoryLabel.toLowerCase().includes(query) ||
        c.country.toLowerCase().includes(query)
    );
  }

  const limit = Math.min(Math.max(params.limit ?? 120, 12), 300);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(params.page ?? 1, 1), totalPages);
  const start = (page - 1) * limit;
  const paged = filtered.slice(start, start + limit).map(({ httpReferrer: _r, httpUserAgent: _u, ...pub }) => pub);

  return {
    channels: paged,
    total,
    page,
    totalPages,
    countsByScope: {
      arabic: arabicList.length,
      all: allChannels.length,
      featured: featuredList.length,
    },
    countsByCategory,
    lastUpdatedAt: lastSuccessFetchAt ? new Date(lastSuccessFetchAt).toISOString() : null,
  };
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop < 5; hop++) {
    const safeUrl = await assertSafePublicHttpUrl(currentUrl);
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal,
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return { response: res, finalUrl: safeUrl.toString() };
      }
      const nextUrl = new URL(location, safeUrl);
      await assertSafePublicHttpUrl(nextUrl.toString());
      registerAllowedHost(nextUrl.hostname);
      currentUrl = nextUrl.toString();
      continue;
    }

    return { response: res, finalUrl: safeUrl.toString() };
  }
  throw new Error('عدد التحويلات في رابط البث تجاوز الحد المسموح.');
}

function rewriteManifestLineUrls(
  manifestText: string,
  baseUrl: string,
  channelId: string
): string {
  const buildProxyUrl = (rawTarget: string): string => {
    try {
      const resolved = new URL(rawTarget, baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return rawTarget;
      const host = resolved.hostname.toLowerCase();
      if (net.isIP(host) && isPrivateOrReservedIp(host)) return rawTarget;
      registerAllowedHost(host);
      const q = new URLSearchParams({ url: resolved.toString() });
      if (channelId) q.set('ch', channelId);
      return `/api/tv/proxy?${q.toString()}`;
    } catch {
      return rawTarget;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((rawLine) => {
      const trimmed = rawLine.trim();
      if (!trimmed) return rawLine;

      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." inside #EXT-X-KEY, #EXT-X-MEDIA, #EXT-X-MAP, #EXT-X-I-FRAME-STREAM-INF
        return rawLine.replace(/URI="([^"]+)"/gi, (_m, uriValue: string) => {
          return `URI="${buildProxyUrl(uriValue)}"`;
        });
      }

      return buildProxyUrl(trimmed);
    })
    .join('\n');
}

const MANIFEST_MICRO_CACHE_TTL_MS = 1200;
const manifestMicroCache = new Map<string, { body: string; expiresAt: number }>();

export async function handleTvStreamProxy(req: Request, res: Response): Promise<void> {
  const targetRaw = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const channelId = typeof req.query.ch === 'string' ? req.query.ch.trim() : '';

  if (!targetRaw) {
    res.status(400).json({ error: 'يرجى تحديد رابط البث.' });
    return;
  }

  try {
    if (cachedRemoteChannels.length === 0) {
      await refreshTvCatalog(false);
    }
    ensureCatalogIndices();

    const parsedTarget = await assertSafePublicHttpUrl(targetRaw);
    const targetHost = parsedTarget.hostname.toLowerCase();

    if (!allowedStreamHosts.has(targetHost)) {
      res.status(403).json({ error: 'مصدر البث غير مدرج ضمن القنوات المعتمدة.' });
      return;
    }

    const cacheKey = `${channelId}::${parsedTarget.toString()}`;
    const isLikelyManifestUrl = parsedTarget.pathname.toLowerCase().includes('.m3u8');
    if (isLikelyManifestUrl) {
      const cached = manifestMicroCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(cached.body);
        return;
      }
    }

    const channel = channelId ? channelById.get(channelId) : undefined;
    const upstreamHeaders: Record<string, string> = {
      'User-Agent':
        channel?.httpUserAgent ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      Accept: '*/*',
      Connection: 'keep-alive',
    };
    if (channel?.httpReferrer) {
      upstreamHeaders.Referer = channel.httpReferrer;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), isLikelyManifestUrl ? 7000 : 12000);
    res.on('close', () => {
      clearTimeout(timeout);
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    const { response: upstream, finalUrl } = await fetchWithSafeRedirects(
      parsedTarget.toString(),
      upstreamHeaders,
      controller.signal
    );

    if (!upstream.ok) {
      clearTimeout(timeout);
      res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
        error: 'تعذر جلب البث من المصدر الفضائي.',
      });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const isManifest =
      contentType.includes('mpegurl') ||
      contentType.includes('x-mpegurl') ||
      finalUrl.toLowerCase().includes('.m3u8');

    if (isManifest) {
      const text = await upstream.text();
      clearTimeout(timeout);
      if (text.length > 3 * 1024 * 1024) {
        res.status(413).json({ error: 'حجم قائمة البث يتجاوز الحد المسموح.' });
        return;
      }
      const rewritten = rewriteManifestLineUrls(text, finalUrl, channelId);
      if (manifestMicroCache.size > 250) {
        const oldestKey = manifestMicroCache.keys().next().value;
        if (oldestKey) manifestMicroCache.delete(oldestKey);
      }
      manifestMicroCache.set(cacheKey, {
        body: rewritten,
        expiresAt: Date.now() + MANIFEST_MICRO_CACHE_TTL_MS,
      });
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewritten);
      return;
    }

    clearTimeout(timeout);
    res.setHeader('Content-Type', contentType || 'video/mp2t');
    res.setHeader('Cache-Control', 'no-store');
    if (upstream.body) {
      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } else {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    }
  } catch (err: unknown) {
    if (!res.headersSent) {
      const msg = err instanceof Error ? err.message : 'تعذر تشغيل البث.';
      res.status(400).json({ error: msg });
    }
  }
}
