// src/routes/emailRoutes.ts
import express from 'express';
import {
  sendEmail,
  getOTPEmailTemplate,
  verifyEmailConnection,
} from '../services/emailService.js';

const router = express.Router();

// ✅ Test Email Connection
router.get('/test', async (req, res) => {
  const connected = await verifyEmailConnection();
  res.json({
    success: connected,
    message: connected ? 'SMTP connected successfully' : 'SMTP connection failed',
  });
});

// ✅ Send OTP Email
router.post('/send-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        error: 'Email and OTP are required.',
      });
    }

    const template = getOTPEmailTemplate(otp);
    await sendEmail(email, template);

    res.json({
      success: true,
      message: 'OTP sent successfully.',
    });
  } catch (error) {
    console.error('Send OTP error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send OTP email.',
    });
  }
});

router.post(['/bench-club-received', '/bench-club-status'], (_req, res) => {
  res.status(410).json({
    success: false,
    error: 'Application emails are handled by Klaviyo.',
  });
});

router.post('/welcome', (_req, res) => {
  res.status(410).json({
    success: false,
    error: 'Welcome emails are handled by Klaviyo after signup.',
  });
});

export default router;