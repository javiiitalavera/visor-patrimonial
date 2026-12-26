/* Visor Patrimonial v4.1 — bloqueo con código y Face ID / Touch ID.
 * Los datos se guardan cifrados (AES-GCM) con una clave al azar. Esa clave se guarda a su vez
 * cifrada dos veces: una con el código (PBKDF2) y otra con un secreto que solo entrega Face ID
 * (WebAuthn PRF). Ni el código ni la clave quedan escritos en ningún sitio. */
(function (root) {
  'use strict';
  const LS = 'visor_v4_bloqueo', ITER = 600000, enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = b => { const a = new Uint8Array(b); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  let cfg = null, key = null, raw = null; // raw: la clave de datos, solo en memoria mientras está abierto
  try { cfg = JSON.parse(localStorage.getItem(LS)); } catch { /* sin almacenamiento */ }
  const save = () => localStorage.setItem(LS, JSON.stringify(cfg));

  const seal = async (k, bytes) => { const iv = rnd(12); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes)) }; };
  const open = async (k, o) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, k, un(o.ct)));
  const aes = b => crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function pinKey(pin, salt, iter) {
    const m = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function bioKey(secret) {
    const m = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('visor-patrimonial') }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const use = async r => { raw = r; key = await aes(r); };

  /** Pone un código nuevo o cambia el actual (en ese caso, los datos no se vuelven a cifrar). */
  async function setPin(pin) {
    if (!raw) await use(rnd(32));
    const salt = rnd(16), old = cfg || {};
    cfg = { v: 1, salt: b64(salt), iter: ITER, pin: await seal(await pinKey(pin, salt, ITER), raw), bio: old.bio || null, after: old.after ?? 60, fails: 0, until: 0 };
    save();
  }

  const wait = () => cfg ? Math.max(0, Math.ceil((cfg.until - Date.now()) / 1000)) : 0;
  /** Comprueba el código. A partir de 5 fallos seguidos hay que esperar cada vez más. */
  async function tryPin(pin) {
    if (wait()) return false;
    try { await use(await open(await pinKey(pin, un(cfg.salt), cfg.iter), cfg.pin)); cfg.fails = 0; cfg.until = 0; save(); return true; }
    catch { cfg.fails++; if (cfg.fails >= 5) cfg.until = Date.now() + [30, 60, 300, 900][Math.min(3, cfg.fails - 5)] * 1000; save(); return false; }
  }

  const bioAvailable = async () => { try { return !!(root.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; } };
  const bioName = () => /iPhone/.test(navigator.userAgent) ? 'Face ID' : /Mac|iPad/.test(navigator.userAgent) ? 'Touch ID' : 'huella o cara';
  async function ask(id, salt) {
    const c = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
    const p = c.getClientExtensionResults().prf; return p && p.results && p.results.first ? new Uint8Array(p.results.first) : null;
  }
  async function addBio() {
    const salt = rnd(32);
    const c = await navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: 'Visor Patrimonial' }, user: { id: rnd(16), name: 'Visor Patrimonial', displayName: 'Visor Patrimonial' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, extensions: { prf: { eval: { first: salt } } } } });
    const id = new Uint8Array(c.rawId), p = c.getClientExtensionResults().prf;
    const secret = p && p.results && p.results.first ? new Uint8Array(p.results.first) : p && p.enabled === false ? null : await ask(id, salt);
    if (!secret) throw new Error('prf');
    cfg.bio = { id: b64(id), salt: b64(salt), ...(await seal(await bioKey(secret), raw)) }; save();
  }
  async function tryBio() {
    const s = await ask(un(cfg.bio.id), un(cfg.bio.salt)); if (!s) return false;
    await use(await open(await bioKey(s), cfg.bio)); cfg.fails = 0; cfg.until = 0; save(); return true;
  }

  root.VisorLock = {
    get on() { return !!cfg; }, get isOpen() { return !!key; }, get bio() { return !!(cfg && cfg.bio); }, get after() { return cfg ? cfg.after : 0; },
    setAfter(v) { cfg.after = v; save(); }, dropBio() { cfg.bio = null; save(); },
    setPin, tryPin, wait, bioAvailable, bioName, addBio, tryBio,
    close() { key = raw = null; }, remove() { cfg = key = raw = null; localStorage.removeItem(LS); },
    encrypt: async o => ({ enc: 1, ...(await seal(key, enc.encode(JSON.stringify(o)))) }), decrypt: async o => JSON.parse(dec.decode(await open(key, o))),
    possible: !!(root.crypto && crypto.subtle)
  };
})(window);
