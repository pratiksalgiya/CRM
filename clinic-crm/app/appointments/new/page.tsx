'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveClinicContextId } from '@/lib/clinic-context'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CalendarIcon, ClockIcon, UserIcon } from '@heroicons/react/24/outline'

// Validation schema
const appointmentSchema = z.object({
  patient_id: z.string().min(1, 'Please select a patient'),
  doctor_id: z.string().min(1, 'Please select a doctor'),
  appointment_date: z.string().min(1, 'Please select a date'),
  appointment_time: z.string().min(1, 'Please select a time'),
  reason_for_visit: z.string().min(1, 'Please enter reason for visit'),
  notes: z.string().optional(),
  visit_type: z.enum(['new', 'follow_up']),
})

type AppointmentFormData = z.infer<typeof appointmentSchema>

interface Patient {
  id: string
  first_name: string
  last_name: string
  phone: string
}

interface Doctor {
  id: string
  first_name: string
  last_name: string
  specialization: string
  license_number: string
  consultation_fee: number
  phone: string
  email: string
}

export default function NewAppointmentPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null)
  const [patientSearch, setPatientSearch] = useState('')
  
  const router = useRouter()
  const searchParams = useSearchParams()
  const patientId = searchParams.get('patientId')
  const supabase = createClient()

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<AppointmentFormData>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: { visit_type: 'new' },
  })

  // Load doctors on component mount
  useEffect(() => {
    fetchDoctors()
    if (patientId) {
      fetchPatientById(patientId)
    }
  }, [patientId])

  const fetchDoctors = async () => {
    try {
      // Get current user's clinic to only show doctors from same clinic
      const { data: { user } } = await supabase.auth.getUser()
      if (!user?.id) {
        setError('Unable to fetch doctors - not signed in')
        return
      }
      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) {
        setError('Unable to fetch doctors - clinic not found')
        return
      }

      // Fetch doctors from the doctors table (clinic-specific resources)
      const { data, error } = await supabase
        .from('doctors')
        .select('id, first_name, last_name, specialization, license_number, consultation_fee, phone, email')
        .eq('clinic_id', clinicId)
        .eq('is_active', true)
        .order('first_name')

      if (error) throw error
      setDoctors(data || [])
    } catch (error) {
      console.error('Error fetching doctors:', error)
      setError('Failed to load doctors')
    }
  }

  const fetchPatientById = async (id: string) => {
    try {
      const { data, error } = await supabase
        .from('patients')
        .select('id, first_name, last_name, phone')
        .eq('id', id)
        .single()

      if (error) throw error
      if (data) {
        setSelectedPatient(data)
        setValue('patient_id', data.id)
        setPatientSearch(`${data.first_name} ${data.last_name} - ${data.phone}`)
      }
    } catch (error) {
      console.error('Error fetching patient:', error)
    }
  }

  const searchPatients = async (term: string) => {
    if (!term.trim() || term.length < 2) {
      setPatients([])
      return
    }

    try {
      const { data: { user: u } } = await supabase.auth.getUser()
      if (!u?.id) {
        setPatients([])
        return
      }
      const cid = await resolveClinicContextId(supabase, u.id)
      if (!cid) {
        setPatients([])
        return
      }
      const { data, error } = await supabase
        .from('patients')
        .select('id, first_name, last_name, phone')
        .eq('clinic_id', cid)
        .or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,phone.ilike.%${term}%`)
        .limit(10)

      if (error) throw error
      setPatients(data || [])
    } catch (error) {
      console.error('Error searching patients:', error)
    }
  }

  const selectPatient = (patient: Patient) => {
    setSelectedPatient(patient)
    setValue('patient_id', patient.id)
    setPatientSearch(`${patient.first_name} ${patient.last_name} - ${patient.phone}`)
    setPatients([])
  }

  const onSubmit = async (data: AppointmentFormData) => {
    setLoading(true)
    setError('')
    setSuccess('')

        try {
          const { data: { user } } = await supabase.auth.getUser()
          if (!user?.id) {
            setError('Unable to create appointment - not signed in')
            setLoading(false)
            return
          }
          const apptClinicId = await resolveClinicContextId(supabase, user.id)
          if (!apptClinicId) {
            setError('Unable to create appointment - clinic not found')
            setLoading(false)
            return
          }
          
          // Check for conflicting appointments
          const { data: existingAppointments } = await supabase
            .from('appointments')
            .select('id')
            .eq('doctor_id', data.doctor_id)
            .eq('appointment_date', data.appointment_date)
            .eq('appointment_time', data.appointment_time)
            .is('deleted_at', null)
            .in('status', ['scheduled', 'confirmed', 'in_progress'])

          if (existingAppointments && existingAppointments.length > 0) {
            setError('This time slot is already booked. Please choose a different time.')
            setLoading(false)
            return
          }

          // Create appointment
          const { data: newAppointment, error: insertError } = await supabase
            .from('appointments')
            .insert({
              patient_id: data.patient_id,
              doctor_id: data.doctor_id,
              appointment_date: data.appointment_date,
              appointment_time: data.appointment_time,
              duration_minutes: 30,
              reason_for_visit: data.reason_for_visit,
              notes: data.notes,
              visit_type: data.visit_type,
              clinic_id: apptClinicId,
              created_by: user?.id,
              status: 'scheduled',
            })
            .select()
            .single()

      if (insertError) throw insertError

      if (newAppointment?.id) {
        await fetch('/api/appointments/schedule-reminders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appointment_id: newAppointment.id }),
        })
      }

      if (selectedPatient) {
        await sendAppointmentConfirmation(selectedPatient, data)
      }

      setSuccess('Appointment scheduled successfully! Confirmation SMS sent.')
      
      // Redirect after 2 seconds
      setTimeout(() => {
        router.push('/appointments')
      }, 2000)

    } catch (error: any) {
      setError(error.message || 'Failed to schedule appointment')
    } finally {
      setLoading(false)
    }
  }

  const sendAppointmentConfirmation = async (patient: Patient, appointmentData: AppointmentFormData) => {
    try {
      const doctor = doctors.find(d => d.id === appointmentData.doctor_id)
      const doctorName = doctor ? `Dr. ${doctor.first_name} ${doctor.last_name}` : 'Dr. [Name]'
      
      const appointmentDate = new Date(appointmentData.appointment_date).toLocaleDateString()
      const appointmentTime = appointmentData.appointment_time

      const message = `Hi ${patient.first_name}, your appointment with ${doctorName} is confirmed for ${appointmentDate} at ${appointmentTime}. Reason: ${appointmentData.reason_for_visit}. Please arrive 15 minutes early.`

      await fetch('/api/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: patient.phone,
          message
        })
      })
    } catch (error) {
      console.error('SMS confirmation error:', error)
    }
  }

  // Generate time slots (9 AM to 5 PM, 30-minute intervals)
  const generateTimeSlots = () => {
    const slots = []
    for (let hour = 9; hour < 17; hour++) {
      for (let minute = 0; minute < 60; minute += 30) {
        const time = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`
        slots.push(time)
      }
    }
    return slots
  }

  const timeSlots = generateTimeSlots()

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <button 
                onClick={() => router.back()}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Back
              </button>
              <h1 className="text-xl font-bold text-gray-900">Schedule New Appointment</h1>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          {/* Success/Error Messages */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-md p-4">
              <div className="text-sm text-red-600">{error}</div>
            </div>
          )}

          {success && (
            <div className="bg-green-50 border border-green-200 rounded-md p-4">
              <div className="text-sm text-green-600">{success}</div>
            </div>
          )}

          {/* Patient Selection */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-6">Select Patient</h3>
            
            {selectedPatient ? (
              <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <div className="flex-shrink-0">
                    <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                      <UserIcon className="h-5 w-5 text-blue-600" />
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {selectedPatient.first_name} {selectedPatient.last_name}
                    </p>
                    <p className="text-sm text-gray-500">{selectedPatient.phone}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPatient(null)
                    setValue('patient_id', '')
                    setPatientSearch('')
                  }}
                  className="text-sm text-blue-600 hover:text-blue-800"
                >
                  Change Patient
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search patient by name or phone..."
                  value={patientSearch}
                  onChange={(e) => {
                    setPatientSearch(e.target.value)
                    searchPatients(e.target.value)
                  }}
                  className="block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                
                {patients.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white shadow-lg max-h-60 rounded-md py-1 overflow-auto">
                    {patients.map((patient) => (
                      <button
                        key={patient.id}
                        type="button"
                        onClick={() => selectPatient(patient)}
                        className="w-full text-left px-4 py-2 hover:bg-gray-50 flex items-center space-x-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {patient.first_name} {patient.last_name}
                          </p>
                          <p className="text-sm text-gray-500">{patient.phone}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            {errors.patient_id && <p className="mt-1 text-sm text-red-600">{errors.patient_id.message}</p>}
          </div>

          {/* Appointment Details */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-6">Appointment Details</h3>
            
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-700">Doctor *</label>
                <select
                  {...register('doctor_id')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Select a doctor</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      Dr. {doctor.first_name} {doctor.last_name} - {doctor.specialization} (₹{doctor.consultation_fee})
                    </option>
                  ))}
                </select>
                {errors.doctor_id && <p className="mt-1 text-sm text-red-600">{errors.doctor_id.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Date *</label>
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  {...register('appointment_date')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.appointment_date && <p className="mt-1 text-sm text-red-600">{errors.appointment_date.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Time *</label>
                <select
                  {...register('appointment_time')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Select time</option>
                  {timeSlots.map((time) => (
                    <option key={time} value={time}>{time}</option>
                  ))}
                </select>
                {errors.appointment_time && <p className="mt-1 text-sm text-red-600">{errors.appointment_time.message}</p>}
              </div>


              <div>
                <label className="block text-sm font-medium text-gray-700">Case type *</label>
                <select
                  {...register('visit_type')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="new">New visit</option>
                  <option value="follow_up">Follow-up</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700">Reason for Visit *</label>
                <input
                  type="text"
                  placeholder="e.g., Regular checkup, Follow-up, Consultation"
                  {...register('reason_for_visit')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.reason_for_visit && <p className="mt-1 text-sm text-red-600">{errors.reason_for_visit.message}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700">Additional Notes</label>
                <textarea
                  rows={3}
                  placeholder="Any additional information or special requirements..."
                  {...register('notes')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !selectedPatient}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Scheduling...' : 'Schedule Appointment & Send SMS'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}


