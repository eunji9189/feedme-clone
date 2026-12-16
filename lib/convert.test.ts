// @vitest-environment node

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { describe, expect, test, vi } from "vitest";

import { ConvertError, convertUrl } from "@/lib/convert";

const ARTICLE_HTML = `<!doctype html>
<html lang="ko"><head>
  <title>File over app | Steph's blog</title>
  <meta name="author" content="Steph Ango">
  <meta property="og:site_name" content="Steph's blog">
</head><body>
  <nav><a href="/">Home</a><a href="/about">About</a></nav>
  <article>
    <h1>File over app</h1>
    <p>File over app is a philosophy: if you want to create digital artifacts that last, they must be files you can control.</p>
    <h2>Why files</h2>
    <p>Apps are ephemeral. Companies shut down, subscription models change, and one day the export menu disappears. Plain text files in open formats still open decades later.</p>
    <p>That is the reason to prefer formats that any tool can read, even when a particular tool is gone.</p>
  </article>
  <footer>© 2026</footer>
</body></html>`;

const PUBLIC_LOOKUP = async () => ["93.184.216.34"];

function htmlResponse(html: string, init: ResponseInit = {}) {
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ConvertError) return error.code;
    throw error;
  }
  return "no-error";
}

describe("convertUrl: 변환 결과", () => {
  test("본문을 Markdown으로 바꾸고 제목과 저자를 돌려준다", async () => {
    const fetchMock = vi.fn(async () => htmlResponse(ARTICLE_HTML));

    const result = await convertUrl("https://example.com/file-over-app", {
      fetch: fetchMock,
      lookup: PUBLIC_LOOKUP,
    });

    expect(result.title).toBe("File over app");
    expect(result.author).toBe("Steph Ango");
    expect(result.markdown).toContain("## Why files");
    expect(result.markdown).toContain("Plain text files in open formats");
    expect(result.markdown).not.toContain("Home");
    expect(result.site).toBe("Steph's blog");
  });

  test("저자 정보가 없으면 author가 빈 문자열이다", async () => {
    const html = ARTICLE_HTML.replace(
      '<meta name="author" content="Steph Ango">',
      ""
    );

    const result = await convertUrl("https://example.com/a", {
      fetch: async () => htmlResponse(html),
      lookup: PUBLIC_LOOKUP,
    });

    expect(result.author).toBe("");
  });

  test("응답 본문에서 읽을 글이 나오지 않으면 empty 오류다", async () => {
    const html = "<html><head><title>x</title></head><body><div id='root'></div></body></html>";

    const code = await codeOf(
      convertUrl("https://example.com/spa", {
        fetch: async () => htmlResponse(html),
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("empty");
  });
});

describe("convertUrl: 주소 형식", () => {
  test.each([
    "",
    "   ",
    "not a url",
    "example.com/article",
    "ftp://example.com/file",
    "javascript:alert(1)",
    "file:///etc/passwd",
  ])("%j 는 invalid-url 오류다", async (input) => {
    const fetchMock = vi.fn();

    const code = await codeOf(
      convertUrl(input, { fetch: fetchMock, lookup: PUBLIC_LOOKUP })
    );

    expect(code).toBe("invalid-url");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("convertUrl: 내부망 주소 차단", () => {
  test.each([
    ["http://127.0.0.1/admin", "127.0.0.1"],
    ["http://10.1.2.3/", "10.1.2.3"],
    ["http://172.16.0.5/", "172.16.0.5"],
    ["http://172.31.255.255/", "172.31.255.255"],
    ["http://192.168.0.1/", "192.168.0.1"],
    ["http://169.254.169.254/latest/meta-data", "169.254.169.254"],
    ["http://0.0.0.0/", "0.0.0.0"],
    ["http://100.64.0.1/", "100.64.0.1"],
    ["http://[::1]/", "::1"],
    ["http://[fc00::1]/", "fc00::1"],
    ["http://[fe80::1]/", "fe80::1"],
    ["http://[::ffff:127.0.0.1]/", "::ffff:7f00:1"],
    ["http://[64:ff9b::7f00:1]/", "64:ff9b::7f00:1"],
    ["http://[2002:7f00:1::]/", "2002:7f00:1::"],
    ["http://[::127.0.0.1]/", "::7f00:1"],
  ])("%s 는 요청하지 않고 blocked 오류다", async (url, ip) => {
    const fetchMock = vi.fn();

    const code = await codeOf(
      convertUrl(url, { fetch: fetchMock, lookup: async () => [ip] })
    );

    expect(code).toBe("blocked");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("이름이 공개 주소처럼 보여도 사설 IP로 풀리면 blocked 오류다", async () => {
    const fetchMock = vi.fn();

    const code = await codeOf(
      convertUrl("https://innocent.example.com/", {
        fetch: fetchMock,
        lookup: async () => ["93.184.216.34", "10.0.0.7"],
      })
    );

    expect(code).toBe("blocked");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("localhost 이름은 blocked 오류다", async () => {
    const fetchMock = vi.fn();

    const code = await codeOf(
      convertUrl("http://localhost:3000/", {
        fetch: fetchMock,
        lookup: async () => ["127.0.0.1"],
      })
    );

    expect(code).toBe("blocked");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("공개 주소에서 사설 주소로 리다이렉트되면 blocked 오류다", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith("https://public.example.com")) {
        return new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data" },
        });
      }
      return htmlResponse(ARTICLE_HTML);
    });

    const code = await codeOf(
      convertUrl("https://public.example.com/go", {
        fetch: fetchMock,
        lookup: async (host) =>
          host === "169.254.169.254" ? ["169.254.169.254"] : ["93.184.216.34"],
      })
    );

    expect(code).toBe("blocked");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("공개 주소끼리의 리다이렉트는 따라간다", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "https://short.example.com/x") {
        return new Response(null, {
          status: 301,
          headers: { location: "https://example.com/final" },
        });
      }
      return htmlResponse(ARTICLE_HTML);
    });

    const result = await convertUrl("https://short.example.com/x", {
      fetch: fetchMock,
      lookup: PUBLIC_LOOKUP,
    });

    expect(result.title).toBe("File over app");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("리다이렉트가 끝나지 않으면 fetch-failed 오류다", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://example.com/loop" },
        })
    );

    const code = await codeOf(
      convertUrl("https://example.com/loop", {
        fetch: fetchMock,
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("fetch-failed");
  });
});

describe("convertUrl: 가져오기 실패와 응답 제한", () => {
  test.each([404, 500, 503])("HTTP %i 응답은 fetch-failed 오류다", async (status) => {
    const code = await codeOf(
      convertUrl("https://example.com/a", {
        fetch: async () => htmlResponse("nope", { status }),
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("fetch-failed");
  });

  test("연결 실패와 시간 초과는 fetch-failed 오류다", async () => {
    const code = await codeOf(
      convertUrl("https://example.com/a", {
        fetch: async () => {
          throw new DOMException("timed out", "TimeoutError");
        },
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("fetch-failed");
  });

  test("이름을 풀 수 없으면 fetch-failed 오류다", async () => {
    const code = await codeOf(
      convertUrl("https://no-such-host.example.com/", {
        fetch: vi.fn(),
        lookup: async () => {
          throw new Error("ENOTFOUND");
        },
      })
    );

    expect(code).toBe("fetch-failed");
  });

  test("HTML이 아닌 응답은 not-html 오류다", async () => {
    const code = await codeOf(
      convertUrl("https://example.com/data.json", {
        fetch: async () =>
          new Response('{"a":1}', {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("not-html");
  });

  test("본문이 크기 상한을 넘으면 too-large 오류다", async () => {
    const big = "x".repeat(5 * 1024 * 1024 + 1);

    const code = await codeOf(
      convertUrl("https://example.com/big", {
        fetch: async () => htmlResponse(big),
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("too-large");
  });

  test("content-length가 상한을 넘으면 본문을 읽기 전에 too-large 오류다", async () => {
    const code = await codeOf(
      convertUrl("https://example.com/big", {
        fetch: async () =>
          htmlResponse("<p>small</p>", {
            headers: {
              "content-type": "text/html",
              "content-length": String(6 * 1024 * 1024),
            },
          }),
        lookup: PUBLIC_LOOKUP,
      })
    );

    expect(code).toBe("too-large");
  });
});

describe("convertUrl: DNS 재바인딩", () => {
  test("검사 때는 공개 주소, 접속 때는 사설 주소로 풀리는 이름은 접속하지 않고 blocked 오류다", async () => {
    let requests = 0;
    const server = createServer((_req, res) => {
      requests += 1;
      res.writeHead(200, { "content-type": "text/html" }).end(ARTICLE_HTML);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;

    let calls = 0;
    // 첫 번째 해석(검사)은 공개 주소, 이후(실제 접속)는 루프백을 돌려주는 재바인딩 DNS.
    const rebinding = async () => (calls++ === 0 ? ["93.184.216.34"] : ["127.0.0.1"]);

    try {
      expect(await codeOf(convertUrl(`http://rebind.test:${port}/`, { lookup: rebinding }))).toBe(
        "blocked"
      );
      expect(requests).toBe(0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
