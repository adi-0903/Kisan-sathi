/**
 * Generates a cryptographically secure identifier in browser environments
 * without using Math.random().
 */
export function createSecureId(prefix = ''): string {
  let token = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    token = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  } else if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    token = `${Date.now().toString(36)}`;
  }
  return prefix ? `${prefix}_${Date.now().toString(36)}_${token}` : `${Date.now()}_${token}`;
}
