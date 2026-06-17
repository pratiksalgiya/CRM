'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const schema = z.object({
  doctor_id: z.string().min(1),
  appointment_date: z.string().min(1),
  appointment_time: z.string().min(1),
  reason_for_visit: z.string().min(1),
  notes: z.string().optional(),
  visit_type: z.enum(['new', 'follow_up']),
  status: z.enum(['scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show']),
})

type FormData = z.infer<typeof schema>

export default function EditAppointmentPage() {
  const params = useParams()
  const id = params.id as string
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [doctors, setDoctors] = useState<{ id: string; first_name: string; last_name: string; specialization: string }[]>(
    []
  )

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const load = useCallback(async () => {
    const { data: appt, error: apptErr } = await supabase.from('appointments').select('*').eq('id', id).single()
    if (apptErr || !appt) {
      setError('Appointment not found')
      setLoading(false)
      return
    }

    const { data: dlist } = await supabase
      .from('doctors')
      .select('id, first_name, last_name, specialization')
      .eq('clinic_id', appt.clinic_id)
      .eq('is_active', true)
    setDoctors(dlist || [])
    const t = appt.appointment_time as string
    reset({
      doctor_id: appt.doctor_id,
      appointment_date: appt.appointment_date,
      appointment_time: t.length >= 5 ? t.slice(0, 5) : t,
      reason_for_visit: appt.reason_for_visit,
      notes: appt.notes || '',
      visit_type: (appt.visit_type as 'new' | 'follow_up') || 'new',
      status: appt.status as FormData['status'],
    })
    setLoading(false)
  }, [id, supabase, reset])

  useEffect(() => {
    load()
  }, [load])

  const onSubmit = async (data: FormData) => {
    setError('')
    const { error: uerr } = await supabase
      .from('appointments')
      .update({
        doctor_id: data.doctor_id,
        appointment_date: data.appointment_date,
        appointment_time: data.appointment_time,
        reason_for_visit: data.reason_for_visit,
        notes: data.notes || null,
        visit_type: data.visit_type,
        status: data.status,
      })
      .eq('id', id)
    if (uerr) {
      setError(uerr.message)
      return
    }
    await fetch('/api/appointments/schedule-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appointment_id: id }),
    })
    router.push('/appointments')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-600">Loading…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-xl mx-auto bg-white shadow rounded-lg p-6">
        <button type="button" onClick={() => router.back()} className="text-sm text-gray-600 hover:text-gray-900">
          ← Back
        </button>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">Edit appointment</h1>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Doctor</label>
            <select {...register('doctor_id')} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm">
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  Dr. {d.first_name} {d.last_name} — {d.specialization}
                </option>
              ))}
            </select>
            {errors.doctor_id && <p className="text-sm text-red-600">{errors.doctor_id.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Date</label>
              <input type="date" {...register('appointment_date')} className="mt-1 block w-full rounded-md border-gray-300" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Time</label>
              <input type="time" {...register('appointment_time')} className="mt-1 block w-full rounded-md border-gray-300" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Case type</label>
            <select {...register('visit_type')} className="mt-1 block w-full rounded-md border-gray-300">
              <option value="new">New</option>
              <option value="follow_up">Follow-up</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Status</label>
            <select {...register('status')} className="mt-1 block w-full rounded-md border-gray-300">
              <option value="scheduled">Scheduled</option>
              <option value="confirmed">Confirmed</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No show</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Reason</label>
            <input {...register('reason_for_visit')} className="mt-1 block w-full rounded-md border-gray-300" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Notes</label>
            <textarea rows={3} {...register('notes')} className="mt-1 block w-full rounded-md border-gray-300" />
          </div>
          <button type="submit" className="w-full rounded-md bg-blue-600 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Save changes
          </button>
        </form>
      </div>
    </div>
  )
}
