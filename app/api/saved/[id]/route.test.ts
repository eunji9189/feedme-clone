import { beforeEach, describe, expect, test, vi } from "vitest";

import { DELETE } from "@/app/api/saved/[id]/route";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

function mockSupabase(options: { userId?: string | null; rows?: { id: string }[]; error?: boolean } = {}) {
  const { userId = "user-1", rows = [{ id: "row-1" }], error = false } = options;
  const select = vi.fn(async () => (error ? { data: null, error: { message: "boom" } } : { data: rows, error: null }));
  const eq = vi.fn(() => ({ select }));
  const del = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ delete: del }));
  const getClaims = vi.fn(async () => ({
    data: userId ? { claims: { sub: userId } } : null,
    error: null,
  }));
  vi.mocked(createClient).mockResolvedValue({ auth: { getClaims }, from } as never);
  return { from, del, eq };
}

const remove = (id: string) =>
  DELETE(new Request(`http://localhost/api/saved/${id}`, { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => vi.resetAllMocks());

describe("DELETE /api/saved/[id]", () => {
  test("본인의 저장한 글을 지운다", async () => {
    const { from, eq } = mockSupabase();

    const response = await remove("3b1f8a52-0000-4000-8000-000000000001");

    expect(response.status).toBe(200);
    expect(from).toHaveBeenCalledWith("saved_articles");
    expect(eq).toHaveBeenCalledWith("id", "3b1f8a52-0000-4000-8000-000000000001");
  });

  test("로그인하지 않았으면 401이고 지우지 않는다", async () => {
    const { del } = mockSupabase({ userId: null });

    const response = await remove("3b1f8a52-0000-4000-8000-000000000001");

    expect(response.status).toBe(401);
    expect(del).not.toHaveBeenCalled();
  });

  test("지워진 행이 없으면(남의 글이거나 이미 없는 글이면) 404다", async () => {
    mockSupabase({ rows: [] });

    const response = await remove("3b1f8a52-0000-4000-8000-000000000001");

    expect(response.status).toBe(404);
  });

  test("id 형식이 올바르지 않으면 저장소를 부르지 않고 404다", async () => {
    const { del } = mockSupabase();

    const response = await remove("not-a-uuid");

    expect(response.status).toBe(404);
    expect(del).not.toHaveBeenCalled();
  });

  test("저장소 오류는 500으로 알린다", async () => {
    mockSupabase({ error: true });

    const response = await remove("3b1f8a52-0000-4000-8000-000000000001");

    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("delete-failed");
  });
});
