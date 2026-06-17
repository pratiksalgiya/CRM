import { NextRequest, NextResponse } from 'next/server'

// Headless WhatsApp using whatsapp-web.js
// Completely FREE but requires WhatsApp Web setup

export async function POST(request: NextRequest) {
  try {
    const { to, message } = await request.json()

    if (!to || !message) {
      return NextResponse.json(
        { error: 'Phone number and message are required' },
        { status: 400 }
      )
    }

    // Format phone for WhatsApp (remove non-digits, add country code)
    let cleanPhone = to.replace(/\D/g, '')
    if (!cleanPhone.startsWith('91') && cleanPhone.length === 10) {
      cleanPhone = '91' + cleanPhone // Add India country code
    }
    const whatsappId = cleanPhone + '@c.us'

    // Check if headless WhatsApp service is running
    const whatsappServiceUrl = process.env.WHATSAPP_SERVICE_URL || 'http://localhost:3005'
    
    try {
      const response = await fetch(`${whatsappServiceUrl}/send-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: whatsappId,
          message: message
        }),
        signal: AbortSignal.timeout(5000),
      })

      if (response.ok) {
        const result = await response.json()
        return NextResponse.json({ 
          success: true, 
          messageId: result.messageId || Date.now().toString(),
          provider: 'headless-whatsapp',
          to: cleanPhone
        })
      } else {
        throw new Error('Headless WhatsApp service not available')
      }

    } catch (serviceError) {
      console.log('Headless WhatsApp service not running, logging message for manual sending')
      
      // Log for manual WhatsApp sending
      console.log('📱 WHATSAPP MESSAGE (Send manually):')
      console.log(`Phone: +${cleanPhone}`)
      console.log(`Message: ${message}`)
      console.log(`WhatsApp Link: https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`)
      console.log('─'.repeat(60))

      return NextResponse.json({ 
        success: false, 
        error: 'Headless WhatsApp not running. Message logged for manual sending.',
        provider: 'manual-whatsapp',
        phone: '+' + cleanPhone,
        message: message,
        whatsappLink: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      }, { status: 200 })
    }

  } catch (error) {
    console.error('Headless WhatsApp error:', error)
    return NextResponse.json({ 
      success: false, 
      error: 'WhatsApp service error'
    }, { status: 200 })
  }
}

export async function GET() {
  const whatsappServiceUrl = process.env.WHATSAPP_SERVICE_URL || 'http://localhost:3005'
  
  try {
    const response = await fetch(`${whatsappServiceUrl}/status`, { signal: AbortSignal.timeout(3000) })
    const isRunning = response.ok
    
    return NextResponse.json({ 
      status: 'Headless WhatsApp API',
      service_running: isRunning,
      service_url: whatsappServiceUrl,
      instructions: isRunning ? 'Service is running' : 'Run: npm run whatsapp-service to start'
    })
  } catch {
    return NextResponse.json({ 
      status: 'Headless WhatsApp API',
      service_running: false,
      service_url: whatsappServiceUrl,
      instructions: 'Run: npm run whatsapp-service to start'
    })
  }
}
