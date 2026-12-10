import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const requireModule = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
function load(file, config = {}) {
    const loadedModule = { exports: {} };
    const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const localRequire = (name) => name.includes('utils/config') ? config : requireModule(name);
    new Function('require', 'module', 'exports', js)(localRequire, loadedModule, loadedModule.exports);
    return loadedModule.exports;
}
const { readLogStream } = load('app/lib/log-stream.ts');
test('SSE handles split Persian UTF-8 bytes and multiple frames', async () => {
    const input = new TextEncoder().encode('data: {"log":"سلام"}\r\n\r\ndata: {"log":"مرحله دوم"}\n\n');
    const stream = new ReadableStream({ start(c) { for (const byte of input)
            c.enqueue(new Uint8Array([byte])); c.close(); } });
    const events = [];
    await readLogStream(stream, (e) => events.push(e));
    assert.deepEqual(events, [{ log: 'سلام' }, { log: 'مرحله دوم' }]);
});
test('SSE preserves repeated log messages and cancels terminal stream', async () => {
    let cancelled = false;
    const stream = new ReadableStream({
        start(c) { c.enqueue(new TextEncoder().encode('data: {"log":"same"}\n\ndata: {"log":"same"}\n\ndata: {"done":true}\n\n')); },
        cancel() { cancelled = true; },
    });
    const events = [];
    await readLogStream(stream, (e) => events.push(e));
    assert.equal(events.length, 3);
    assert.equal(cancelled, true);
});
test('SSE comments are ignored and invalid payload fails visibly', async () => {
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(': ping\n\ndata: broken\n\n')); c.close(); } });
    await assert.rejects(readLogStream(stream, () => undefined), SyntaxError);
});
test('refresh propagates access token to the same request and uses a real date expiry', async () => {
    const { proxy } = load('proxy.ts', { baseUrl: 'http://offline.test/api/v1' });
    const { NextRequest } = requireModule('next/server');
    const previous = global.fetch;
    try {
        global.fetch = async () => Response.json({ access_token: 'synthetic-new-token', access_token_expire_datetime: '2099-01-01T00:00:00Z' });
        const response = await proxy(new NextRequest('http://localhost/admin', { headers: { cookie: 'refresh_token=synthetic-refresh' } }));
        assert.equal(response.status, 200);
        assert.match(response.headers.get('x-middleware-request-cookie'), /access_token=synthetic-new-token/);
        assert.equal(response.cookies.get('access_token').expires.getUTCFullYear(), 2099);
    }
    finally {
        global.fetch = previous;
    }
});
test('temporary backend failure does not delete the refresh cookie', async () => {
    const { proxy } = load('proxy.ts', { baseUrl: 'http://offline.test/api/v1' });
    const { NextRequest } = requireModule('next/server');
    const previous = global.fetch;
    try {
        global.fetch = async () => { throw new Error('offline'); };
        const response = await proxy(new NextRequest('http://localhost/admin', { headers: { cookie: 'refresh_token=synthetic-refresh' } }));
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('set-cookie'), null);
    }
    finally {
        global.fetch = previous;
    }
});
test('refresh rate limiting preserves cookies for a later retry', async () => {
    const { proxy } = load('proxy.ts', { baseUrl: 'http://offline.test/api/v1' });
    const { NextRequest } = requireModule('next/server');
    const previous = global.fetch;
    try {
        global.fetch = async () => Response.json({ detail: 'wait' }, { status: 429 });
        const response = await proxy(new NextRequest('http://localhost/admin', { headers: { cookie: 'refresh_token=synthetic-refresh' } }));
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('set-cookie'), null);
    }
    finally {
        global.fetch = previous;
    }
});
test('incomplete SSE frame fails visibly', async () => {
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"log":"partial"}')); c.close(); } });
    await assert.rejects(readLogStream(stream, () => undefined), /ناقص/);
});
test('login rejects invalid JSON and missing credentials', async () => {
    const { POST } = load('app/api/auth/login/route.ts', { baseUrl: 'http://offline.test/api/v1' });
    const { NextRequest } = requireModule('next/server');
    for (const body of ['broken', '{}', '{"phone":123,"password":"x"}']) {
        const response = await POST(new NextRequest('http://localhost/api/auth/login', { method: 'POST', body }));
        assert.equal(response.status, 400);
        assert.equal(response.headers.get('set-cookie'), null);
    }
});
test('login network failure returns a controlled response', async () => {
    const { POST } = load('app/api/auth/login/route.ts', { baseUrl: 'http://offline.test/api/v1' });
    const { NextRequest } = requireModule('next/server');
    const previous = global.fetch;
    try {
        global.fetch = async () => { throw new Error('offline'); };
        const response = await POST(new NextRequest('http://localhost/api/auth/login', { method: 'POST', body: JSON.stringify({ phone: 'synthetic', password: 'synthetic' }) }));
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('set-cookie'), null);
    }
    finally {
        global.fetch = previous;
    }
});
test('login invalid token expiry does not set cookies', async () => {
    const { POST } = load('app/api/auth/login/route.ts', { baseUrl: 'http://offline.test/api/v1' });
    const { NextRequest } = requireModule('next/server');
    const previous = global.fetch;
    try {
        global.fetch = async () => Response.json({ token: { access_token: 'synthetic-access', refresh_token: 'synthetic-refresh', access_token_expire_datetime: 'bad', refresh_token_expire_datetime: '2099-01-01T00:00:00Z' } });
        const response = await POST(new NextRequest('http://localhost/api/auth/login', { method: 'POST', body: JSON.stringify({ phone: 'synthetic', password: 'synthetic' }) }));
        assert.equal(response.status, 502);
        assert.equal(response.headers.get('set-cookie'), null);
    }
    finally {
        global.fetch = previous;
    }
});
