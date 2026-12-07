/**
 * VitalPlate API — Cloudflare Worker + D1 (SQLite).
 *
 * Accounts: username + email + password, email verification, password reset,
 * session tokens, and one private data row per user for cloud sync.
 *
 * Bindings / settings (Cloudflare dashboard > Worker > Settings):
 *   DB              D1 database binding (vitalplate-db)
 *   SITE_URL        Variable: https://sbatra65-blip.github.io/super-duper-guide/
 *   ALLOWED_ORIGIN  Variable: https://sbatra65-blip.github.io
 *   MAIL_FROM       Variable: the sender email you verified in Brevo
 *   BREVO_API_KEY   Secret:   your Brevo API key
 *
 * Passwords: PBKDF2-SHA256 (100,000 iterations, 16-byte random salt) via WebCrypto.
 * Tokens: 32 random bytes; only their SHA-256 hash is stored.
 */

const PBKDF2_ITERATIONS = 100000; // Workers' WebCrypto maximum
const SESSION_DAYS = 30;
const VERIFY_HOURS = 48;
const RESET_HOURS = 1;
const MAX_DATA_BYTES = 4 * 1024 * 1024;
const MAX_FAILS = 8;
const LOCK_MINUTES = 15;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
const now = () => new Date().toISOString();
const later = (ms) => new Date(Date.now() + ms).toISOString();

async function hashPassword(password, saltHex) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return { hash: hex(bits), salt: hex(salt) };
}
function safeEqualHex(a, b) {
  const x = enc.encode(a), y = enc.encode(b);
  if (x.length !== y.length) return false;
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(x, y);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

async function issueToken(env, userId, kind, ms) {
  const t = newToken();
  await env.DB.prepare('INSERT INTO tokens (token_hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(t), userId, kind, later(ms)).run();
  return t;
}
async function useToken(env, token, kind, consume) {
  if (!/^[0-9a-f]{64}$/.test(token || '')) return null;
  const h = await sha256(token);
  const row = await env.DB.prepare('SELECT user_id, expires_at FROM tokens WHERE token_hash = ? AND kind = ?').bind(h, kind).first();
  if (!row) return null;
  if (row.expires_at < now()) { await env.DB.prepare('DELETE FROM tokens WHERE token_hash = ?').bind(h).run(); return null; }
  if (consume) await env.DB.prepare('DELETE FROM tokens WHERE token_hash = ?').bind(h).run();
  return row.user_id;
}

async function sendMail(env, to, subject, html) {
  if (!env.BREVO_API_KEY || !env.MAIL_FROM) throw new Error('Email is not configured on the server');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'VitalPlate', email: env.MAIL_FROM }, to: [{ email: to }], subject, htmlContent: html }),
  });
  if (!r.ok) throw new Error('Email could not be sent (' + r.status + ')');
}
const mailHtml = (title, text, link, button) => `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#14231d">
<h2 style="color:#0f4a3a">${title}</h2><p>${text}</p>
<p><a href="${link}" style="display:inline-block;background:#0f4a3a;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">${button}</a></p>
<p style="font-size:12px;color:#5b6b64">If the button doesn't work, open this link:<br>${link}</p>
<p style="font-size:12px;color:#5b6b64">If you didn't ask for this, you can ignore this email.</p></div>`;
const link = (env, key, token) => env.SITE_URL + (env.SITE_URL.includes('?') ? '&' : '?') + key + '=' + token;

async function sendVerify(env, user) {
  await env.DB.prepare("DELETE FROM tokens WHERE user_id = ? AND kind = 'verify'").bind(user.id).run();
  const t = await issueToken(env, user.id, 'verify', VERIFY_HOURS * 3600e3);
  await sendMail(env, user.email, 'Verify your VitalPlate account',
    mailHtml('Welcome to VitalPlate, ' + user.username, 'Please confirm your email address to finish creating your account.', link(env, 'verify', t), 'Verify my email'));
}

const USERNAME = /^[a-z0-9_]{3,20}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

async function session(env, req) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  if (!m) return null;
  const uid = await useToken(env, m[1], 'session', false);
  return uid ? { uid, token: m[1] } : null;
}

