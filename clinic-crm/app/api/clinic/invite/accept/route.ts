import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    if (!token) {
      return NextResponse.json({ error: 'Token required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('accept_user_invitation', {
      invite_token: token,
    })

    if (error) {
      console.error(error)
      return NextResponse.json({ error: 'Invitation could not be accepted' }, { status: 400 })
    }

    const result = data as { ok?: boolean; error?: string } | null
    if (!result || result.ok !== true) {
      const code = result?.error || 'unknown'
      const status = code === 'not_authenticated' ? 401 : 400
      return NextResponse.json({ error: 'Invalid invitation', code }, { status })
    }

    return NextResponse.json({ success: true })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
