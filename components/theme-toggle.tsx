"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

const subscribe = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  // 서버와 첫 클라이언트 렌더에서는 테마를 알 수 없으므로 마운트 뒤에만 실제 상태를 그린다.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  if (!mounted) {
    return (
      <Button variant="outline" size="sm" disabled aria-label="테마 전환">
        <MoonIcon data-icon="inline-start" />
        <span className="hidden sm:inline">다크 모드</span>
      </Button>
    );
  }

  const isDark = resolvedTheme === "dark";
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={isDark ? "라이트 모드로 전환" : "다크 모드로 전환"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? <SunIcon data-icon="inline-start" /> : <MoonIcon data-icon="inline-start" />}
      <span className="hidden sm:inline">{isDark ? "라이트 모드" : "다크 모드"}</span>
    </Button>
  );
}
