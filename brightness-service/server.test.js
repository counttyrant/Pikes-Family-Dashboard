const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const vm = require('node:vm');

function service() {
  const calls = [];
  let handler;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8'), {
    require(name) {
      if (name === 'child_process') {
        return {
          execFileSync(file, args, options) {
            calls.push({ file, args, options });
            return Buffer.from('65');
          },
        };
      }
      assert.equal(name, 'http');
      return {
        createServer(callback) {
          handler = callback;
          return { listen() {} };
        },
      };
    },
    process: { env: {} },
    Buffer,
  });
  return {
    calls,
    request(method, url, body) {
      const req = new EventEmitter();
      Object.assign(req, { method, url });
      let response;
      handler(req, {
        writeHead(status) { assert.equal(status, 200); },
        end(data) { response = JSON.parse(data); },
      });
      if (body) {
        req.emit('data', JSON.stringify(body));
        req.emit('end');
      }
      return response;
    },
  };
}

function assertHidden(call) {
  assert.equal(call.file, 'powershell.exe');
  assert.ok(call.args.includes('-NonInteractive'));
  assert.equal(call.args[call.args.indexOf('-WindowStyle') + 1], 'Hidden');
  assert.equal(call.options.windowsHide, true);
  assert.equal(call.options.timeout, 5000);
}

test('brightness polling reads the current level without opening a console', () => {
  const app = service();
  assert.equal(app.request('GET', '/status').level, 65);
  assert.equal(app.request('GET', '/brightness').level, 65);
  assert.equal(app.calls.length, 2);
  app.calls.forEach(assertHidden);
});

test('brightness updates use a hidden process and retain level clamping', () => {
  const app = service();
  assert.equal(app.request('POST', '/brightness', { level: 150 }).level, 100);
  assertHidden(app.calls[0]);
  assert.match(app.calls[0].args.at(-1), /WmiSetBrightness\(1, 100\)/);
});

test('windowless launcher supports paths containing spaces', {
  skip: process.platform !== 'win32',
}, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pikes launcher test '));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const launcher = path.join(directory, 'start-service.vbs');
  const result = path.join(directory, 'result.json');
  fs.copyFileSync(path.join(__dirname, 'start-service.vbs'), launcher);
  fs.writeFileSync(path.join(directory, 'server.js'),
    `require('node:fs').writeFileSync('result.json', JSON.stringify({ cwd: process.cwd(), script: __filename }));`);

  const child = spawnSync('cscript.exe', ['//nologo', launcher, process.execPath], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });
  assert.equal(child.status, 0, child.stderr || String(child.error ?? ''));
  for (let attempt = 0; attempt < 100 && !fs.existsSync(result); attempt++) {
    await delay(50);
  }
  assert.ok(fs.existsSync(result), 'The hidden Node process should run the service script');
  assert.deepEqual(JSON.parse(fs.readFileSync(result, 'utf8')), {
    cwd: directory,
    script: path.join(directory, 'server.js'),
  });
});
