import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Processes pending appointment_reminders. Protect with CRON_SECRET header.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const bearerOk = secret && request.headers.get('authorization') === `Bearer ${secret}`
  const vercelCron = process.env.VERCEL === '1' && request.headers.get('x-vercel-cron') === '1'
  if (!bearerOk && !vercelCron) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const admin = createAdminClient()
    const nowIso = new Date().toISOString()

    const { data: pending, error: qErr } = await admin
      .from('appointment_reminders')
      .select('id, appointment_id, clinic_id, reminder_kind')
      .eq('status', 'pending')
      .lte('scheduled_for', nowIso)
      .limit(40)

    if (qErr) {
      console.error('reminder_query_failed')
      return NextResponse.json({ error: 'query_failed' }, { status: 500 })
    }

    let sent = 0
    let failed = 0

    for (const row of pending || []) {
      const { data: appt } = await admin
        .from('appointments')
        .select('id, status, deleted_at, patient_id')
        .eq('id', row.appointment_id)
        .single()

      if (!appt || appt.deleted_at || !['scheduled', 'confirmed'].includes(String(appt.status))) {
        await admin
          .from('appointment_reminders')
          .update({ status: 'skipped', error_code: 'inactive' })
          .eq('id', row.id)
        continue
      }

      const { data: patient } = await admin
        .from('patients')
        .select('first_name, phone')
        .eq('id', appt.patient_id)
        .single()

      const phone = patient?.phone?.replace(/[\s\-()]/g, '') || ''
      const first = patient?.first_name || 'Patient'
      if (!phone) {
        await admin
          .from('appointment_reminders')
          .update({ status: 'failed', error_code: 'no_phone' })
          .eq('id', row.id)
        failed++
        continue
      }

      const when = row.reminder_kind === '24h' ? '24 hours' : '1 hour'
      const message = `Reminder: Hi ${first}, you have an appointment in ${when}. Please reply if you need to reschedule.`

      const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
      let ok = false
      try {
        const res = await fetch(`${base.replace(/\/$/, '')}/api/send-whatsapp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: phone.startsWith('+') ? phone : `+${phone}`, message }),
        })
        ok = res.ok
      } catch {
        ok = false
      }

      if (ok) {
        await admin
          .from('appointment_reminders')
          .update({ status: 'sent', sent_at: new Date().toISOString(), error_code: null })
          .eq('id', row.id)
        sent++
      } else {
        await admin
          .from('appointment_reminders')
          .update({ status: 'failed', error_code: 'send_failed' })
          .eq('id', row.id)
        failed++
      }
    }

    return NextResponse.json({ processed: (pending || []).length, sent, failed })
  } catch {
    console.error('cron_reminders_error')
    return NextResponse.json({ error: 'internal' }, { status: 500 })
  }
}
