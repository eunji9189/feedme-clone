import { describe, expect, test } from "vitest";

import {
  buildLlmHandoff,
  buildPayload,
  markdownFilename,
} from "@/lib/export";

const MD = "# 제목\n\n본문입니다.";

describe("buildPayload: 프롬프트와 본문 합치기", () => {
  test("프롬프트가 없으면 본문만 돌려준다", () => {
    expect(buildPayload("", MD)).toBe(MD);
  });

  test("프롬프트가 있으면 프롬프트, 빈 줄, 본문 순서다", () => {
    expect(buildPayload("요약해줘", MD)).toBe("요약해줘\n\n" + MD);
  });

  test("공백뿐인 프롬프트는 없는 것으로 본다", () => {
    expect(buildPayload("   \n ", MD)).toBe(MD);
  });
});

describe("buildLlmHandoff: LLM으로 넘기는 방식", () => {
  test("짧으면 ChatGPT 새 채팅 주소에 질문을 채워 넘긴다", () => {
    const handoff = buildLlmHandoff("chatgpt", "요약해줘\n\nhello");

    expect(handoff).toEqual({
      mode: "url",
      url: "https://chatgpt.com/?q=" + encodeURIComponent("요약해줘\n\nhello"),
    });
  });

  test("짧으면 Claude 새 채팅 주소에 질문을 채워 넘긴다", () => {
    const handoff = buildLlmHandoff("claude", "hello world");

    expect(handoff).toEqual({
      mode: "url",
      url: "https://claude.ai/new?q=" + encodeURIComponent("hello world"),
    });
  });

  test("6,000자를 넘으면 전체를 복사하게 하고 빈 새 채팅 주소를 준다", () => {
    const text = "a".repeat(6001);

    expect(buildLlmHandoff("chatgpt", text)).toEqual({
      mode: "clipboard",
      url: "https://chatgpt.com/",
      text,
    });
    expect(buildLlmHandoff("claude", text)).toEqual({
      mode: "clipboard",
      url: "https://claude.ai/new",
      text,
    });
  });

  test("정확히 6,000자는 주소로 넘긴다", () => {
    expect(buildLlmHandoff("claude", "a".repeat(6000)).mode).toBe("url");
  });

  test("글자 수는 적어도 인코딩된 주소가 너무 길면 복사 방식으로 넘긴다", () => {
    // 한글 1,500자는 인코딩하면 13,000자를 넘어 브라우저와 서버 한도를 위협한다.
    const text = "가".repeat(1500);

    const handoff = buildLlmHandoff("chatgpt", text);

    expect(handoff.mode).toBe("clipboard");
    if (handoff.mode === "clipboard") expect(handoff.text).toBe(text);
  });
});

describe("markdownFilename: 내려받을 파일 이름", () => {
  test("제목으로 파일 이름을 만든다", () => {
    expect(markdownFilename("File over app", "https://stephango.com/x")).toBe(
      "file-over-app.md"
    );
  });

  test("한글 제목은 그대로 쓰고 파일에 못 쓰는 문자는 뺀다", () => {
    expect(
      markdownFilename("파일이 앱보다 오래간다: 왜? / 어떻게", "https://a.com")
    ).toBe("파일이-앱보다-오래간다-왜-어떻게.md");
  });

  test("제목이 없으면 도메인을 쓴다", () => {
    expect(markdownFilename("", "https://www.example.com/a/b")).toBe(
      "example.com.md"
    );
  });
});
