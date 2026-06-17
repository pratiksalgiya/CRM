// Headless WhatsApp Service using whatsapp-web.js
// Run this with: node whatsapp-service.js

const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const cors = require('cors');

const app = express();
const port = 3005;

// Middleware
app.use(cors());
app.use(express.json());

// WhatsApp Client with persistent session
const client = new Client({
  authStrategy: new LocalAuth({
    clientId: "clinic-crm"
  }),
  puppeteer: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--single-process',
      '--disable-gpu'
    ]
  }
});

let clientReady = false;
let qrCodeData = '';

// QR Code generation for first-time setup
client.on('qr', (qr) => {
  console.log('\n🔗 Scan this QR code with WhatsApp on your phone:');
  qrcode.generate(qr, {small: true});
  qrCodeData = qr;
  console.log('\n📱 Or visit: http://localhost:3005/qr to see QR code in browser');
});

// Client ready
client.on('ready', () => {
  console.log('✅ WhatsApp Client is ready!');
  console.log('🚀 Clinic CRM WhatsApp service running on http://localhost:3005');
  clientReady = true;
  qrCodeData = '';
});

// Authentication success
client.on('authenticated', () => {
  console.log('✅ WhatsApp authenticated successfully');
});

// Authentication failure
client.on('auth_failure', msg => {
  console.error('❌ Authentication failed:', msg);
});

// Disconnected
client.on('disconnected', (reason) => {
  console.log('❌ WhatsApp disconnected:', reason);
  clientReady = false;
});

// Initialize WhatsApp client
console.log('🔄 Starting WhatsApp service...');
client.initialize();

// API Routes

// Status endpoint
app.get('/status', (req, res) => {
  res.json({
    ready: clientReady,
    hasQR: !!qrCodeData,
    message: clientReady ? 'WhatsApp is ready' : 'WhatsApp is connecting...'
  });
});

// QR Code display page
app.get('/qr', (req, res) => {
  if (!qrCodeData && clientReady) {
    res.send(`
      <html>
        <head><title>WhatsApp Service - Connected</title></head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background: #f0f8ff;">
          <h2>✅ WhatsApp Service Connected!</h2>
          <p style="color: green; font-size: 18px;">Your WhatsApp is ready to send messages.</p>
          <div style="margin: 30px 0; padding: 20px; background: white; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
            <h3>🚀 Test Your Connection</h3>
            <p>Visit: <code>http://localhost:3005/test/YOUR_NUMBER</code></p>
            <p style="font-size: 14px; color: #666;">Replace YOUR_NUMBER with your phone number (e.g., 9743770962)</p>
          </div>
          <p><a href="/" style="color: #007bff; text-decoration: none;">← Back to API Info</a></p>
        </body>
      </html>
    `);
  } else if (!qrCodeData && !clientReady) {
    res.send(`
      <html>
        <head><title>WhatsApp Service - Connecting</title></head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
          <h2>🔄 WhatsApp Service Starting...</h2>
          <p style="color: orange;">Generating QR code, please wait...</p>
          <div class="loading" style="margin: 20px auto; width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #3498db; border-radius: 50%; animation: spin 2s linear infinite;"></div>
          <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); }}</style>
          <script>setTimeout(() => location.reload(), 2000);</script>
        </body>
      </html>
    `);
  } else {
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrCodeData)}`;
    res.send(`
      <html>
        <head><title>WhatsApp QR Code</title></head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px; background: #f0f8ff;">
          <h2>📱 Scan QR Code with WhatsApp</h2>
          <div style="margin: 20px 0; padding: 20px; background: white; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
            <p><strong>Instructions:</strong></p>
            <p>1. Open WhatsApp on your phone</p>
            <p>2. Go to Settings → Linked Devices</p>
            <p>3. Tap "Link a Device"</p>
            <p>4. Scan this QR code:</p>
          </div>
          <div style="background: white; padding: 20px; border-radius: 10px; display: inline-block; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
            <img src="${qrCodeUrl}" alt="WhatsApp QR Code" style="max-width: 300px; width: 100%;">
          </div>
          <p style="color: #666; margin-top: 20px;">This page will refresh automatically when connected</p>
          <script>
            setInterval(() => {
              fetch('/status').then(r => r.json()).then(data => {
                if (data.ready) location.reload();
              }).catch(() => {});
            }, 3000);
          </script>
        </body>
      </html>
    `);
  }
});

// Send message endpoint
app.post('/send-message', async (req, res) => {
  const { to, message } = req.body;

  if (!clientReady) {
    return res.status(503).json({
      success: false,
      error: 'WhatsApp client not ready. Please scan QR code at /qr'
    });
  }

  try {
    // Format phone number for WhatsApp
    const cleanNumber = to.replace(/\D/g, '');
    const whatsappId = cleanNumber + '@c.us';
    
    // Send message
    const response = await client.sendMessage(whatsappId, message);
    
    console.log(`📱 WhatsApp sent to +${cleanNumber}: ${message.substring(0, 50)}...`);
    
    res.json({
      success: true,
      messageId: response.id._serialized,
      to: `+${cleanNumber}`,
      timestamp: new Date().toISOString(),
      provider: 'headless-whatsapp'
    });
    
  } catch (error) {
    console.error('WhatsApp send error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      whatsappLink: `https://wa.me/${to.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
    });
  }
});

// Test endpoint
app.get('/test/:number', async (req, res) => {
  const number = req.params.number;
  const testMessage = `🏥 Test message from Clinic CRM WhatsApp Service!\n\n✅ Your WhatsApp integration is working perfectly.\n\n📅 Time: ${new Date().toLocaleString()}\n🔗 Service: http://localhost:3005`;
  
  if (!clientReady) {
    return res.json({ 
      success: false, 
      error: 'WhatsApp not ready. Visit /qr to connect.',
      setupUrl: 'http://localhost:3005/qr'
    });
  }

  try {
    const whatsappId = number.replace(/\D/g, '') + '@c.us';
    await client.sendMessage(whatsappId, testMessage);
    
    res.json({ 
      success: true, 
      message: `✅ Test message sent to +${number.replace(/\D/g, '')}!`,
      sentAt: new Date().toISOString()
    });
  } catch (error) {
    res.json({ 
      success: false, 
      error: error.message,
      manualLink: `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(testMessage)}`
    });
  }
});

// Info endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'Clinic CRM WhatsApp Service',
    version: '1.0.0',
    status: clientReady ? 'ready' : 'connecting',
    port: port,
    endpoints: {
      status: 'GET /status - Check service status',
      qr_setup: 'GET /qr - Scan QR code to connect WhatsApp',
      send_message: 'POST /send-message - Send WhatsApp message',
      test: 'GET /test/:number - Send test message'
    },
    instructions: clientReady ? 
      '✅ WhatsApp is ready! You can send messages via API.' :
      '📱 Visit /qr to scan QR code and connect WhatsApp',
    setup_url: 'http://localhost:3005/qr'
  });
});

// Start server
app.listen(port, () => {
  console.log(`\n🖥️  WhatsApp Service running at http://localhost:${port}`);
  console.log(`📱 Setup: http://localhost:${port}/qr`);
  console.log(`📊 Status: http://localhost:${port}/status\n`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🔄 Shutting down WhatsApp service...');
  await client.destroy();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🔄 Shutting down WhatsApp service...');
  await client.destroy();
  process.exit(0);
});