/**
 * URL validation and SSRF-safe fetching.
 *
 * Every hostname is resolved through `safeLookup`, which runs inside the
 * socket connect, so the address we check is the address we connect to
 * (no DNS-rebinding gap between check and use). Redirects are followed by
 * hand, at most MAX_REDIRECTS, and every hop is re-validated.
 */
import { lookup as dnsLookup } from "node:dns";
import type { LookupAddress } from "node:dns";
import ipaddr from "ipaddr.js";
import { Agent, request } from "undici";

export const MAX_REDIRECTS = 3;
export const FETCH_TIMEOUT_MS = 10_000;
export const MAX_HTML_BYTES = 2 * 1024 * 1024;
const ALLOWED_PORTS = new Set(["", "80", "443", "8080", "8443"]);

export type UrlErrorCode =
  | "invalid_url"
  | "unsupported_protocol"
  | "credentials_in_url"
  | "blocked_port"
  | "blocked_host"
  | "blocked_ip"
  | "social_profile"
  | "dns_failed"
  | "too_many_redirects"
  | "timeout"
  | "too_large"
  | "not_html"
  | "http_error"
  | "fetch_failed";

export class UrlSafetyError extends Error {
  constructor(
    public readonly code: UrlErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "UrlSafetyError";
  }
}

/** Hostnames that must never be fetched, whatever they resolve to. */
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);
const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet", ".corp"];

/** Social/profile hosts: we only roast websites. */
const SOCIAL_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "x.com",
  "twitter.com",
  "snapchat.com",
  "threads.net",
  "youtube.com",
  "linktr.ee",
];

function stripWww(host: string): string {
  return host.replace(/^www\./, "");
}

export function isSocialProfile(url: URL): boolean {
  const host = stripWww(url.hostname);
  if (SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  // LinkedIn company pages and personal profiles are both profiles, not websites.
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) return true;
  return false;
}

/**
 * Only public unicast addresses are allowed. ipaddr.js classifies private,
 * loopback, link-local (incl. 169.254.169.254), CGNAT, multicast, reserved,
 * unique-local IPv6, etc. as something other than "unicast".
 */
export function isPublicAddress(address: string): boolean {
  if (!ipaddr.isValid(address)) return false;
  let addr = ipaddr.parse(address);
  if (addr.kind() === "ipv6") {
    const v6 = addr as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) addr = v6.toIPv4Address();
  }
  const range = addr.range();
  if (range !== "unicast") return false;
  // ipaddr.js calls a few special IPv4 blocks "unicast"; block them explicitly.
  if (addr.kind() === "ipv4") {
    const blocked: [string, number][] = [
      ["0.0.0.0", 8],
      ["100.64.0.0", 10], // CGNAT
      ["192.0.0.0", 24],
      ["198.18.0.0", 15], // benchmarking
    ];
    if (blocked.some(([net, bits]) => (addr as ipaddr.IPv4).match(ipaddr.IPv4.parse(net), bits))) return false;
  }
  return true;
}

export interface NormalizedUrl {
  url: URL;
  /** Hostname without a leading "www.", lower-cased. Cache key and display name. */
  domain: string;
}

/** Parse user input into a safe-looking http(s) URL. Does not touch the network. */
export function normalizeUrl(input: string, policy: { allowAnyPort?: boolean } = {}): NormalizedUrl {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048) throw new UrlSafetyError("invalid_url", "Enter a website address.");
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new UrlSafetyError("invalid_url", "That doesn't look like a website address.");
  }
  assertUrlAllowed(url, policy);
  url.hash = "";
  return { url, domain: stripWww(url.hostname.toLowerCase()) };
}

/** Static checks on a URL (used for the input and for every redirect hop). */
export function assertUrlAllowed(url: URL, policy: { allowAnyPort?: boolean } = {}): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UrlSafetyError("unsupported_protocol", "Only http and https websites can be roasted.");
  }
  if (url.username || url.password) {
    throw new UrlSafetyError("credentials_in_url", "Remove the username or password from the address.");
  }
  if (!policy.allowAnyPort && !ALLOWED_PORTS.has(url.port)) {
    throw new UrlSafetyError("blocked_port", "Only standard web ports are supported.");
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const bareHost = host.replace(/^\[|\]$/g, "");
  if (ipaddr.isValid(bareHost)) {
    // WHATWG URL already normalised decimal/octal/hex IPv4 forms to dotted quads.
    if (!isPublicAddress(bareHost)) throw new UrlSafetyError("blocked_ip", "That address points to a private network.");
    return;
  }
  if (!host.includes(".") || BLOCKED_HOSTNAMES.has(host) || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UrlSafetyError("blocked_host", "That address isn't a public website.");
  }
  if (isSocialProfile(url)) {
    throw new UrlSafetyError("social_profile", "Only websites can be roasted, not social media profiles.");
  }
}

export type Resolver = (hostname: string) => Promise<LookupAddress[]>;

const defaultResolver: Resolver = (hostname) =>
  new Promise((resolve, reject) =>
    dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses) => (err ? reject(err) : resolve(addresses))),
  );

export interface SafeFetchOptions {
  resolve?: Resolver;
  /** Override the address policy (tests only). */
  isAllowedAddress?: (address: string) => boolean;
  timeoutMs?: number;
  maxBytes?: number;
  userAgent?: string;
  /** Skip the port allow-list (tests only: the test server uses a random port). */
  allowAnyPort?: boolean;
}

