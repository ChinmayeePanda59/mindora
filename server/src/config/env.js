import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production.');
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: (process.env.MONGO_URI || '').trim(),
  jwtSecret: process.env.JWT_SECRET || 'mindora-dev-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  // Closed by default in production; open in local dev unless explicitly disabled
  allowOpenRoleRegistration: isProduction
    ? process.env.ALLOW_OPEN_ROLE_REGISTRATION === 'true'
    : process.env.ALLOW_OPEN_ROLE_REGISTRATION !== 'false',
  staffInviteCode: (process.env.STAFF_INVITE_CODE || '').trim(),
  adminInviteCode: (process.env.ADMIN_INVITE_CODE || '').trim(),
  escalationCheckIntervalMs:
    Number(process.env.ESCALATION_CHECK_INTERVAL_MS) || 15 * 60 * 1000,
  campusCounsellingLocation:
    (process.env.CAMPUS_COUNSELLING_LOCATION || '').trim() || 'Campus Wellbeing Center',
  campusCounsellingHours:
    (process.env.CAMPUS_COUNSELLING_HOURS || '').trim() || 'Mon-Fri, 9:00 AM - 6:00 PM',
  campusHelplineName:
    (process.env.CAMPUS_HELPLINE_NAME || '').trim() ||
    '24/7 Campus Safety & Immediate Crisis Support',
  campusHelplineContact:
    (process.env.CAMPUS_HELPLINE_CONTACT || '').trim() ||
    'Campus Security Desk / 988 (US & Canada) / Tele-MANAS 14416 (India)',
};
