import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient()

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get request body
    const { name, description, address, phone, email } = await request.json()

    if (!name) {
      return NextResponse.json(
        { error: 'Clinic name is required' },
        { status: 400 }
      )
    }

    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('clinic_id, role')
      .eq('id', user.id)
      .single()

    const isSuper = existingProfile?.role === 'super_admin'
    if (existingProfile?.clinic_id && !isSuper) {
      return NextResponse.json(
        { error: 'User is already associated with a clinic' },
        { status: 400 }
      )
    }

    // Pre-generate id so we do not need INSERT...RETURNING: SELECT RLS on clinics
    // still requires profile.clinic_id = row id, which is not true until the update below.
    const clinicId = randomUUID()
    const { error: clinicError } = await supabase.from('clinics').insert({
      id: clinicId,
      name,
      description: description || null,
      address: address || null,
      phone: phone || null,
      email: email || null,
      settings: {},
      subscription_plan: 'free',
    })

    if (clinicError) {
      console.error('Error creating clinic:', clinicError)
      return NextResponse.json(
        {
          error: clinicError.message || 'Failed to create clinic',
          code: clinicError.code,
        },
        { status: 500 }
      )
    }

    // First home clinic: attach profile. New clinic_admin users get that role; super_admin keeps role.
    if (!existingProfile?.clinic_id) {
      const homePatch = isSuper
        ? { clinic_id: clinicId, is_clinic_admin: true }
        : { clinic_id: clinicId, role: 'clinic_admin' as const, is_clinic_admin: true }
      const { error: profileError } = await supabase.from('profiles').update(homePatch).eq('id', user.id)

      if (profileError) {
        console.error('Error updating profile:', profileError)
        await supabase.from('clinics').delete().eq('id', clinicId)
        return NextResponse.json(
          {
            error: profileError.message || 'Failed to assign user to clinic',
            code: profileError.code,
          },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({
      success: true,
      clinic: {
        id: clinicId,
        name,
        description: description || null,
        address: address || null,
        phone: phone || null,
        email: email || null,
      },
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}


