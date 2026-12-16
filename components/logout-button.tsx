'use client'

import { useRouter } from 'next/navigation'

import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'

export function LogoutButton() {
  const router = useRouter()

  const logout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
    // 공용 헤더와 보호된 페이지가 로그아웃 상태를 바로 반영하도록 새로 고친다.
    router.refresh()
  }

  return (
    <Button variant="outline" size="sm" onClick={logout}>
      로그아웃
    </Button>
  )
}
