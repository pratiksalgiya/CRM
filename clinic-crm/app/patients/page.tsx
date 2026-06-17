'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveClinicContextId } from '@/lib/clinic-context'
import { useRouter } from 'next/navigation'
import { 
  MagnifyingGlassIcon, 
  UserPlusIcon, 
  PhoneIcon,
  EnvelopeIcon,
  CalendarIcon,
  HeartIcon
} from '@heroicons/react/24/outline'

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
  created_at: string
}

export default function PatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  // Search patients by phone, first name, or last name
  const searchPatients = async (term: string) => {
    if (!term.trim()) {
      setPatients([])
      return
    }

    setLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user?.id) {
        setPatients([])
        return
      }
      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) {
        setPatients([])
        return
      }
      const { data, error } = await supabase
        .from('patients')
        .select('*')
        .eq('clinic_id', clinicId)
        .or(`phone.ilike.%${term}%,first_name.ilike.%${term}%,last_name.ilike.%${term}%`)
        .order('created_at', { ascending: false })
        .limit(10)

      if (error) throw error
      setPatients(data || [])
    } catch (error) {
      console.error('Search error:', error)
    } finally {
      setLoading(false)
    }
  }

  // Real-time search as user types
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      searchPatients(searchTerm)
    }, 300) // 300ms delay

    return () => clearTimeout(timeoutId)
  }, [searchTerm])

  const handlePatientClick = (patientId: string) => {
    router.push(`/patients/${patientId}`)
  }

  const handleScheduleAppointment = (patient: Patient) => {
    router.push(`/appointments/new?patientId=${patient.id}`)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Clinic CRM</h1>
              <nav className="hidden md:ml-10 md:flex md:space-x-8">
                <a href="/dashboard" className="text-gray-600 hover:text-gray-900">Dashboard</a>
                <a href="/patients" className="text-blue-600 font-medium">Patients</a>
                <a href="/appointments" className="text-gray-600 hover:text-gray-900">Appointments</a>
              </nav>
            </div>
            <button
              onClick={() => router.push('/patients/register')}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center"
            >
              <UserPlusIcon className="h-4 w-4 mr-2" />
              Add Patient
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Search Section */}
        <div className="bg-white rounded-lg shadow-sm border p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Search Patients</h2>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
            </div>
            <input
              type="text"
              placeholder="Search by phone number, first name, or last name..."
              className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          
          {searchTerm && (
            <div className="mt-4 text-sm text-gray-600">
              {loading ? 'Searching...' : `Found ${patients.length} patient(s)`}
            </div>
          )}
        </div>

        {/* Search Results */}
        {searchTerm && (
          <div className="bg-white rounded-lg shadow-sm border">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Search Results</h3>
            </div>
            <div className="divide-y divide-gray-200">
              {loading ? (
                <div className="p-6 text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                  <p className="mt-2 text-gray-500">Searching patients...</p>
                </div>
              ) : patients.length === 0 ? (
                <div className="p-6 text-center">
                  <UserPlusIcon className="mx-auto h-12 w-12 text-gray-400" />
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No patients found</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    No patients match your search. Would you like to register a new patient?
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => router.push('/patients/register')}
                      className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                    >
                      <UserPlusIcon className="h-4 w-4 mr-2" />
                      Register New Patient
                    </button>
                  </div>
                </div>
              ) : (
                patients.map((patient) => (
                  <div key={patient.id} className="p-6 hover:bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-4">
                        <div className="flex-shrink-0">
                          <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                            <span className="text-sm font-medium text-blue-600">
                              {patient.first_name.charAt(0)}{patient.last_name.charAt(0)}
                            </span>
                          </div>
                        </div>
                        <div>
                          <h4 
                            className="text-sm font-medium text-gray-900 hover:text-blue-600 cursor-pointer"
                            onClick={() => handlePatientClick(patient.id)}
                          >
                            {patient.first_name} {patient.last_name}
                          </h4>
                          {patient.patient_number != null && (
                            <p className="text-xs text-gray-500 font-mono mt-0.5">ID #{patient.patient_number}</p>
                          )}
                          <div className="flex items-center space-x-4 mt-1">
                            <div className="flex items-center text-sm text-gray-500">
                              <PhoneIcon className="h-4 w-4 mr-1" />
                              {patient.phone}
                            </div>
                            {patient.email && (
                              <div className="flex items-center text-sm text-gray-500">
                                <EnvelopeIcon className="h-4 w-4 mr-1" />
                                {patient.email}
                              </div>
                            )}
                            {patient.blood_type && (
                              <div className="flex items-center text-sm text-gray-500">
                                <HeartIcon className="h-4 w-4 mr-1" />
                                {patient.blood_type}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handlePatientClick(patient.id)}
                          className="inline-flex items-center px-3 py-1 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50"
                        >
                          View Details
                        </button>
                        <button
                          onClick={() => handleScheduleAppointment(patient)}
                          className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded text-white bg-blue-600 hover:bg-blue-700"
                        >
                          <CalendarIcon className="h-3 w-3 mr-1" />
                          Schedule
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Instructions when no search */}
        {!searchTerm && (
          <div className="text-center py-12">
            <MagnifyingGlassIcon className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">Search for Patients</h3>
            <p className="mt-1 text-sm text-gray-500">
              Enter a phone number, first name, or last name to search for existing patients.
            </p>
            <div className="mt-6">
              <button
                onClick={() => router.push('/patients/register')}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                <UserPlusIcon className="h-4 w-4 mr-2" />
                Register New Patient
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  )
}
