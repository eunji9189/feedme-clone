"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type UpdateProfileState = { ok: boolean; message: string } | null;

export async function updateProfile(
  _prev: UpdateProfileState,
  formData: FormData,
): Promise<UpdateProfileState> {
  const supabase = await createClient();
  // 클라이언트 상태가 아니라 서버에서 검증된 사용자로 권한을 판단한다.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { ok: false, message: "로그인이 필요합니다." };

  const fullName = String(formData.get("full_name") ?? "").trim().slice(0, 100);
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName || null })
    .eq("id", userId);

  if (error) return { ok: false, message: "저장하지 못했습니다. 잠시 뒤 다시 시도하세요." };
  revalidatePath("/settings");
  return { ok: true, message: "저장했습니다." };
}
