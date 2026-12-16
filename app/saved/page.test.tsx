import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import SavedPage from "@/app/saved/page";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path) }));

type Row = { id: string; url: string; title: string; author: string; site: string; saved_at: string };

const ROWS: Row[] = [
  {
    id: "id-new",
    url: "https://example.com/new",
    title: "최근에 저장한 글",
    author: "Steph Ango",
    site: "Steph's blog",
    saved_at: "2026-12-16T03:00:00.000Z",
  },
  {
    id: "id-old",
    url: "https://example.com/old",
    title: "",
    author: "",
    site: "old.example.com",
    saved_at: "2026-12-10T03:00:00.000Z",
  },
];

function mockSupabase(options: { userId?: string | null; rows?: Row[]; error?: boolean } = {}) {
  const { userId = "user-1", rows = ROWS, error = false } = options;
  const order = vi.fn(async () =>
    error ? { data: null, error: { message: "boom" } } : { data: rows, error: null },
  );
  const select = vi.fn<(columns: string) => { order: typeof order }>(() => ({ order }));
  const from = vi.fn(() => ({ select }));
  const getClaims = vi.fn(async () => ({
    data: userId ? { claims: { sub: userId } } : null,
    error: null,
  }));
  vi.mocked(createClient).mockResolvedValue({ auth: { getClaims }, from } as never);
  return { from, select, order };
}

beforeEach(() => {
  vi.resetAllMocks();
  redirect.mockImplementation((path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  });
});

describe("저장한 글 목록", () => {
  test("최근 저장한 글이 맨 위에 오고, 항목마다 제목·사이트·저장 시각과 상세 링크가 있다", async () => {
    const { from, select, order } = mockSupabase();

    render(await SavedPage());

    expect(from).toHaveBeenCalledWith("saved_articles");
    // 목록은 본문(markdown)을 읽지 않는다.
    expect(String(select.mock.calls[0][0])).not.toContain("markdown");
    expect(order).toHaveBeenCalledWith("saved_at", { ascending: false });

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    const first = within(items[0]);
    expect(first.getByRole("link", { name: /최근에 저장한 글/ })).toHaveAttribute("href", "/saved/id-new");
    expect(first.getByText("Steph's blog")).toBeInTheDocument();
    expect(first.getByText(/2026/)).toBeInTheDocument();
  });

  test("제목이 비어 있으면 주소를 제목 자리에 보여 준다", async () => {
    mockSupabase();

    render(await SavedPage());

    const second = within(screen.getAllByRole("listitem")[1]);
    expect(second.getByRole("link", { name: /example\.com\/old/ })).toHaveAttribute("href", "/saved/id-old");
  });

  test("저장한 글이 없으면 저장하는 방법과 변환 화면으로 가는 링크를 보여 준다", async () => {
    mockSupabase({ rows: [] });

    render(await SavedPage());

    expect(screen.getByText("저장한 글이 아직 없습니다")).toBeInTheDocument();
    expect(screen.getByText(/변환한 뒤 저장/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "변환하러 가기" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  test("목록을 불러오지 못하면 빈 상태가 아니라 오류를 보여 준다", async () => {
    mockSupabase({ error: true });

    render(await SavedPage());

    expect(screen.getByRole("alert")).toHaveTextContent("저장한 글을 불러오지 못했습니다");
    expect(screen.queryByText("저장한 글이 아직 없습니다")).not.toBeInTheDocument();
  });

  test("로그인하지 않았으면 로그인 화면으로 보내고 돌아올 주소를 남긴다", async () => {
    const { from } = mockSupabase({ userId: null });

    await expect(SavedPage()).rejects.toThrow("NEXT_REDIRECT /auth/login?next=/saved");
    expect(from).not.toHaveBeenCalled();
  });
});
