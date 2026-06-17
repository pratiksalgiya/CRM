import { NextRequest, NextResponse } from 'next/server'

// Twilio WhatsApp Business API
// More reliable than SMS, same Twilio account

export async function POST(request: NextRequest) {
  try {
    const { to, message } = await request.json()

    if (!to || !message) {
      return NextResponse.json(
        { error: 'Phone number and message are required' },
        { status: 400 }
      )
    }

    // Twilio WhatsApp requires +country code format
    let formattedPhone = to
    if (!to.startsWith('+')) {
      // Assume Indian number if no country code
      formattedPhone = to.startsWith('91') ? `+${to}` : `+91${to}`
    }

    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
      return NextResponse.json({
        success: false,
        error: 'Twilio credentials not configured'
      }, { status: 200 })
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID
    const authToken = process.env.TWILIO_AUTH_TOKEN
    
    // Twilio WhatsApp uses a special "whatsapp:" prefix
    const fromWhatsApp = `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER || process.env.TWILIO_PHONE_NUMBER}`
    const toWhatsApp = `whatsapp:${formattedPhone}`

    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        From: fromWhatsApp,
        To: toWhatsApp,
        Body: message,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error('Twilio WhatsApp error:', error)
      
      // Fallback to regular SMS
      return NextResponse.json({
        success: false,
        error: 'WhatsApp not available, trying SMS fallback',
        fallback: true
      })
    }

    const result = await response.json()
    return NextResponse.json({ 
      success: true, 
      messageId: result.sid,
      provider: 'twilio-whatsapp',
      to: formattedPhone
    })

  } catch (error) {
    console.error('Twilio WhatsApp error:', error)
    return NextResponse.json({ 
      success: false, 
      error: 'WhatsApp service error'
    }, { status: 200 })
  }
}




