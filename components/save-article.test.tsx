import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";

const ARTICLE = {
  title: "File over app",
  author: "Steph Ango",
  site: "Steph's blog",
  markdown: "본문입니다.",
};

type SaveReply = () => Response | Promise<Response>;

// 변환과 저장 두 경계만 흉내 낸다.
function stubApi(save: SaveReply) {
  const fn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async (input) => {
    if (String(input) === "/api/convert") return Response.json(ARTICLE);
    if (String(input) === "/api/saved") return save();
    throw new Error(`unexpected fetch ${String(input)}`);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const saveCalls = (fn: ReturnType<typeof stubApi>) =>
  fn.mock.calls.filter(([input]) => String(input) === "/api/saved");

async function convert(user: ReturnType<typeof userEvent.setup>) {
  render(<Converter />);
  await user.type(screen.getByRole("textbox", { name: "웹 페이지 주소" }), " https://example.com/a ");
  await user.click(screen.getByRole("button", { name: "변환하기" }));
  await screen.findByRole("heading", { level: 2, name: "File over app" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("저장 버튼", () => {
  test("변환만 해서는 저장하지 않고, 저장을 누르면 보이는 결과를 그대로 저장한다", async () => {
    const fetchMock = stubApi(() => Response.json({ id: "row-1" }));
    const user = userEvent.setup();
    await convert(user);

    expect(saveCalls(fetchMock)).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText("저장한 글에 담았습니다.")).toBeInTheDocument();
    const [, init] = saveCalls(fetchMock)[0];
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ url: "https://example.com/a", ...ARTICLE });
    expect(screen.getByRole("link", { name: "저장한 글 보기" })).toHaveAttribute("href", "/saved");
  });

  test("저장하는 동안 버튼이 잠겨 같은 글이 두 번 저장되지 않는다", async () => {
    let finish!: (response: Response) => void;
    const fetchMock = stubApi(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    await convert(user);

    await user.click(screen.getByRole("button", { name: "저장" }));
    const busy = screen.getByRole("button", { name: "저장 중…" });
    expect(busy).toBeDisabled();
    await user.click(busy);
    expect(saveCalls(fetchMock)).toHaveLength(1);

    finish(Response.json({ id: "row-1" }));
    expect(await screen.findByText("저장한 글에 담았습니다.")).toBeInTheDocument();
  });

  test("로그인하지 않았으면 저장하지 않고 로그인 안내를 보여 주며, 변환 결과는 그대로 남는다", async () => {
    stubApi(() => Response.json({ error: { code: "unauthenticated" } }, { status: 401 }));
    const user = userEvent.setup();
    await convert(user);

    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/저장하려면 로그인이 필요합니다/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인하기" })).toHaveAttribute("href", "/auth/login");
    expect(screen.queryByText("저장한 글에 담았습니다.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveTextContent("본문입니다.");
  });

  test("저장에 실패하면 실패를 알리고 글과 저장 버튼은 그대로 두어 다시 시도할 수 있다", async () => {
    stubApi(() => Response.json({ error: { code: "save-failed" } }, { status: 500 }));
    const user = userEvent.setup();
    await convert(user);

    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/저장하지 못했습니다/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
    expect(screen.getByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
  });

  test("네트워크가 끊겨도 실패로 알린다", async () => {
    stubApi(() => { throw new TypeError("network"); });
    const user = userEvent.setup();
    await convert(user);

    await user.click(screen.getByRole("button", { name: "저장" }));

    expect(await screen.findByText(/저장하지 못했습니다/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
  });
});
