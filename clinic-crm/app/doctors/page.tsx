'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveClinicContextId } from '@/lib/clinic-context'
import { useRouter } from 'next/navigation'
import { 
  UserIcon, 
  PhoneIcon, 
  EnvelopeIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  CurrencyRupeeIcon,
  ClockIcon
} from '@heroicons/react/24/outline'

interface Doctor {
  id: string
  first_name: string
  last_name: string
  specialization: string
  license_number: string
  consultation_fee: number
  phone: string
  email: string
  available_days: string[]
  available_start_time: string
  available_end_time: string
  is_active: boolean
  created_at: string
}

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    fetchDoctors()
  }, [])

  const fetchDoctors = async () => {
    setLoading(true)
    try {
      // Get current user's clinic
      const { data: { user } } = await supabase.auth.getUser()
      if (!user?.id) {
        setError('Unable to access doctors - not signed in')
        return
      }
      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) {
        setError('Unable to access doctors - clinic not found')
        return
      }

      const { data, error } = await supabase
        .from('doctors')
        .select('*')
        .eq('clinic_id', clinicId)
        .order('first_name')

      if (error) throw error
      setDoctors(data || [])
    } catch (error) {
      console.error('Error fetching doctors:', error)
      setError('Failed to load doctors')
    } finally {
      setLoading(false)
    }
  }

  const formatAvailableDays = (days: string[]) => {
    if (!days || days.length === 0) return 'Not set'
    return days.map(day => day.charAt(0).toUpperCase() + day.slice(1)).join(', ')
  }

  const formatTime = (time: string) => {
    if (!time) return 'Not set'
    return new Date(`1970-01-01T${time}`).toLocaleTimeString('en-US', { 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading doctors...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 text-lg font-medium">{error}</p>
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
                onClick={() => router.back()}
                className="text-gray-600 hover:text-gray-900"
              >
                ← Back
              </button>
              <h1 className="text-xl font-bold text-gray-900">Doctors Management</h1>
            </div>
            <button
              onClick={() => router.push('/doctors/add')}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center"
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              Add Doctor
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {doctors.length === 0 ? (
          <div className="text-center py-12">
            <UserIcon className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No doctors</h3>
            <p className="mt-1 text-sm text-gray-500">
              Get started by adding your first doctor.
            </p>
            <div className="mt-6">
              <button
                onClick={() => router.push('/doctors/add')}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                <PlusIcon className="h-4 w-4 mr-2" />
                Add Doctor
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {doctors.map((doctor) => (
              <div key={doctor.id} className="bg-white rounded-lg shadow-sm border p-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                      <span className="text-lg font-medium text-blue-600">
                        {doctor.first_name.charAt(0)}{doctor.last_name.charAt(0)}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-gray-900">
                        Dr. {doctor.first_name} {doctor.last_name}
                      </h3>
                      <p className="text-sm text-gray-500">{doctor.specialization}</p>
                      {doctor.license_number && (
                        <p className="text-xs text-gray-400">License: {doctor.license_number}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => router.push(`/doctors/edit/${doctor.id}`)}
                      className="text-gray-400 hover:text-blue-600"
                    >
                      <PencilIcon className="h-4 w-4" />
                    </button>
                    <div className={`px-2 py-1 text-xs rounded-full ${
                      doctor.is_active 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {doctor.is_active ? 'Active' : 'Inactive'}
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="flex items-center text-sm text-gray-600">
                    <PhoneIcon className="h-4 w-4 mr-2" />
                    {doctor.phone || 'No phone'}
                  </div>
                  
                  {doctor.email && (
                    <div className="flex items-center text-sm text-gray-600">
                      <EnvelopeIcon className="h-4 w-4 mr-2" />
                      {doctor.email}
                    </div>
                  )}
                  
                  <div className="flex items-center text-sm text-gray-600">
                    <CurrencyRupeeIcon className="h-4 w-4 mr-2" />
                    ₹{doctor.consultation_fee} consultation fee
                  </div>
                  
                  <div className="text-sm text-gray-600">
                    <ClockIcon className="h-4 w-4 mr-2 inline" />
                    {formatTime(doctor.available_start_time)} - {formatTime(doctor.available_end_time)}
                  </div>
                  
                  <div className="text-sm text-gray-600">
                    <strong>Available:</strong> {formatAvailableDays(doctor.available_days)}
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t">
                  <button
                    onClick={() => router.push(`/appointments/new?doctorId=${doctor.id}`)}
                    className="w-full bg-blue-50 text-blue-700 px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-100"
                  >
                    Schedule with this doctor
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
