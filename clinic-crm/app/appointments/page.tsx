'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveClinicContextId } from '@/lib/clinic-context'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarIcon, ClockIcon, PlusIcon } from '@heroicons/react/24/outline'

type Tab = 'today' | 'day' | 'deleted'

interface PatientJoin {
  id: string
  first_name: string
  last_name: string
  phone: string
  date_of_birth?: string | null
  gender?: string | null
  patient_number?: number | null
}

interface DoctorJoin {
  id: string
  first_name: string
  last_name: string
  specialization: string
}

interface Appointment {
  id: string
  appointment_date: string
  appointment_time: string
  duration_minutes: number
  status: string
  reason_for_visit: string
  notes?: string | null
  visit_type?: string | null
  deleted_at?: string | null
  patients: PatientJoin
  doctors: DoctorJoin
}

const PAGE_SIZE = 15

function patientAge(dob?: string | null): string {
  if (!dob) return '—'
  const d = new Date(dob)
  if (Number.isNaN(d.getTime())) return '—'
  let age = new Date().getFullYear() - d.getFullYear()
  const m = new Date().getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && new Date().getDate() < d.getDate())) age--
  return age >= 0 ? String(age) : '—'
}

function AppointmentsInner() {
  const searchParams = useSearchParams()
  const initialView = searchParams.get('view') === 'today' ? 'today' : 'day'
  const [tab, setTab] = useState<Tab>(initialView === 'today' ? 'today' : 'day')
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0])
  const [statusFilter, setStatusFilter] = useState('all')
  const [doctorFilter, setDoctorFilter] = useState('all')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [doctors, setDoctors] = useState<
    { id: string; first_name: string; last_name: string; specialization: string }[]
  >([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const router = useRouter()
  const [supabase] = useState(() => createClient())

  const todayStr = new Date().toISOString().split('T')[0]

  const fetchDoctors = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user?.id) return
    const clinicId = await resolveClinicContextId(supabase, user.id)
    if (!clinicId) return
    const { data } = await supabase
      .from('doctors')
      .select('id, first_name, last_name, specialization')
      .eq('clinic_id', clinicId)
      .eq('is_active', true)
      .order('first_name')
    setDoctors(data || [])
  }, [supabase])

  const fetchAppointments = useCallback(async () => {
    setLoading(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user?.id) {
        setAppointments([])
        setTotalCount(0)
        return
      }

      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) {
        setAppointments([])
        setTotalCount(0)
        return
      }

      const from = page * PAGE_SIZE
      const to = from + PAGE_SIZE - 1

      let query = supabase
        .from('appointments')
        .select(
          `
          id,
          appointment_date,
          appointment_time,
          duration_minutes,
          status,
          reason_for_visit,
          notes,
          visit_type,
          deleted_at,
          patients (
            id,
            first_name,
            last_name,
            phone,
            date_of_birth,
            gender,
            patient_number
          ),
          doctors (
            id,
            first_name,
            last_name,
            specialization
          )
        `,
          { count: 'exact' }
        )
        .eq('clinic_id', clinicId)

      if (tab === 'deleted') {
        query = query.not('deleted_at', 'is', null)
      } else {
        query = query.is('deleted_at', null)
        if (tab === 'today') {
          query = query.eq('appointment_date', todayStr)
        } else {
          query = query.eq('appointment_date', selectedDate)
        }
      }

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter)
      }
      if (doctorFilter !== 'all') {
        query = query.eq('doctor_id', doctorFilter)
      }

      query = query
        .order('appointment_date', { ascending: true })
        .order('appointment_time', { ascending: true })
        .range(from, to)

      const { data, error, count } = await query
      if (error) throw error
      setAppointments((data as unknown as Appointment[]) || [])
      setTotalCount(count ?? 0)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [supabase, tab, selectedDate, statusFilter, doctorFilter, page, todayStr])

  useEffect(() => {
    fetchDoctors()
  }, [fetchDoctors])

  useEffect(() => {
    setPage(0)
  }, [tab, selectedDate, statusFilter, doctorFilter])

  useEffect(() => {
    fetchAppointments()
  }, [fetchAppointments])

  const softDelete = async (id: string) => {
    if (!confirm('Remove this appointment from the active schedule?')) return
    const { error } = await supabase.from('appointments').update({ deleted_at: new Date().toISOString() }).eq('id', id)
    if (error) console.error(error)
    fetchAppointments()
  }

  const restore = async (id: string) => {
    const { error } = await supabase.from('appointments').update({ deleted_at: null }).eq('id', id)
    if (error) console.error(error)
    fetchAppointments()
  }

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from('appointments').update({ status }).eq('id', id)
    if (error) console.error(error)
    fetchAppointments()
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const formatTime = (time: string) =>
    new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

  const statusColor = (status: string) => {
    switch (status) {
      case 'scheduled':
        return 'bg-blue-100 text-blue-800'
      case 'confirmed':
        return 'bg-green-100 text-green-800'
      case 'in_progress':
        return 'bg-yellow-100 text-yellow-800'
      case 'completed':
        return 'bg-gray-100 text-gray-800'
      case 'cancelled':
        return 'bg-red-100 text-red-800'
      case 'no_show':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Clinic CRM</h1>
              <nav className="hidden md:ml-10 md:flex md:space-x-8">
                <a href="/dashboard" className="text-gray-600 hover:text-gray-900">
                  Dashboard
                </a>
                <a href="/patients" className="text-gray-600 hover:text-gray-900">
                  Patients
                </a>
                <a href="/appointments" className="text-blue-600 font-medium">
                  Appointments
                </a>
                <a href="/settings/password" className="text-gray-600 hover:text-gray-900">
                  Password
                </a>
              </nav>
            </div>
            <button
              type="button"
              onClick={() => router.push('/appointments/new')}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center"
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              New Appointment
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap gap-2 mb-4">
          {(['today', 'day', 'deleted'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-md text-sm font-medium ${
                tab === t ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {t === 'today' ? "Today's" : t === 'day' ? 'By day' : 'Removed'}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          <div className="flex flex-wrap items-end gap-4">
            {(tab === 'day' || tab === 'deleted') && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="border-gray-300 rounded-md shadow-sm"
                />
              </div>
            )}
            {tab !== 'deleted' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Doctor</label>
                  <select
                    value={doctorFilter}
                    onChange={(e) => setDoctorFilter(e.target.value)}
                    className="border-gray-300 rounded-md shadow-sm"
                  >
                    <option value="all">All doctors</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        Dr. {d.first_name} {d.last_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="border-gray-300 rounded-md shadow-sm"
                  >
                    <option value="all">All</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="no_show">No show</option>
                  </select>
                </div>
              </>
            )}
          </div>
          <p className="mt-3 text-sm text-gray-600">
            {tab === 'today' && `Today — ${formatDate(todayStr)}`}
            {tab === 'day' && formatDate(selectedDate)}
            {tab === 'deleted' && `Removed slots — ${formatDate(selectedDate)}`}
            {' · '}
            {totalCount} total
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
            <h3 className="text-lg font-medium text-gray-900">Appointments</h3>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <button
                type="button"
                disabled={page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-2 py-1 border rounded disabled:opacity-40"
              >
                Prev
              </button>
              <span>
                Page {page + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-2 py-1 border rounded disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-gray-500">Loading…</div>
          ) : appointments.length === 0 ? (
            <div className="p-8 text-center">
              <CalendarIcon className="mx-auto h-12 w-12 text-gray-400" />
              <p className="mt-2 text-sm text-gray-600">No appointments in this view.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Patient ID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Age</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Gender</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Case</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Doctor</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {appointments.map((a) => (
                    <tr key={a.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <ClockIcon className="h-4 w-4 text-gray-400" />
                          {formatTime(a.appointment_time)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-700">
                        {a.patients?.patient_number != null ? `#${a.patients.patient_number}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <button
                          type="button"
                          className="text-blue-600 hover:underline"
                          onClick={() => router.push(`/patients/${a.patients.id}`)}
                        >
                          {a.patients.first_name} {a.patients.last_name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{patientAge(a.patients.date_of_birth)}</td>
                      <td className="px-4 py-3 text-sm text-gray-600 capitalize">{a.patients.gender || '—'}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {a.visit_type === 'follow_up' ? 'Follow-up' : 'New'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(
                            a.status
                          )}`}
                        >
                          {a.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        Dr. {a.doctors.first_name} {a.doctors.last_name}
                      </td>
                      <td className="px-4 py-3 text-right text-sm whitespace-nowrap">
                        {tab !== 'deleted' ? (
                          <>
                            <button
                              type="button"
                              className="text-blue-600 hover:text-blue-800 mr-3"
                              onClick={() => router.push(`/appointments/${a.id}/edit`)}
                            >
                              Edit
                            </button>
                            <button type="button" className="text-red-600 hover:text-red-800" onClick={() => softDelete(a.id)}>
                              Remove
                            </button>
                            {a.status === 'scheduled' && (
                              <button
                                type="button"
                                className="ml-3 text-green-600 hover:text-green-800"
                                onClick={() => updateStatus(a.id, 'confirmed')}
                              >
                                Confirm
                              </button>
                            )}
                          </>
                        ) : (
                          <button type="button" className="text-blue-600 hover:text-blue-800" onClick={() => restore(a.id)}>
                            Restore
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AppointmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <p className="text-gray-600">Loading…</p>
        </div>
      }
    >
      <AppointmentsInner />
    </Suspense>
  )
}
