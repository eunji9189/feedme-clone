import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { SiteHeader } from "@/components/site-header";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

function mockClaims(signedIn: boolean) {
  const getClaims = vi.fn(async () => ({ data: signedIn ? { claims: { sub: "user-1" } } : null, error: null }));
  vi.mocked(createClient).mockResolvedValue({ auth: { getClaims } } as never);
}

beforeEach(() => vi.resetAllMocks());

describe("공용 헤더", () => {
  test("로그인한 사용자에게는 저장한 글 링크를 보여 준다", async () => {
    mockClaims(true);

    render(await SiteHeader());

    expect(screen.getByRole("link", { name: "저장한 글" })).toHaveAttribute("href", "/saved");
  });

  test("로그인하지 않은 사용자에게는 저장한 글 링크를 보여 주지 않는다", async () => {
    mockClaims(false);

    render(await SiteHeader());

    expect(screen.queryByRole("link", { name: "저장한 글" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인" })).toBeInTheDocument();
  });
});
