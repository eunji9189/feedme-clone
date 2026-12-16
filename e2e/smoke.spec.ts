import { expect, test } from "@playwright/test";

test("홈 화면이 열리고 URL 입력란과 변환 버튼이 보인다", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("URL → Markdown");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("URL → Markdown");
  await expect(page.getByRole("textbox", { name: "웹 페이지 주소" })).toBeVisible();
  await expect(page.getByRole("button", { name: "변환하기" })).toBeVisible();
});
