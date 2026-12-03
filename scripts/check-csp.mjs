/**
 * Loads built pages in headless Chrome and fails on CSP violations.
 * Run against `npx vite build` output served by `node .output/server/index.mjs`.
 *
 *   node scripts/check-csp.mjs http://localhost:3999 / /login /pricing
 *
 * Author: Mike
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const [, , baseArg, ...pathArgs] = process.argv;
const base = baseArg ?? 'http://localhost:3999';
const routes = pathArgs.length > 0 ? pathArgs : ['/'];
const port = 9333;

const userDataDir = mkdtempSync(path.join(tmpdir(), 'csp-chrome-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-sandbox',
    `--user-data-dir=${userDataDir}`,
    `--remote-debugging-port=${port}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function webSocketUrl() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      const info = await response.json();
      return info.webSocketDebuggerUrl;
    } catch {
      await sleep(200);
    }
  }
  throw new Error('Chrome did not expose a debugging endpoint');
}

function cdp(socket) {
  let nextId = 1;
  const pending = new Map();
  const listeners = [];

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
      return;
    }
    for (const listener of listeners) {
      listener(message);
    }
  });

  return {
    on: (listener) => listeners.push(listener),
    send: (method, params = {}, sessionId) =>
      new Promise((resolve) => {
        const id = nextId++;
        pending.set(id, resolve);
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      }),
  };
}

async function main() {
  const socket = new WebSocket(await webSocketUrl());
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
  const client = cdp(socket);

  const problems = [];
  client.on((message) => {
    const { method, params } = message;
    if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      problems.push(`[log] ${params.entry.text} ${params.entry.url ?? ''}`.trim());
    }
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      problems.push(
        `[console] ${params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')}`,
      );
    }
    if (method === 'Runtime.exceptionThrown') {
      problems.push(`[exception] ${params.exceptionDetails.text}`);
    }
  });

  const { targetId } = await client
    .send('Target.createTarget', { url: 'about:blank' })
    .then((result) => result.result);
  const { sessionId } = await client
    .send('Target.attachToTarget', { targetId, flatten: true })
    .then((result) => result.result);

  await client.send('Log.enable', {}, sessionId);
  await client.send('Runtime.enable', {}, sessionId);
  await client.send('Page.enable', {}, sessionId);

  for (const route of routes) {
    const url = new URL(route, base).toString();
    problems.length = 0;
    await client.send('Page.navigate', { url }, sessionId);
    await sleep(6000);

    const violations = problems.filter((text) =>
      /content security policy|refused to/i.test(text),
    );
    console.log(`\n${url}`);
    console.log(`  CSP violations: ${violations.length}`);
    for (const violation of violations) {
      console.log(`    ${violation}`);
    }
    const others = problems.filter((text) => !violations.includes(text));
    if (others.length > 0) {
      console.log(`  other errors: ${others.length}`);
      for (const other of others.slice(0, 10)) {
        console.log(`    ${other}`);
      }
    }
    if (violations.length > 0) {
      process.exitCode = 1;
    }
  }

  socket.close();
}

try {
  await main();
} finally {
  chrome.kill();
  await sleep(500);
  try {
    rmSync(userDataDir, { force: true, recursive: true });
  } catch {
    // Chrome may still be flushing its profile; the temp dir is disposable.
  }
}
