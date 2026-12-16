import { AlertCircleIcon, BookmarkIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { createClient } from "@/lib/supabase/server";

const savedAtFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });

export default async function SavedPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/auth/login?next=/saved");

  // 목록에는 본문이 필요 없으므로 읽지 않는다.
  const { data: rows, error } = await supabase
    .from("saved_articles")
    .select("id, url, title, author, site, saved_at")
    .order("saved_at", { ascending: false });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="font-heading text-xl font-semibold tracking-tight">저장한 글</h1>
        <p className="text-sm text-muted-foreground">저장 버튼으로 담아 둔 글을 최근 저장한 순서로 봅니다.</p>
      </header>

      {error || !rows ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>저장한 글을 불러오지 못했습니다</AlertTitle>
          <AlertDescription>잠시 뒤 페이지를 새로 고쳐 다시 시도해 주세요.</AlertDescription>
        </Alert>
      ) : rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookmarkIcon />
            </EmptyMedia>
            <EmptyTitle>저장한 글이 아직 없습니다</EmptyTitle>
            <EmptyDescription>주소를 변환한 뒤 저장 버튼을 누르면 이곳에 모입니다.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/" className={buttonVariants({ size: "lg" })}>
              변환하러 가기
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/saved/${row.id}`}
                  className="flex flex-col gap-1 px-4 py-3 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:px-6"
                >
                  <span className="font-medium leading-snug wrap-anywhere">{row.title || row.url}</span>
                  <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                    {row.site && <span>{row.site}</span>}
                    {row.author && row.author !== row.site && <span>{row.author}</span>}
                    <time dateTime={row.saved_at}>{savedAtFormat.format(new Date(row.saved_at))}</time>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </main>
  );
}
