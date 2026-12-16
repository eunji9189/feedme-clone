"use client";

import { ArrowUpRightIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ArticleCard } from "@/components/article-card";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { isHttpUrl } from "@/lib/http-url";

type SavedArticleViewProps = {
  id: string;
  url: string;
  title: string;
  author: string;
  site: string;
  markdown: string;
  savedAt: string;
};

const savedAtFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

export function SavedArticleView({ id, url, title, author, site, markdown, savedAt }: SavedArticleViewProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove(setStatus: (status: ReactNode) => void) {
    setDeleting(true);
    try {
      const response = await fetch(`/api/saved/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(String(response.status));
      router.push("/saved");
      router.refresh();
    } catch {
      setOpen(false);
      setStatus("삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <ArticleCard
      article={{ title, author, site, markdown }}
      url={url}
      meta={
        <>
          <span>{savedAtFormat.format(new Date(savedAt))} 저장</span>
          {isHttpUrl(url) && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 underline underline-offset-4"
            >
              원문 보기
              <ArrowUpRightIcon className="size-3.5" aria-hidden />
            </a>
          )}
        </>
      }
      actions={({ setStatus }) => (
        <>
          <Button type="button" variant="outline" size="sm" aria-label="삭제" onClick={() => setOpen(true)}>
            <Trash2Icon data-icon="inline-start" />
            <span className="hidden sm:inline">삭제</span>
          </Button>
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>이 글을 삭제할까요?</AlertDialogTitle>
                <AlertDialogDescription>
                  저장한 글 목록에서 지워지며 되돌릴 수 없습니다.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>취소</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => remove(setStatus)}
                >
                  삭제
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    />
  );
}
