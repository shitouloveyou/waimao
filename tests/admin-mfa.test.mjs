import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { TOTP, Secret } from 'otpauth';

test('admin MFA enrollment, enforcement, recovery, rotation and session revocation', { timeout: 60000 }, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'edgevora-mfa-'));
  const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  const base = `http://127.0.0.1:${port}`;
  const password = 'test-admin-password';
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)], { stdio: 'ignore', env: { ...process.env, NODE_ENV: 'production', DATA_DIR: directory, SITE_URL: base, ADMIN_PASSWORD: password, SESSION_SECRET: 'test-only-mfa-session-secret-at-least-32-chars' } });
  let cookie = '';
  const call = (endpoint, body, headers = {}) => fetch(base + '/api/admin/' + endpoint, { method: body ? 'POST' : 'GET', headers: { Origin: base, Cookie: cookie, 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  const useCookie = r => { cookie = r.headers.get('set-cookie').split(';')[0]; };
  try {
    for (let i = 0; i < 100; i++) { try { if ((await call('security')).status === 401) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
    assert.equal((await call('security')).status, 401);
    let r = await call('login', { password }); assert.equal(r.status, 200); useCookie(r);
    const oldCookie = cookie;
    assert.equal((await (await call('security')).json()).enabled, false);
    assert.equal((await call('security', { action: 'setup', password }, { Origin: 'https://evil.invalid' })).status, 403);
    assert.equal((await call('security', { action: 'setup', password: 'wrong' })).status, 401);
    r = await call('security', { action: 'setup', password }); assert.equal(r.status, 200);
    const setup = await r.json(); assert.match(setup.qr, /^data:image\/png;base64,/);
    assert.equal((await (await call('security')).json()).enabled, false, 'pending enrollment does not enable MFA');
    assert.equal((await call('security', { action: 'confirm', password, code: 'bad' })).status, 400);
    const otp = new TOTP({ secret: Secret.fromBase32(setup.secret), digits: 6, period: 30 });
    r = await call('security', { action: 'confirm', password, code: otp.generate() }); assert.equal(r.status, 200); useCookie(r);
    const codes = (await r.json()).recoveryCodes; assert.equal(codes.length, 10);
    const encrypted = await readFile(path.join(directory, 'admin-security.enc'));
    assert.equal(encrypted.includes(setup.secret), false); assert.equal(encrypted.includes(codes[0]), false);
    assert.equal((await call('security', null, { Cookie: oldCookie })).status, 401, 'old password-only session revoked');
    assert.equal((await call('login', { password })).status, 401);
    assert.equal((await call('security', { action: 'setup', password, code: otp.generate() })).status, 401, 'enrollment code cannot be replayed');
    r = await call('login', { password, code: otp.generate({ timestamp: Date.now() + 30000 }) }); assert.equal(r.status, 200, 'valid TOTP login'); useCookie(r);
    r = await call('login', { password, code: codes[0] }); assert.equal(r.status, 200); useCookie(r);
    assert.equal((await call('login', { password, code: codes[0] })).status, 401, 'recovery code is single use');
    assert.equal((await (await call('security')).json()).recoveryRemaining, 9);
    r = await call('security', { action: 'setup', password, code: codes[1] }); assert.equal(r.status, 200);
    const replacement = await r.json();
    assert.equal((await (await call('security')).json()).enabled, true, 'old MFA remains until new binding confirmed');
    const newOtp = new TOTP({ secret: Secret.fromBase32(replacement.secret), digits: 6, period: 30 });
    const beforeRotation = cookie;
    r = await call('security', { action: 'confirm', password, code: newOtp.generate() }); assert.equal(r.status, 200); useCookie(r);
    const newCodes = (await r.json()).recoveryCodes;
    assert.equal((await call('security', null, { Cookie: beforeRotation })).status, 401);
    assert.equal((await call('security', { action: 'disable', password, code: codes[2] })).status, 401, 'old recovery codes invalidated');
    r = await call('security', { action: 'disable', password, code: newCodes[0] }); assert.equal(r.status, 200); useCookie(r);
    assert.equal((await (await call('security')).json()).enabled, false);
    assert.equal((await call('login', { password })).status, 429, 'login throttling remains active');
  } finally { server.kill('SIGTERM'); await new Promise(r => server.once('exit', r)); await rm(directory, { recursive: true, force: true }); }
});
