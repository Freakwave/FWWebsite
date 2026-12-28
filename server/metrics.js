import fs from 'node:fs';
import { monitorEventLoopDelay } from 'node:perf_hooks';

const MAX_LATENCY_SAMPLES = 200;
const MAX_ERROR_ENTRIES = 30;
const ROUTE_GROUPS = ['telemetry', 'admin', 'contact', 'site-config', 'static'];

function percentile(samples, p) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  if (sorted.length === 1) return Math.round(sorted[0] * 10) / 10;
  const rank = (p / 100) * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  if (low === high) return Math.round(sorted[low] * 10) / 10;
  const val = sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
  return Math.round(val * 10) / 10;
}

export function classifyRouteGroup(pathname = '') {
  if (pathname.startsWith('/api/telemetry') || pathname.startsWith('/api/client-error')) return 'telemetry';
  if (pathname.startsWith('/api/admin')) return 'admin';
  if (pathname.startsWith('/api/contact')) return 'contact';
  if (pathname.startsWith('/api/site-config')) return 'site-config';
  return 'static';
}

export function createServerMetrics({ now = () => new Date() } = {}) {
  const groups = new Map();
  for (const name of ROUTE_GROUPS) {
    groups.set(name, { total: 0, errors4xx: 0, errors5xx: 0, latencies: [] });
  }

  const rateLimits = {
    telemetry: 0,
    contact: 0,
    adminLogin: 0,
    clientError: 0,
  };

  const recentErrors = [];

  let prevCpu = process.cpuUsage();
  let prevHr = process.hrtime.bigint();
  let lastCpuPercent = 0;

  let loopHistogram = null;
  try {
    loopHistogram = monitorEventLoopDelay({ resolution: 20 });
    loopHistogram.enable();
  } catch {
    loopHistogram = null;
  }

  function recordRequest(pathname, statusCode, durationMs) {
    const groupName = classifyRouteGroup(pathname);
    const group = groups.get(groupName);
    if (!group) return;
    group.total += 1;
    if (statusCode >= 500) group.errors5xx += 1;
    else if (statusCode >= 400) group.errors4xx += 1;
    group.latencies.push(Math.max(0, durationMs));
    if (group.latencies.length > MAX_LATENCY_SAMPLES) {
      group.latencies.shift();
    }
  }

  function recordRateLimit(bucket) {
    if (Object.hasOwn(rateLimits, bucket)) {
      rateLimits[bucket] += 1;
    }
  }

  function recordError({ source = 'server', route = '', message = '', code = '' } = {}) {
    const cleanMsg = String(message || 'Unbekannter Fehler').replace(/\s+/g, ' ').trim().slice(0, 240);
    const cleanRoute = String(route || '').trim().slice(0, 120);
    const cleanCode = String(code || '').trim().slice(0, 40);
    recentErrors.unshift({
      at: now().toISOString(),
      source: source === 'client' ? 'client' : 'server',
      route: cleanRoute,
      code: cleanCode,
      message: cleanMsg,
    });
    if (recentErrors.length > MAX_ERROR_ENTRIES) {
      recentErrors.length = MAX_ERROR_ENTRIES;
    }
  }

  function sampleCpuPercent() {
    const currentCpu = process.cpuUsage(prevCpu);
    const currentHr = process.hrtime.bigint();
    const elapsedUs = Number(currentHr - prevHr) / 1000;
    prevCpu = process.cpuUsage();
    prevHr = currentHr;
    if (elapsedUs > 0) {
      const usedUs = currentCpu.user + currentCpu.system;
      lastCpuPercent = Math.min(100, Math.round((usedUs / elapsedUs) * 1000) / 10);
    }
    return lastCpuPercent;
  }

  function getEventLoopLagMs() {
    if (!loopHistogram) return { meanMs: null, p95Ms: null, maxMs: null };
    const toMs = (ns) => (Number.isFinite(ns) && ns >= 0 ? Math.round((ns / 1e6) * 10) / 10 : 0);
    return {
      meanMs: toMs(loopHistogram.mean),
      p95Ms: toMs(loopHistogram.percentile(95)),
      maxMs: toMs(loopHistogram.max),
    };
  }

  function getDiskStats(targetPath) {
    if (!targetPath || targetPath === ':memory:') return null;
    try {
      const dir = fs.existsSync(targetPath) ? targetPath : process.cwd();
      const stat = fs.statfsSync(dir);
      const totalBytes = stat.blocks * stat.bsize;
      const freeBytes = stat.bavail * stat.bsize;
      const usedBytes = Math.max(0, totalBytes - freeBytes);
      return {
        totalBytes,
        freeBytes,
        usedBytes,
        usedPct: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : null,
      };
    } catch {
      return null;
    }
  }

  function middleware(request, response, next) {
    const start = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const pathname = request.originalUrl?.split('?')[0] ?? request.path ?? '';
      if (pathname === '/healthz') return;
      recordRequest(pathname, response.statusCode, durationMs);
    });
    next();
  }

  function getSnapshot(dbDir = null) {
    const http = {};
    let totalRequests = 0;
    let total4xx = 0;
    let total5xx = 0;
    for (const [name, g] of groups.entries()) {
      totalRequests += g.total;
      total4xx += g.errors4xx;
      total5xx += g.errors5xx;
      http[name] = {
        total: g.total,
        errors4xx: g.errors4xx,
        errors5xx: g.errors5xx,
        p50Ms: percentile(g.latencies, 50),
        p95Ms: percentile(g.latencies, 95),
      };
    }

    return {
      cpuPercent: sampleCpuPercent(),
      eventLoop: getEventLoopLagMs(),
      disk: getDiskStats(dbDir),
      http: {
        totalRequests,
        total4xx,
        total5xx,
        errorRate5xx: totalRequests > 0 ? Math.round((total5xx / totalRequests) * 1000) / 10 : 0,
        groups: http,
      },
      rateLimits: { ...rateLimits },
      recentErrors: [...recentErrors],
    };
  }

  function close() {
    try {
      loopHistogram?.disable();
    } catch {
      // ignore
    }
  }

  return {
    middleware,
    recordRequest,
    recordRateLimit,
    recordError,
    getSnapshot,
    close,
  };
}
