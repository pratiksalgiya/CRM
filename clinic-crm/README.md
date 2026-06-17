# 🏥 Clinic CRM - Multi-Tenant Patient Management System

## 📋 Table of Contents
- [Overview](#overview)
- [Multi-Tenant Architecture](#multi-tenant-architecture)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [Security & Access Control](#security--access-control)
- [Setup Instructions](#setup-instructions)
- [Scaling Strategy](#scaling-strategy)
- [API Endpoints](#api-endpoints)
- [Contributing](#contributing)

## 🎯 Overview

A modern, scalable clinic CRM system supporting **multiple clinics** with complete data isolation, user management, and integrated WhatsApp messaging.

### Key Differentiators:
- 🏢 **Multi-tenant architecture** - Multiple clinics, separate data
- 🔒 **Row-level security** - Complete data isolation between clinics
- 👥 **Hierarchical user management** - Clinic admins manage their users
- 📱 **Free WhatsApp integration** - Unlimited messaging via headless service
- ⚡ **Real-time updates** - Live patient data and appointment sync

## 🏢 Multi-Tenant Architecture

### Data Isolation Strategy

```mermaid
graph TD
    A[User Logs In] --> B{Belongs to Clinic?}
    B -->|Yes| C[Load Clinic Context]
    B -->|No| D[Create/Join Clinic]
    C --> E[Access Clinic Data Only]
    D --> F[Setup New Clinic]
    F --> E
    E --> G[RLS Filters by clinic_id]
```

### Clinic Hierarchy

```
Super Admin (Platform Level)
├── Clinic A
│   ├── Admin A1
│   ├── Doctor A2
│   ├── Nurse A3
│   └── Receptionist A4
├── Clinic B
│   ├── Admin B1
│   ├── Doctor B2
│   └── Nurse B3
└── Clinic C
    ├── Admin C1
    └── Doctor C2
```

### Key Principles:
1. **Complete Data Isolation**: Clinic A cannot see Clinic B's patients
2. **Scoped User Management**: Admins can only manage users in their clinic
3. **Shared Infrastructure**: Single database with RLS policies
4. **Scalable Design**: Add unlimited clinics without code changes

## ✨ Features

### 🔐 Authentication & Authorization
- Multi-provider auth (Email, Google OAuth)
- Role-based access control (Admin, Doctor, Nurse, Receptionist)
- Clinic-scoped user management
- Secure session management

### 👥 Patient Management
- Patient registration with duplicate prevention
- Medical history tracking
- Appointment scheduling
- Search by name/phone within clinic
- Data export/import capabilities

### 📱 Communication
- WhatsApp welcome messages (FREE)
- Appointment reminders
- Bulk messaging capabilities
- SMS fallback options

### 📊 Analytics & Reports
- Clinic-specific dashboards
- Patient statistics
- Appointment analytics
- Revenue tracking per clinic

### ⚙️ Administration
- Clinic setup and configuration
- User invitation system
- Role management
- System settings

## 🛠 Tech Stack

### Frontend
- **Next.js 14** - React framework with App Router
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **React Hook Form + Zod** - Form validation

### Backend
- **Supabase** - Database, Auth, Real-time
- **PostgreSQL** - Primary database
- **Row Level Security** - Data isolation
- **Edge Functions** - Serverless API

### Infrastructure
- **Vercel** - Deployment (Production)
- **Supabase** - Database hosting
- **WhatsApp Web.js** - Free messaging service

## 🗄️ Database Schema

### Core Tables

```sql
-- Clinics (Organizations)
clinics (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  email TEXT,
  settings JSONB,
  subscription_plan TEXT DEFAULT 'free',
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- User Profiles (Extended from auth.users)
profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  clinic_id UUID REFERENCES clinics(id),
  email TEXT NOT NULL,
  full_name TEXT,
  role user_role DEFAULT 'receptionist',
  phone TEXT,
  department TEXT,
  is_clinic_admin BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- Patients (Clinic-specific)
patients (
  id UUID PRIMARY KEY,
  clinic_id UUID REFERENCES clinics(id) NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  medical_details JSONB,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
)
```

### RLS Policies Example

```sql
-- Patients can only be seen by users in the same clinic
CREATE POLICY "Users can only see patients from their clinic" ON patients
FOR ALL TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM profiles 
    WHERE id = auth.uid()
  )
);
```

## 🔒 Security & Access Control

### Multi-Level Security

1. **Authentication**: Supabase Auth
2. **Authorization**: Role-based permissions
3. **Data Isolation**: RLS policies by clinic_id
4. **API Security**: JWT tokens, rate limiting
5. **Frontend**: Client-side route protection

### Role Permissions

| Feature | Admin | Doctor | Nurse | Receptionist |
|---------|-------|--------|-------|-------------|
| Manage Users | ✅ | ❌ | ❌ | ❌ |
| View All Patients | ✅ | ✅ | ✅ | ✅ |
| Add Patients | ✅ | ✅ | ✅ | ✅ |
| Edit Medical Records | ✅ | ✅ | ✅ | ❌ |
| Delete Patients | ✅ | ❌ | ❌ | ❌ |
| View Analytics | ✅ | ✅ | ❌ | ❌ |
| Clinic Settings | ✅ | ❌ | ❌ | ❌ |

## 🚀 Setup Instructions

### Prerequisites
- Node.js 18+
- npm or yarn
- Supabase account
- WhatsApp account (for messaging)

### 1. Environment Setup

```bash
# Clone repository
git clone <your-repo>
cd clinic-crm

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env.local
```

### 2. Environment Variables

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL="your-supabase-url"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"

# App Configuration
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
NODE_ENV="development"

# Optional: Twilio (for SMS)
TWILIO_ACCOUNT_SID="your-twilio-sid"
TWILIO_AUTH_TOKEN="your-twilio-token"
TWILIO_PHONE_NUMBER="your-twilio-number"
```

### 3. Database Setup

```bash
# Run in Supabase SQL Editor
# 1. Execute: supabase/schema.sql
# 2. Execute: supabase/multi-tenant-setup.sql
# 3. Execute: supabase/auto-profile.sql
```

### 4. WhatsApp Service Setup

```bash
# Start WhatsApp service
npm run whatsapp-setup
npm run whatsapp-service

# Visit http://localhost:3005/qr to connect WhatsApp
```

### 5. Start Development

```bash
# Start main application
npm run dev

# Application available at:
# - Main App: http://localhost:3000
# - WhatsApp Service: http://localhost:3005
```

## 📈 Scaling Strategy

### Phase 1: Single Clinic (Current)
- Basic patient management
- Simple authentication
- Local WhatsApp service

### Phase 2: Multi-Tenant (In Progress)
- Clinic isolation
- Role-based permissions
- Scoped user management
- Dashboard per clinic

### Phase 3: Enterprise Features
- Advanced analytics
- API access for integrations
- Multi-region deployment
- Advanced user roles

### Phase 4: Scale & Optimization
- Database sharding
- CDN integration
- Microservices architecture
- AI-powered insights

### Horizontal Scaling Plan

```mermaid
graph LR
    A[Load Balancer] --> B[App Instance 1]
    A --> C[App Instance 2]
    A --> D[App Instance N]
    B --> E[Supabase DB]
    C --> E
    D --> E
    E --> F[Read Replicas]
```

### Multi-Region Strategy
- **Primary Region**: US/EU (based on user base)
- **Database**: PostgreSQL with read replicas
- **CDN**: Static assets and images
- **Caching**: Redis for session management

### Cost Optimization
1. **Database**: Use RLS instead of separate databases
2. **Storage**: Compress images, use CDN
3. **Compute**: Serverless functions for background tasks
4. **Monitoring**: Track usage patterns for optimization

## 🔗 API Endpoints

### Authentication
- `POST /api/auth/signup` - User registration
- `POST /api/auth/signin` - User login
- `POST /api/auth/signout` - User logout

### Clinic Management
- `GET /api/clinics/current` - Get current user's clinic
- `PUT /api/clinics/settings` - Update clinic settings
- `POST /api/clinics/invite` - Invite user to clinic

### Patient Management
- `GET /api/patients` - List clinic patients
- `POST /api/patients` - Create new patient
- `GET /api/patients/[id]` - Get patient details
- `PUT /api/patients/[id]` - Update patient
- `DELETE /api/patients/[id]` - Delete patient

### Messaging
- `POST /api/send-sms` - Send SMS/WhatsApp message
- `GET /api/whatsapp/status` - Check WhatsApp service status

## 🎯 Current Development Status

### ✅ Completed
- [x] Basic patient registration
- [x] WhatsApp integration
- [x] Authentication system
- [x] Database schema

### 🚧 In Progress
- [ ] Multi-tenant architecture
- [ ] Dashboard with clinic-specific data
- [ ] User management system
- [ ] Role-based permissions

### 📋 Planned
- [ ] Advanced analytics
- [ ] Appointment scheduling improvements
- [ ] Mobile app
- [ ] API documentation

## 🤝 Contributing

### Development Workflow
1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

### Code Standards
- TypeScript for type safety
- ESLint + Prettier for code formatting
- Conventional commits
- Test coverage > 80%

## Production operations (100–1000 clinics)

- **Indexes**: `(clinic_id, appointment_date)` on `appointments` and `(clinic_id, patient_number)` on `patients` are created in [`supabase/app_alignment.sql`](supabase/app_alignment.sql); add more as query patterns emerge.
- **Cron**: Configure `CRON_SECRET` for manual runs; on Vercel, [`vercel.json`](vercel.json) runs hourly reminder processing (`/api/cron/appointment-reminders`).
- **Backups**: Enable Supabase Point-in-Time Recovery / daily backups on paid tiers; export critical tables periodically on free tier.
- **Auth abuse**: Use Supabase rate limits and dashboard alerts; keep service role only on the server (`lib/supabase/admin.ts`).
- **Scaling**: Single Postgres + RLS is appropriate for many clinics until connection or CPU limits require pooling (e.g. Supavisor) or read replicas.

## 📞 Support

- **Documentation**: [Link to docs]
- **Issues**: [GitHub Issues]
- **Email**: support@clinic-crm.com
- **Discord**: [Community Discord]

---

**Built with ❤️ for healthcare professionals worldwide**