import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";

const MARKDOWN = "첫 문단입니다.\n\n## 왜 파일인가\n\n앱은 사라집니다.";
const ARTICLE = {
  title: "File over app",
  author: "Steph Ango",
  site: "Steph's blog",
  markdown: MARKDOWN,
};

type Deferred = { resolve: (r: Response) => void };

function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  const fn = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    return handler(body.url);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const ok = (data: object = ARTICLE) => Response.json(data);
const fail = (code: string, title: string, description: string, status = 422) =>
  Response.json({ error: { code, title, description } }, { status });

function setup() {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, "writeText");
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  render(<Converter />);
  return { user, writeText, open };
}

async function convert(user: ReturnType<typeof userEvent.setup>, url = "https://example.com/a") {
  await user.type(screen.getByRole("textbox", { name: "웹 페이지 주소" }), url);
  await user.click(screen.getByRole("button", { name: "변환하기" }));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("변환 결과 표시", () => {
  test("주소를 변환하면 제목·저자 헤더와 렌더링된 Markdown이 보인다", async () => {
    const fetchMock = mockFetch(() => ok());
    const { user } = setup();

    await convert(user);

    expect(await screen.findByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(screen.getByText("Steph Ango")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "왜 파일인가" })).toBeInTheDocument();
    expect(screen.getByText("앱은 사라집니다.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/convert",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ url: "https://example.com/a" }) })
    );
  });

  test("저자가 없으면 저자 줄을 그리지 않는다", async () => {
    mockFetch(() => ok({ ...ARTICLE, author: "" }));
    const { user } = setup();

    await convert(user);

    await screen.findByRole("heading", { level: 2, name: "File over app" });
    expect(screen.queryByTestId("result-author")).not.toBeInTheDocument();
  });

  test("표와 각주 같은 GFM 문법도 렌더링한다", async () => {
    mockFetch(() =>
      ok({ ...ARTICLE, markdown: "| 이름 | 값 |\n| --- | --- |\n| 가 | 1 |\n\n각주가 있습니다.[^1]\n\n[^1]: 각주 본문" })
    );
    const { user } = setup();

    await convert(user);

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "이름" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "1" })).toBeInTheDocument();
  });

  test("사이트 이름이 저자와 같으면 한 번만 보여준다", async () => {
    mockFetch(() => ok({ ...ARTICLE, site: "Steph Ango" }));
    const { user } = setup();

    await convert(user);

    await screen.findByRole("heading", { level: 2, name: "File over app" });
    expect(screen.getAllByText("Steph Ango")).toHaveLength(1);
  });

  test("Markdown 안의 스크립트와 이벤트 핸들러 HTML은 실행되거나 요소로 그려지지 않는다", async () => {
    mockFetch(() =>
      ok({
        ...ARTICLE,
        markdown: '안전한 글\n\n<script>window.__pwned = 1</script>\n\n<img src=x onerror="window.__pwned = 2">\n\n[링크](javascript:alert(1))',
      })
    );
    const { user } = setup();

    await convert(user);

    await screen.findByText("안전한 글");
    const article = screen.getByRole("article");
    expect(article.querySelector("script")).toBeNull();
    expect(article.querySelector("img")).toBeNull();
    expect(article.querySelector("[onerror]")).toBeNull();
    const link = within(article).queryByRole("link", { name: "링크" });
    expect(link?.getAttribute("href") ?? "").not.toMatch(/^javascript:/i);
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });
});

