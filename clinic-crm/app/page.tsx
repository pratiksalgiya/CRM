import { UserGroupIcon, CalendarIcon, ChartBarIcon, CogIcon } from '@heroicons/react/24/outline'

export default function Home() {
  const features = [
    {
      name: 'Patient Management',
      description: 'Comprehensive patient records and medical history tracking',
      icon: UserGroupIcon,
    },
    {
      name: 'Appointment Scheduling',
      description: 'Efficient scheduling system with calendar integration',
      icon: CalendarIcon,
    },
    {
      name: 'Analytics & Reports',
      description: 'Detailed insights and reporting for clinic operations',
      icon: ChartBarIcon,
    },
    {
      name: 'Settings & Configuration',
      description: 'Customize the system to fit your clinic needs',
      icon: CogIcon,
    },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      {/* Navigation */}
      <nav className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-gray-900">Clinic CRM</h1>
            </div>
            <div className="flex items-center space-x-4">
              <a href="/login" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium">
                Sign In
              </a>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center">
          <h2 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">
            Modern Clinic Management
          </h2>
          <p className="mt-6 text-lg leading-8 text-gray-600 max-w-3xl mx-auto">
            Streamline your healthcare practice with our comprehensive CRM solution. 
            Manage patients, schedule appointments, and grow your clinic efficiently.
          </p>
          <div className="mt-10 flex items-center justify-center gap-x-6">
            <a href="/login" className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-md text-base font-semibold shadow-sm">
              Get Started
            </a>
            <a href="/dashboard" className="text-gray-900 border border-gray-300 hover:bg-gray-50 px-8 py-3 rounded-md text-base font-semibold">
              Dashboard
            </a>
          </div>
        </div>
      </div>

      {/* Features Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center mb-12">
          <h3 className="text-3xl font-bold text-gray-900">Everything you need to manage your clinic</h3>
          <p className="mt-4 text-lg text-gray-600">Powerful features designed for modern healthcare practices</p>
        </div>
        
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <div key={feature.name} className="bg-white p-6 rounded-lg shadow-sm border hover:shadow-md transition-shadow">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <feature.icon className="w-6 h-6 text-blue-600" />
              </div>
              <h4 className="text-lg font-semibold text-gray-900 mb-2">{feature.name}</h4>
              <p className="text-gray-600">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-gray-50 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center text-gray-600">
            <p>&copy; 2024 Clinic CRM. Built with Next.js and TypeScript.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
