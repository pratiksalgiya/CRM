'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { 
  CalendarIcon, 
  UserGroupIcon,
  ClockIcon,
  DocumentTextIcon,
  PhoneIcon,
  EnvelopeIcon,
  BellIcon,
  ChartBarIcon,
  PlusIcon
} from '@heroicons/react/24/outline'

interface DoctorInfo {
  id: string
  first_name: string
  last_name: string
  specialization: string
  consultation_fee: number
  phone?: string
  email?: string
}

interface Appointment {
  id: string
  appointment_date: string
  appointment_time: string
  duration_minutes: number
  reason_for_visit: string
  status: string
  notes?: string
  patients: {
    id: string
    first_name: string
    last_name: string
    phone: string
  }
}

interface PatientStats {
  total_patients: number
  appointments_today: number
  appointments_upcoming: number
  completed_appointments: number
}

export default function DoctorDashboardPage() {
  const [doctor, setDoctor] = useState<DoctorInfo | null>(null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [todayAppointments, setTodayAppointments] = useState<Appointment[]>([])
  const [stats, setStats] = useState<PatientStats>({
    total_patients: 0,
    appointments_today: 0,
    appointments_upcoming: 0,
    completed_appointments: 0
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDoctor, setSelectedDoctor] = useState<string>('')
  const [availableDoctors, setAvailableDoctors] = useState<DoctorInfo[]>([])
  
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    loadAvailableDoctors()
  }, [])

  useEffect(() => {
    if (selectedDoctor) {
      loadDoctorData(selectedDoctor)
    }
  }, [selectedDoctor])

  const loadAvailableDoctors = async () => {
    try {
      // Get current user's clinic to only show doctors from same clinic
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      const { data: currentProfile } = await supabase
        .from('profiles')
        .select('clinic_id')
        .eq('id', user.id)
        .single()

      if (!currentProfile?.clinic_id) {
        setError('Unable to load doctors - clinic not found')
        return
      }

      // Fetch doctors from the same clinic
      const { data, error } = await supabase
        .from('doctors')
        .select('id, first_name, last_name, specialization, consultation_fee, phone, email')
        .eq('clinic_id', currentProfile.clinic_id)
        .eq('is_active', true)
        .order('first_name')

      if (error) throw error
      setAvailableDoctors(data || [])
      
      // Auto-select first doctor if available
      if (data && data.length > 0) {
        setSelectedDoctor(data[0].id)
      }
    } catch (error: any) {
      console.error('Error loading doctors:', error)
      setError('Failed to load doctors')
    }
  }

  const loadDoctorData = async (doctorId: string) => {
    setLoading(true)
    try {
      // Load doctor info
      const selectedDoctorInfo = availableDoctors.find(d => d.id === doctorId)
      setDoctor(selectedDoctorInfo || null)

      // Load appointments for this doctor
      const { data: appointmentsData, error: appointmentsError } = await supabase
        .from('appointments')
        .select(`
          id,
          appointment_date,
          appointment_time,
          duration_minutes,
          reason_for_visit,
          status,
          notes,
          patients (
            id,
            first_name,
            last_name,
            phone
          )
        `)
        .eq('doctor_id', doctorId)
        .is('deleted_at', null)
        .gte('appointment_date', new Date().toISOString().split('T')[0])
        .order('appointment_date', { ascending: true })
        .order('appointment_time', { ascending: true })

      if (appointmentsError) throw appointmentsError
      setAppointments((appointmentsData as unknown as Appointment[]) || [])

      // Filter today's appointments
      const typed = (appointmentsData as unknown as Appointment[]) || []
      const today = new Date().toISOString().split('T')[0]
      const todayAppts = typed.filter((apt) => apt.appointment_date === today)
      setTodayAppointments(todayAppts)

      // Calculate stats
      const totalPatients = new Set(typed.map((apt) => apt.patients.id)).size
      const appointmentsToday = todayAppts.length
      const upcomingAppointments =
        typed.filter(
          (apt) => apt.appointment_date > today || (apt.appointment_date === today && apt.status !== 'completed')
        ).length || 0
      const completedAppointments = typed.filter((apt) => apt.status === 'completed').length || 0

      setStats({
        total_patients: totalPatients,
        appointments_today: appointmentsToday,
        appointments_upcoming: upcomingAppointments,
        completed_appointments: completedAppointments
      })

    } catch (error: any) {
      console.error('Error loading doctor data:', error)
      setError('Failed to load doctor data')
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'scheduled': return 'bg-blue-100 text-blue-800'
      case 'confirmed': return 'bg-green-100 text-green-800'
      case 'completed': return 'bg-gray-100 text-gray-800'
      case 'cancelled': return 'bg-red-100 text-red-800'
      case 'no-show': return 'bg-yellow-100 text-yellow-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const updateAppointmentStatus = async (appointmentId: string, newStatus: string) => {
    try {
      const { error } = await supabase
        .from('appointments')
        .update({ status: newStatus })
        .eq('id', appointmentId)

      if (error) throw error

      // Refresh data
      if (selectedDoctor) {
        loadDoctorData(selectedDoctor)
      }
    } catch (error) {
      console.error('Error updating appointment:', error)
    }
  }

  if (loading && !doctor) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading doctor dashboard...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-600 text-lg font-medium">{error}</div>
          <button 
            onClick={() => window.location.reload()} 
            className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <button 
                onClick={() => router.push('/dashboard')}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Back to Admin Dashboard
              </button>
              <h1 className="text-xl font-bold text-gray-900">Doctor Dashboard</h1>
            </div>
            
            {/* Doctor Selector */}
            <div className="flex items-center space-x-4">
              <select
                value={selectedDoctor}
                onChange={(e) => setSelectedDoctor(e.target.value)}
                className="rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
              >
                <option value="">Select Doctor</option>
                {availableDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    Dr. {doc.first_name} {doc.last_name} - {doc.specialization}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {!doctor ? (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="text-center">
            <UserGroupIcon className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No Doctor Selected</h3>
            <p className="mt-1 text-sm text-gray-500">
              Please select a doctor from the dropdown above to view their dashboard.
            </p>
          </div>
        </div>
      ) : (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Doctor Info Card */}
          <div className="bg-white shadow rounded-lg p-6 mb-8">
            <div className="flex items-center space-x-6">
              <div className="h-16 w-16 rounded-full bg-blue-100 flex items-center justify-center">
                <span className="text-xl font-medium text-blue-600">
                  {doctor.first_name.charAt(0)}{doctor.last_name.charAt(0)}
                </span>
              </div>
              <div className="flex-1">
                <h2 className="text-2xl font-bold text-gray-900">
                  Dr. {doctor.first_name} {doctor.last_name}
                </h2>
                <p className="text-lg text-gray-600">{doctor.specialization}</p>
                <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
                  <div className="flex items-center">
                    <span className="font-medium">Consultation Fee: ₹{doctor.consultation_fee}</span>
                  </div>
                  {doctor.phone && (
                    <div className="flex items-center">
                      <PhoneIcon className="h-4 w-4 mr-1" />
                      {doctor.phone}
                    </div>
                  )}
                  {doctor.email && (
                    <div className="flex items-center">
                      <EnvelopeIcon className="h-4 w-4 mr-1" />
                      {doctor.email}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <UserGroupIcon className="h-6 w-6 text-gray-400" />
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">Total Patients</dt>
                      <dd className="text-lg font-medium text-gray-900">{stats.total_patients}</dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <CalendarIcon className="h-6 w-6 text-blue-400" />
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">Today's Appointments</dt>
                      <dd className="text-lg font-medium text-gray-900">{stats.appointments_today}</dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <ClockIcon className="h-6 w-6 text-yellow-400" />
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">Upcoming</dt>
                      <dd className="text-lg font-medium text-gray-900">{stats.appointments_upcoming}</dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <DocumentTextIcon className="h-6 w-6 text-green-400" />
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">Completed</dt>
                      <dd className="text-lg font-medium text-gray-900">{stats.completed_appointments}</dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Today's Appointments */}
            <div className="bg-white shadow rounded-lg">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-medium text-gray-900">Today's Schedule</h3>
              </div>
              <div className="p-6">
                {todayAppointments.length === 0 ? (
                  <p className="text-sm text-gray-500">No appointments scheduled for today.</p>
                ) : (
                  <div className="space-y-4">
                    {todayAppointments.map((appointment) => (
                      <div key={appointment.id} className="border rounded-lg p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <p className="text-sm font-medium text-gray-900">
                                {appointment.appointment_time}
                              </p>
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(appointment.status)}`}>
                                {appointment.status}
                              </span>
                            </div>
                            <p className="text-sm text-gray-600">
                              {appointment.patients.first_name} {appointment.patients.last_name}
                            </p>
                            <p className="text-sm text-gray-500">
                              {appointment.reason_for_visit}
                            </p>
                            <p className="text-xs text-gray-400">
                              Duration: {appointment.duration_minutes} min | Phone: {appointment.patients.phone}
                            </p>
                          </div>
                          <div className="ml-4 flex flex-col space-y-1">
                            {appointment.status === 'scheduled' && (
                              <button
                                onClick={() => updateAppointmentStatus(appointment.id, 'confirmed')}
                                className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded hover:bg-green-200"
                              >
                                Confirm
                              </button>
                            )}
                            {(appointment.status === 'confirmed' || appointment.status === 'scheduled') && (
                              <button
                                onClick={() => updateAppointmentStatus(appointment.id, 'completed')}
                                className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded hover:bg-blue-200"
                              >
                                Complete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Upcoming Appointments */}
            <div className="bg-white shadow rounded-lg">
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-lg font-medium text-gray-900">Upcoming Appointments</h3>
              </div>
              <div className="p-6">
                {appointments.length === 0 ? (
                  <p className="text-sm text-gray-500">No upcoming appointments.</p>
                ) : (
                  <div className="space-y-4 max-h-96 overflow-y-auto">
                    {appointments.slice(0, 10).map((appointment) => (
                      <div key={appointment.id} className="border-l-4 border-blue-200 pl-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-900">
                              {new Date(appointment.appointment_date).toLocaleDateString()} at {appointment.appointment_time}
                            </p>
                            <p className="text-sm text-gray-600">
                              {appointment.patients.first_name} {appointment.patients.last_name}
                            </p>
                            <p className="text-sm text-gray-500">
                              {appointment.reason_for_visit}
                            </p>
                          </div>
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(appointment.status)}`}>
                            {appointment.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}


