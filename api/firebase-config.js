// Vercel Serverless Function: GET /api/firebase-config
// Reads Firebase public web config from Vercel Environment Variables
// so js/firebase-config.js does not need to be committed to GitHub.

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const apiKey = process.env.FIREBASE_API_KEY || '';
  if (!apiKey) {
    return res.status(404).json({ ok: false, error: 'FIREBASE_NOT_CONFIGURED' });
  }
  const allowedRaw = process.env.ALLOWED_ADMIN_EMAILS || '';
  const allowedAdminEmails = allowedRaw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return res.status(200).json({
    ok: true,
    firebaseConfig: {
      apiKey,
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
      projectId: process.env.FIREBASE_PROJECT_ID || '',
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
      appId: process.env.FIREBASE_APP_ID || ''
    },
    allowedAdminEmails
  });
}
