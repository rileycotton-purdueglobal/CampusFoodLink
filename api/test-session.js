// Temporary diagnostic. Deploy as api/test-session.js and remove after testing.
import crypto from 'node:crypto';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Allow', 'GET');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const secret = process.env.SESSION_SECRET;
  if (!secret) return res.status(200).json({ ok: false, secretConfigured: false, roundTripPassed: false });

  try {
    const key = crypto.scryptSync(secret, 'campusfoodlink-shop-tokens-v1', 32);
    const original = crypto.randomUUID();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(original, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const restored = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const passed = restored === original;
    return res.status(200).json({ ok: passed, secretConfigured: true, roundTripPassed: passed, algorithm: 'AES-256-GCM', keyDerivation: 'scrypt' });
  } catch (error) {
    console.error('SESSION_SECRET diagnostic failed:', error.name);
    return res.status(200).json({ ok: false, secretConfigured: true, roundTripPassed: false, error: 'Cryptographic test failed' });
  }
}
