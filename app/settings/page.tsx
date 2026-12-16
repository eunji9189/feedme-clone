import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/auth/login?next=/settings");

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, full_name")
    .eq("id", userId)
    .single();

  return (
    <main className="mx-auto w-full max-w-sm p-6 md:p-10">
      <Card>
        <CardHeader>
          <CardTitle className="font-medium text-lg tracking-normal">설정</CardTitle>
          <CardDescription>내 프로필을 확인하고 표시 이름을 바꿉니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            email={profile?.email ?? (data?.claims?.email as string | undefined) ?? ""}
            fullName={profile?.full_name ?? ""}
          />
        </CardContent>
      </Card>
    </main>
  );
}
