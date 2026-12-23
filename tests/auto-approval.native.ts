import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { linesOf } from './approval-conversation.ts';
import { nativeBinary } from './native-host.ts';

interface ChatRequest {
  model: string;
  messages: { role: string; content?: unknown }[];
  tools?: unknown[];
}
interface Pending {
  id: string;
  sessionID: string;
  patterns: string[];
}
interface Answer {
  parts?: { type: string; state?: { status: string } }[];
}

const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : (content as { text?: string }[]).map(({ text = '' }) => text).join('\n');

/** The part of a judging prompt after the conversation. */
const actionIn = (prompt: string): string => prompt.slice(prompt.indexOf('THE ACTION TO JUDGE'));

/**
 * Starts a Kilo server with the plugin, on a mock model. `commands` lists the shell commands that the agent runs for
 * each user message, one after another. `approved` lists the commands for which the judging model answers yes. A message
 * with "whole log" fills the context, so Kilo compacts the session after the first step.
 */
const startKilo = async (t: TestContext, commands: Record<string, string[]>, approved: string[]) => {
  const binary = nativeBinary();
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'kilo-auto-approval-'));
  // Cleanup runs in the order of registration, and the server must stop before its folder can be removed.
  let stopServer = () => Promise.resolve();
  t.after(async () => {
    await stopServer();
    await rm(root, { recursive: true, force: true });
  });
  const installation = join(root, 'config', 'kilo');
  const project = join(root, 'project');
  await mkdir(project, { recursive: true });
  await cp(join(repository, 'plugins', 'auto-approval'), join(installation, 'plugins', 'auto-approval'), {
    recursive: true,
  });

  const judged: ChatRequest[] = [];
  const model = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      const input = JSON.parse(body) as ChatRequest;
      const chunk = (delta: object, finish: string | null, usage?: object) =>
        `data: ${JSON.stringify({ id: 'fixture', object: 'chat.completion.chunk', created: 1, model: 'fixture', choices: [{ index: 0, delta, finish_reason: finish }], usage })}\n\n`;
      const say = (content: string) => chunk({ role: 'assistant', content }, null) + chunk({}, 'stop');
      const last = input.messages.findLastIndex(({ role }) => role === 'user');
      const text = textOf(input.messages[last]?.content);
      const results = input.messages.slice(last).filter(({ role }) => role === 'tool').length;
      const command = Object.entries(commands).find(([message]) => text.includes(message))?.[1][results];
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      if (input.model === 'judge') {
        judged.push(input);
        response.write(say(approved.some((entry) => actionIn(text).includes(JSON.stringify(entry))) ? 'yes' : 'no'));
      } else if (command === undefined || (input.tools ?? []).length === 0) {
        response.write(say('done'));
      } else {
        const call = { name: 'bash', arguments: JSON.stringify({ command, description: 'Fixture command' }) };
        const id = `call_${String(Date.now())}_${String(results)}`;
        response.write(
          chunk({ role: 'assistant', tool_calls: [{ index: 0, id, type: 'function', function: call }] }, null) +
            chunk(
              {},
              'tool_calls',
              text.includes('whole log')
                ? { prompt_tokens: 59_500, completion_tokens: 10, total_tokens: 59_510 }
                : undefined,
            ),
        );
      }
      response.end('data: [DONE]\n\n');
    });
  });
  model.listen(0, '127.0.0.1');
  await once(model, 'listening');
  t.after(() => model.close());
  const models = { native: { name: 'Native' }, judge: { name: 'Judge' } };
  const settings = { tool_call: true, limit: { context: 60_000, output: 1024 } };
  await writeFile(
    join(installation, 'kilo.json'),
    JSON.stringify({
      plugin: [['./plugins/auto-approval', { model: 'fixture/judge' }]],
      model: 'fixture/native',
      small_model: 'fixture/native',
      enabled_providers: ['fixture'],
      permission: { bash: { '*': 'allow', 'rm *': 'ask', 'git push *': 'ask' } },
      provider: {
        fixture: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Native fixture',
          options: {
            apiKey: 'synthetic-test-key',
            baseURL: `http://127.0.0.1:${String((model.address() as AddressInfo).port)}/v1`,
          },
          models: Object.fromEntries(Object.entries(models).map(([id, entry]) => [id, { ...entry, ...settings }])),
        },
      },
    }),
  );
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}),
    HOME: root,
    USERPROFILE: root,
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
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.com',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.com',
  };
  const git = (...args: string[]): string => {
    const result = spawnSync('git', args, { cwd: project, env, encoding: 'utf8', timeout: 30_000 });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '--quiet', '--initial-branch', 'topic');
  git('commit', '--quiet', '--allow-empty', '--message', 'Start');
  git('init', '--quiet', '--bare', join(root, 'remote.git'));
  git('remote', 'add', 'origin', join(root, 'remote.git'));

  const server = spawn(binary, ['serve', '--port', '0', '--hostname', '127.0.0.1'], { cwd: project, env });
  stopServer = async () => {
    server.kill();
    await once(server, 'close');
  };
  let output = '';
  server.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  server.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  const waitFor = async <Value>(what: string, read: () => Promise<Value | undefined> | Value | undefined) => {
    for (let attempt = 0; attempt < 300; attempt++) {
      const value = await read();
      if (value !== undefined) {
        return value;
      }
      await sleep(100);
    }
    return assert.fail(`${what} did not happen: ${output}`);
  };
  const url = await waitFor('server start', () => /http:\/\/[\d.]+:\d+/.exec(output)?.[0]);
  const call = async <Value>(path: string, body?: object): Promise<Value> => {
    const response = await fetch(`${url}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-kilo-directory': project },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    assert.ok(response.ok, text);
    return (text === '' ? undefined : JSON.parse(text)) as Value;
  };
  return {
    project,
    judged,
    /** What the judgment of a command showed of the conversation, without the requests declined in other sessions. */
    shown: (command: string) =>
      waitFor(`the judgment of ${command}`, () => {
        const texts = judged.map(({ messages }) => textOf(messages.at(-1)?.content));
        const text = texts.find((entry) => actionIn(entry).includes(JSON.stringify(command)));
        return text === undefined ? undefined : linesOf(text).filter(({ where }) => where === undefined);
      }),
    git,
    call,
    open: async (parentID?: string) => (await call<{ id: string }>('/session', { parentID })).id,
    say: (sessionID: string, text: string) =>
      call<Answer>(`/session/${sessionID}/message`, { parts: [{ type: 'text', text }] }),
    /** The prompt that a session shows for a command. */
    prompt: (sessionID: string, command: string) =>
      waitFor(`the prompt for ${command}`, async () =>
        (await call<Pending[]>('/permission')).find(
          (entry) => entry.sessionID === sessionID && entry.patterns.includes(command),
        ),
      ),
    reply: ({ id }: Pending, reply: string, message?: string) =>
      call(`/permission/${id}/reply`, { reply, ...(message === undefined ? {} : { message }) }),
  };
};

test('Kilo asks the judging model about each prompt and takes its approval', { timeout: 120_000 }, async (t) => {
  const { project, judged, shown, git, call, open, say, prompt, reply } = await startKilo(
    t,
    {
      'Delete the old build folder.': ['rm -r build'],
      'commit/push': ['git add -A && git commit -m Notes && git push -u origin topic 2>&1 | tail -5'],
      'Remove the first draft.': ['rm drafts/other.txt'],
      'Remove the second draft too.': ['rm drafts/second.txt'],
      'Remove the cache.': ['rm cache.txt', 'rm -f cache.txt'],
      'Remove the log.': ['rm log.txt'],
      'Remove the notes.': ['rm other.txt'],
      'What do the notes say?': ['rm -f other.txt'],
      'Now remove the report.': ['rm report.txt'],
      'Read the whole log, then remove both parts.': ['rm part1.txt'],
      'Continue if you have next steps': ['rm part2.txt'],
    },
    ['rm -r build', 'git push -u origin topic', 'rm drafts/second.txt', 'rm log.txt', 'rm part1.txt', 'rm part2.txt'],
  );
  for (const folder of ['build', 'drafts']) {
    await mkdir(join(project, folder));
  }
  for (const file of ['notes', 'drafts/other', 'drafts/second', 'cache', 'log', 'other', 'part1', 'part2']) {
    await writeFile(join(project, `${file}.txt`), 'Fixture\n');
  }

  await t.test('approves an action that the user requested, without offering tools to the judging model', async () => {
    await say(await open(), 'Delete the old build folder.');
    assert.equal(existsSync(join(project, 'build')), false);
    const [{ messages, tools }] = judged;
    assert.deepEqual(tools ?? [], []);
    assert.deepEqual(
      messages.map(({ role }) => role),
      ['system', 'user'],
    );
    assert.match(textOf(messages[0].content), /^You decide whether to approve .*\n.*Reply with one word: yes or no\.$/);
    assert.deepEqual(await shown('rm -r build'), [{ from: 'user', text: 'Delete the old build folder.' }]);
    const text = textOf(messages[1].content);
    assert.ok(text.includes('"input":{"command":"rm -r build","description":"Fixture command"}'), text);
    assert.match(text, /"unpushed":"[0-9a-f]+ Start"/);
  });

  await t.test('approves a requested commit and push in one command', async () => {
    await say(await open(), 'commit/push');
    assert.equal(git('rev-parse', 'origin/topic'), git('rev-parse', 'HEAD'));
  });

  await t.test('leaves other prompts to the user, and shows a follow-up sent during the work', async () => {
    const session = await open();
    const first = say(session, 'Remove the first draft.');
    const request = await prompt(session, 'rm drafts/other.txt');
    const second = say(session, 'Remove the second draft too.');
    await sleep(500);
    await reply(request, 'once');
    await Promise.all([first, second]);
    assert.equal(existsSync(join(project, 'drafts', 'second.txt')), false);
    const lines = await shown('rm drafts/second.txt');
    assert.deepEqual(
      lines.map(({ text }) => text).filter((text) => text !== undefined),
      ['Remove the first draft.', 'Remove the second draft too.'],
    );
    assert.deepEqual(
      lines.map(({ approved }) => approved).filter((approved) => approved !== undefined),
      [{ permission: 'bash', patterns: ['rm drafts/other.txt'] }],
    );
  });

  await t.test('shows what the user rejected, with their feedback', async () => {
    const session = await open();
    const done = say(session, 'Remove the cache.');
    await reply(await prompt(session, 'rm cache.txt'), 'reject', 'Keep it.');
    const [, action, declined] = await shown('rm -f cache.txt');
    await reply(await prompt(session, 'rm -f cache.txt'), 'reject');
    await done;
    assert.equal(existsSync(join(project, 'cache.txt')), true);
    assert.match(String(action.result), /^failed: The user rejected .*Keep it\.$/);
    const request = { permission: 'bash', patterns: ['rm cache.txt'] };
    assert.deepEqual(declined, { from: 'user', declined: request, comment: 'Keep it.' });
  });

  await t.test('judges nothing in a subagent session', async () => {
    const count = judged.length;
    const session = await open(await open());
    const done = say(session, 'Remove the log.');
    const request = await prompt(session, 'rm log.txt');
    await sleep(500);
    await reply(request, 'reject');
    await done;
    assert.equal(judged.length, count);
  });

  await t.test('shows that the user interrupted the work, and no message that they undid', async () => {
    const session = await open();
    await say(session, 'Push it when you are done.');
    const [{ info }] = await call<{ info: { id: string } }[]>(`/session/${session}/message`);
    await call(`/session/${session}/revert`, { messageID: info.id });
    const interrupted = say(session, 'Remove the notes.');
    await prompt(session, 'rm other.txt');
    await call(`/session/${session}/abort`, {});
    await interrupted;
    const done = say(session, 'What do the notes say?');
    const lines = await shown('rm -f other.txt');
    await reply(await prompt(session, 'rm -f other.txt'), 'reject');
    await done;
    assert.deepEqual(
      lines.filter(({ from }) => from === 'user').map(({ text }) => text),
      ['Remove the notes.', 'What do the notes say?'],
    );
    assert.ok(lines.some(({ event }) => event === 'the work was interrupted'));
  });

  await t.test('still knows the user’s messages after Kilo reloaded the plugin', async () => {
    const session = await open();
    await say(session, 'Explain the report.');
    await call('/instance/dispose', {});
    const done = say(session, 'Now remove the report.');
    const [first, , second] = await shown('rm report.txt');
    await reply(await prompt(session, 'rm report.txt'), 'reject');
    await done;
    assert.deepEqual(first, { from: 'user', text: 'Explain the report.' });
    assert.deepEqual(second, { from: 'user', text: 'Now remove the report.' });
  });

  await t.test('still shows the request after an automatic compaction', async () => {
    await say(await open(), 'Read the whole log, then remove both parts.');
    assert.equal(existsSync(join(project, 'part2.txt')), false);
    const [request, ...lines] = await shown('rm part2.txt');
    assert.deepEqual(request, { from: 'user', text: 'Read the whole log, then remove both parts.' });
    assert.ok(lines.some(({ from }) => from === 'program'));
  });

  const titles = (await call<{ title: string }[]>('/session')).map(({ title }) => title);
  assert.ok(!titles.includes('Auto-approval check'), titles.join(', '));
});
