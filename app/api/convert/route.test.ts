// @vitest-environment node

import { expect, test } from "vitest";

import { POST } from "@/app/api/convert/route";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/convert", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

test("형식이 틀린 주소는 400과 한국어 오류 메시지를 돌려준다", async () => {
  const response = await post({ url: "ftp://example.com" });

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: {
      code: "invalid-url",
      title: "주소 형식이 올바르지 않습니다",
      description: "http:// 또는 https://로 시작하는 웹 페이지 주소를 입력해 주세요.",
    },
  });
});

test("내부망 주소는 네트워크 요청 없이 blocked 오류를 돌려준다", async () => {
  const response = await post({ url: "http://127.0.0.1:3000/" });

  expect(response.status).toBe(422);
  expect((await response.json()).error.code).toBe("blocked");
});

test("본문이 JSON이 아니거나 url이 문자열이 아니면 invalid-url 오류다", async () => {
  for (const body of ["not json", { url: 42 }, {}]) {
    const response = await post(body);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("invalid-url");
  }
});
