import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return fail("unauthenticated", "로그인이 필요합니다.", 401);
  if (!UUID.test(id)) return fail("not-found", "저장한 글을 찾을 수 없습니다.", 404);

  // 행 수준 보안이 본인 글만 보이게 하므로, 남의 글이나 없는 글은 지워진 행이 0개로 나온다.
  const { data: removed, error } = await supabase
    .from("saved_articles")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return fail("delete-failed", "삭제하지 못했습니다.", 500);
  if (!removed?.length) return fail("not-found", "저장한 글을 찾을 수 없습니다.", 404);

  return Response.json({ ok: true });
}
