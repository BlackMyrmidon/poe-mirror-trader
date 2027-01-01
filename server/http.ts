import http from 'node:http';
import https from 'node:https';
import type { IncomingHttpHeaders } from 'node:http';
import type { RateLimitInfo, RateLimitRule } from '../src/core/types';

export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const APP_UA = 'PoEMirrorTrader/0.2 (local desktop companion)';

export class UpstreamError extends Error {
  status: number;
  upstreamStatus?: number;
  detail?: unknown;
  constructor(message: string, status = 502, upstreamStatus?: number, detail?: unknown) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.upstreamStatus = upstreamStatus;
    this.detail = detail;
  }
}

export interface HttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  text: string;
}

export interface HttpOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
}

function rawRequest(url: URL, opts: HttpOptions, family: 4 | undefined, timeoutMs: number): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const data = opts.body == null ? null : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    const headers: Record<string, string> = {
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
      'Accept-Language': 'en-US,en;q=0.9',
      ...opts.headers,
    };
    if (data != null) {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(data));
    }
    const transport = url.protocol === 'http:' ? http : https;
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'http:' ? 80 : 443),
        path: `${url.pathname}${url.search}`,
        method: opts.method ?? (data ? 'POST' : 'GET'),
        headers,
        family,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    if (data != null) req.write(data);
    req.end();
  });
}

export async function httpRequest(urlString: string, opts: HttpOptions = {}): Promise<HttpResponse> {
  const url = new URL(urlString);
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const retries = opts.retries ?? 1;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const family: 4 | undefined = attempt === 0 ? 4 : undefined;
    try {
      return await rawRequest(url, opts, family, timeoutMs);
    } catch (error) {
      lastError = error;
      if (attempt < retries) await sleep(250 + attempt * 300);
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  throw new UpstreamError(`Could not reach ${url.hostname}: ${message}`, 502);
}

export interface BinaryResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

const MAX_BINARY_BYTES = 5 * 1024 * 1024;

function rawBinaryRequest(
  url: URL,
  opts: HttpOptions,
  family: 4 | undefined,
  timeoutMs: number,
): Promise<BinaryResponse> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      Accept: 'image/avif,image/webp,image/png,image/*;q=0.8',
      'User-Agent': APP_UA,
      ...opts.headers,
    };
    const transport = url.protocol === 'http:' ? http : https;
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'http:' ? 80 : 443),
        path: `${url.pathname}${url.search}`,
        method: opts.method ?? 'GET',
        headers,
        family,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_BINARY_BYTES) {
            res.destroy(new Error('Remote file is too large.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.end();
  });
}

/** Fetch a binary resource (used by the local image proxy for poe.ninja icons). */
export async function httpBinary(urlString: string, opts: HttpOptions = {}): Promise<BinaryResponse> {
  const url = new URL(urlString);
  if (url.protocol !== 'https:') throw new UpstreamError('Only HTTPS image URLs are supported.', 400);
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const retries = opts.retries ?? 1;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const family: 4 | undefined = attempt === 0 ? 4 : undefined;
    try {
      return await rawBinaryRequest(url, opts, family, timeoutMs);
    } catch (error) {
      lastError = error;
      if (attempt < retries) await sleep(250 + attempt * 300);
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  throw new UpstreamError(`Could not reach ${url.hostname}: ${message}`, 502);
}

export async function httpJson<T = unknown>(
  url: string,
  opts: HttpOptions = {},
  treatAs: 'ggg' | 'ninja' = 'ggg',
): Promise<{ status: number; headers: IncomingHttpHeaders; data: T }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(treatAs === 'ninja' ? { 'User-Agent': APP_UA } : {}),
    ...(opts.headers ?? {}),
  };
  const res = await httpRequest(url, { ...opts, headers });
  let data: T;
  try {
    data = JSON.parse(res.text) as T;
  } catch {
    // Cloudflare challenge pages, downtime, etc.
    const isHtml = /<html|<!doctype/i.test(res.text.slice(0, 300));
    if (res.status === 403 || res.status === 429 || isHtml) {
      throw new UpstreamError(
        res.status === 429
          ? 'The trade site rate limit was reached. Wait a moment and try again.'
          : 'The trade site returned a bot check / Cloudflare page. Open the trade site in your browser, complete the check, then retry.',
        res.status === 429 ? 429 : 502,
        res.status,
      );
    }
    throw new UpstreamError(`Unexpected non-JSON response (HTTP ${res.status}).`, 502, res.status);
  }

  if (res.status >= 400) {
    const errObj = (data as { error?: { message?: string; code?: number } })?.error;
    const upstreamMessage = errObj?.message || `HTTP ${res.status}`;
    let message = upstreamMessage;
    let status = res.status;
    if (res.status === 429 || /rate limit/i.test(upstreamMessage)) {
      status = 429;
      message = `Trade site rate limit: ${upstreamMessage}`;
    } else if (res.status === 400) {
      status = 400;
      message = `Trade search was rejected: ${upstreamMessage}`;
    } else if (res.status === 403) {
      message = 'The trade site denied the request (bot protection). Complete a browser check and retry.';
    }
    throw new UpstreamError(message, status >= 400 && status < 500 ? status : 502, res.status, data);
  }
  return { status: res.status, headers: res.headers, data };
}

export function getHeader(headers: IncomingHttpHeaders, name: string): string | undefined {
  const value = headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return value;
}

export function parseRateLimit(headers: IncomingHttpHeaders): RateLimitInfo | undefined {
  const limitRaw = getHeader(headers, 'x-rate-limit-ip') ?? getHeader(headers, 'x-rate-limit-account');
  if (!limitRaw) return undefined;
  const policy = getHeader(headers, 'x-rate-limit-policy');
  const stateRaw =
    getHeader(headers, 'x-rate-limit-ip-state') ?? getHeader(headers, 'x-rate-limit-account-state') ?? '';
  const rulesPart = limitRaw.split(',')[0]?.trim() ?? '';
  const stateParts = stateRaw.split(',').map((p) => p.trim());
  const rules: RateLimitRule[] = [];
  for (let i = 0; i < 2; i++) {
    const lp = limitRaw.split(',')[i]?.trim();
    if (!lp) continue;
    const [max, windowSeconds] = lp.split(':').map(Number);
    if (!Number.isFinite(max) || !Number.isFinite(windowSeconds)) continue;
    const [used, stateWindow, retry] = (stateParts[i] ?? '').split(':').map(Number);
    rules.push({
      rule: policy,
      max,
      windowSeconds,
      used: Number.isFinite(used) ? used : undefined,
      stateWindowSeconds: Number.isFinite(stateWindow) ? stateWindow : undefined,
      retrySeconds: Number.isFinite(retry) ? retry : undefined,
    });
  }
  if (!rules.length) return undefined;
  return { rules, raw: `${rulesPart} :: ${stateRaw}`, hitAt: Date.now() };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
