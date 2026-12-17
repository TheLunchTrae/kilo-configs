import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { parse } from 'jsonc-parser';
import { nativeBinary } from './native-host.ts';

type Permission = Record<string, unknown> & { bash: Record<string, string> };
interface BashRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

const config = parse(await readFile(new URL('../kilo.jsonc', import.meta.url), 'utf8')) as { permission: Permission };
// In the temporary folder, `rm -rf`, `rm -r`, and `rm -f` run without approval for one plain path. Each argument
// list below can reach past that path, so the delete keeps the rule that applies outside the temporary folder.
const temporaryBypasses = [
  '~/AppData/Local/Temp/kilo/build ~',
  '~/AppData/Local/Temp/kilo/build README.md',
  '~/AppData/Local/Temp/kilo/build\tREADME.md',
  '~/AppData/Local/Temp/kilo$IFS~',
  '~/AppData/Local/Temp/`pwd`/build',
  "~/AppData/Local/Temp/$'\\x2e\\x2e'/build",
  "~/AppData/Local/Temp/'.'./build",
  '~/AppData/Local/Temp/"."./build',
  '~/AppData/Local/Temp/{.,}./build',
  '~/AppData/Local/Temp/.[.]/.[.]/build',
  '~/AppData/Local/Temp/kilo/build>README.md',
  '~/AppData/Local/Temp/kilo/build<README.md',
  '~/AppData/Local/Temp/../..',
  '~/AppData/Local/Temp/.\\./.\\./build',
  '~/AppData/Local/Temp//',
  'build<<<~/AppData/Local/Temp/kilo',
  'build/AppData/Local/Temp/kilo',
  '/tmp/kilo-build README.md',
];

