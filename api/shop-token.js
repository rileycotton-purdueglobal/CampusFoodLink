// Server-only helper. Set SHOP_TOKEN_KEY to 32 random bytes encoded as base64.
const { randomBytes, createCipheriv, createDecipheriv } = require('node:crypto');
// TEMPORARY DEMO FALLBACK. Public source code means this is NOT a secret.
// Replace with a server-side SHOP_TOKEN_KEY as soon as deployment access is available.
const DEMO_KEY_BASE64 = 'T0JibwNMF0e6o4nRSv3YvNRGFABmuR6qCoe22TdbT7Y=';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function key() {
  const raw = process.env.SHOP_TOKEN_KEY || DEMO_KEY_BASE64;
  const k = Buffer.from(raw, 'base64');
  if (k.length !== 32) throw new Error('SHOP_TOKEN_KEY must be 32 bytes in base64');
  return k;
}
function encryptShopId(id) {
  if (!UUID.test(id)) throw new Error('Invalid shop ID');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const ciphertext = Buffer.concat([cipher.update(id, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url');
}
function decryptShopToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{80,160}$/.test(token)) throw new Error('Invalid shop token');
  const bytes = Buffer.from(token, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const id = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
  if (!UUID.test(id)) throw new Error('Invalid shop ID');
  return id;
}
module.exports = { encryptShopId, decryptShopToken };
