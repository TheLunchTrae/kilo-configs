import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'jsonc-parser';
import { nativeBinary } from './native-host.ts';

test('Kilo editing agents write in the Kilo temporary folder without approval', async (t) => {
  const binary = nativeBinary();
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'kilo-temp-folder-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const installation = join(root, 'config', 'kilo');
  const project = join(root, 'project');
  const temp = join(root, 'temp');
  const outside = join(root, 'outside');
  for (const directory of [installation, project, temp, outside]) {
    await mkdir(directory, { recursive: true });
  }
  await cp(join(repository, 'agents'), join(installation, 'agents'), { recursive: true });
  // The mock model asks for one write of the scripted file, then ends the turn once a tool result arrives.
  let target = '';
  const model = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      const { messages = [] } = JSON.parse(body === '' ? '{}' : body) as { messages?: { role: string }[] };
      const chunk = (delta: object, finish: string | null) =>
        `data: ${JSON.stringify({ id: 'fixture', object: 'chat.completion.chunk', created: 1, model: 'fixture', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
      const call = { index: 0, id: 'call_fixture', type: 'function' };
      const first = !messages.some((message) => message.role === 'tool') && !JSON.stringify(messages).includes('title');
      const write = { name: 'write', arguments: JSON.stringify({ filePath: target, content: 'fixture\n' }) };
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.write(
        first
          ? chunk({ role: 'assistant', tool_calls: [{ ...call, function: write }] }, null) + chunk({}, 'tool_calls')
          : chunk({ role: 'assistant', content: 'done' }, null) + chunk({}, 'stop'),
      );
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve) => model.close(() => resolve())));
  const { port } = model.address() as AddressInfo;
  const config = parse(await readFile(join(repository, 'kilo.jsonc'), 'utf8')) as {
    permission: Record<string, unknown>;
    agent: Record<string, unknown>;
  };
  await writeFile(
    join(installation, 'kilo.json'),
    JSON.stringify({
      plugin: [],
      permission: config.permission,
      agent: config.agent,
      model: 'fixture/native',
      small_model: 'fixture/native',
      enabled_providers: ['fixture'],
      provider: {
        fixture: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Native fixture',
          options: { apiKey: 'synthetic-test-key', baseURL: `http://127.0.0.1:${port}/v1` },
          models: { native: { name: 'Native fixture', tool_call: true, limit: { context: 8192, output: 1024 } } },
        },
      },
    }),
  );
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}),
    HOME: root,
    USERPROFILE: root,
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    XDG_CONFIG_HOME: join(root, 'config'),
    XDG_DATA_HOME: join(root, 'data'),
    XDG_STATE_HOME: join(root, 'state'),
    XDG_CACHE_HOME: join(root, 'cache'),
    KILO_TEST_HOME: root,
    KILO_DB: join(root, 'db.sqlite'),
    KILO_DISABLE_AUTOUPDATE: 'true',
    KILO_DISABLE_MODELS_FETCH: 'true',
    KILO_DISABLE_PROJECT_CONFIG: 'true',
    KILO_DISABLE_DEFAULT_PLUGINS: 'true',
    KILO_DISABLE_EXTERNAL_SKILLS: 'true',
    KILO_DISABLE_CLAUDE_CODE: 'true',
    KILO_EXPERIMENTAL_DISABLE_FILEWATCHER: 'true',
  };
  const init = spawnSync('git', ['init', '--quiet'], { cwd: project, env, encoding: 'utf8', timeout: 30_000 });
  assert.ifError(init.error);
  assert.equal(init.status, 0, init.stderr);
  // Without `--auto`, a rule that asks rejects the call, so only an allow rule lets the write through.
  const write = async (agent: string, path: string) => {
    target = path;
    const run = await new Promise<{ status: number | null; output: string }>((resolve, reject) => {
      const child = spawn(
        binary,
        ['run', '--format', 'json', '--model', 'fixture/native', '--agent', agent, `Write ${path}.`],
        { cwd: project, env },
      );
      let output = '';
      child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
      const timer = setTimeout(() => child.kill(), 120_000);
      child.on('error', reject);
      child.on('close', (status) => {
        clearTimeout(timer);
        resolve({ status, output });
      });
    });
    const written = await readFile(path, 'utf8').then(
      (text) => text === 'fixture\n',
      () => false,
    );
    return { ...run, written };
  };

  for (const agent of ['code', 'general']) {
    await t.test(`${agent} writes in the temporary folder`, async () => {
      const result = await write(agent, join(temp, 'kilo', agent, 'script.js'));
      assert.equal(result.status, 0, result.output);
      assert.ok(result.written, result.output);
    });
    await t.test(`${agent} still needs approval outside the temporary folder`, async () => {
      const result = await write(agent, join(outside, `${agent}.js`));
      assert.equal(result.written, false, `${agent} wrote outside the project without approval`);
      assert.match(result.output, /permission requested: external_directory \(.*\); auto-rejecting/);
    });
  }
});
