import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { SavedArticleView } from "@/components/saved-article-view";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SavedArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect(`/auth/login?next=/saved/${encodeURIComponent(id)}`);
  if (!UUID.test(id)) notFound();

  // 행 수준 보안이 본인 글만 보이게 하므로, 남의 글은 없는 글과 같게 보인다.
  const { data: row } = await supabase.from("saved_articles").select("*").eq("id", id).maybeSingle();
  if (!row) notFound();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Link href="/saved" className="w-fit text-sm text-muted-foreground underline underline-offset-4">
        ← 저장한 글 목록
      </Link>
      <SavedArticleView
        id={row.id}
        url={row.url}
        title={row.title}
        author={row.author}
        site={row.site}
        markdown={row.markdown}
        savedAt={row.saved_at}
      />
    </main>
  );
}
