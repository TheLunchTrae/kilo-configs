import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'jsonc-parser';
import { nativeBinary } from './native-host.ts';

test('Kilo native agents keep their edit boundaries under the configured policy', async (t) => {
  const binary = nativeBinary();
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'kilo-native-modes-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const installation = join(root, 'config', 'kilo');
  const project = join(root, 'project');
  // Edit rules allow `*/AppData/Local/Temp/*`, so the OS temporary folder sits where it does on Windows.
  const temp = join(root, 'AppData', 'Local', 'Temp');
  await mkdir(installation, { recursive: true });
  await mkdir(project);
  await mkdir(temp, { recursive: true });
  await cp(join(repository, 'agents'), join(installation, 'agents'), { recursive: true });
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
      model: 'openai/native-fixture',
      enabled_providers: ['openai'],
      provider: {
        openai: {
          options: { apiKey: 'synthetic-test-key', baseURL: 'http://127.0.0.1:1/v1' },
          models: { 'native-fixture': { name: 'Native fixture', limit: { context: 4096, output: 1024 } } },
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
  // Plan-file patterns are relative to the worktree, so the project must be a repository.
  const init = spawnSync('git', ['init', '--quiet'], { cwd: project, env, encoding: 'utf8', timeout: 30_000 });
  assert.ifError(init.error);
  assert.equal(init.status, 0, init.stderr);
  const write = (agent: string, path: string) =>
    spawnSync(
      binary,
      [
        'debug',
        'agent',
        agent,
        '--tool',
        'write',
        '--params',
        JSON.stringify({ filePath: path, content: 'synthetic-native-fixture\n' }),
      ],
      { cwd: project, env, encoding: 'utf8', timeout: 60_000 },
    );
  const written = async (path: string) => {
    try {
      return (await readFile(path, 'utf8')) === 'synthetic-native-fixture\n';
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return false;
      }
      throw error;
    }
  };

  // A missing agent or tool also exits with an error, so each denial must name the permission boundary.
  const denied = /permission|ruleset|disabled for agent/i;
  await t.test('plan mode saves a plan file', async () => {
    const result = write('plan', join(project, '.kilo', 'plans', 'fixture.md'));
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(await written(join(project, '.kilo', 'plans', 'fixture.md')));
  });
  for (const agent of ['plan', 'explore', 'planner', 'code-reviewer', 'security-reviewer']) {
    await t.test(`${agent} cannot edit source`, async () => {
      const result = write(agent, join(project, `${agent}-source.txt`));
      assert.ifError(result.error);
      assert.notEqual(result.status, 0, `${agent} edited a source file`);
      assert.match(result.stderr, denied);
      assert.equal(await written(join(project, `${agent}-source.txt`)), false);
    });
  }
  // debug agent approves rules that ask, so these cases separate allow from deny. temp-folder.native.ts checks asks.
  // Kilo turns off the explore agent's file tools, so it reads the temporary folder but does not write in it.
  for (const agent of ['planner', 'code-reviewer', 'security-reviewer']) {
    await t.test(`${agent} writes in the temporary folder`, async () => {
      const path = join(temp, agent, 'script.js');
      const result = write(agent, path);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.ok(await written(path));
    });
  }
  for (const agent of ['code', 'general']) {
    await t.test(`${agent} edits source`, async () => {
      const result = write(agent, join(project, `${agent}-source.txt`));
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.ok(await written(join(project, `${agent}-source.txt`)));
    });
  }
});