describe("변환 중 상태", () => {
  test("변환 중에는 진행 상태가 보이고 버튼이 중복 실행되지 않는다", async () => {
    let finish!: Deferred["resolve"];
    const fetchMock = mockFetch(
      () => new Promise<Response>((resolve) => { finish = resolve; })
    );
    const { user } = setup();

    await convert(user);

    const busy = screen.getByRole("button", { name: "변환 중…" });
    expect(busy).toBeDisabled();
    expect(screen.getByText("본문을 가져오는 중입니다…")).toBeInTheDocument();
    await user.click(busy);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    finish(ok());
    expect(await screen.findByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변환하기" })).toBeEnabled();
  });

  test("같은 순간에 제출이 두 번 들어와도 요청은 한 번만 보낸다", async () => {
    const fetchMock = mockFetch(() => new Promise<Response>(() => {}));
    const { user } = setup();
    await user.type(screen.getByRole("textbox", { name: "웹 페이지 주소" }), "https://example.com/a");
    const form = screen.getByRole("textbox", { name: "웹 페이지 주소" }).closest("form")!;

    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("Enter 키로도 변환한다", async () => {
    const fetchMock = mockFetch(() => ok());
    const { user } = setup();

    await user.type(screen.getByRole("textbox", { name: "웹 페이지 주소" }), "https://example.com/a{Enter}");

    expect(await screen.findByRole("heading", { level: 2, name: "File over app" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("오류 상태", () => {
  test.each([
    ["invalid-url", "주소 형식이 올바르지 않습니다", "http:// 또는 https://로 시작하는 웹 페이지 주소를 입력해 주세요.", 400],
    ["fetch-failed", "페이지를 가져오지 못했습니다", "사이트가 응답하지 않거나 접근을 막았습니다.", 502],
    ["not-html", "웹 페이지가 아닙니다", "HTML 문서가 아닌 파일은 변환할 수 없습니다.", 422],
    ["empty", "본문을 찾지 못했습니다", "읽을 수 있는 글이 나오지 않았습니다.", 422],
  ])("%s 오류는 한국어 메시지를 보여주고 입력한 주소를 남긴다", async (code, title, description, status) => {
    mockFetch(() => fail(code, title, description, status));
    const { user } = setup();

    await convert(user, "https://example.com/bad");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(description);
    expect(screen.getByRole("textbox", { name: "웹 페이지 주소" })).toHaveValue("https://example.com/bad");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  test("서버에 닿지 못하면 가져오기 실패 메시지를 보여준다", async () => {
    mockFetch(() => { throw new TypeError("Failed to fetch"); });
    const { user } = setup();

    await convert(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("페이지를 가져오지 못했습니다");
  });

  test("새 변환을 시작하면 이전 오류와 이전 결과가 사라진다", async () => {
    let calls = 0;
    mockFetch(() => (++calls === 1 ? ok() : fail("empty", "본문을 찾지 못했습니다", "설명")));
    const { user } = setup();

    await convert(user);
    await screen.findByRole("article");
    await user.click(screen.getByRole("button", { name: "변환하기" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
});

describe("지우기", () => {
  test("입력, 결과, 오류, 프롬프트 선택과 직접 입력을 모두 초기 상태로 돌린다", async () => {
    mockFetch(() => ok());
    const { user } = setup();
    await convert(user);
    await screen.findByRole("article");
    await user.click(screen.getByRole("radio", { name: "직접 입력" }));
    await user.type(screen.getByRole("textbox", { name: "직접 입력할 프롬프트" }), "세 줄로 정리해줘");

    await user.click(screen.getByRole("button", { name: "지우기" }));

    expect(screen.getByRole("textbox", { name: "웹 페이지 주소" })).toHaveValue("");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "지우기" })).not.toBeInTheDocument();

    mockFetch(() => ok());
    await convert(user);
    await screen.findByRole("article");
    expect(screen.getByRole("radio", { name: "프롬프트 없음" })).toBeChecked();
    expect(screen.queryByRole("textbox", { name: "직접 입력할 프롬프트" })).not.toBeInTheDocument();
  });

  test("오류 상태에서도 지우기로 초기화한다", async () => {
    mockFetch(() => fail("empty", "본문을 찾지 못했습니다", "설명"));
    const { user } = setup();
    await convert(user);
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: "지우기" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "웹 페이지 주소" })).toHaveValue("");
  });
});

describe("내보내기: 복사와 다운로드", () => {
  test("복사하기는 프롬프트 없이 Markdown 본문만 복사하고 피드백을 준다", async () => {
    mockFetch(() => ok());
    const { user, writeText } = setup();
    await convert(user);
    await screen.findByRole("article");
    await user.click(screen.getByRole("radio", { name: "요약해줘" }));

    await user.click(screen.getByRole("button", { name: "복사하기" }));

    expect(writeText).toHaveBeenCalledWith(MARKDOWN);
    expect(await screen.findByRole("button", { name: "복사됨" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Markdown 본문을 클립보드에 복사했습니다.");
  });

  test(".md 다운로드는 본문만 담은 파일을 제목으로 만든 이름으로 내려받는다", async () => {
    mockFetch(() => ok());
    const created: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => { created.push(blob as Blob); return "blob:test"; });
    URL.revokeObjectURL = vi.fn();
    let downloadName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download;
    });
    const { user } = setup();
    await convert(user);
    await screen.findByRole("article");
    await user.click(screen.getByRole("radio", { name: "요약해줘" }));

    await user.click(screen.getByRole("button", { name: ".md 다운로드" }));

    expect(downloadName).toBe("file-over-app.md");
    expect(created).toHaveLength(1);
    expect(await created[0].text()).toBe(MARKDOWN);
    expect(created[0].type).toMatch(/^text\/markdown/);
  });
});

describe("LLM으로 열기", () => {
  async function ready(markdown = MARKDOWN) {
    mockFetch(() => ok({ ...ARTICLE, markdown }));
    const ctx = setup();
    await convert(ctx.user);
    await screen.findByRole("article");
    return ctx;
  }

  test("프롬프트 없음이면 본문만 ChatGPT 새 채팅 주소에 채워 연다", async () => {
    const { user, open, writeText } = await ready();

    await user.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));

    expect(open).toHaveBeenCalledWith(
      "https://chatgpt.com/?q=" + encodeURIComponent(MARKDOWN),
      "_blank",
      "noopener,noreferrer"
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  test("프리셋을 고르면 프롬프트, 빈 줄, 본문 순서로 Claude에 넘긴다", async () => {
    const { user, open } = await ready();
    await user.click(screen.getByRole("radio", { name: "한국어로 번역해줘" }));

    await user.click(screen.getByRole("button", { name: /Claude로 열기/ }));

    expect(open).toHaveBeenCalledWith(
      "https://claude.ai/new?q=" + encodeURIComponent("한국어로 번역해줘\n\n" + MARKDOWN),
      "_blank",
      "noopener,noreferrer"
    );
  });

  test("직접 입력을 고르면 입력란이 나타나고 입력한 문구를 쓴다", async () => {
    const { user, open } = await ready();
    expect(screen.queryByRole("textbox", { name: "직접 입력할 프롬프트" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "직접 입력" }));
    await user.type(screen.getByRole("textbox", { name: "직접 입력할 프롬프트" }), "핵심만 세 줄로");
    await user.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));

    expect(open).toHaveBeenCalledWith(
      "https://chatgpt.com/?q=" + encodeURIComponent("핵심만 세 줄로\n\n" + MARKDOWN),
      "_blank",
      "noopener,noreferrer"
    );
  });

  test("직접 입력이 비어 있으면 프롬프트 없이 본문만 넘어간다", async () => {
    const { user, open } = await ready();
    await user.click(screen.getByRole("radio", { name: "직접 입력" }));

    await user.click(screen.getByRole("button", { name: /Claude로 열기/ }));

    expect(open).toHaveBeenCalledWith(
      "https://claude.ai/new?q=" + encodeURIComponent(MARKDOWN),
      "_blank",
      "noopener,noreferrer"
    );
  });

  test("너무 길면 전체를 클립보드에 복사하고 빈 새 채팅을 연 뒤 붙여넣기 안내를 보여준다", async () => {
    const long = "가나다라마바사 ".repeat(1200);
    const { user, open, writeText } = await ready(long);
    await user.click(screen.getByRole("radio", { name: "요약해줘" }));

    await user.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));

    expect(writeText).toHaveBeenCalledWith("요약해줘\n\n" + long);
    expect(open).toHaveBeenCalledWith("https://chatgpt.com/", "_blank", "noopener,noreferrer");
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "클립보드에 복사했습니다. ChatGPT 새 채팅창에 붙여넣으세요."
      )
    );
  });

  test("클립보드 API를 쓸 수 없어도 새 채팅은 열리고 직접 복사하라는 안내를 보여준다", async () => {
    const long = "가나다라마바사 ".repeat(1200);
    const { user, open } = await ready(long);
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });

    await user.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));

    expect(open).toHaveBeenCalledWith("https://chatgpt.com/", "_blank", "noopener,noreferrer");
    expect(await screen.findByRole("status")).toHaveTextContent("클립보드에 복사하지 못했습니다");
  });

  test("넘겨질 글자 수를 안내하고 길면 클립보드 방식임을 알려준다", async () => {
    const { user } = await ready("가".repeat(2000));

    expect(screen.getByTestId("payload-hint")).toHaveTextContent("본문 2,000자");
    expect(screen.getByTestId("payload-hint")).toHaveTextContent("클립보드");
    await user.click(screen.getByRole("radio", { name: "요약해줘" }));
    expect(screen.getByTestId("payload-hint")).toHaveTextContent("프롬프트 + 본문 2,000자");
  });

  test("직접 입력한 프롬프트는 어떤 저장소에도 남지 않는다", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("radio", { name: "직접 입력" }));

    await user.type(screen.getByRole("textbox", { name: "직접 입력할 프롬프트" }), "비밀스러운 한 번짜리 프롬프트");
    await user.click(screen.getByRole("button", { name: /Claude로 열기/ }));

    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie;
    expect(stored).not.toContain("비밀스러운");
  });
});
