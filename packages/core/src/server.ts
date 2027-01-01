/**
 * The API, as one transport-agnostic dispatcher.
 *
 * `apps/next/app/api/[...path]/route.ts` turns a Vercel request into a
 * `dispatch()` call and the answer back into a `Response`; the test harness and
 * `scripts/serve.sh` reuse the same function. There is exactly one place that
 * knows about HTTP status codes, CORS and error shapes, so the Next deployment
 * and the tests can never drift apart.
 */
import { ZodError } from 'zod';
import { env, integrations } from './env';
import { HttpError } from './lib/http';
import { Router, type RequestLike, type ResponseLike } from './lib/router';
import { authRouter } from './routes/auth';
import { catalogRouter } from './routes/catalog';
import { customerRouter } from './routes/customer';
import { adminRouter } from './routes/admin';
import { paymentsRouter } from './routes/payments';
import { platformRouter } from './routes/platform';
import { publicRouter } from './routes/public';
import { REFUND_POLICY } from './lib/policy';

/* ------------------------------------------------------------------ */
/* Router tree                                                         */
/* ------------------------------------------------------------------ */

/**
 * Origins allowed to call the API from a browser context.
 *
 * The native apps don't send an `Origin` header, so CORS is a no-op for them;
 * this allow-list is for local tooling and the hosted web surface. Localhost
 * helpers are development-only and never included in a production allow-list.
 */
const DEV_ORIGINS = ['https://localhost', 'http://localhost'];

function allowedOrigins(): string[] {
  const production = env.nodeEnv === 'production';
  const origins = [env.webOrigin].filter(
    (origin) =>
      Boolean(origin) &&
      !(production && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(origin)),
  );
  if (!production) origins.push(...DEV_ORIGINS, `http://localhost:${env.port}`, `http://127.0.0.1:${env.port}`);
  return origins;
}

export function buildRouter() {
  const root = new Router();

  root.get('/api/health', (_req, res) => {
    /* Production health checks only need liveness; keep deployment mode,
     * integration availability and policy internals behind auth-sensitive
     * non-production diagnostics (the test suite asserts those fields). */
    if (env.nodeEnv === 'production') return res.json({ ok: true });
    return res.json({
      ok: true,
      time: new Date().toISOString(),
      nodeEnv: env.nodeEnv,
      integrations,
      policy: { refund: REFUND_POLICY },
    });
  });

  root.use('/api/auth', authRouter);
  root.use('/api/public', publicRouter);
  root.use('/api/catalog', catalogRouter);
  root.use('/api/customer', customerRouter);
  root.use('/api/payments', paymentsRouter);
  root.use('/api/admin', adminRouter);
  root.use('/api/platform', platformRouter);

  return root;
}

let cachedRouter: Router | null = null;
function router(): Router {
  cachedRouter ??= buildRouter();
  return cachedRouter;
}

/** Every route the API answers — used by the route-surface tests. */
export function routeList(prefix = '/api'): { method: string; path: string }[] {
  return router().list(prefix === '/api' ? '' : prefix);
}

/* ------------------------------------------------------------------ */
/* Request / response shims                                            */
/* ------------------------------------------------------------------ */

export interface DispatchInput {
  method: string;
  /** Full path with query, e.g. `/api/admin/customers?page=1`. */
  url: string;
  headers: Record<string, string | string[] | undefined>;
  /** Raw request body (empty for GET/HEAD). */
  body?: Uint8Array;
  /** Overrides the address derived from the headers (tests, local dev). */
  ip?: string;
}

export interface DispatchOutput {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
}

/** The webhook is verified against the bytes Razorpay signed, never re-encoded. */
export function isRawBodyPath(path: string): boolean {
  return path === '/api/payments/webhook';
}

/**
 * Body limits, the same ones the Express middleware chain enforced: a request
 * larger than this is refused with 413 instead of being parsed.
 */
const MAX_JSON_BODY = 2 * 1024 * 1024;
const MAX_RAW_BODY = 1024 * 1024;

function parseQuery(search: URLSearchParams): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  for (const key of new Set(search.keys())) {
    const values = search.getAll(key);
    query[key] = values.length > 1 ? values : values[0]!;
  }
  return query;
}

function lowerHeaders(headers: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    /* Repeated headers arrive as arrays and are joined the way Node joins
     * them, so handlers keep reading plain strings. */
    out[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value;
  }
  return out;
}

function firstHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  return headers[name];
}

