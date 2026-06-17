import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

function appointmentStartUtc(dateStr: string, timeStr: string): Date {
  const iso = `${dateStr}T${timeStr.length === 5 ? `${timeStr}:00` : timeStr}`
  return new Date(`${iso}Z`)
}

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

    const { data: profile } = await supabase
      .from('profiles')
      .select('clinic_id')
      .eq('id', user.id)
      .single()

    if (!profile?.clinic_id) {
      return NextResponse.json({ error: 'No clinic' }, { status: 400 })
    }

    const body = await request.json()
    const appointmentId = typeof body.appointment_id === 'string' ? body.appointment_id : ''
    if (!appointmentId) {
      return NextResponse.json({ error: 'appointment_id required' }, { status: 400 })
    }

    const { data: appt, error: apptError } = await supabase
      .from('appointments')
      .select('id, clinic_id, appointment_date, appointment_time, status, deleted_at')
      .eq('id', appointmentId)
      .single()

    if (apptError || !appt || appt.clinic_id !== profile.clinic_id || appt.deleted_at) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 })
    }

    if (!['scheduled', 'confirmed'].includes(appt.status)) {
      return NextResponse.json({ skipped: true, reason: 'status' })
    }

    const start = appointmentStartUtc(appt.appointment_date, appt.appointment_time)
    const now = Date.now()
    const rows: { appointment_id: string; clinic_id: string; reminder_kind: string; scheduled_for: string }[] = []

    const t24 = new Date(start.getTime() - 24 * 60 * 60 * 1000)
    const t1 = new Date(start.getTime() - 60 * 60 * 1000)
    if (t24.getTime() > now) {
      rows.push({
        appointment_id: appt.id,
        clinic_id: appt.clinic_id,
        reminder_kind: '24h',
        scheduled_for: t24.toISOString(),
      })
    }
    if (t1.getTime() > now) {
      rows.push({
        appointment_id: appt.id,
        clinic_id: appt.clinic_id,
        reminder_kind: '1h',
        scheduled_for: t1.toISOString(),
      })
    }

    for (const r of rows) {
      const { error: insErr } = await supabase.from('appointment_reminders').insert(r)
      if (insErr && insErr.code !== '23505') {
        console.error('reminder_insert_failed')
      }
    }

    return NextResponse.json({ scheduled: rows.length })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
