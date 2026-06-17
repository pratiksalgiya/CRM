import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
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
      .select('clinic_id, role')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    if (profile.role === 'super_admin') {
      const { data, error } = await supabase
        .from('clinics')
        .select('id, name, description, phone, email')
        .order('name', { ascending: true })

      if (error) {
        console.error(error)
        return NextResponse.json({ error: 'Failed to list clinics' }, { status: 500 })
      }
      return NextResponse.json({ clinics: data || [] })
    }

    if (!profile.clinic_id) {
      return NextResponse.json({ clinics: [] })
    }

    const { data: clinic, error } = await supabase
      .from('clinics')
      .select('id, name, description, phone, email')
      .eq('id', profile.clinic_id)
      .maybeSingle()

    if (error) {
      return NextResponse.json({ error: 'Failed to load clinic' }, { status: 500 })
    }

    return NextResponse.json({ clinics: clinic ? [clinic] : [] })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