/** Resolve a hostname and fail unless every address is allowed. */
export async function resolvePublic(
  hostname: string,
  resolve: Resolver = defaultResolver,
  isAllowed: (a: string) => boolean = isPublicAddress,
): Promise<LookupAddress[]> {
  let addresses: LookupAddress[];
  try {
    addresses = await resolve(hostname);
  } catch {
    throw new UrlSafetyError("dns_failed", "We couldn't find that website. Check the address.");
  }
  if (addresses.length === 0) throw new UrlSafetyError("dns_failed", "We couldn't find that website.");
  // Reject if ANY address is private: an attacker could mix public and private records.
  if (addresses.some((a) => !isAllowed(a.address))) {
    throw new UrlSafetyError("blocked_ip", "That website resolves to a private network address.");
  }
  return addresses;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

function makeAgent(resolve: Resolver, isAllowed: (a: string) => boolean, timeoutMs: number): Agent {
  const lookup = (hostname: string, options: { all?: boolean } | number, cb: LookupCallback) => {
    const all = typeof options === "object" && options?.all === true;
    resolvePublic(hostname, resolve, isAllowed).then(
      (addresses) => (all ? cb(null, addresses) : cb(null, addresses[0].address, addresses[0].family)),
      (err: Error) => cb(err as NodeJS.ErrnoException, ""),
    );
  };
  return new Agent({
    connect: { lookup: lookup as never, timeout: timeoutMs },
    headersTimeout: timeoutMs,
    bodyTimeout: timeoutMs,
  });
}

export interface FetchedPage {
  finalUrl: URL;
  status: number;
  html: string;
  /** Bytes of HTML actually read (≤ maxBytes). */
  bytes: number;
  truncated: boolean;
  redirects: number;
  headers: Record<string, string>;
}

const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 RoastMySiteBot/1.0 (+https://vizo.qa/roast)";

/** Fetch a public homepage's HTML with SSRF protection, redirect, time and size limits. */
export async function safeFetchHtml(input: URL, opts: SafeFetchOptions = {}): Promise<FetchedPage> {
  const resolve = opts.resolve ?? defaultResolver;
  const isAllowed = opts.isAllowedAddress ?? isPublicAddress;
  const timeoutMs = opts.timeoutMs ?? FETCH_TIMEOUT_MS;
  const maxBytes = opts.maxBytes ?? MAX_HTML_BYTES;
  const agent = makeAgent(resolve, isAllowed, timeoutMs);
  const signal = AbortSignal.timeout(timeoutMs);

  try {
    let current = new URL(input);
    for (let redirects = 0; ; redirects++) {
      assertUrlAllowed(current, { allowAnyPort: opts.allowAnyPort });
      let res;
      try {
        res = await request(current, {
          method: "GET",
          dispatcher: agent,
          signal,
          headers: {
            "user-agent": opts.userAgent ?? DEFAULT_UA,
            accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
            "accept-language": "en,ar;q=0.8",
          },
        });
      } catch (err) {
        throw toSafetyError(err, signal);
      }

      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        await res.body.dump().catch(() => undefined);
        if (redirects >= MAX_REDIRECTS) {
          throw new UrlSafetyError("too_many_redirects", "That website redirects too many times.");
        }
        const location = Array.isArray(res.headers.location) ? res.headers.location[0] : res.headers.location;
        try {
          current = new URL(location, current);
        } catch {
          throw new UrlSafetyError("invalid_url", "That website redirects to an invalid address.");
        }
        continue;
      }

      const headers = flattenHeaders(res.headers);
      if (res.statusCode >= 400) {
        await res.body.dump().catch(() => undefined);
        throw new UrlSafetyError("http_error", `That website answered with an error (HTTP ${res.statusCode}).`);
      }
      const type = headers["content-type"] ?? "";
      if (type && !/html|xml/i.test(type)) {
        await res.body.dump().catch(() => undefined);
        throw new UrlSafetyError("not_html", "That address isn't a web page.");
      }

      const chunks: Buffer[] = [];
      let bytes = 0;
      let truncated = false;
      try {
        for await (const chunk of res.body) {
          const buf = chunk as Buffer;
          if (bytes + buf.length > maxBytes) {
            chunks.push(buf.subarray(0, maxBytes - bytes));
            bytes = maxBytes;
            truncated = true;
            res.body.destroy();
            break;
          }
          chunks.push(buf);
          bytes += buf.length;
        }
      } catch (err) {
        throw toSafetyError(err, signal);
      }

      return {
        finalUrl: current,
        status: res.statusCode,
        html: Buffer.concat(chunks).toString("utf8"),
        bytes,
        truncated,
        redirects,
        headers,
      };
    }
  } finally {
    agent.close().catch(() => undefined);
  }
}

function flattenHeaders(h: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) if (v !== undefined) out[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : v;
  return out;
}

function toSafetyError(err: unknown, signal: AbortSignal): UrlSafetyError {
  if (err instanceof UrlSafetyError) return err;
  // The lookup error surfaces wrapped in a connect error; find it.
  let e: unknown = err;
  for (let i = 0; i < 5 && e; i++) {
    if (e instanceof UrlSafetyError) return e;
    e = (e as { cause?: unknown }).cause;
  }
  if (signal.aborted) return new UrlSafetyError("timeout", "That website took too long to answer.");
  const name = (err as { name?: string; code?: string })?.code ?? (err as { name?: string })?.name ?? "";
  if (/Timeout/i.test(name)) return new UrlSafetyError("timeout", "That website took too long to answer.");
  return new UrlSafetyError("fetch_failed", "We couldn't load that website.");
}
