// Save as lib/shop-token.js (outside api/).
import crypto from 'node:crypto';
const uuid = s => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
function key() {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is not configured');
  return crypto.scryptSync(process.env.SESSION_SECRET, 'campusfoodlink-shop-tokens-v1', 32);
}
export function encryptShopId(id) {
  if (!uuid(id)) throw new Error('Invalid shop ID');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(id, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}
export function decryptShopToken(token) {
  if (typeof token !== 'string' || token.length > 300 || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Error('Invalid shop token');
  const bytes = Buffer.from(token, 'base64url');
  if (bytes.length < 29) throw new Error('Invalid shop token');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const id = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
  if (!uuid(id)) throw new Error('Invalid shop token');
  return id;
}
