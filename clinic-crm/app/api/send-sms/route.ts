import { NextRequest, NextResponse } from 'next/server'

// Simplified messaging service with headless WhatsApp focus
export async function POST(request: NextRequest) {
  try {
    const { to, message } = await request.json()

    if (!to || !message) {
      return NextResponse.json(
        { error: 'Phone number and message are required' },
        { status: 400 }
      )
    }

    // Format phone number for WhatsApp (clean and add country code)
    let cleanPhone = to.replace(/\D/g, '')
    if (!cleanPhone.startsWith('91') && cleanPhone.length === 10) {
      cleanPhone = '91' + cleanPhone // Add India country code
    }

    // Method 1: Try Headless WhatsApp (FREE)
    try {
      const whatsappServiceUrl = 'http://localhost:3001'
      const whatsappId = cleanPhone + '@c.us'
      
      const response = await fetch(`${whatsappServiceUrl}/send-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: whatsappId,
          message: message
        })
      })

      if (response.ok) {
        const result = await response.json()
        console.log(`✅ WhatsApp sent to +${cleanPhone}: ${message.substring(0, 50)}...`)
        return NextResponse.json({ 
          success: true, 
          messageId: result.messageId || Date.now().toString(),
          provider: 'headless-whatsapp',
          to: '+' + cleanPhone
        })
      }
    } catch (error) {
      console.log('⚠️ Headless WhatsApp service not running')
    }

    // Fallback: Message not sent, but don't fail registration
    const whatsappLink = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
    
    console.log('\n📱 ═══ MESSAGE NOT SENT ═══')
    console.log(`Phone: +${cleanPhone}`)
    console.log(`Message: ${message}`)
    console.log(`📲 Manual WhatsApp Link: ${whatsappLink}`)
    console.log('═'.repeat(40))
    console.log('💡 To enable automatic WhatsApp:')
    console.log('   Run: npm run whatsapp-service')
    console.log('   Then visit: http://localhost:3001/qr\n')

    return NextResponse.json({ 
      success: false, 
      error: 'WhatsApp service not running. Patient registered successfully.',
      provider: 'none',
      phone: '+' + cleanPhone,
      message: message,
      whatsappLink: whatsappLink,
      instructions: 'Run "npm run whatsapp-service" to enable automatic WhatsApp'
    }, { status: 200 }) // Still return 200 so registration succeeds

  } catch (error) {
    console.error('Messaging error:', error)
    
    return NextResponse.json({ 
      success: false, 
      error: 'Message service error, but patient registered successfully'
    }, { status: 200 })
  }
}

// Health check endpoint
export async function GET() {
  try {
    const response = await fetch('http://localhost:3001/status')
    const isRunning = response.ok
    
    return NextResponse.json({ 
      status: 'Simplified WhatsApp service',
      whatsapp_service_running: isRunning,
      instructions: isRunning ? 
        'WhatsApp service is ready' : 
        'Run "npm run whatsapp-service" to start WhatsApp'
    })
  } catch {
    return NextResponse.json({ 
      status: 'Simplified WhatsApp service',
      whatsapp_service_running: false,
      instructions: 'Run "npm run whatsapp-service" to start WhatsApp'
    })
  }
}