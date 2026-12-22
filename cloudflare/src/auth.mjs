// The APK receives opaque bearer tokens. D1 only stores their SHA-256 digests.
const encode = (value) => new TextEncoder().encode(value);
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (token) => hex(await crypto.subtle.digest('SHA-256', encode(token)));
export const now = () => new Date().toISOString();
export const sql = (db, query, ...args) =>
  args.length ? db.prepare(query).bind(...args) : db.prepare(query);
export function fail(status, message) {
  throw new Response(JSON.stringify({ detail: message }), { status, headers: headers() });
}
function headers() {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Strict-Transport-Security': 'max-age=31536000',
    'Content-Security-Policy': "default-src 'none'",
  };
}
export const json = (body, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: headers() });

export async function bodyOf(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    fail(415, 'JSON required.');
  if (Number(request.headers.get('content-length')) > 16384) fail(413, 'Request too large.');
  const reader = request.body?.getReader();
  if (!reader) fail(400, 'Missing request.');
  const bytes = new Uint8Array(16384);
  let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (n + value.length > bytes.length) {
      await reader.cancel();
      fail(413, 'Request too large.');
    }
    bytes.set(value, n);
    n += value.length;
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, n)));
  } catch {
    fail(400, 'Invalid JSON.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Invalid request.');
  return data;
}

async function passwordHash(password, salt = random()) {
  const key = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encode(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return 'v1$' + salt + '$' + hex(bits);
}
async function matches(password, stored) {
  const value = await passwordHash(password, stored?.split('$')[1]);
  return (
    !!stored &&
    value.length === stored.length &&
    crypto.subtle.timingSafeEqual(encode(value), encode(stored))
  );
}
function passwordRules(password) {
  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 128 ||
    !/[a-z]/i.test(password) ||
    !/[0-9]/.test(password)
  )
    fail(422, 'Choose 8–128 characters including a letter and a number.');
}
function nameOf(b) {
  const name = typeof b.full_name === 'string' && b.full_name.trim();
  if (!name || name.length > 80) fail(422, 'Enter a name up to 80 characters.');
  return name;
}
export function publicUser(row) {
  return {
    id: row.id,
    full_name: row.display_name,
    email: row.email,
    role: row.role,
    is_active: !!row.is_active,
    created_at: row.created_at,
    last_login_at: row.last_login_at,
  };
}
export async function requireUser(request, db) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!token) fail(401, 'Please sign in.');
  const row = await sql(
    db,
    'SELECT u.*,s.jti FROM users u JOIN auth_sessions s ON u.id=s.user_id WHERE s.jti=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.is_active=1',
    await digest(token),
    now(),
  ).first();
  if (!row) fail(401, 'Please sign in again.');
  return row;
}
export async function signIn(request, db, register) {
  const b = await bodyOf(request);
  const email = typeof b.email === 'string' && b.email.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    fail(422, 'Enter a valid email address.');
  passwordRules(b.password);
  const time = now();
  // Count attempts by hashed client address and email. Never store raw addresses.
  const keys = await Promise.all(
    ['ip:' + request.headers.get('CF-Connecting-IP'), 'email:' + email].map(digest),
  );
  const bucket = Math.floor(Date.now() / 600000);
  const counts = await db.batch(
    keys.map((key) =>
      sql(
        db,
        'INSERT INTO auth_limits(key,bucket,n) VALUES(?,?,1) ON CONFLICT(key,bucket) DO UPDATE SET n=n+1 RETURNING n',
        key,
        bucket,
      ),
    ),
  );
  if (counts[0].results[0].n > 40 || counts[1].results[0].n > 10)
    fail(429, 'Too many attempts. Try again in ten minutes.');
  let user;
  if (register) {
    const name = nameOf(b);
    user = await sql(
      db,
      "INSERT INTO users(display_name,email,password_hash,role,created_at,last_login_at) VALUES(?,?,?,'user',?,?) ON CONFLICT(email) DO NOTHING RETURNING *",
      name,
      email,
      await passwordHash(b.password),
      time,
      time,
    ).first();
    if (!user) fail(409, 'Email already registered.');
  } else {
    user = await sql(db, 'SELECT * FROM users WHERE email=?', email).first();
    if (!(await matches(b.password, user?.password_hash)) || !user?.is_active) {
      await sql(
        db,
        'INSERT INTO login_events(user_id,email,outcome,created_at) VALUES(?,?,?,?)',
        user?.id ?? null,
        email,
        user && !user.is_active ? 'disabled' : 'failed',
        time,
      ).run();
      fail(401, 'Incorrect email or password.');
    }
  }
  const token = random(),
    expires = new Date(Date.now() + 43200000).toISOString();
  await db.batch([
    sql(db, 'UPDATE users SET last_login_at=? WHERE id=?', time, user.id),
    sql(
      db,
      'INSERT INTO auth_sessions(jti,user_id,created_at,expires_at) VALUES(?,?,?,?)',
      await digest(token),
      user.id,
      time,
      expires,
    ),
    sql(
      db,
      "INSERT INTO login_events(user_id,email,outcome,created_at) VALUES(?,?,'success',?)",
      user.id,
      email,
      time,
    ),
    sql(db, 'DELETE FROM auth_limits WHERE bucket<?', bucket - 1),
    sql(db, 'DELETE FROM auth_sessions WHERE expires_at<?', time),
    sql(
      db,
      'DELETE FROM login_events WHERE created_at<?',
      new Date(Date.now() - 90 * 86400000).toISOString(),
    ),
  ]);
  return json(
    {
      access_token: token,
      token_type: 'bearer',
      expires_at: expires,
      user: publicUser({ ...user, last_login_at: time }),
    },
    register ? 201 : 200,
  );
}
export async function account(request, db, user, path) {
  if (path === 'GET /auth/me') return json(publicUser(user));
  if (path === 'POST /auth/logout') {
    await sql(db, 'DELETE FROM auth_sessions WHERE jti=?', user.jti).run();
    return json(null, 204);
  }
  if (path === 'PATCH /auth/me') {
    const name = nameOf(await bodyOf(request));
    await sql(db, 'UPDATE users SET display_name=? WHERE id=?', name, user.id).run();
    return json(publicUser({ ...user, display_name: name }));
  }
  if (path === 'POST /auth/change-password') {
    const b = await bodyOf(request);
    passwordRules(b.new_password);
    if (
      typeof b.current_password !== 'string' ||
      !(await matches(b.current_password, user.password_hash))
    )
      fail(403, 'Incorrect password.');
    await db.batch([
      sql(
        db,
        'UPDATE users SET password_hash=? WHERE id=?',
        await passwordHash(b.new_password),
        user.id,
      ),
      sql(db, 'DELETE FROM auth_sessions WHERE user_id=? AND jti<>?', user.id, user.jti),
    ]);
    return json(null, 204);
  }
  fail(404, 'Unknown account endpoint.');
}
