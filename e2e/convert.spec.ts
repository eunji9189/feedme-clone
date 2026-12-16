import { expect, test } from "@playwright/test";

// 외부 사이트에 의존하지 않도록 변환 API 응답을 가로챈다.
// 서버의 실제 변환은 lib/convert.test.ts가 주입한 fetch로 검증한다.
const ARTICLE = {
  title: "File over app",
  author: "Steph Ango",
  site: "stephango.com",
  markdown: "첫 문단입니다.\n\n## 왜 파일인가\n\n앱은 사라집니다.",
};

test.describe("URL 변환 흐름", () => {
  test("주소를 변환하면 제목·저자와 렌더링된 Markdown이 보이고 지우기로 초기화된다", async ({ page }) => {
    await page.route("**/api/convert", (route) => route.fulfill({ json: ARTICLE }));
    await page.goto("/");

    await page.getByRole("textbox", { name: "웹 페이지 주소" }).fill("https://example.com/a");
    await page.getByRole("button", { name: "변환하기" }).click();

    await expect(page.getByRole("heading", { level: 2, name: "File over app" })).toBeVisible();
    await expect(page.getByText("Steph Ango")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "왜 파일인가" })).toBeVisible();

    await page.getByRole("button", { name: "지우기" }).click();
    await expect(page.getByRole("textbox", { name: "웹 페이지 주소" })).toHaveValue("");
    await expect(page.getByRole("article")).toHaveCount(0);
  });

  test("내부망 주소는 실제 서버가 거절하고 오류 메시지를 보여준다", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("textbox", { name: "웹 페이지 주소" }).fill("http://127.0.0.1:3000/");
    await page.getByRole("button", { name: "변환하기" }).click();

    // Next.js의 라우트 안내(__next-route-announcer__)도 role=alert이므로 문구로 좁힌다.
    await expect(
      page.getByRole("alert").filter({ hasText: "이 주소는 가져올 수 없습니다" })
    ).toBeVisible();
  });

  test("다크모드 토글은 새로고침 뒤에도 유지된다", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    await page.getByRole("button", { name: "다크 모드로 전환" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: "라이트 모드로 전환" })).toBeVisible();
  });
});
