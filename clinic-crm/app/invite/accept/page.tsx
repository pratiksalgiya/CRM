'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

function AcceptInviteInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const token = searchParams.get('token') || ''
  const [msg, setMsg] = useState('Checking invitation…')
  const [err, setErr] = useState('')

  useEffect(() => {
    const run = async () => {
      if (!token) {
        setErr('Missing invitation token.')
        setMsg('')
        return
      }
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        const next = encodeURIComponent(`/invite/accept?token=${encodeURIComponent(token)}`)
        router.replace(`/login?next=${next}`)
        return
      }

      const res = await fetch('/api/clinic/invite/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErr(body.error || 'Could not accept invitation.')
        setMsg('')
        return
      }
      setMsg('Welcome! Redirecting to your dashboard…')
      setTimeout(() => router.replace('/dashboard'), 1200)
    }
    run()
  }, [token, router])

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full bg-white shadow rounded-lg p-6 text-center">
        <h1 className="text-lg font-medium text-gray-900">Clinic invitation</h1>
        {msg && <p className="mt-3 text-sm text-gray-600">{msg}</p>}
        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      </div>
    </div>
  )
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <p className="text-gray-600">Loading…</p>
        </div>
      }
    >
      <AcceptInviteInner />
    </Suspense>
  )
}
