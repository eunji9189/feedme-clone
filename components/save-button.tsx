"use client";

import { BookmarkIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

import type { Article } from "@/components/article-card";
import { Button } from "@/components/ui/button";

const linkClass = "underline underline-offset-4";

type SaveButtonProps = {
  article: Article;
  /** 변환한 시점의 주소. 같은 주소를 다시 저장하면 기존 글이 갱신된다. */
  url: string;
  setStatus: (status: ReactNode) => void;
};

export function SaveButton({ article, url, setStatus }: SaveButtonProps) {
  const [saving, setSaving] = useState(false);
  // 상태 갱신은 비동기로 반영되므로, 같은 순간의 중복 클릭은 진행 중 표시(ref)로 막는다.
  const inFlight = useRef(false);

  async function save() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const response = await fetch("/api/saved", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url,
          title: article.title,
          author: article.author,
          site: article.site,
          markdown: article.markdown,
        }),
      });
      if (response.ok) {
        setStatus(
          <>
            저장한 글에 담았습니다.{" "}
            <Link href="/saved" className={linkClass}>
              저장한 글 보기
            </Link>
          </>,
        );
      } else if (response.status === 401) {
        setStatus(
          <>
            저장하려면 로그인이 필요합니다.{" "}
            <Link href="/auth/login" className={linkClass}>
              로그인하기
            </Link>
          </>,
        );
      } else {
        setStatus("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
      }
    } catch {
      setStatus("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const label = saving ? "저장 중…" : "저장";
  return (
    <Button type="button" variant="outline" size="sm" aria-label={label} disabled={saving} onClick={save}>
      <BookmarkIcon data-icon="inline-start" />
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}
