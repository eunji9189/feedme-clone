import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";

function mockSystemTheme(dark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: dark && query.includes("dark"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }))
  );
}

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
});
afterEach(() => vi.unstubAllGlobals());

test("처음 방문하면 OS 설정을 따른다", async () => {
  mockSystemTheme(true);

  renderToggle();

  expect(await screen.findByRole("button", { name: "라이트 모드로 전환" })).toBeInTheDocument();
  expect(document.documentElement).toHaveClass("dark");
});

test("토글하면 라이트와 다크가 바뀌고 선택이 저장된다", async () => {
  mockSystemTheme(false);
  const user = userEvent.setup();
  renderToggle();

  await user.click(await screen.findByRole("button", { name: "다크 모드로 전환" }));

  expect(document.documentElement).toHaveClass("dark");
  expect(localStorage.getItem("theme")).toBe("dark");

  await user.click(screen.getByRole("button", { name: "라이트 모드로 전환" }));

  expect(document.documentElement).not.toHaveClass("dark");
  expect(localStorage.getItem("theme")).toBe("light");
});

test("저장된 선택은 OS 설정보다 우선하며 새로고침 뒤에도 유지된다", async () => {
  mockSystemTheme(true);
  localStorage.setItem("theme", "light");

  renderToggle();

  expect(await screen.findByRole("button", { name: "다크 모드로 전환" })).toBeInTheDocument();
  expect(document.documentElement).not.toHaveClass("dark");
});
