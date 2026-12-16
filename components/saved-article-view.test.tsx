import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { SavedArticleView } from "@/components/saved-article-view";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

const ID = "3b1f8a52-0000-4000-8000-000000000001";
const ARTICLE = {
  id: ID,
  url: "https://example.com/a",
  title: "File over app",
  author: "Steph Ango",
  site: "Steph's blog",
  markdown: "첫 문단입니다.\n\n## 왜 파일인가",
  savedAt: "2026-12-16T03:00:00.000Z",
};

function setup() {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, "writeText");
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  render(<SavedArticleView {...ARTICLE} />);
  return { user, writeText, open };
}

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("저장한 글 상세", () => {
  test("다시 변환하지 않고 저장해 둔 본문과 원래 주소 링크를 보여 준다", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setup();

    expect(screen.getByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "왜 파일인가" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /원문 보기/ })).toHaveAttribute("href", "https://example.com/a");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("저장된 주소가 http(s)가 아니면 원문 링크를 만들지 않는다", () => {
    render(<SavedArticleView {...ARTICLE} url="javascript:alert(1)" />);

    expect(screen.queryByRole("link", { name: /원문 보기/ })).not.toBeInTheDocument();
  });

  test("복사와 LLM으로 열기가 변환 직후 화면과 같은 내용을 쓴다", async () => {
    const { user, writeText, open } = setup();

    await user.click(screen.getByRole("button", { name: "복사하기" }));
    expect(writeText).toHaveBeenCalledWith(ARTICLE.markdown);

    await user.click(screen.getByRole("button", { name: /Claude로 열기/ }));
    expect(String(open.mock.calls[0][0])).toContain(encodeURIComponent("첫 문단입니다."));
  });

  test("삭제를 누르면 먼저 확인을 묻고, 취소하면 아무것도 바뀌지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "삭제" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/되돌릴 수 없습니다/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "취소" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  test("삭제를 확인하면 글을 지우고 저장한 글 목록으로 돌아간다", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "삭제" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "삭제" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/saved"));
    expect(fetchMock).toHaveBeenCalledWith(`/api/saved/${ID}`, { method: "DELETE" });
    expect(refresh).toHaveBeenCalled();
  });

  test("삭제에 실패하면 실패를 알리고 글은 그대로 남는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: {} }, { status: 500 })));
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "삭제" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "삭제" }));

    expect(await screen.findByText(/삭제하지 못했습니다/)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
  });
});