function makeResponse(headers: Record<string, string>) {
  let statusCode = 200;
  let body: Uint8Array | null = null;

  const finish = () => {
    res.__ended = true;
    res.__onEnd?.();
  };

  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = String(value);
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    type(value: string) {
      res.setHeader('content-type', value);
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(value: unknown) {
      if (!headers['content-type']) headers['content-type'] = 'application/json; charset=utf-8';
      body = new TextEncoder().encode(JSON.stringify(value ?? null));
      finish();
      return res;
    },
    send(value?: unknown) {
      body =
        value === undefined
          ? new Uint8Array()
          : typeof value === 'string'
            ? new TextEncoder().encode(value)
            : new TextEncoder().encode(JSON.stringify(value));
      finish();
      return res;
    },
    sendStatus(code: number) {
      statusCode = code;
      /* 204/304 must not carry a body — that is what makes them statuses. */
      if (code === 204 || code === 304) {
        body = new Uint8Array();
        finish();
        return res;
      }
      return res.send(String(code));
    },
    redirect(url: string, code = 302) {
      statusCode = code;
      res.setHeader('location', url);
      return res.send('');
    },
    end(value?: unknown) {
      if (value !== undefined) {
        res.send(value);
        return;
      }
      body ??= new Uint8Array();
      finish();
    },
    __ended: false,
  } as ResponseLike;

  return {
    res,
    result(): DispatchOutput {
      return { status: statusCode, headers, body: body ?? new Uint8Array() };
    },
  };
}

/* ------------------------------------------------------------------ */
/* Dispatch                                                            */
/* ------------------------------------------------------------------ */

/**
 * Answer one API request. Never throws: every failure becomes a JSON response
 * with the same shape the browser and the mobile apps already handle.
 */
export async function dispatch(input: DispatchInput): Promise<DispatchOutput> {
  const started = Date.now();
  const parsed = new URL(input.url, 'http://internal');
  const path = parsed.pathname;
  const headers = lowerHeaders(input.headers);
  const { res, result } = makeResponse({});

  /* Hardening + CORS (the rules the packaged apps and the PWA rely on). */
  const origin = firstHeader(headers, 'origin');
  res.setHeader('vary', 'Origin');
  if (origin && allowedOrigins().includes(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-credentials', 'true');
  }
  res.setHeader('access-control-allow-headers', 'content-type, authorization, x-razorpay-signature');
  res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');

  const method = (input.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.status(204).send('');
    return result();
  }

  const body = input.body ?? new Uint8Array();
  const raw = isRawBodyPath(path);
  const limit = raw ? MAX_RAW_BODY : MAX_JSON_BODY;
  if (body.byteLength > limit) {
    res.status(413).json({
      error: 'payload_too_large',
      message: `The request body is larger than the ${Math.round(limit / 1024 / 1024)} MB limit.`,
    });
    return result();
  }

  let parsedBody: unknown = undefined;
  if (!raw && body.byteLength > 0) {
    const text = new TextDecoder().decode(body);
    try {
      parsedBody = text ? JSON.parse(text) : {};
    } catch {
      res.status(400).json({ error: 'bad_request', message: 'The request body is not valid JSON.' });
      return result();
    }
  } else if (raw) {
    parsedBody = Buffer.from(body);
  }

  /* Resolve the client address once. `input.ip` is the socket peer address when
   * the transport provides it. X-Forwarded-* headers are only honoured when the
   * deployment explicitly enabled TRUST_PROXY, and then only the right-most hop
   * (the one the trusted edge appended), never a caller-prepended value. */
  function trustedForwardedIp(): string | undefined {
    if (!env.trustProxy) return undefined;
    const fwd = firstHeader(headers, 'x-forwarded-for');
    if (!fwd) return undefined;
    const parts = fwd.split(',').map((p) => p.trim()).filter((p) => /^[0-9a-fA-F:.]+$/.test(p));
    return parts.length ? parts[parts.length - 1] : undefined;
  }
  const peerIp = input.ip?.trim() || 'unknown';
  const clientAddress = input.ip?.trim() || trustedForwardedIp() || 'unknown';
  const forwardedProto = env.trustProxy ? firstHeader(headers, 'x-forwarded-proto')?.split(',')[0]?.trim() : undefined;

  const req: RequestLike = {
    method,
    url: input.url,
    path,
    params: {},
    query: parseQuery(parsed.searchParams),
    body: parsedBody,
    headers,
    ip: clientAddress,
    protocol: forwardedProto || 'http',
    get(name: string) {
      return firstHeader(headers, name.toLowerCase());
    },
    socket: { remoteAddress: peerIp },
  };

  try {
    const answered = await router().handle(req, res);
    if (!answered) {
      res.status(404).json({ error: 'not_found', message: `${method} ${path} is not a route.` });
    }
  } catch (err) {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: 'validation_error',
        message: err.issues[0]?.message ?? 'Please check the form and try again.',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    } else if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.code, message: err.message, details: err.details });
    } else {
      const status = (err as { status?: number }).status ?? 500;
      if (status >= 500) {
        /* Never echo internal messages or stack details to the caller. */
        console.error(err);
        res.status(500).json({ error: 'server_error', message: 'Something went wrong. Please try again.' });
      } else {
        res.status(status).json({ error: 'server_error', message: 'The request could not be completed.' });
      }
    }
  }

  const output = result();
  if (output.status >= 400 && env.nodeEnv !== 'test') {
    console.warn(`  ${output.status} ${method} ${path} (${Date.now() - started}ms)`);
  }
  return output;
}

/**
 * Which integrations are actually configured — surfaced by `/api/health` so a
 * client can tell "not configured" from "broken".
 */
export { integrations };
