export type LlmService = "chatgpt" | "claude";
export type LlmHandoff =
  | { mode: "url"; url: string }
  | { mode: "clipboard"; url: string; text: string };

/** 질문을 주소에 실어 보낼 수 있는 본문 길이(글자 수) 상한. */
export const URL_PAYLOAD_LIMIT = 6000;
/** 인코딩 뒤 전체 주소 길이 상한. 한글처럼 인코딩이 길어지는 글을 거른다. */
const MAX_URL_LENGTH = 8000;

const SERVICES: Record<LlmService, { chat: string; withQuestion: string }> = {
  chatgpt: { chat: "https://chatgpt.com/", withQuestion: "https://chatgpt.com/?q=" },
  claude: { chat: "https://claude.ai/new", withQuestion: "https://claude.ai/new?q=" },
};

export function buildPayload(prompt: string, markdown: string): string {
  const trimmed = prompt.trim();
  return trimmed ? `${trimmed}\n\n${markdown}` : markdown;
}

export function buildLlmHandoff(service: LlmService, text: string): LlmHandoff {
  const { chat, withQuestion } = SERVICES[service];
  if (text.length <= URL_PAYLOAD_LIMIT) {
    const url = withQuestion + encodeURIComponent(text);
    if (url.length <= MAX_URL_LENGTH) return { mode: "url", url };
  }
  return { mode: "clipboard", url: chat, text };
}

export function markdownFilename(title: string, url: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  if (slug) return `${slug}.md`;
  let host = "page";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    // keep the fallback name
  }
  return `${host}.md`;
}
