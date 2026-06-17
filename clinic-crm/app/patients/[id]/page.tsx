'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { 
  UserIcon, 
  PhoneIcon, 
  EnvelopeIcon,
  CalendarIcon,
  HeartIcon,
  MapPinIcon,
  ExclamationTriangleIcon,
  BeakerIcon,
  DocumentTextIcon,
  ClockIcon,
  PlusIcon,
  PencilIcon,
  CheckIcon,
  XMarkIcon
} from '@heroicons/react/24/outline'
import { format } from 'date-fns'

// Patient edit validation schema
const patientEditSchema = z.object({
  first_name: z.string().min(1, 'First name is required').trim(),
  last_name: z.string().optional(),
  phone: z.string().regex(/^[+]?[\d\s-()]{10,}$/, 'Please enter a valid phone number').trim(),
  email: z.string().email('Please enter a valid email').optional().or(z.literal('')),
  date_of_birth: z.string().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  blood_type: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip_code: z.string().optional(),
  emergency_contact_name: z.string().optional(),
  emergency_contact_phone: z.string().optional(),
  insurance_provider: z.string().optional(),
  insurance_policy_number: z.string().optional(),
  medical_history: z.string().optional(),
  allergies: z.string().optional(),
  current_medications: z.string().optional(),
})

type PatientEditData = z.infer<typeof patientEditSchema>

interface Patient {
  id: string
  patient_number?: number | null
  first_name: string
  last_name: string
  phone: string
  email?: string
  date_of_birth?: string
  gender?: string
  blood_type?: string
  address?: string
  city?: string
  state?: string
  zip_code?: string
  emergency_contact_name?: string
  emergency_contact_phone?: string
  insurance_provider?: string
  insurance_policy_number?: string
  medical_history?: string
  allergies?: string
  current_medications?: string
  created_at: string
}

interface Appointment {
  id: string
  appointment_date: string
  appointment_time: string
  status: string
  reason_for_visit: string
  diagnosis?: string
  doctors: {
    profiles: {
      full_name: string
    }
  }
}

interface MedicalRecord {
  id: string
  record_date: string
  chief_complaint?: string
  diagnosis?: string
  treatment?: string
  prescription?: string
  notes?: string
  doctors: {
    profiles: {
      full_name: string
    }
  }
}

