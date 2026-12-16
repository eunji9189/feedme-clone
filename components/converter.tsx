"use client";

import { AlertCircleIcon, XIcon } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { ArticleCard, type Article } from "@/components/article-card";
import { SaveButton } from "@/components/save-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ERROR_MESSAGES, type ConvertErrorCode } from "@/lib/errors";

type ErrorInfo = { title: string; description: string };

const errorOf = (code: ConvertErrorCode): ErrorInfo => ERROR_MESSAGES[code];

export function Converter() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  // 저장할 때 쓰는 주소는 변환한 시점의 주소다. 이후 입력란을 고쳐도 바뀌지 않는다.
  const [sourceUrl, setSourceUrl] = useState("");
  const controller = useRef<AbortController | null>(null);

  async function convert(event: FormEvent) {
    event.preventDefault();
    // 상태 갱신은 비동기로 반영되므로, 같은 순간의 중복 제출은 진행 중 표시(ref)로 막는다.
    if (controller.current) return;
    const target = url.trim();
    setArticle(null);
    setError(null);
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
      if (response.ok) {
        setArticle(data as Article);
        setSourceUrl(target);
      } else setError((data?.error as ErrorInfo) ?? errorOf("fetch-failed"));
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
        <ArticleCard
          article={article}
          url={sourceUrl}
          actions={({ setStatus }) => (
            <SaveButton article={article} url={sourceUrl} setStatus={setStatus} />
          )}
        />
      )}
    </main>
  );
}
