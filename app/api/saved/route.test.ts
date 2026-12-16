import { beforeEach, describe, expect, test, vi } from "vitest";

import { POST } from "@/app/api/saved/route";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const ARTICLE = {
  url: "https://example.com/a",
  title: "File over app",
  author: "Steph Ango",
  site: "Steph's blog",
  markdown: "본문입니다.",
};

// 시스템 경계인 Supabase 클라이언트만 흉내 낸다.
function mockSupabase(options: { userId?: string | null; error?: boolean } = {}) {
  const { userId = "user-1", error = false } = options;
  const single = vi.fn(async () =>
    error ? { data: null, error: { message: "boom" } } : { data: { id: "row-1" }, error: null },
  );
  const select = vi.fn(() => ({ single }));
  const upsert = vi.fn(() => ({ select }));
  const from = vi.fn(() => ({ upsert }));
  const getClaims = vi.fn(async () => ({
    data: userId ? { claims: { sub: userId } } : null,
    error: null,
  }));
  vi.mocked(createClient).mockResolvedValue({ auth: { getClaims }, from } as never);
  return { from, upsert };
}

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => vi.resetAllMocks());

describe("POST /api/saved", () => {
  test("로그인한 사용자의 글을 본인 계정으로, 사용자당 주소 하나를 기준으로 저장한다", async () => {
    const { from, upsert } = mockSupabase({ userId: "user-1" });

    const response = await post({ ...ARTICLE, url: "  https://example.com/a  " });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "row-1" });
    expect(from).toHaveBeenCalledWith("saved_articles");
    expect(upsert).toHaveBeenCalledWith(
      { user_id: "user-1", ...ARTICLE },
      { onConflict: "user_id,url" },
    );
  });

  test("로그인하지 않았으면 401을 돌려주고 아무것도 저장하지 않는다", async () => {
    const { upsert } = mockSupabase({ userId: null });

    const response = await post(ARTICLE);

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("unauthenticated");
    expect(upsert).not.toHaveBeenCalled();
  });

  test.each([
    ["본문이 비어 있으면", { ...ARTICLE, markdown: "   " }],
    ["주소가 비어 있으면", { ...ARTICLE, url: " " }],
    ["필드가 문자열이 아니면", { ...ARTICLE, title: 1 }],
    ["주소가 http(s)가 아니면", { ...ARTICLE, url: "javascript:alert(1)" }],
    ["본문이 5,000,000자를 넘으면", { ...ARTICLE, markdown: "가".repeat(5_000_001) }],
  ])("%s 400을 돌려주고 저장하지 않는다", async (_name, body) => {
    const { upsert } = mockSupabase();

    const response = await post(body);

    expect(response.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  test("JSON이 아닌 요청은 400이다", async () => {
    mockSupabase();
    expect((await post("not json")).status).toBe(400);
  });

  test("저장소 오류는 500으로 알린다", async () => {
    mockSupabase({ error: true });

    const response = await post(ARTICLE);

    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("save-failed");
  });

  test("저자와 사이트는 비어 있어도 저장한다", async () => {
    const { upsert } = mockSupabase();

    const response = await post({ ...ARTICLE, author: "", site: "" });

    expect(response.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ author: "", site: "" }),
      expect.anything(),
    );
  });
});
