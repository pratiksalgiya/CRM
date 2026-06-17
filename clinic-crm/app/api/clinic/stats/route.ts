import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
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

    // Get user's profile to determine clinic
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('clinic_id, role, is_clinic_admin')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      return NextResponse.json(
        { error: 'User profile not found' },
        { status: 404 }
      )
    }

    const clinicIdParam = request.nextUrl.searchParams.get('clinicId')
    const isSuper = profile.role === 'super_admin'
    let effectiveClinicId: string | null = profile.clinic_id

    if (isSuper && clinicIdParam) {
      effectiveClinicId = clinicIdParam
    }

    // If user has no clinic context, return empty stats (super may pick a clinic in the UI)
    if (!effectiveClinicId) {
      return NextResponse.json({
        hasClinic: false,
        isSuperAdmin: isSuper,
        message: isSuper
          ? 'Select a clinic or create one to view stats.'
          : 'User not associated with any clinic',
        stats: {
          total_patients: 0,
          total_appointments: 0,
          appointments_today: 0,
          total_doctors: 0,
          total_staff: 0
        }
      })
    }

    // Get clinic information
    const { data: clinic, error: clinicError } = await supabase
      .from('clinics')
      .select('id, name, description, phone, email')
      .eq('id', effectiveClinicId)
      .single()

    if (clinicError) {
      console.error('Error fetching clinic:', clinicError)
      return NextResponse.json(
        { error: 'Failed to fetch clinic information' },
        { status: 500 }
      )
    }

    // Get clinic statistics using the database function
    const { data: statsData, error: statsError } = await supabase
      .rpc('get_clinic_stats', { clinic_uuid: effectiveClinicId })

    if (statsError) {
      console.error('Error fetching clinic stats:', statsError)
      // Fallback to manual queries if function doesn't exist
      const stats = await getManualStats(supabase, effectiveClinicId)
      return NextResponse.json({
        hasClinic: true,
        isSuperAdmin: isSuper,
        clinic,
        profile: {
          role: profile.role,
          is_clinic_admin: profile.is_clinic_admin
        },
        stats
      })
    }

    return NextResponse.json({
      hasClinic: true,
      isSuperAdmin: isSuper,
      clinic,
      profile: {
        role: profile.role,
        is_clinic_admin: profile.is_clinic_admin
      },
      stats: statsData
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// Fallback function to get stats manually if DB function doesn't exist
async function getManualStats(supabase: any, clinicId: string) {
  try {
    // Get patient count
    const { count: patientCount } = await supabase
      .from('patients')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)

    // Get appointment count
    const { count: appointmentCount } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .is('deleted_at', null)

    // Get today's appointments
    const today = new Date().toISOString().split('T')[0]
    const { count: todayAppointmentCount } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .eq('appointment_date', today)
      .is('deleted_at', null)

    // Get doctor count
    const { count: doctorCount } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .eq('role', 'doctor')

    // Get total staff count
    const { count: staffCount } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)

    return {
      total_patients: patientCount || 0,
      total_appointments: appointmentCount || 0,
      appointments_today: todayAppointmentCount || 0,
      total_doctors: doctorCount || 0,
      total_staff: staffCount || 0
    }

  } catch (error) {
    console.error('Error in manual stats:', error)
    return {
      total_patients: 0,
      total_appointments: 0,
      appointments_today: 0,
      total_doctors: 0,
      total_staff: 0
    }
  }
}