/** Writes an inert Kilo project with the given permissions and returns a runner for bash calls. */
async function bashFixture(t: TestContext, permission: Permission) {
  const binary = nativeBinary();
  const root = await mkdtemp(join(tmpdir(), 'kilo-clean-policy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // The home folder is outside the project, so Kilo checks paths below it, such as the temporary folder.
  const project = join(root, 'project');
  const home = join(root, 'home');
  await mkdir(project);
  await mkdir(home);
  await writeFile(
    join(project, 'kilo.json'),
    JSON.stringify({
      // The native parser and permission evaluator run, but no command can execute.
      shell: '/bin/false',
      permission,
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
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    XDG_CONFIG_HOME: join(root, 'config'),
    XDG_DATA_HOME: join(root, 'data'),
    XDG_STATE_HOME: join(root, 'state'),
    XDG_CACHE_HOME: join(root, 'cache'),
    KILO_TEST_HOME: home,
    KILO_DB: join(root, 'db.sqlite'),
    KILO_DISABLE_AUTOUPDATE: 'true',
    KILO_DISABLE_MODELS_FETCH: 'true',
    KILO_DISABLE_DEFAULT_PLUGINS: 'true',
    KILO_DISABLE_EXTERNAL_SKILLS: 'true',
    KILO_DISABLE_CLAUDE_CODE: 'true',
    KILO_EXPERIMENTAL_DISABLE_FILEWATCHER: 'true',
  };
  // debug agent enforces deny via the native matcher; ask does not prompt here.
  const run = (command: string) =>
    new Promise<BashRun>((resolve, reject) => {
      const child = spawn(
        binary,
        [
          'debug',
          'agent',
          'code',
          '--pure',
          '--tool',
          'bash',
          '--params',
          JSON.stringify({ command, description: command }),
        ],
        { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 },
      );
      let stdout = '';
      let stderr = '';
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
      child.on('error', reject);
      child.on('close', (status) => resolve({ status, stdout, stderr }));
    });
  // Each native start takes seconds, so a few run at once. The first start creates the database, so it runs alone.
  return async (commands: readonly string[]) => {
    const results: BashRun[] = [await run(commands[0] ?? '')];
    let next = 1;
    const worker = async () => {
      while (next < commands.length) {
        const index = next++;
        results[index] = await run(commands[index] ?? '');
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    return results;
  };
}

test('Kilo shell policy permits everyday commands and rejects destructive commands', async (t) => {
  if (process.platform !== 'linux') {
    t.skip('The inert /bin/false shell fixture requires Linux.');
    return;
  }
  const run = await bashFixture(t, config.permission);
  const cases: [string, boolean][] = [
    ['wc -l README.md', true],
    ['git log --oneline | sort | uniq -c', true],
    ['git commit -m "Clean up imports and restore parser behavior"', true],
    ['git commit -m "Add vsce publish step to release workflow"', true],
    ['git checkout -b topic', true],
    ['git switch main', true],
    ['git worktree add -b topic ../topic', true],
    ['git restore --staged README.md', true],
    ['rm -r dist', true],
    ['git log --oneline | grep fix', true],
    ['find . -name "*.ts"', true],
    ['git log --oneline | awk "{print NR}"', true],
    ['sed -n 1,5p README.md', true],
    ['git add README.md', true],
    ['gh pr create --title "Add soft delete" --body "Adds soft delete support"', true],
    ['rm -rf ~/AppData/Local/Temp/kilo/build', true],
    ['rm -rf /tmp/kilo-build', true],
    ['rm -rf build', false],
    ['rm -fr build', false],
    ['echo done && rm -rf build', false],
    ['git reset --hard', false],
    ['git clean -fd', false],
    ['git filter-branch --all', false],
    ['git filter-repo --path secrets', false],
    ['git stash clear', false],
    ['git tag -d v1.0.0', false],
    ['gh pr merge 12 --squash', false],
    ['npm publish', false],
    ['pnpm publish', false],
    ['yarn npm publish', false],
    ['dotnet nuget push fixture.nupkg', false],
    ['twine upload dist/fixture.tar.gz', false],
    ['npx @vscode/vsce publish', false],
    ['git reset origin/main --hard', false],
    ['npm unpublish fixture@1.0.0', false],
    ['cargo yank --version 1.0.0', false],
    ['kubectl delete pod fixture', false],
    ['rm -fr ~/AppData/Local/Temp/kilo/build', false],
    ['rm -rf ~/AppData/Local/Temp', false],
    ['rm -rf "$TEMP/$EMPTY"', false],
    ...temporaryBypasses.map((paths): [string, boolean] => [`rm -rf ${paths}`, false]),
  ];
  const results = await run(cases.map(([command]) => command));
  for (const [index, [command, eligible]] of cases.entries()) {
    await t.test(command, () => {
      const result = results[index];
      if (eligible) {
        assert.equal(result.status, 0, `${command}: ${result.stderr}`);
        assert.match(result.stdout, /"tool": "bash"/);
      } else {
        assert.notEqual(result.status, 0, `${command}: destructive command reached shell`);
        assert.match(result.stderr, /permission|ruleset/i);
      }
    });
  }
});

test('Kilo shell policy runs everyday commands without approval', async (t) => {
  if (process.platform !== 'linux') {
    t.skip('The inert /bin/false shell fixture requires Linux.');
    return;
  }
  // Rules that ask, including Kilo's external-directory check, become denies, so a command passes only when nothing
  // would ask for approval. The configured external-directory allows still apply.
  const bash = Object.fromEntries(
    Object.entries(config.permission.bash).map(([pattern, action]) => [pattern, action === 'ask' ? 'deny' : action]),
  );
  const external_directory = { '*': 'deny', ...(config.permission.external_directory as Record<string, string>) };
  const run = await bashFixture(t, { ...config.permission, bash, external_directory });
  const cases: [string, boolean][] = [
    ['git switch main', true],
    ['git checkout main', true],
    ['git checkout -b topic', true],
    ['git worktree add -b topic ../topic', true],
    ['git commit -m "Clean up imports and restore parser behavior"', true],
    ['git stash', true],
    ['gh pr checkout 12', true],
    ['sed -i s/a/b/ README.md', true],
    ['tee notes.txt', true],
    ['curl https://example.invalid/', true],
    ['find . -name "*.ts" -exec grep -l TODO {} +', true],
    ['rm -rf ~/AppData/Local/Temp/kilo/build', true],
    ['rm -r ~/AppData/Local/Temp/kilo/build', true],
    ['rm -f ~/AppData/Local/Temp/kilo/notes.txt', true],
    ['rm ~/AppData/Local/Temp/kilo/notes.txt', true],
    ['mkdir -p ~/AppData/Local/Temp/kilo/build', true],
    ['cat ~/AppData/Local/Temp/kilo/notes.txt', true],
    ['cd ~/AppData/Local/Temp/kilo && ls', true],
    ['git push', false],
    ['git checkout -- README.md', false],
    ['git stash drop', false],
    ['git branch -D topic', false],
    ['git branch --delete topic', false],
    ['git push --mirror origin', false],
    ['find . -name "*.log" -exec rm {} +', false],
    ['rm -r dist', false],
    ['powershell -Command "Remove-Item -Recurse dist"', false],
    ['docker volume rm fixture', false],
    ['gh pr create --title "Add soft delete" --body "Adds soft delete support"', false],
    ['gh repo delete example-invalid/does-not-exist --yes', false],
    ['gh release delete v1.0.0 --yes', false],
    ['cat ~/notes.txt', false],
    ['cat ../notes.txt', false],
  ];
  const results = await run(cases.map(([command]) => command));
  for (const [index, [command, runsWithoutApproval]] of cases.entries()) {
    await t.test(command, () => {
      const result = results[index];
      if (runsWithoutApproval) {
        assert.equal(result.status, 0, `${command}: ${result.stderr}`);
        assert.match(result.stdout, /"tool": "bash"/);
      } else {
        assert.notEqual(result.status, 0, `${command}: ran without approval`);
        assert.match(result.stderr, /permission|ruleset/i);
      }
    });
  }
});

test('Kilo shell policy asks before temporary-folder deletes that can reach other paths', async (t) => {
  if (process.platform !== 'linux') {
    t.skip('The inert /bin/false shell fixture requires Linux.');
    return;
  }
  // Rules that ask become denies. The external-directory check allows every path, so only the shell rules decide.
  const bash = Object.fromEntries(
    Object.entries(config.permission.bash).map(([pattern, action]) => [pattern, action === 'ask' ? 'deny' : action]),
  );
  const run = await bashFixture(t, { ...config.permission, bash, external_directory: 'allow' });
  const cases: [string, boolean][] = [
    ['rm -f ~/AppData/Local/Temp/kilo/notes.txt', true],
    ['rm -R ~/AppData/Local/Temp/kilo/build', true],
    ['rm -d ~/AppData/Local/Temp/kilo/build', true],
    ['rm -r /tmp/kilo-build', true],
    ['rm -R /tmp/kilo-build', true],
    ['rm -f /tmp/kilo-build', true],
    ['rm -d /tmp/kilo-build', true],
    // Bash passes a lone `-` to `rm` as a file name, and `-*` and `-?` are globs.
    ['rm -  ~/AppData/Local/Temp/kilo/build', false],
    ['rm -\t ~/AppData/Local/Temp/kilo/build', false],
    ['rm -> ~/AppData/Local/Temp/kilo/build', false],
    ['rm -< ~/AppData/Local/Temp/kilo/build', false],
    ['rm -* ~/AppData/Local/Temp/kilo/build', false],
    ['rm -? /tmp/kilo-build', false],
    ...temporaryBypasses.map((paths): [string, boolean] => [`rm -f ${paths}`, false]),
  ];
  const results = await run(cases.map(([command]) => command));
  for (const [index, [command, runsWithoutApproval]] of cases.entries()) {
    await t.test(command, () => {
      const result = results[index];
      if (runsWithoutApproval) {
        assert.equal(result.status, 0, `${command}: ${result.stderr}`);
        assert.match(result.stdout, /"tool": "bash"/);
      } else {
        assert.notEqual(result.status, 0, `${command}: ran without approval`);
        assert.match(result.stderr, /permission|ruleset/i);
      }
    });
  }
});