async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const body = req.method === 'POST' || req.method === 'PUT' ? await req.json().catch(() => ({})) : {};

  if (path === '/api/health') return { ok: true };

  if (path === '/api/signup' && req.method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!USERNAME.test(username)) return [400, 'Username must be 3–20 letters, numbers or _'];
    if (!EMAIL.test(email)) return [400, 'Enter a valid email address'];
    if (password.length < 8 || password.length > 200) return [400, 'Password must be at least 8 characters'];
    if (await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first()) return [409, 'That username is taken — try another'];
    const existing = await env.DB.prepare('SELECT id, username, email, verified FROM users WHERE email = ?').bind(email).first();
    if (existing) {
      // Don't reveal whether an email is registered: re-send verification if unverified, otherwise say the same thing.
      if (!existing.verified) await sendVerify(env, existing);
      return { ok: true };
    }
    const { hash, salt } = await hashPassword(password);
    const r = await env.DB.prepare('INSERT INTO users (username, email, pw_hash, pw_salt, verified, created_at) VALUES (?, ?, ?, ?, 0, ?) RETURNING id')
      .bind(username, email, hash, salt, now()).first();
    await sendVerify(env, { id: r.id, username, email });
    return { ok: true };
  }

  if (path === '/api/verify' && req.method === 'POST') {
    const uid = await useToken(env, body.token, 'verify', true);
    if (!uid) return [400, 'This verification link is invalid or has expired. Sign in to get a new one.'];
    await env.DB.prepare('UPDATE users SET verified = 1 WHERE id = ?').bind(uid).run();
    const u = await env.DB.prepare('SELECT username, email FROM users WHERE id = ?').bind(uid).first();
    return { token: await issueToken(env, uid, 'session', SESSION_DAYS * 864e5), user: u };
  }

  if (path === '/api/resend' && req.method === 'POST') {
    const login = String(body.login || '').trim().toLowerCase();
    const u = await env.DB.prepare('SELECT id, username, email, verified FROM users WHERE email = ? OR username = ?').bind(login, login).first();
    if (u && !u.verified) await sendVerify(env, u);
    return { ok: true };
  }

  if (path === '/api/login' && req.method === 'POST') {
    const login = String(body.login || '').trim().toLowerCase();
    const password = String(body.password || '');
    const u = await env.DB.prepare('SELECT * FROM users WHERE email = ? OR username = ?').bind(login, login).first();
    if (!u) { await hashPassword(password); return [401, 'Username/email or password is wrong']; }
    if (u.lock_until && u.lock_until > now()) return [429, 'Too many tries. Please wait 15 minutes, or reset your password.'];
    const { hash } = await hashPassword(password, u.pw_salt);
    if (!safeEqualHex(hash, u.pw_hash)) {
      const fails = (u.fail_count || 0) + 1;
      await env.DB.prepare('UPDATE users SET fail_count = ?, lock_until = ? WHERE id = ?')
        .bind(fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? later(LOCK_MINUTES * 60e3) : null, u.id).run();
      return [401, 'Username/email or password is wrong'];
    }
    await env.DB.prepare('UPDATE users SET fail_count = 0, lock_until = NULL WHERE id = ?').bind(u.id).run();
    if (!u.verified) return [403, 'Please verify your email first — check your inbox for the link.', { unverified: true }];
    return { token: await issueToken(env, u.id, 'session', SESSION_DAYS * 864e5), user: { username: u.username, email: u.email } };
  }

  if (path === '/api/forgot' && req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const u = await env.DB.prepare('SELECT id, username, email FROM users WHERE email = ?').bind(email).first();
    if (u) {
      await env.DB.prepare("DELETE FROM tokens WHERE user_id = ? AND kind = 'reset'").bind(u.id).run();
      const t = await issueToken(env, u.id, 'reset', RESET_HOURS * 3600e3);
      await sendMail(env, u.email, 'Reset your VitalPlate password',
        mailHtml('Reset your password', 'Hi ' + u.username + ', use this link within 1 hour to choose a new password.', link(env, 'reset', t), 'Choose a new password'));
    }
    return { ok: true };
  }

  if (path === '/api/reset' && req.method === 'POST') {
    const password = String(body.password || '');
    if (password.length < 8 || password.length > 200) return [400, 'Password must be at least 8 characters'];
    const uid = await useToken(env, body.token, 'reset', true);
    if (!uid) return [400, 'This reset link is invalid or has expired. Ask for a new one.'];
    const { hash, salt } = await hashPassword(password);
    // A reset also proves the email works, and signs out every other session.
    await env.DB.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, verified = 1, fail_count = 0, lock_until = NULL WHERE id = ?').bind(hash, salt, uid).run();
    await env.DB.prepare("DELETE FROM tokens WHERE user_id = ? AND kind = 'session'").bind(uid).run();
    const u = await env.DB.prepare('SELECT username, email FROM users WHERE id = ?').bind(uid).first();
    return { token: await issueToken(env, uid, 'session', SESSION_DAYS * 864e5), user: u };
  }

  // ---- signed-in endpoints ----
  const s = await session(env, req);
  if (!s) return [401, 'Please sign in again'];

  if (path === '/api/me' && req.method === 'GET')
    return { user: await env.DB.prepare('SELECT username, email FROM users WHERE id = ?').bind(s.uid).first() };

  if (path === '/api/logout' && req.method === 'POST') {
    await env.DB.prepare('DELETE FROM tokens WHERE token_hash = ?').bind(await sha256(s.token)).run();
    return { ok: true };
  }

  if (path === '/api/data' && req.method === 'GET') {
    const r = await env.DB.prepare('SELECT json, updated_at FROM user_data WHERE user_id = ?').bind(s.uid).first();
    return r ? { data: JSON.parse(r.json), updated_at: r.updated_at } : { data: null, updated_at: null };
  }

  if (path === '/api/data' && req.method === 'PUT') {
    const json = JSON.stringify(body.data ?? null);
    if (json.length > MAX_DATA_BYTES) return [413, 'Your data is too large to sync (photos take the most space)'];
    const at = now();
    await env.DB.prepare('INSERT INTO user_data (user_id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at')
      .bind(s.uid, json, at).run();
    return { updated_at: at };
  }

  if (path === '/api/account' && req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM user_data WHERE user_id = ?').bind(s.uid).run();
    await env.DB.prepare('DELETE FROM tokens WHERE user_id = ?').bind(s.uid).run();
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(s.uid).run();
    return { ok: true };
  }

  return [404, 'Not found'];
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((x) => x.trim()).filter(Boolean);
    const cors = {
      'access-control-allow-origin': allowed.includes(origin) ? origin : allowed[0] || 'null',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-max-age': '86400',
      vary: 'origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let status = 200, payload;
    try {
      const out = await handle(req, env);
      if (Array.isArray(out)) { status = out[0]; payload = { error: out[1], ...(out[2] || {}) }; }
      else payload = out;
    } catch (e) {
      status = 500; payload = { error: e && e.message && /Email/.test(e.message) ? e.message : 'Server error — please try again' };
    }
    return new Response(JSON.stringify(payload), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  },
};
