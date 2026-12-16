import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import SavedArticlePage from "@/app/saved/[id]/page";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const ID = "3b1f8a52-0000-4000-8000-000000000001";
const ROW = {
  id: ID,
  url: "https://example.com/a",
  title: "File over app",
  author: "Steph Ango",
  site: "Steph's blog",
  markdown: "저장해 둔 본문입니다.",
  saved_at: "2026-12-16T03:00:00.000Z",
};

function mockSupabase(options: { userId?: string | null; row?: typeof ROW | null; error?: boolean } = {}) {
  const { userId = "user-1", row = ROW, error = false } = options;
  const maybeSingle = vi.fn(async () =>
    error ? { data: null, error: { message: "invalid input syntax for type uuid" } } : { data: row, error: null },
  );
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const getClaims = vi.fn(async () => ({
    data: userId ? { claims: { sub: userId } } : null,
    error: null,
  }));
  vi.mocked(createClient).mockResolvedValue({ auth: { getClaims }, from } as never);
  return { from, eq };
}

const props = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => vi.resetAllMocks());

describe("저장한 글 상세 페이지", () => {
  test("id로 저장해 둔 글을 읽어 본문을 보여 준다", async () => {
    const { from, eq } = mockSupabase();

    render(await SavedArticlePage(props(ID)));

    expect(from).toHaveBeenCalledWith("saved_articles");
    expect(eq).toHaveBeenCalledWith("id", ID);
    expect(screen.getByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveTextContent("저장해 둔 본문입니다.");
  });

  test("남의 글이거나 없는 글이면(행이 보이지 않으면) 찾을 수 없음으로 처리한다", async () => {
    mockSupabase({ row: null });

    await expect(SavedArticlePage(props(ID))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  test("id 형식이 올바르지 않아도 오류 화면 대신 찾을 수 없음으로 처리한다", async () => {
    const { from } = mockSupabase({ error: true });

    await expect(SavedArticlePage(props("not-a-uuid"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(from).not.toHaveBeenCalled();
  });

  test("로그인하지 않았으면 이 글의 주소를 돌아올 곳으로 남기고 로그인 화면으로 보낸다", async () => {
    mockSupabase({ userId: null });

    await expect(SavedArticlePage(props(ID))).rejects.toThrow(`NEXT_REDIRECT /auth/login?next=/saved/${ID}`);
  });
});
