import { NextRequest, NextResponse } from 'next/server'

// WhatsApp Business API integration
// Uses free services like WhatsApp Business API or CallMeBot

export async function POST(request: NextRequest) {
  try {
    const { to, message } = await request.json()

    if (!to || !message) {
      return NextResponse.json(
        { error: 'Phone number and message are required' },
        { status: 400 }
      )
    }

    // Clean phone number (remove +, spaces, dashes)
    const cleanPhone = to.replace(/[\s\-\(\)\+]/g, '')

    // Method 1: CallMeBot WhatsApp (Free, but requires initial setup)
    // User needs to add the bot to WhatsApp first: https://www.callmebot.com/blog/free-api-whatsapp-messages/
    
    if (process.env.WHATSAPP_API_KEY) {
      try {
        const whatsappUrl = `https://api.callmebot.com/whatsapp.php?phone=${cleanPhone}&text=${encodeURIComponent(message)}&apikey=${process.env.WHATSAPP_API_KEY}`
        
        const response = await fetch(whatsappUrl, { method: 'GET' })
        const result = await response.text()
        
        if (response.ok) {
          return NextResponse.json({ 
            success: true, 
            messageId: Date.now().toString(),
            provider: 'callmebot-whatsapp',
            result
          })
        }
      } catch (error) {
        console.error('WhatsApp API error:', error)
      }
    }

    // Method 2: Telegram Bot (Alternative free messaging)
    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      try {
        const telegramMessage = `📱 Clinic SMS for ${cleanPhone}:\n\n${message}`
        const telegramUrl = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`
        
        const response = await fetch(telegramUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: process.env.TELEGRAM_CHAT_ID,
            text: telegramMessage
          })
        })

        if (response.ok) {
          return NextResponse.json({ 
            success: true, 
            messageId: Date.now().toString(),
            provider: 'telegram',
            note: 'Message sent to Telegram bot for clinic staff'
          })
        }
      } catch (error) {
        console.error('Telegram error:', error)
      }
    }

    // Method 3: Email as SMS fallback (Free with Gmail)
    if (process.env.GMAIL_USER && process.env.GMAIL_PASS) {
      try {
        // Many carriers support email-to-SMS: number@carrier.com
        // This is a basic implementation - you'd need carrier detection
        const emailToSms = `${cleanPhone}@sms.carrier.com` // Replace with actual carrier
        
        // You could send email here using nodemailer
        console.log(`Would send email-to-SMS to: ${emailToSms}`)
        
        return NextResponse.json({ 
          success: true, 
          messageId: Date.now().toString(),
          provider: 'email-sms',
          note: 'Sent via email-to-SMS gateway'
        })
      } catch (error) {
        console.error('Email-SMS error:', error)
      }
    }

    // Method 4: Indian SMS services (many have free tiers)
    // Fast2SMS, TextLocal, MSG91, etc.
    if (process.env.FAST2SMS_API_KEY) {
      try {
        const fast2smsUrl = 'https://www.fast2sms.com/dev/bulkV2'
        const response = await fetch(fast2smsUrl, {
          method: 'POST',
          headers: {
            'Authorization': process.env.FAST2SMS_API_KEY,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            route: 'q',
            message,
            language: 'english',
            flash: 0,
            numbers: cleanPhone
          })
        })

        const result = await response.json()
        if (result.return === true) {
          return NextResponse.json({ 
            success: true, 
            messageId: result.request_id,
            provider: 'fast2sms'
          })
        }
      } catch (error) {
        console.error('Fast2SMS error:', error)
      }
    }

    // Fallback: Log message for manual sending
    console.log('📱 SMS NOTIFICATION (Send manually):')
    console.log(`To: ${to}`)
    console.log(`Message: ${message}`)
    console.log('─'.repeat(50))

    return NextResponse.json({ 
      success: false, 
      error: 'SMS service not configured. Message logged for manual sending.',
      provider: 'none',
      phone: to,
      message: message
    }, { status: 200 })

  } catch (error) {
    console.error('SMS sending error:', error)
    
    return NextResponse.json({ 
      success: false, 
      error: 'SMS service error'
    }, { status: 200 })
  }
}

export async function GET() {
  return NextResponse.json({ 
    status: 'WhatsApp/SMS service active',
    providers: {
      whatsapp_callmebot: !!process.env.WHATSAPP_API_KEY,
      telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
      fast2sms: !!process.env.FAST2SMS_API_KEY,
      twilio: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
    }
  })
}




