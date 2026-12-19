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
    const input = new TextEncoder().encode('data: {"log":"سلام"}\r\n\r\ndata: {"log":"مرحله دوم","done":true}\n\n');
    const stream = new ReadableStream({ start(c) { for (const byte of input)
            c.enqueue(new Uint8Array([byte])); c.close(); } });
    const events = [];
    await readLogStream(stream, (e) => events.push(e));
    assert.deepEqual(events, [{ log: 'سلام' }, { log: 'مرحله دوم', done: true }]);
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

test('timings export excludes raw session data and unknown fields', () => {
    const { parseTiming, exportTimings } = load("app/lib/timings.ts");
    for (const bad of ["stage=password elapsed_ms=2", "stage=filter_ms elapsed_ms=1.0 secret", "stage=constructor elapsed_ms=1.0", "stage=filter_ms elapsed_ms=NaN"]) {
        assert.equal(parseTiming(bad), null);
    }
    const row = parseTiming("stage=capacity_rejected_ms elapsed_ms=270.5");
    assert.deepEqual(JSON.parse(exportTimings([{ ...row, token: "private" }])), {
        version: 1, timings: [{ stage: "capacity_rejected_ms", elapsed_ms: 270.5 }]
    });
});

test('return selection, recovery and manual review survive report export', () => {
    const { parseTiming, exportTimings, stages } = load("app/lib/timings.ts");
    const events = ["release_wait", "release_probe_ms", "search_retry", "return_unavailable", "return_selection", "return_button_click_ms",
        "return_confirm_click_ms", "review_window_open", "review_window_closed"];
    const rows = events.map(stage => parseTiming(`stage=${stage} elapsed_ms=21.4`));
    assert.deepEqual(JSON.parse(exportTimings(rows)).timings.map(row => row.stage), events);
    for (const stage of events) assert.ok(stages[stage]);
});

test('empty result and its delay remain distinct in exported reports', () => {
    const { parseTiming, exportTimings } = load("app/lib/timings.ts");
    const rows = ["search_empty", "search_empty_ms"].map(stage => ({stage, elapsed_ms: 10.1}));
    const parsed = rows.map(row => parseTiming(`stage=${row.stage} elapsed_ms=10.1`));
    assert.deepEqual(JSON.parse(exportTimings(parsed)).timings, rows);
});

test('batch uses up to four distinct idle accounts and never retries failed orders', () => {
    const { batchOrders, canStart } = load("app/lib/order-actions.ts");
    const row = (raja_account_id, status = "waiting_start") => ({raja_account_id, status});
    const rows = [row(1), row(2), row(2), row(3), row(4, "failed"), row(null), row(5),
        row(1, "monitoring"), row(3, "review"), row(6), row(7), row(8)];
    assert.deepEqual(batchOrders(rows).map(r => r.raja_account_id), [2, 5, 6, 7]);
    for (const status of ["pending", "monitoring", "captcha", "match_train", "review", "redirect_gateway", "unknown"]) {
        assert.equal(canStart(status), false);
    }
    assert.equal(canStart("failed"), true);
    assert.equal(canStart("waiting_start"), true);
});

test('orders requiring verification cannot be removed in the panel', () => {
    const { canDelete } = load("app/lib/timings.ts");
    for (const status of ["review", "match_train", "captcha", "redirect_gateway", "unknown"]) {
        assert.equal(canDelete(status), false);
    }
    assert.equal(canDelete("waiting_start"), true);
    assert.equal(canDelete("monitoring"), true);
});

test('timings stay isolated from free text and partial events', async () => {
    const { readLogStream } = load("app/lib/log-stream.ts");
    const { parseTiming, exportTimings } = load("app/lib/timings.ts");
    const input = new TextEncoder().encode([
        'data: {"log":"رمز آزمایشی"}',
        'data: {"timing":"stage=search_gate_ms elapsed_ms=21.4","extra":"private"}',
        'data: {"timing":"stage=lock_response_ms elapsed_ms=327.1"}',
        'data: {"done":true}',
        'data: {"timing":"stage=filter_ms elapsed_ms=3"}',
    ].join("\r\n\r\n") + "\r\n\r\n");
    const stream = new ReadableStream({
        start(controller) {
            for (let i=0; i<input.length; i+=3) controller.enqueue(input.slice(i,i+3));
            controller.close();
        }
    });
    const rows = [];
    await readLogStream(stream, event => {
        if (event.timing) rows.push(parseTiming(event.timing));
    });
    assert.deepEqual(JSON.parse(exportTimings([...rows, { stage:"secret", elapsed_ms:3 }])), {
        version: 1, timings: [
            { stage: "search_gate_ms", elapsed_ms: 21.4 },
            { stage: "lock_response_ms", elapsed_ms: 327.1 }
        ]
    });
});

test('SSE does not forward unexpected objects to the log view', async () => {
    const input = new TextEncoder().encode('data: {"log":{"text":"unexpected"}}\n\n');
    const stream = new ReadableStream({ start(c) { c.enqueue(input); c.close(); } });
    const output = [];
    await assert.rejects(readLogStream(stream, e => output.push(e)), /نامعتبر/);
    assert.deepEqual(output, []);
});

test('SSE reports a dropped stream even at a frame boundary', async () => {
    const input = new TextEncoder().encode('data: {"log":"started"}\n\n');
    const stream = new ReadableStream({ start(c) { c.enqueue(input); c.close(); } });
    await assert.rejects(readLogStream(stream, () => undefined), /قطع/);
});

test("order pagination preserves every tab, search and date", () => {
    const { orderSearchParams } = load("app/lib/api.ts");
    for (const tab of ["all", "active", "review", "success", "failed"]) {
        const query = orderSearchParams({ tab, page: 2, search: "test & ۱", date: "2026-12-25" });
        assert.deepEqual(Object.fromEntries(new URLSearchParams(query.toString())), {
            tab, page: "2", search: "test & ۱", date: "2026-12-25",
        });
    }
});

test("SSE rejects an oversized complete frame and releases the reader", async () => {
    const frame = "data: " + JSON.stringify({ log: "x".repeat(1_000_001), done: true }) + "\n\n";
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(frame)); c.close(); } });
    await assert.rejects(readLogStream(stream, () => undefined), /نامعتبر/);
    assert.equal(stream.locked, false);
});
