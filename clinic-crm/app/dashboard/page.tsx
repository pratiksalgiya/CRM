'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { readStoredActiveClinicId, writeStoredActiveClinicId } from '@/lib/clinic-context'
import { useRouter } from 'next/navigation'
import { 
  UserGroupIcon, 
  CalendarIcon, 
  DocumentTextIcon, 
  CurrencyDollarIcon,
  ChartBarIcon,
  ClockIcon,
  BuildingOfficeIcon,
  UserIcon
} from '@heroicons/react/24/outline'

interface ClinicStats {
  total_patients: number
  total_appointments: number
  appointments_today: number
  total_doctors: number
  total_staff: number
}

interface ClinicPickerRow {
  id: string
  name: string
  description?: string | null
  phone?: string | null
  email?: string | null
}

interface ClinicData {
  hasClinic: boolean
  isSuperAdmin?: boolean
  clinic?: {
    id: string
    name: string
    description: string
    phone: string
    email: string
  }
  profile?: {
    role: string
    is_clinic_admin: boolean
  }
  stats: ClinicStats
  message?: string
}

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [clinicData, setClinicData] = useState<ClinicData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('receptionist')
  const [inviteMsg, setInviteMsg] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [clinicsPicker, setClinicsPicker] = useState<ClinicPickerRow[]>([])
  const [contextClinicId, setContextClinicId] = useState<string | null>(null)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    checkUser()
  }, [])

  const checkUser = async () => {
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      
      if (userError || !user) {
        router.push('/login')
        return
      }

      setUser(user)

      // Get user profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (profileError) {
        console.error('Profile error:', profileError)
        setError('Failed to load user profile')
        setLoading(false)
        return
      }

      setProfile(profileData)

      let statsUrl = '/api/clinic/stats'
      if (profileData.role === 'super_admin') {
        const listRes = await fetch('/api/clinic/list')
        const listJson = await listRes.json().catch(() => ({ clinics: [] }))
        const clinics: ClinicPickerRow[] = listJson.clinics || []
        setClinicsPicker(clinics)
        const stored = readStoredActiveClinicId()
        const effective =
          stored || profileData.clinic_id || (clinics[0]?.id ?? null)
        setContextClinicId(effective)
        if (effective && !stored && !profileData.clinic_id && clinics[0]?.id === effective) {
          writeStoredActiveClinicId(effective)
        }
        if (effective) {
          statsUrl = `/api/clinic/stats?clinicId=${encodeURIComponent(effective)}`
        }
      } else {
        setClinicsPicker([])
        setContextClinicId(profileData.clinic_id ?? null)
      }

      const response = await fetch(statsUrl)
      if (response.ok) {
        const data = await response.json()
        setClinicData(data)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to load clinic data')
      }

    } catch (err) {
      console.error('Error:', err)
      setError('An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  // Convert clinic stats to dashboard stats format
  const getDashboardStats = (stats: ClinicStats) =>
    [
      {
        name: 'Total Patients',
        value: stats.total_patients.toString(),
        icon: UserGroupIcon,
        change: '+12%',
        changeType: 'increase' as 'increase' | 'decrease' | 'neutral',
      },
      {
        name: 'Today\'s Appointments',
        value: stats.appointments_today.toString(),
        icon: CalendarIcon,
        change: '+3',
        changeType: 'increase' as 'increase' | 'decrease' | 'neutral',
      },
      {
        name: 'Total Appointments',
        value: stats.total_appointments.toString(),
        icon: DocumentTextIcon,
        change: '+5%',
        changeType: 'increase' as 'increase' | 'decrease' | 'neutral',
      },
      {
        name: 'Staff Members',
        value: stats.total_staff.toString(),
        icon: UserIcon,
        change: `${stats.total_doctors} doctors`,
        changeType: 'neutral' as 'increase' | 'decrease' | 'neutral',
      },
    ] as const

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading dashboard...</p>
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

  // Handle case where user has no clinic
  if (clinicData && !clinicData.hasClinic) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="text-center">
            <BuildingOfficeIcon className="mx-auto h-12 w-12 text-gray-400" />
            <h2 className="mt-2 text-lg font-medium text-gray-900">No Clinic Associated</h2>
            <p className="mt-1 text-sm text-gray-500">
              You need to create a clinic or be invited to one to access the dashboard.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => router.push('/clinic/create')}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                Create Clinic
              </button>
              <p className="mt-4 text-sm text-gray-500">
                Already invited? Open your invite link, sign in with that email, then accept.
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const stats = clinicData ? getDashboardStats(clinicData.stats) : []

  const recentActivities = [
    {
      id: 1,
      type: 'appointment',
      message: 'New appointment scheduled with Dr. Smith',
      time: '2 hours ago',
      icon: CalendarIcon,
    },
    {
      id: 2,
      type: 'patient',
      message: 'Patient John Doe added to system',
      time: '4 hours ago',
      icon: UserGroupIcon,
    },
    {
      id: 3,
      type: 'billing',
      message: 'Payment received from Jane Smith',
      time: '6 hours ago',
      icon: CurrencyDollarIcon,
    },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Clinic CRM</h1>
                  <nav className="hidden md:ml-10 md:flex md:space-x-8">
                    <a href="/dashboard" className="text-blue-600 font-medium">Dashboard</a>
                    <a href="/patients" className="text-gray-600 hover:text-gray-900">Patients</a>
                    <a href="/doctors" className="text-gray-600 hover:text-gray-900">Doctors</a>
                    <a href="/doctor-dashboard" className="text-gray-600 hover:text-gray-900">Doctor View</a>
                    <a href="/appointments" className="text-gray-600 hover:text-gray-900">Appointments</a>
                    <a href="/billing" className="text-gray-600 hover:text-gray-900">Billing</a>
                  </nav>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">
                Welcome, {profile?.full_name || user.email}
              </span>
              <div className="relative">
                <button className="bg-blue-600 text-white p-2 rounded-full">
                  {(profile?.full_name || user.email || 'U').charAt(0).toUpperCase()}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900">
            Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}!
          </h2>
          <p className="mt-1 text-gray-600">
            Here&apos;s what&apos;s happening at {clinicData?.clinic?.name || 'your clinic'} today.
          </p>
          {profile?.role === 'super_admin' && clinicsPicker.length > 0 && (
            <div className="mt-3 max-w-md">
              <label htmlFor="active-clinic" className="block text-sm font-medium text-gray-700">
                Active clinic (data scope)
              </label>
              <select
                id="active-clinic"
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm"
                value={contextClinicId || ''}
                onChange={async (e) => {
                  const id = e.target.value
                  setContextClinicId(id)
                  writeStoredActiveClinicId(id || null)
                  if (!id) return
                  const res = await fetch(`/api/clinic/stats?clinicId=${encodeURIComponent(id)}`)
                  if (res.ok) setClinicData(await res.json())
                }}
              >
                {clinicsPicker.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {clinicData?.clinic && (
            <div className="mt-2 text-sm text-gray-500">
              Role: <span className="font-medium capitalize">{clinicData.profile?.role}</span>
              {clinicData.profile?.is_clinic_admin && (
                <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                  Admin
                </span>
              )}
              {clinicData.profile?.role === 'super_admin' && (
                <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                  Platform
                </span>
              )}
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          {stats.map((stat) => (
            <div key={stat.name} className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <stat.icon className="h-6 w-6 text-gray-400" />
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">{stat.name}</dt>
                      <dd>
                        <div className="text-lg font-medium text-gray-900">{stat.value}</div>
                      </dd>
                    </dl>
                  </div>
                </div>
                <div className="mt-4">
                  <div className="flex items-center text-sm">
                    <span className={`font-medium ${
                      stat.changeType === 'increase' 
                        ? 'text-green-600' 
                        : stat.changeType === 'decrease' 
                        ? 'text-red-600' 
                        : 'text-gray-600'
                    }`}>
                      {stat.change}
                    </span>
                    {stat.changeType !== 'neutral' && (
                      <span className="text-gray-500 ml-1">from last month</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Quick Actions */}
          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Quick Actions</h3>
            </div>
            <div className="p-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <button 
                      onClick={() => router.push('/patients/register')}
                      className="flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors"
                    >
                      <UserGroupIcon className="h-8 w-8 text-blue-600 mb-2" />
                      <span className="text-sm font-medium text-gray-900">Add Patient</span>
                    </button>
                    <button 
                      onClick={() => router.push('/doctors')}
                      className="flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 transition-colors"
                    >
                      <UserIcon className="h-8 w-8 text-indigo-600 mb-2" />
                      <span className="text-sm font-medium text-gray-900">Manage Doctors</span>
                    </button>
                    <button 
                      onClick={() => router.push('/appointments/new')}
                      className="flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-green-500 hover:bg-green-50 transition-colors"
                    >
                      <CalendarIcon className="h-8 w-8 text-green-600 mb-2" />
                      <span className="text-sm font-medium text-gray-900">Schedule Appointment</span>
                    </button>
                    <button 
                      onClick={() => router.push('/doctor-dashboard')}
                      className="flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-purple-500 hover:bg-purple-50 transition-colors"
                    >
                      <DocumentTextIcon className="h-8 w-8 text-purple-600 mb-2" />
                      <span className="text-sm font-medium text-gray-900">Doctor Dashboard</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <button 
                      onClick={() => router.push('/patients')}
                      className="flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-orange-500 hover:bg-orange-50 transition-colors"
                    >
                      <UserGroupIcon className="h-8 w-8 text-orange-600 mb-2" />
                      <span className="text-sm font-medium text-gray-900">Patient Records</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => router.push('/appointments?view=today')}
                      className="flex flex-col items-center p-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-teal-500 hover:bg-teal-50 transition-colors"
                    >
                      <CalendarIcon className="h-8 w-8 text-teal-600 mb-2" />
                      <span className="text-sm font-medium text-gray-900">Today&apos;s appointments</span>
                    </button>
                  </div>
            </div>
          </div>

          {(clinicData?.profile?.is_clinic_admin ||
            clinicData?.profile?.role === 'clinic_admin' ||
            clinicData?.profile?.role === 'admin' ||
            clinicData?.profile?.role === 'super_admin') && (
            <div className="bg-white shadow rounded-lg mt-8 p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-2">Invite staff</h3>
              <p className="text-sm text-gray-600 mb-4">
                Send an invitation by email. They should sign up (or sign in) with the same email, then open the accept link.
              </p>
              <div className="flex flex-wrap gap-3 items-end">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-medium text-gray-700">Email</label>
                  <input
                    type="email"
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="colleague@clinic.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700">Role</label>
                  <select
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                  >
                    <option value="receptionist">Receptionist</option>
                    <option value="nurse">Nurse</option>
                    <option value="doctor">Doctor</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={inviteLoading}
                  onClick={async () => {
                    setInviteLoading(true)
                    setInviteMsg('')
                    try {
                      if (clinicData?.profile?.role === 'super_admin' && !contextClinicId) {
                        setInviteMsg('Choose an active clinic first (dropdown above).')
                        return
                      }
                      const payload: Record<string, string> = {
                        email: inviteEmail,
                        role: inviteRole,
                      }
                      if (clinicData?.profile?.role === 'super_admin' && contextClinicId) {
                        payload.clinic_id = contextClinicId
                      }
                      const res = await fetch('/api/clinic/invite', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                      })
                      const body = await res.json()
                      if (!res.ok) {
                        setInviteMsg(body.error || 'Failed to invite')
                        return
                      }
                      setInviteMsg(`Invitation created. Share this link with them (same email as login): ${body.acceptUrl}`)
                      setInviteEmail('')
                    } catch {
                      setInviteMsg('Request failed')
                    } finally {
                      setInviteLoading(false)
                    }
                  }}
                  className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {inviteLoading ? 'Sending…' : 'Create invite'}
                </button>
              </div>
              {inviteMsg && <p className="mt-3 text-sm text-gray-700 break-all">{inviteMsg}</p>}
            </div>
          )}

          {/* Recent Activity */}
          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Recent Activity</h3>
            </div>
            <div className="p-6">
              <div className="flow-root">
                <ul className="-mb-8">
                  {recentActivities.map((activity, activityIdx) => (
                    <li key={activity.id}>
                      <div className="relative pb-8">
                        {activityIdx !== recentActivities.length - 1 ? (
                          <span
                            className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                            aria-hidden="true"
                          />
                        ) : null}
                        <div className="relative flex space-x-3">
                          <div>
                            <span className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center ring-8 ring-white">
                              <activity.icon className="h-4 w-4 text-blue-600" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1 pt-1.5 flex justify-between space-x-4">
                            <div>
                              <p className="text-sm text-gray-900">{activity.message}</p>
                            </div>
                            <div className="text-right text-sm whitespace-nowrap text-gray-500">
                              <time>{activity.time}</time>
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
