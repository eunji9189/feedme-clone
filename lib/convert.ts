import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";

import type { ConvertErrorCode } from "@/lib/errors";

export type { ConvertErrorCode };

export class ConvertError extends Error {
  constructor(public code: ConvertErrorCode) {
    super(code);
  }
}

export type ConvertResult = {
  title: string;
  author: string;
  site: string;
  markdown: string;
};

export type ConvertDeps = {
  fetch?: typeof fetch;
  lookup?: (hostname: string) => Promise<string[]>;
};

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

export async function convertUrl(
  input: string,
  deps: ConvertDeps = {}
): Promise<ConvertResult> {
  const doFetch = deps.fetch ?? fetch;
  const resolveHost = deps.lookup ?? defaultLookup;

  let current = parseHttpUrl(input);
  let response: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(current, resolveHost);

    try {
      response = await doFetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          accept: "text/html,application/xhtml+xml",
          "user-agent": "Mozilla/5.0 (compatible; UrlToMarkdown/1.0)",
        },
      });
    } catch {
      throw new ConvertError("fetch-failed");
    }

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      try {
        current = parseHttpUrl(new URL(location, current).href);
      } catch {
        throw new ConvertError("fetch-failed");
      }
      response = null;
      continue;
    }
    break;
  }

  if (!response) throw new ConvertError("fetch-failed");
  if (!response.ok) {
    await response.body?.cancel();
    throw new ConvertError("fetch-failed");
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!/\b(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
    await response.body?.cancel();
    throw new ConvertError("not-html");
  }
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    await response.body?.cancel();
    throw new ConvertError("too-large");
  }

  const html = await readLimited(response, contentType);
  return extract(html, current.href);
}

function parseHttpUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new ConvertError("invalid-url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConvertError("invalid-url");
  }
  return url;
}

async function assertPublicHost(
  url: URL,
  resolveHost: (hostname: string) => Promise<string[]>
) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await resolveHost(host);
    } catch {
      throw new ConvertError("fetch-failed");
    }
  }
  if (addresses.length === 0) throw new ConvertError("fetch-failed");
  if (addresses.some(isBlockedAddress)) throw new ConvertError("blocked");
}

async function defaultLookup(hostname: string): Promise<string[]> {
  const records = await dnsLookup(hostname, { all: true });
  return records.map((record) => record.address);
}

function isBlockedAddress(address: string): boolean {
  return isIP(address) === 6 ? isBlockedIpv6(address) : isBlockedIpv4(address);
}

function isBlockedIpv4(address: string): boolean {
  const [a, b, c] = address.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isBlockedIpv6(address: string): boolean {
  const groups = expandIpv6(address);
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    // IPv4-mapped (::ffff:a.b.c.d): judge by the embedded IPv4 address.
    const v4 = [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff];
    return isBlockedIpv4(v4.join("."));
  }
  if (groups.every((g) => g === 0)) return true; // ::
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true; // ::1
  if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7
  if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10
  if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8
  return false;
}

function expandIpv6(address: string): number[] {
  let text = address.split("%")[0];
  const tail = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const [a, b, c, d] = tail[1].split(".").map(Number);
    text = text.slice(0, -tail[1].length) +
      ((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16);
  }
  const [head, rest] = text.split("::");
  const headGroups = head ? head.split(":") : [];
  const restGroups = rest === undefined ? [] : rest ? rest.split(":") : [];
  const missing = 8 - headGroups.length - restGroups.length;
  const all =
    rest === undefined
      ? headGroups
      : [...headGroups, ...Array(missing).fill("0"), ...restGroups];
  return all.map((g) => parseInt(g, 16));
}

async function readLimited(response: Response, contentType: string): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new ConvertError("too-large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

async function extract(html: string, url: string): Promise<ConvertResult> {
  let result;
  try {
    const { document } = parseHTML(html);
    result = await Defuddle(document, url, { markdown: true });
  } catch {
    throw new ConvertError("empty");
  }
  const markdown = (result.content ?? "").trim();
  if (!markdown) throw new ConvertError("empty");
  return {
    title: (result.title ?? "").trim(),
    author: (result.author ?? "").trim(),
    site: (result.site ?? "").trim(),
    markdown,
  };
}
