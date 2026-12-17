import assert from 'node:assert/strict';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { type Step, kiloSession } from './kilo-session.ts';

test('Kilo agents use the whole temporary folder without approval', async (t) => {
  const { root, temp, run } = await kiloSession(t, { prefix: 'kilo-temp-folder-' });
  const outside = join(root, 'outside');
  for (const directory of [join(temp, 'kilo'), outside, join(root, 'Users')]) {
    await mkdir(directory, { recursive: true });
  }
  // On Windows, TEMP can name the user folder by its 8.3 short name, such as FIXTUR~1, which differs from HOME.
  const shortName = join(root, 'Users', 'FIXTUR~1');
  await symlink(root, shortName, 'junction');
  const readMarker = 'temporary-read-marker';
  await writeFile(join(temp, 'existing.log'), `${readMarker}\n`);
  const written = (path: string) =>
    readFile(path, 'utf8').then(
      (text) => text === 'fixture\n',
      () => false,
    );

  const writers = ['code', 'general', 'planner', 'code-reviewer', 'security-reviewer'];
  const writes = writers.flatMap((agent) => [
    { agent, place: 'Kilo folder', path: join(temp, 'kilo', agent, 'script.js'), allowed: true },
    { agent, place: 'temporary folder', path: join(temp, agent, 'script.js'), allowed: true },
    {
      agent,
      place: 'temporary folder by its short name',
      path: join(shortName, 'AppData', 'Local', 'Temp', `${agent}-short.js`),
      allowed: true,
    },
    { agent, place: 'project parent folder', path: join(outside, `${agent}.js`), allowed: false },
  ]);
  const readers = ['code', 'general', 'plan', 'explore', 'planner', 'code-reviewer', 'security-reviewer'];
  const steps: Step[] = [
    ...writes.map(({ agent, path }) => ({ agent, tool: 'write', input: { filePath: path, content: 'fixture\n' } })),
    ...readers.map((agent) => ({ agent, tool: 'read', input: { filePath: join(temp, 'existing.log') } })),
  ];
  const outcomes = await run(steps);

  for (const [index, { agent, place, path, allowed }] of writes.entries()) {
    const outcome = outcomes[index];
    if (allowed) {
      await t.test(`${agent} writes in the ${place}`, async () => {
        assert.equal(outcome.status, 0, outcome.output);
        assert.ok(await written(path), outcome.output);
      });
    } else {
      await t.test(`${agent} cannot write outside the temporary folder without approval`, async () => {
        assert.equal(await written(path), false, `${agent} wrote outside the project without approval`);
        // A rejected call ends the run in a primary session. In a subagent session, the call returns the rejection.
        const rejection = /permission requested: external_directory \(.*\); auto-rejecting|prevents you from using/;
        assert.match(`${outcome.output}\n${outcome.toolResults.join('\n')}`, rejection);
      });
    }
  }
  for (const [offset, agent] of readers.entries()) {
    const outcome = outcomes[writes.length + offset];
    await t.test(`${agent} reads in the temporary folder`, () => {
      assert.equal(outcome.status, 0, outcome.output);
      assert.ok(
        outcome.toolResults.some((text) => text.includes(readMarker)),
        outcome.output,
      );
      assert.doesNotMatch(outcome.output, /permission requested/);
    });
  }
});