export default function PatientDetailPage() {
  const [patient, setPatient] = useState<Patient | null>(null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')
  const [isEditing, setIsEditing] = useState(false)
  const [updateLoading, setUpdateLoading] = useState(false)
  const [updateError, setUpdateError] = useState('')
  const [updateSuccess, setUpdateSuccess] = useState('')
  
  const router = useRouter()
  const params = useParams()
  const patientId = params.id as string
  const supabase = createClient()

  // Form setup for editing
  const { register, handleSubmit, formState: { errors }, reset, setValue } = useForm<PatientEditData>({
    resolver: zodResolver(patientEditSchema)
  })

  useEffect(() => {
    if (patientId) {
      fetchPatientData()
    }
  }, [patientId])

  const fetchPatientData = async () => {
    setLoading(true)
    try {
      // Fetch patient details
      const { data: patientData, error: patientError } = await supabase
        .from('patients')
        .select('*')
        .eq('id', patientId)
        .single()

      if (patientError) throw patientError
      setPatient(patientData)

      // Populate form with patient data for editing
      if (patientData) {
        reset({
          first_name: patientData.first_name,
          last_name: patientData.last_name || '',
          phone: patientData.phone,
          email: patientData.email || '',
          date_of_birth: patientData.date_of_birth || '',
          gender: patientData.gender as any,
          blood_type: patientData.blood_type as any,
          address: patientData.address || '',
          city: patientData.city || '',
          state: patientData.state || '',
          zip_code: patientData.zip_code || '',
          emergency_contact_name: patientData.emergency_contact_name || '',
          emergency_contact_phone: patientData.emergency_contact_phone || '',
          insurance_provider: patientData.insurance_provider || '',
          insurance_policy_number: patientData.insurance_policy_number || '',
          medical_history: patientData.medical_history || '',
          allergies: patientData.allergies || '',
          current_medications: patientData.current_medications || ''
        })
      }

      // Fetch appointments
      const { data: appointmentsData, error: appointmentsError } = await supabase
        .from('appointments')
        .select(`
          id,
          appointment_date,
          appointment_time,
          status,
          reason_for_visit,
          diagnosis,
          doctors (
            profiles:user_id (
              full_name
            )
          )
        `)
        .eq('patient_id', patientId)
        .order('appointment_date', { ascending: false })
        .limit(10)

      if (appointmentsError) throw appointmentsError
      setAppointments((appointmentsData as unknown as Appointment[]) || [])

      // Fetch medical records
      const { data: recordsData, error: recordsError } = await supabase
        .from('medical_records')
        .select(`
          id,
          record_date,
          chief_complaint,
          diagnosis,
          treatment,
          prescription,
          notes,
          doctors (
            profiles:user_id (
              full_name
            )
          )
        `)
        .eq('patient_id', patientId)
        .order('record_date', { ascending: false })
        .limit(10)

      if (recordsError) throw recordsError
      setMedicalRecords((recordsData as unknown as MedicalRecord[]) || [])

    } catch (error) {
      console.error('Error fetching patient data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleEditToggle = () => {
    setIsEditing(!isEditing)
    setUpdateError('')
    setUpdateSuccess('')
    if (!isEditing && patient) {
      // Reset form with current patient data when entering edit mode
      reset({
        first_name: patient.first_name,
        last_name: patient.last_name || '',
        phone: patient.phone,
        email: patient.email || '',
        date_of_birth: patient.date_of_birth || '',
        gender: patient.gender as any,
        blood_type: patient.blood_type as any,
        address: patient.address || '',
        city: patient.city || '',
        state: patient.state || '',
        zip_code: patient.zip_code || '',
        emergency_contact_name: patient.emergency_contact_name || '',
        emergency_contact_phone: patient.emergency_contact_phone || '',
        insurance_provider: patient.insurance_provider || '',
        insurance_policy_number: patient.insurance_policy_number || '',
        medical_history: patient.medical_history || '',
        allergies: patient.allergies || '',
        current_medications: patient.current_medications || ''
      })
    }
  }

  const onSubmitEdit = async (data: PatientEditData) => {
    setUpdateLoading(true)
    setUpdateError('')
    setUpdateSuccess('')

    try {
      const { error } = await supabase
        .from('patients')
        .update({
          ...data,
          last_name: data.last_name || null,
          email: data.email || null
        })
        .eq('id', patientId)

      if (error) throw error

      // Refresh patient data
      await fetchPatientData()
      setUpdateSuccess('Patient information updated successfully!')
      setIsEditing(false)

    } catch (error: any) {
      setUpdateError(error.message || 'Failed to update patient information')
    } finally {
      setUpdateLoading(false)
    }
  }

  const calculateAge = (birthDate: string) => {
    const today = new Date()
    const birth = new Date(birthDate)
    let age = today.getFullYear() - birth.getFullYear()
    const monthDiff = today.getMonth() - birth.getMonth()
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--
    }
    return age
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'scheduled': return 'bg-blue-100 text-blue-800'
      case 'confirmed': return 'bg-green-100 text-green-800'
      case 'completed': return 'bg-gray-100 text-gray-800'
      case 'cancelled': return 'bg-red-100 text-red-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading patient information...</p>
        </div>
      </div>
    )
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600">Patient not found</p>
          <button
            onClick={() => router.back()}
            className="mt-4 text-blue-600 hover:text-blue-800"
          >
            Go back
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
                onClick={() => router.back()}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Back
              </button>
              <h1 className="text-xl font-bold text-gray-900">
                {patient.first_name} {patient.last_name}
              </h1>
            </div>
            <div className="flex items-center space-x-3">
              <button
                onClick={handleEditToggle}
                className={`${
                  isEditing 
                    ? 'bg-gray-600 hover:bg-gray-700' 
                    : 'bg-green-600 hover:bg-green-700'
                } text-white px-4 py-2 rounded-md text-sm font-medium flex items-center`}
              >
                {isEditing ? (
                  <>
                    <XMarkIcon className="h-4 w-4 mr-2" />
                    Cancel Edit
                  </>
                ) : (
                  <>
                    <PencilIcon className="h-4 w-4 mr-2" />
                    Edit Patient
                  </>
                )}
              </button>
              <button
                onClick={() => router.push(`/appointments/new?patientId=${patient.id}`)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center"
              >
                <CalendarIcon className="h-4 w-4 mr-2" />
                Schedule Appointment
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Success/Error Messages */}
        {updateSuccess && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-md p-4">
            <div className="text-sm text-green-600">{updateSuccess}</div>
          </div>
        )}
        
        {updateError && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-md p-4">
            <div className="text-sm text-red-600">{updateError}</div>
          </div>
        )}

        {/* Patient Edit Form */}
        {isEditing && (
          <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-medium text-gray-900">Edit Patient Information</h3>
              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={handleEditToggle}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="patient-edit-form"
                  disabled={updateLoading}
                  className="px-4 py-2 border border-transparent rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                >
                  {updateLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>

            <form id="patient-edit-form" onSubmit={handleSubmit(onSubmitEdit)} className="space-y-6">
              {/* Basic Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Basic Information</h4>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">First Name *</label>
                    <input
                      type="text"
                      {...register('first_name')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                    {errors.first_name && <p className="mt-1 text-sm text-red-600">{errors.first_name.message}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Last Name</label>
                    <input
                      type="text"
                      placeholder="Last name (optional)"
                      {...register('last_name')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Phone *</label>
                    <input
                      type="tel"
                      {...register('phone')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                    {errors.phone && <p className="mt-1 text-sm text-red-600">{errors.phone.message}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Email</label>
                    <input
                      type="email"
                      {...register('email')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                    {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email.message}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Date of Birth</label>
                    <input
                      type="date"
                      {...register('date_of_birth')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Gender</label>
                    <select
                      {...register('gender')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select gender (optional)</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700">Blood Type</label>
                    <select
                      {...register('blood_type')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select blood type (optional)</option>
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Address Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Address Information</h4>
                <div className="grid grid-cols-1 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Address</label>
                    <textarea
                      rows={2}
                      {...register('address')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">City</label>
                      <input
                        type="text"
                        {...register('city')}
                        className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">State</label>
                      <input
                        type="text"
                        {...register('state')}
                        className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">ZIP Code</label>
                      <input
                        type="text"
                        {...register('zip_code')}
                        className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Emergency Contact */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Emergency Contact</h4>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Emergency Contact Name</label>
                    <input
                      type="text"
                      {...register('emergency_contact_name')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Emergency Contact Phone</label>
                    <input
                      type="tel"
                      {...register('emergency_contact_phone')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Medical Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Medical Information</h4>
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Medical History</label>
                    <textarea
                      rows={3}
                      {...register('medical_history')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Allergies</label>
                    <textarea
                      rows={2}
                      {...register('allergies')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Current Medications</label>
                    <textarea
                      rows={2}
                      {...register('current_medications')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Insurance Information */}
              <div>
                <h4 className="text-md font-medium text-gray-900 mb-4">Insurance Information</h4>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Insurance Provider</label>
                    <input
                      type="text"
                      {...register('insurance_provider')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Policy Number</label>
                    <input
                      type="text"
                      {...register('insurance_policy_number')}
                      className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* Patient Summary Card */}
        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-4">
              <div className="h-16 w-16 rounded-full bg-blue-100 flex items-center justify-center">
                <span className="text-xl font-medium text-blue-600">
                  {patient.first_name.charAt(0)}{patient.last_name.charAt(0)}
                </span>
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">
                  {patient.first_name} {patient.last_name}
                </h2>
                {patient.patient_number != null && (
                  <p className="text-sm font-mono text-gray-600 mt-1">Patient ID #{patient.patient_number}</p>
                )}
                <div className="mt-1 flex items-center space-x-4 text-sm text-gray-500">
                  <div className="flex items-center">
                    <PhoneIcon className="h-4 w-4 mr-1" />
                    {patient.phone}
                  </div>
                  {patient.email && (
                    <div className="flex items-center">
                      <EnvelopeIcon className="h-4 w-4 mr-1" />
                      {patient.email}
                    </div>
                  )}
                  {patient.date_of_birth && (
                    <div className="flex items-center">
                      <CalendarIcon className="h-4 w-4 mr-1" />
                      {calculateAge(patient.date_of_birth)} years old
                    </div>
                  )}
                  {patient.blood_type && (
                    <div className="flex items-center">
                      <HeartIcon className="h-4 w-4 mr-1" />
                      {patient.blood_type}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="text-sm text-gray-500">
              Patient since {formatDate(patient.created_at)}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm border">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8 px-6">
              {[
                { id: 'overview', name: 'Overview', icon: UserIcon },
                { id: 'appointments', name: 'Appointments', icon: CalendarIcon },
                { id: 'medical', name: 'Medical Records', icon: DocumentTextIcon },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
                >
                  <tab.icon className="h-4 w-4 mr-2" />
                  {tab.name}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Contact Information */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Contact Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-center space-x-3">
                      <PhoneIcon className="h-5 w-5 text-gray-400" />
                      <div>
                        <p className="text-sm font-medium text-gray-900">Phone</p>
                        <p className="text-sm text-gray-500">{patient.phone}</p>
                      </div>
                    </div>
                    {patient.email && (
                      <div className="flex items-center space-x-3">
                        <EnvelopeIcon className="h-5 w-5 text-gray-400" />
                        <div>
                          <p className="text-sm font-medium text-gray-900">Email</p>
                          <p className="text-sm text-gray-500">{patient.email}</p>
                        </div>
                      </div>
                    )}
                    {patient.address && (
                      <div className="flex items-start space-x-3 md:col-span-2">
                        <MapPinIcon className="h-5 w-5 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-gray-900">Address</p>
                          <p className="text-sm text-gray-500">
                            {patient.address}
                            {patient.city && `, ${patient.city}`}
                            {patient.state && `, ${patient.state}`}
                            {patient.zip_code && ` ${patient.zip_code}`}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Medical Information */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Medical Information</h3>
                  <div className="space-y-4">
                    {patient.allergies && (
                      <div className="flex items-start space-x-3">
                        <ExclamationTriangleIcon className="h-5 w-5 text-red-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-gray-900">Allergies</p>
                          <p className="text-sm text-gray-500">{patient.allergies}</p>
                        </div>
                      </div>
                    )}
                    {patient.current_medications && (
                      <div className="flex items-start space-x-3">
                        <BeakerIcon className="h-5 w-5 text-blue-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-gray-900">Current Medications</p>
                          <p className="text-sm text-gray-500">{patient.current_medications}</p>
                        </div>
                      </div>
                    )}
                    {patient.medical_history && (
                      <div className="flex items-start space-x-3">
                        <DocumentTextIcon className="h-5 w-5 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-gray-900">Medical History</p>
                          <p className="text-sm text-gray-500">{patient.medical_history}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Emergency Contact */}
                {patient.emergency_contact_name && (
                  <div>
                    <h3 className="text-lg font-medium text-gray-900 mb-4">Emergency Contact</h3>
                    <div className="flex items-center space-x-3">
                      <UserIcon className="h-5 w-5 text-gray-400" />
                      <div>
                        <p className="text-sm font-medium text-gray-900">{patient.emergency_contact_name}</p>
                        <p className="text-sm text-gray-500">{patient.emergency_contact_phone}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'appointments' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-medium text-gray-900">Recent Appointments</h3>
                  <button
                    onClick={() => router.push(`/appointments/new?patientId=${patient.id}`)}
                    className="inline-flex items-center px-3 py-1 border border-transparent text-sm font-medium rounded text-white bg-blue-600 hover:bg-blue-700"
                  >
                    <PlusIcon className="h-4 w-4 mr-1" />
                    New Appointment
                  </button>
                </div>
                {appointments.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No appointments found</p>
                ) : (
                  <div className="space-y-4">
                    {appointments.map((appointment) => (
                      <div key={appointment.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="flex items-center space-x-2">
                              <p className="font-medium text-gray-900">
                                {formatDate(appointment.appointment_date)} at {appointment.appointment_time}
                              </p>
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(appointment.status)}`}>
                                {appointment.status}
                              </span>
                            </div>
                            <p className="text-sm text-gray-600 mt-1">
                              <strong>Doctor:</strong> Dr. {appointment.doctors.profiles?.full_name}
                            </p>
                            <p className="text-sm text-gray-600">
                              <strong>Reason:</strong> {appointment.reason_for_visit}
                            </p>
                            {appointment.diagnosis && (
                              <p className="text-sm text-gray-600">
                                <strong>Diagnosis:</strong> {appointment.diagnosis}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'medical' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-medium text-gray-900">Medical Records</h3>
                </div>
                {medicalRecords.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No medical records found</p>
                ) : (
                  <div className="space-y-4">
                    {medicalRecords.map((record) => (
                      <div key={record.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <p className="font-medium text-gray-900">
                              {formatDate(record.record_date)}
                            </p>
                            <p className="text-sm text-gray-600">
                              Dr. {record.doctors.profiles?.full_name}
                            </p>
                          </div>
                        </div>
                        {record.chief_complaint && (
                          <div className="mb-2">
                            <p className="text-sm font-medium text-gray-900">Chief Complaint:</p>
                            <p className="text-sm text-gray-600">{record.chief_complaint}</p>
                          </div>
                        )}
                        {record.diagnosis && (
                          <div className="mb-2">
                            <p className="text-sm font-medium text-gray-900">Diagnosis:</p>
                            <p className="text-sm text-gray-600">{record.diagnosis}</p>
                          </div>
                        )}
                        {record.treatment && (
                          <div className="mb-2">
                            <p className="text-sm font-medium text-gray-900">Treatment:</p>
                            <p className="text-sm text-gray-600">{record.treatment}</p>
                          </div>
                        )}
                        {record.prescription && (
                          <div className="mb-2">
                            <p className="text-sm font-medium text-gray-900">Prescription:</p>
                            <p className="text-sm text-gray-600">{record.prescription}</p>
                          </div>
                        )}
                        {record.notes && (
                          <div>
                            <p className="text-sm font-medium text-gray-900">Notes:</p>
                            <p className="text-sm text-gray-600">{record.notes}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
