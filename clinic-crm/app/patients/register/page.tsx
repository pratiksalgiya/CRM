'use client'

import { useState, useEffect } from 'react'
import React from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveClinicContextId } from '@/lib/clinic-context'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

// Validation schema - Only first name and phone are required
const patientSchema = z.object({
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

type PatientFormData = z.infer<typeof patientSchema>

export default function RegisterPatientPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [duplicateCheck, setDuplicateCheck] = useState<any>(null)
  const router = useRouter()
  const supabase = createClient()

  const { register, handleSubmit, formState: { errors }, watch, setValue } = useForm<PatientFormData>({
    resolver: zodResolver(patientSchema)
  })

  const phoneValue = watch('phone')

  // Check for duplicate patients
  const checkDuplicate = async (phone: string, firstName?: string, lastName?: string) => {
    if (!phone || phone.length < 10) return

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user?.id) return
      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) return

      const { data, error } = await supabase
        .from('patients')
        .select('id, first_name, last_name, phone, created_at')
        .eq('clinic_id', clinicId)
        .eq('phone', phone)
        .limit(1)

      if (error) throw error
      
      if (data && data.length > 0) {
        setDuplicateCheck(data[0])
      } else {
        setDuplicateCheck(null)
      }
    } catch (error) {
      console.error('Duplicate check error:', error)
    }
  }

  // Send welcome message
  const sendWelcomeSMS = async (phone: string, firstName: string) => {
    try {
      const response = await fetch('/api/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: phone,
          message: `Welcome to our clinic, ${firstName}! Your registration is successful. We look forward to taking care of your health. For appointments, call us or visit our website.`
        })
      })

      if (response.ok) {
        const result = await response.json()
        return result
      }
    } catch (error) {
      console.error('Message error:', error)
    }
    return null
  }

  const onSubmit = async (data: PatientFormData) => {
    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user?.id) {
        setError('Not signed in.')
        setLoading(false)
        return
      }
      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) {
        setError('Your account is not linked to a clinic. Create or join a clinic first.')
        setLoading(false)
        return
      }

      const { data: existingPatients } = await supabase
        .from('patients')
        .select('id')
        .eq('clinic_id', clinicId)
        .eq('phone', data.phone)
        .limit(1)

      if (existingPatients && existingPatients.length > 0) {
        setError('A patient with this phone number already exists!')
        setLoading(false)
        return
      }

      const { data: newPatient, error: insertError } = await supabase
        .from('patients')
        .insert({
          ...data,
          last_name: data.last_name || null,
          email: data.email || null,
          created_by: user?.id,
          clinic_id: clinicId,
        })
        .select()
        .single()

      if (insertError) throw insertError

      // Send welcome message
      const messageResponse = await sendWelcomeSMS(data.phone, data.first_name)
      
      const patientName = data.last_name ? `${data.first_name} ${data.last_name}` : data.first_name
      
      if (messageResponse && !messageResponse.success) {
        setSuccess(`Patient ${patientName} registered successfully! Note: ${messageResponse.error}`)
      } else {
        setSuccess(`Patient ${patientName} registered successfully! Welcome message sent via WhatsApp.`)
      }
      
      // Redirect after 2 seconds
      setTimeout(() => {
        router.push(`/patients/${newPatient.id}`)
      }, 2000)

    } catch (error: any) {
      setError(error.message || 'Failed to register patient')
    } finally {
      setLoading(false)
    }
  }

  // Check duplicates when phone changes
  React.useEffect(() => {
    if (phoneValue && phoneValue.length >= 10) {
      const timeoutId = setTimeout(() => {
        checkDuplicate(phoneValue)
      }, 500)
      return () => clearTimeout(timeoutId)
    } else {
      setDuplicateCheck(null)
    }
  }, [phoneValue])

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
              <h1 className="text-xl font-bold text-gray-900">Register New Patient</h1>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          {/* Duplicate Warning */}
          {duplicateCheck && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-yellow-800">
                    Potential Duplicate Patient Found
                  </h3>
                  <div className="mt-2 text-sm text-yellow-700">
                    <p>
                      A patient named <strong>
                        {duplicateCheck.last_name ? `${duplicateCheck.first_name} ${duplicateCheck.last_name}` : duplicateCheck.first_name}
                      </strong> with phone {duplicateCheck.phone} already exists.
                      Please verify this is a different person before proceeding.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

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

          {/* Basic Information */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Basic Information</h3>
            <p className="text-sm text-gray-600 mb-6">
              Only <span className="font-medium text-red-600">First Name*</span> and <span className="font-medium text-red-600">Phone*</span> are required. All other fields are optional and can be filled later.
            </p>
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
                {errors.last_name && <p className="mt-1 text-sm text-red-600">{errors.last_name.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Phone Number *</label>
                <input
                  type="tel"
                  placeholder="+1 (555) 123-4567"
                  {...register('phone')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.phone && <p className="mt-1 text-sm text-red-600">{errors.phone.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Email</label>
                <input
                  type="email"
                  placeholder="patient@email.com (optional)"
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
                <p className="mt-1 text-xs text-gray-500">Optional - helps with age-based treatments</p>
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
                <p className="mt-1 text-xs text-gray-500">Optional - useful for emergency situations</p>
              </div>
            </div>
          </div>

          {/* Address Information */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Address Information</h3>
            <p className="text-sm text-gray-600 mb-6">All address fields are optional and can be added later.</p>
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
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Emergency Contact</h3>
            <p className="text-sm text-gray-600 mb-6">Optional - can be added later for safety purposes.</p>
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
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Medical Information</h3>
            <p className="text-sm text-gray-600 mb-6">Optional - medical details can be added during consultations.</p>
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700">Medical History</label>
                <textarea
                  rows={3}
                  {...register('medical_history')}
                  placeholder="Previous surgeries, chronic conditions, etc."
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Allergies</label>
                <textarea
                  rows={2}
                  {...register('allergies')}
                  placeholder="Drug allergies, food allergies, etc."
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Current Medications</label>
                <textarea
                  rows={2}
                  {...register('current_medications')}
                  placeholder="List current medications and dosages"
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Insurance Information */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Insurance Information</h3>
            <p className="text-sm text-gray-600 mb-6">Optional - insurance details can be added when needed for billing.</p>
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
              disabled={loading || !!duplicateCheck}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Registering...' : 'Register Patient & Send Welcome SMS'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
