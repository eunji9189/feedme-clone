import { isHttpUrl } from "@/lib/http-url";
import { createClient } from "@/lib/supabase/server";

// 변환 가능한 페이지는 최대 5MB이므로, 그보다 훨씬 큰 본문은 저장하지 않는다.
const MAX_MARKDOWN_LENGTH = 5_000_000;
const FIELDS = ["url", "title", "author", "site", "markdown"] as const;

function fail(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

export async function POST(request: Request): Promise<Response> {
  const supabase = await createClient();
  // 클라이언트 상태가 아니라 서버에서 검증된 사용자로 저장 권한을 판단한다.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return fail("unauthenticated", "로그인이 필요합니다.", 401);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("invalid", "저장할 내용을 읽지 못했습니다.", 400);
  }
  if (FIELDS.some((field) => typeof body?.[field] !== "string")) {
    return fail("invalid", "저장할 내용이 올바르지 않습니다.", 400);
  }

  const article = {
    url: (body.url as string).trim(),
    title: body.title as string,
    author: body.author as string,
    site: body.site as string,
    markdown: body.markdown as string,
  };
  if (
    !isHttpUrl(article.url) ||
    !article.markdown.trim() ||
    article.markdown.length > MAX_MARKDOWN_LENGTH
  ) {
    return fail("invalid", "저장할 수 없는 주소이거나 본문이 비었거나 너무 깁니다.", 400);
  }

  // 같은 사용자의 같은 주소는 새 항목을 만들지 않고 최신 내용으로 덮어쓴다.
  const { data: saved, error } = await supabase
    .from("saved_articles")
    .upsert({ user_id: userId, ...article }, { onConflict: "user_id,url" })
    .select("id")
    .single();
  if (error || !saved) return fail("save-failed", "저장하지 못했습니다.", 500);

  return Response.json({ id: saved.id });
}
