import { lookup as dnsLookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { isIP } from "node:net";

import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";
import { Agent, fetch as undiciFetch } from "undici";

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
  const resolveHost = deps.lookup ?? defaultLookup;
  const doFetch = deps.fetch ?? guardedFetch(resolveHost);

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
    } catch (error) {
      throw hasBlockedCause(error) ? new ConvertError("blocked") : new ConvertError("fetch-failed");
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

class BlockedAddressError extends Error {}

function hasBlockedCause(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (e instanceof BlockedAddressError) return true;
  }
  return false;
}

/**
 * 접속 시점에 이름을 풀고, 사설 주소가 하나라도 있으면 거절한다.
 * 소켓은 여기서 돌려준 주소로만 연결하므로, 사전 검사와 실제 접속이 서로 다른
 * DNS 응답을 쓰는 재바인딩이 성립하지 않는다.
 */
function guardedFetch(resolveHost: (hostname: string) => Promise<string[]>): typeof fetch {
  const agent = new Agent({
    connect: {
      lookup(hostname, options, callback) {
        resolveHost(hostname).then(
          (addresses) => {
            if (addresses.length === 0 || addresses.some(isBlockedAddress)) {
              callback(new BlockedAddressError(), []);
              return;
            }
            const records: LookupAddress[] = addresses.map((address) => ({
              address,
              family: isIP(address),
            }));
            if (options.all) callback(null, records);
            else callback(null, records[0].address, records[0].family);
          },
          (error) => callback(error, [])
        );
      },
    },
  });
  return ((input: Parameters<typeof undiciFetch>[0], init?: Parameters<typeof undiciFetch>[1]) =>
    undiciFetch(input, { ...init, dispatcher: agent })) as unknown as typeof fetch;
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
  const embedded = (hi: number, lo: number) =>
    isBlockedIpv4([hi >> 8, hi & 0xff, lo >> 8, lo & 0xff].join("."));
  const leadingZeros = (count: number) => groups.slice(0, count).every((g) => g === 0);

  if (leadingZeros(8)) return true; // ::
  if (leadingZeros(7) && groups[7] === 1) return true; // ::1
  // IPv4를 품은 형태는 안에 든 IPv4 주소로 판단한다.
  if (leadingZeros(5) && groups[5] === 0xffff) return embedded(groups[6], groups[7]); // ::ffff:a.b.c.d
  if (leadingZeros(6)) return embedded(groups[6], groups[7]); // ::a.b.c.d (IPv4-compatible)
  if (groups[0] === 0x64 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0)) {
    return embedded(groups[6], groups[7]); // NAT64 64:ff9b::/96
  }
  if (groups[0] === 0x2002) return embedded(groups[1], groups[2]); // 6to4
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
    result = await Defuddle(document, url, {
      markdown: true,
      // 사이트별 비동기 추출기는 검증 없는 별도 요청을 보내므로 끈다.
      useAsync: false,
    });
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
