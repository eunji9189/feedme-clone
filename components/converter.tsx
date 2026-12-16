"use client";

import {
  AlertCircleIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ArrowUpRightIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { MarkdownView } from "@/components/markdown-view";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ERROR_MESSAGES, type ConvertErrorCode } from "@/lib/errors";
import {
  buildLlmHandoff,
  buildPayload,
  markdownFilename,
  type LlmService,
} from "@/lib/export";

type Article = { title: string; author: string; site: string; markdown: string };
type ErrorInfo = { title: string; description: string };

const PRESETS = ["요약해줘", "한국어로 번역해줘", "쉽게 설명해줘"] as const;
const NONE = "none";
const CUSTOM = "custom";
const SERVICE_NAMES: Record<LlmService, string> = { chatgpt: "ChatGPT", claude: "Claude" };

const errorOf = (code: ConvertErrorCode): ErrorInfo => ERROR_MESSAGES[code];

export function Converter() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [choice, setChoice] = useState<string>(NONE);
  const [custom, setCustom] = useState("");
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const promptText = choice === NONE ? "" : choice === CUSTOM ? custom : choice;
  const payload = article ? buildPayload(promptText, article.markdown) : "";
  const willCopy = article ? buildLlmHandoff("chatgpt", payload).mode === "clipboard" : false;

  async function convert(event: FormEvent) {
    event.preventDefault();
    // 상태 갱신은 비동기로 반영되므로, 같은 순간의 중복 제출은 진행 중 표시(ref)로 막는다.
    if (controller.current) return;
    const target = url.trim();
    setArticle(null);
    setError(null);
    setStatus("");
    if (!target) {
      setError(errorOf("invalid-url"));
      return;
    }

    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: target }),
        signal: current.signal,
      });
      const data = await response.json();
      if (current.signal.aborted) return;
      if (response.ok) setArticle(data as Article);
      else setError((data?.error as ErrorInfo) ?? errorOf("fetch-failed"));
    } catch {
      if (!current.signal.aborted) setError(errorOf("fetch-failed"));
    } finally {
      if (controller.current === current) {
        controller.current = null;
        setLoading(false);
      }
    }
  }

  function clearAll() {
    controller.current?.abort();
    controller.current = null;
    setLoading(false);
    setUrl("");
    setArticle(null);
    setError(null);
    setChoice(NONE);
    setCustom("");
    setStatus("");
    setCopied(false);
  }

  async function copyMarkdown() {
    if (!article) return;
    try {
      await navigator.clipboard.writeText(article.markdown);
    } catch {
      setStatus("복사하지 못했습니다. 본문을 직접 선택해 복사해 주세요.");
      return;
    }
    setCopied(true);
    setStatus("Markdown 본문을 클립보드에 복사했습니다.");
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 2000);
  }

  function downloadMarkdown() {
    if (!article) return;
    const filename = markdownFilename(article.title, url);
    const blob = new Blob([article.markdown], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(href);
    setStatus(`${filename} 파일을 내려받았습니다.`);
  }

  async function openInLlm(service: LlmService) {
    const name = SERVICE_NAMES[service];
    const handoff = buildLlmHandoff(service, payload);
    // 사용자 클릭 직후에 창을 열어야 팝업 차단을 피한다. 클립보드 복사는 같은 클릭에서 함께 시작한다.
    const copying =
      handoff.mode === "clipboard"
        ? Promise.resolve().then(() => navigator.clipboard.writeText(handoff.text))
        : null;
    window.open(handoff.url, "_blank", "noopener,noreferrer");
    if (!copying) {
      setStatus(`${name} 새 채팅을 열었습니다. 질문이 채워진 상태로 시작합니다.`);
      return;
    }
    try {
      await copying;
      setStatus(`전체 내용을 클립보드에 복사했습니다. ${name} 새 채팅창에 붙여넣으세요.`);
    } catch {
      setStatus("클립보드에 복사하지 못했습니다. 본문을 직접 복사해 붙여넣어 주세요.");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-semibold tracking-tight">URL → Markdown</h1>
          <p className="text-sm text-muted-foreground">
            웹 페이지 본문을 Markdown으로 뽑아 LLM에 바로 넘깁니다.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <form onSubmit={convert} noValidate className="flex flex-col gap-2">
        <Label htmlFor="url">웹 페이지 주소</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Input
              id="url"
              type="text"
              inputMode="url"
              autoComplete="off"
              placeholder="https://example.com/article"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              className="h-10 pr-10"
            />
            {(url || article || error) && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="지우기"
                onClick={clearAll}
                className="absolute top-1 right-1"
              >
                <XIcon />
              </Button>
            )}
          </div>
          <Button type="submit" size="lg" disabled={loading} className="sm:px-4">
            {loading ? "변환 중…" : "변환하기"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          주소를 붙여넣고 Enter 또는 변환하기를 누르세요.
        </p>
      </form>

      {loading && (
        <Card role="status" aria-busy="true" className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <Skeleton className="h-6 w-3/5" />
            <Skeleton className="h-4 w-2/5" />
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 py-5">
            <p className="text-xs text-muted-foreground">본문을 가져오는 중입니다…</p>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      )}

      {error && !loading && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>{error.title}</AlertTitle>
          <AlertDescription>{error.description}</AlertDescription>
        </Alert>
      )}

      {article && !loading && (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle role="heading" aria-level={2} className="text-xl leading-snug text-balance">
              {article.title || "제목 없음"}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {article.author && <span data-testid="result-author">{article.author}</span>}
              {article.site && article.site !== article.author && <span>{article.site}</span>}
              <Badge variant="secondary">{article.markdown.length.toLocaleString("ko-KR")}자</Badge>
            </div>
            <CardAction className="flex gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={copied ? "복사됨" : "복사하기"}
                onClick={copyMarkdown}
              >
                {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
                <span className="hidden sm:inline">{copied ? "복사됨" : "복사하기"}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label=".md 다운로드"
                onClick={downloadMarkdown}
              >
                <DownloadIcon data-icon="inline-start" />
                <span className="hidden sm:inline">.md 다운로드</span>
              </Button>
            </CardAction>
          </CardHeader>

          <div className="flex flex-col gap-3 border-b bg-muted/50 px-4 py-4 sm:px-6">
            <div className="flex flex-col gap-2">
              <p id="prompt-label" className="text-sm font-medium">
                LLM으로 보내기
              </p>
              <RadioGroup
                aria-labelledby="prompt-label"
                value={choice}
                onValueChange={(value) => setChoice(String(value))}
                className="flex flex-wrap gap-x-4 gap-y-2"
              >
                {[
                  [NONE, "프롬프트 없음"],
                  ...PRESETS.map((preset) => [preset, preset]),
                  [CUSTOM, "직접 입력"],
                ].map(([value, label]) => (
                  <Label key={value} className="cursor-pointer gap-2 text-sm font-normal">
                    <RadioGroupItem value={value} />
                    {label}
                  </Label>
                ))}
              </RadioGroup>
            </div>

            {choice === CUSTOM && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="custom-prompt">직접 입력할 프롬프트</Label>
                <Textarea
                  id="custom-prompt"
                  rows={2}
                  placeholder="예: 핵심 주장 세 가지만 뽑아줘"
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">이번 한 번만 쓰이고 저장되지 않습니다.</p>
              </div>
            )}

            <p data-testid="payload-hint" className="text-xs text-muted-foreground">
              넘겨지는 내용: {promptText.trim() ? "프롬프트 + " : ""}본문{" "}
              {article.markdown.length.toLocaleString("ko-KR")}자
              {willCopy && " · 길어서 클립보드로 복사한 뒤 새 채팅을 엽니다"}
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" size="lg" onClick={() => openInLlm("chatgpt")}>
                ChatGPT로 열기
                <ArrowUpRightIcon data-icon="inline-end" />
              </Button>
              <Button type="button" size="lg" onClick={() => openInLlm("claude")}>
                Claude로 열기
                <ArrowUpRightIcon data-icon="inline-end" />
              </Button>
            </div>
            <p role="status" aria-live="polite" className="min-h-5 text-sm">
              {status}
            </p>
          </div>

          <CardContent className="py-5">
            <MarkdownView markdown={article.markdown} />
          </CardContent>
        </Card>
      )}
    </main>
  );
}
