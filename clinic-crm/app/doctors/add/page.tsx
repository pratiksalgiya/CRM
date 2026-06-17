'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { resolveClinicContextId } from '@/lib/clinic-context'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

// Validation schema for adding a doctor
const doctorSchema = z.object({
  first_name: z.string().min(1, 'First name is required').trim(),
  last_name: z.string().min(1, 'Last name is required').trim(),
  specialization: z.string().min(1, 'Specialization is required').trim(),
  license_number: z.string().min(1, 'License number is required').trim(),
  phone: z.string().regex(/^[+]?[\d\s-()]{10,}$/, 'Please enter a valid phone number').trim(),
  email: z.string().email('Please enter a valid email').trim(),
  consultation_fee: z.number().min(0, 'Consultation fee must be non-negative'),
  qualifications: z.string().optional(),
  experience_years: z.number().min(0, 'Experience years must be non-negative').max(50, 'Experience years must be realistic'),
})

type DoctorFormData = z.infer<typeof doctorSchema>

export default function AddDoctorPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  
  const router = useRouter()
  const supabase = createClient()

  const { register, handleSubmit, formState: { errors }, reset } = useForm<DoctorFormData>({
    resolver: zodResolver(doctorSchema),
    defaultValues: {
      consultation_fee: 500,
      experience_years: 0,
    }
  })

  const onSubmit = async (data: DoctorFormData) => {
    setLoading(true)
    setError('')
    setSuccess('')

    try {
      // Get current user's clinic
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setError('You must be logged in to add a doctor')
        return
      }

      const { data: currentProfile } = await supabase
        .from('profiles')
        .select('clinic_id, is_clinic_admin, role')
        .eq('id', user.id)
        .single()

      const clinicId = await resolveClinicContextId(supabase, user.id)
      if (!clinicId) {
        setError('No clinic found for your account')
        return
      }

      const canAdd =
        currentProfile?.is_clinic_admin === true ||
        currentProfile?.role === 'super_admin' ||
        currentProfile?.role === 'clinic_admin'

      if (!canAdd) {
        setError('Only clinic administrators can add doctors')
        return
      }

      const { data: existingDoctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('clinic_id', clinicId)
        .eq('license_number', data.license_number)
        .maybeSingle()

      if (existingDoctor) {
        setError('A doctor with this license number already exists')
        return
      }

      // Create default availability schedule (Mon-Fri 9AM-5PM)
      const defaultSchedule = {
        monday: ["09:00-17:00"],
        tuesday: ["09:00-17:00"],
        wednesday: ["09:00-17:00"],
        thursday: ["09:00-17:00"],
        friday: ["09:00-17:00"]
      }

      // Insert new doctor
      const { data: newDoctor, error: insertError } = await supabase
        .from('doctors')
        .insert({
          ...data,
          clinic_id: clinicId,
          availability_schedule: defaultSchedule,
          is_active: true
        })
        .select()
        .single()

      if (insertError) throw insertError

      setSuccess(`Dr. ${data.first_name} ${data.last_name} added successfully!`)
      reset()

      // Redirect after 2 seconds
      setTimeout(() => {
        router.push('/doctors')
      }, 2000)

    } catch (error: any) {
      console.error('Error adding doctor:', error)
      setError(error.message || 'Failed to add doctor')
    } finally {
      setLoading(false)
    }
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
              <h1 className="text-xl font-bold text-gray-900">Add New Doctor</h1>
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

          {/* Basic Information */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-6">Basic Information</h3>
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
                <label className="block text-sm font-medium text-gray-700">Last Name *</label>
                <input
                  type="text"
                  {...register('last_name')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.last_name && <p className="mt-1 text-sm text-red-600">{errors.last_name.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Specialization *</label>
                <input
                  type="text"
                  placeholder="e.g., General Medicine, Cardiology, Pediatrics"
                  {...register('specialization')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.specialization && <p className="mt-1 text-sm text-red-600">{errors.specialization.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">License Number *</label>
                <input
                  type="text"
                  placeholder="e.g., MD12345"
                  {...register('license_number')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.license_number && <p className="mt-1 text-sm text-red-600">{errors.license_number.message}</p>}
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
                <label className="block text-sm font-medium text-gray-700">Email *</label>
                <input
                  type="email"
                  placeholder="doctor@clinic.com"
                  {...register('email')}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.email && <p className="mt-1 text-sm text-red-600">{errors.email.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Consultation Fee (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  {...register('consultation_fee', { valueAsNumber: true })}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.consultation_fee && <p className="mt-1 text-sm text-red-600">{errors.consultation_fee.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Experience (Years) *</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  {...register('experience_years', { valueAsNumber: true })}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                />
                {errors.experience_years && <p className="mt-1 text-sm text-red-600">{errors.experience_years.message}</p>}
              </div>
            </div>
          </div>

          {/* Professional Information */}
          <div className="bg-white shadow rounded-lg p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-6">Professional Information</h3>
            <div>
              <label className="block text-sm font-medium text-gray-700">Qualifications</label>
              <textarea
                rows={3}
                placeholder="e.g., MBBS, MD (Cardiology), Fellowship in Interventional Cardiology"
                {...register('qualifications')}
                className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-sm text-gray-500">
                List the doctor's educational qualifications and certifications
              </p>
            </div>
          </div>

          {/* Availability Note */}
          <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
            <h4 className="text-sm font-medium text-blue-900 mb-2">Default Availability</h4>
            <p className="text-sm text-blue-700">
              The doctor will be set up with default availability (Monday-Friday, 9:00 AM - 5:00 PM). 
              You can modify this later in the doctor management section.
            </p>
          </div>

          {/* Submit Buttons */}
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
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Adding Doctor...' : 'Add Doctor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}


