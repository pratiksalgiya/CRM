import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { randomBytes } from 'crypto'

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

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('clinic_id, is_clinic_admin, role')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 400 })
    }

    const isAdmin =
      profile.is_clinic_admin === true ||
      profile.role === 'clinic_admin' ||
      profile.role === 'admin' ||
      profile.role === 'super_admin'

    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const bodyClinicId = typeof body.clinic_id === 'string' ? body.clinic_id.trim() : ''

    let targetClinicId = profile.clinic_id as string | null
    if (profile.role === 'super_admin') {
      if (!bodyClinicId) {
        return NextResponse.json(
          { error: 'super_admin must pass clinic_id for the clinic to invite into' },
          { status: 400 }
        )
      }
      targetClinicId = bodyClinicId
    } else if (!targetClinicId) {
      return NextResponse.json({ error: 'No clinic associated' }, { status: 400 })
    }

    if (profile.role !== 'super_admin' && bodyClinicId && bodyClinicId !== targetClinicId) {
      return NextResponse.json({ error: 'Cannot invite to another clinic' }, { status: 403 })
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const role = typeof body.role === 'string' ? body.role.trim() : 'receptionist'

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email is required' }, { status: 400 })
    }

    const allowedRoles = ['receptionist', 'nurse', 'doctor', 'admin']
    if (!allowedRoles.includes(role)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
    }

    const invitation_token = randomBytes(24).toString('base64url')
    const expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()

    const { data: row, error: insertError } = await supabase
      .from('user_invitations')
      .insert({
        clinic_id: targetClinicId,
        email,
        role,
        invited_by: user.id,
        invitation_token,
        expires_at,
      })
      .select('id, email, role, expires_at, invitation_token')
      .single()

    if (insertError) {
      console.error(insertError)
      return NextResponse.json({ error: 'Failed to create invitation' }, { status: 500 })
    }

    const site = process.env.NEXT_PUBLIC_SITE_URL || ''
    const acceptUrl = `${site.replace(/\/$/, '')}/invite/accept?token=${encodeURIComponent(invitation_token)}`

    return NextResponse.json({
      invitation: { id: row.id, email: row.email, role: row.role, expires_at: row.expires_at },
      acceptUrl,
    })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient()
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('clinic_id, is_clinic_admin, role')
      .eq('id', user.id)
      .single()

    const isAdmin =
      profile?.is_clinic_admin === true ||
      profile?.role === 'clinic_admin' ||
      profile?.role === 'admin' ||
      profile?.role === 'super_admin'

    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const clinicIdParam = searchParams.get('clinicId')?.trim() || ''

    let listClinicId: string | null = profile?.clinic_id ?? null
    if (profile?.role === 'super_admin') {
      if (!clinicIdParam) {
        return NextResponse.json(
          { error: 'super_admin must pass clinicId query to list invitations' },
          { status: 400 }
        )
      }
      listClinicId = clinicIdParam
    } else if (!listClinicId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { data, error } = await supabase
      .from('user_invitations')
      .select('id, email, role, expires_at, accepted_at, created_at')
      .eq('clinic_id', listClinicId)
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      return NextResponse.json({ error: 'Failed to list invitations' }, { status: 500 })
    }

    return NextResponse.json({ invitations: data || [] })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
