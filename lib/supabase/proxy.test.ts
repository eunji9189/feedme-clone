import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { updateSession } from "@/lib/supabase/proxy";

const getClaims = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims } }),
}));

const request = (path: string) => new NextRequest(`http://localhost:3000${path}`);

beforeEach(() => {
  getClaims.mockReset();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
});

describe("보호된 경로", () => {
  test.each(["/settings", "/saved", "/saved/3b1f8a52-0000-4000-8000-000000000001"])(
    "로그인하지 않고 %s에 들어가면 로그인 화면으로 보내고 돌아올 경로를 남긴다",
    async (path) => {
      getClaims.mockResolvedValue({ data: null });

      const response = await updateSession(request(path));

      expect(response.status).toBe(307);
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/auth/login");
      expect(location.searchParams.get("next")).toBe(path);
    },
  );

  test("로그인한 사용자는 /saved로 그대로 들어간다", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } } });

    const response = await updateSession(request("/saved"));

    expect(response.headers.get("location")).toBeNull();
  });

  test("변환 화면은 로그인하지 않아도 열린다", async () => {
    getClaims.mockResolvedValue({ data: null });

    const response = await updateSession(request("/"));

    expect(response.headers.get("location")).toBeNull();
  });
});
