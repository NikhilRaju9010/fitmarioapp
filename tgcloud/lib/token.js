const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomToken(length = 16) {
  let token = '';
  const crypto = globalThis.crypto;
  if (typeof crypto?.getRandomValues === 'function') {
    const bound = 256 - (256 % alphabet.length);
    const random = new Uint8Array(length);
    while (token.length < length) {
      crypto.getRandomValues(random);
      for (const byte of random) {
        if (byte < bound) token += alphabet[byte % alphabet.length];
        if (token.length === length) break;
      }
    }
    return token;
  }
  for (let i = 0; i < length; i += 1) token += alphabet[Math.floor(Math.random() * alphabet.length)];
  return token;
}

export function isInviteCode(code) {
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{16}$/.test(code);
}
