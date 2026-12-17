import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'jsonc-parser';
import { nativeBinary } from './native-host.ts';

export interface Step {
  agent: string;
  tool: string;
  input: object;
}
export interface Outcome {
  status: number | null;
  output: string;
  toolResults: string[];
  // The tools offered to the agent that makes the step's call.
  offered: string[];
}
export interface KiloSession {
  root: string;
  project: string;
  // The temporary-folder rules match `*/AppData/Local/Temp/*`, so the fixture uses the Windows layout.
  temp: string;
  run: (steps: Step[]) => Promise<Outcome[]>;
}

const primaryAgents = ['code', 'plan'];

// Starts native Kilo runs in an isolated home with this repository's configuration and agents, on a mock model that
// makes the tool call each step names. `mcp` replaces the configured MCP servers, so tests use local stand-ins.
export async function kiloSession(
  t: TestContext,
  { prefix, mcp = {} }: { prefix: string; mcp?: Record<string, unknown> },
): Promise<KiloSession> {
  const binary = nativeBinary();
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(root, { recursive: true, force: true }));
  const installation = join(root, 'config', 'kilo');
  const project = join(root, 'project');
  const temp = join(root, 'AppData', 'Local', 'Temp');
  for (const directory of [join(installation, 'agents'), project, temp]) {
    await mkdir(directory, { recursive: true });
  }
  // Every agent runs on the mock model, so the copies leave out the configured models.
  for (const file of await readdir(join(repository, 'agents'))) {
    const text = await readFile(join(repository, 'agents', file), 'utf8');
    await writeFile(join(installation, 'agents', file), text.replace(/^(?:model|variant): .*\n/gmu, ''));
  }
  const config = parse(await readFile(join(repository, 'kilo.jsonc'), 'utf8')) as {
    permission: Record<string, unknown>;
    agent: Record<string, Record<string, unknown>>;
  };
  for (const settings of Object.values(config.agent)) {
    delete settings.model;
    delete settings.variant;
  }

  // The mock model makes one tool call per session and ends the turn once a tool result arrives. For a subagent, the
  // primary agent first calls the task tool with the delegated prompt, and the subagent's session makes the call.
  // Runs overlap, so each prompt names its step number.
  let steps: Step[] = [];
  let outcomes: Outcome[] = [];
  const delegated = (index: number) => `Make the fixture step ${index} tool call.`;
  const model = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      const { messages = [], tools = [] } = JSON.parse(body === '' ? '{}' : body) as {
        messages?: { role: string; content?: unknown }[];
        tools?: { function?: { name?: string } }[];
      };
      const transcript = JSON.stringify(messages);
      const index = Number(/fixture step (\d+)/u.exec(transcript)?.[1] ?? -1);
      const step = index >= 0 ? steps[index] : undefined;
      const outcome = index >= 0 ? outcomes[index] : undefined;
      const toolResult = messages.some((message) => message.role === 'tool');
      const last = messages.at(-1);
      if (last?.role === 'tool') {
        outcome?.toolResults.push(JSON.stringify(last.content));
      }
      const chunk = (delta: object, finish: string | null) =>
        `data: ${JSON.stringify({ id: 'fixture', object: 'chat.completion.chunk', created: 1, model: 'fixture', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
      const toolCall = (name: string, input: object) =>
        chunk(
          {
            role: 'assistant',
            tool_calls: [
              { index: 0, id: 'call_fixture', type: 'function', function: { name, arguments: JSON.stringify(input) } },
            ],
          },
          null,
        ) + chunk({}, 'tool_calls');
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      // Title requests carry no tools.
      if (step === undefined || toolResult || tools.length === 0) {
        response.write(chunk({ role: 'assistant', content: 'done' }, null) + chunk({}, 'stop'));
      } else if (primaryAgents.includes(step.agent) || transcript.includes(delegated(index))) {
        if (outcome !== undefined) {
          outcome.offered = tools.flatMap((tool) => tool.function?.name ?? []);
        }
        response.write(toolCall(step.tool, step.input));
      } else {
        response.write(
          toolCall('task', { description: 'Fixture step', prompt: delegated(index), subagent_type: step.agent }),
        );
      }
      response.end('data: [DONE]\n\n');
    });
  });
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve) => model.close(() => resolve())));
  const { port } = model.address() as AddressInfo;
  await writeFile(
    join(installation, 'kilo.json'),
    JSON.stringify({
      plugin: [],
      mcp,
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
  // Without `--auto`, a rule that asks rejects the call, so only an allow rule lets the call through. `kilo run`
  // replaces a subagent with the default agent, so the code agent starts each subagent through the task tool.
  const runStep = (index: number) =>
    new Promise<void>((resolve, reject) => {
      const agent = steps[index]?.agent ?? '';
      const primary = primaryAgents.includes(agent) ? agent : 'code';
      const outcome = outcomes[index];
      const child = spawn(
        binary,
        ['run', '--format', 'json', '--model', 'fixture/native', '--agent', primary, `Start fixture step ${index}.`],
        { cwd: project, env },
      );
      child.stdout.on('data', (chunk: Buffer) => (outcome.output += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (outcome.output += chunk.toString()));
      const timer = setTimeout(() => child.kill(), 120_000);
      child.on('error', reject);
      child.on('close', (status) => {
        clearTimeout(timer);
        outcome.status = status;
        resolve();
      });
    });
  const run = async (next: Step[]) => {
    steps = next;
    outcomes = next.map(() => ({ status: null, output: '', toolResults: [], offered: [] }));
    if (steps.length === 0) {
      return outcomes;
    }
    // Each native start takes seconds, so a few run at once. The first start creates the database, so it runs alone.
    await runStep(0);
    let index = 1;
    const worker = async () => {
      while (index < steps.length) {
        await runStep(index++);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    return outcomes;
  };
  return { root, project, temp, run };
}
