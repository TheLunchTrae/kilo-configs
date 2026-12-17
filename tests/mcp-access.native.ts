import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { kiloSession } from './kilo-session.ts';

const repository = fileURLToPath(new URL('../', import.meta.url));
// Local stand-ins replace the configured servers, so the test starts no browser and reaches no remote service.
const server = (tool: string) => ({
  type: 'local',
  command: [process.execPath, join(repository, 'tests', 'mcp-server.native.mjs'), tool],
});
const playwright = 'playwright_browser_navigate';
const github = 'github_get_me';

test('only the code agent reaches the MCP tools', async (t) => {
  const { run } = await kiloSession(t, {
    prefix: 'kilo-mcp-access-',
    mcp: { playwright: server('browser_navigate'), github: server('get_me') },
  });
  const others = ['general', 'plan', 'explore', 'planner', 'code-reviewer', 'security-reviewer'];
  const outcomes = await run([
    { agent: 'code', tool: playwright, input: {} },
    { agent: 'code', tool: github, input: {} },
    ...others.map((agent) => ({ agent, tool: playwright, input: {} })),
  ]);
  const [playwrightCall, githubCall, ...otherCalls] = outcomes;

  await t.test('code runs Playwright tools without approval', () => {
    assert.ok(playwrightCall.offered.includes(playwright), `code was not offered ${playwright}`);
    assert.equal(playwrightCall.status, 0, playwrightCall.output);
    assert.match(playwrightCall.toolResults.join('\n'), /synthetic-mcp-result browser_navigate/);
  });
  await t.test('code needs approval for GitHub tools', () => {
    assert.ok(githubCall.offered.includes(github), `code was not offered ${github}`);
    assert.doesNotMatch(githubCall.toolResults.join('\n'), /synthetic-mcp-result/);
    assert.match(githubCall.output, /permission requested: github_get_me \(.*\); auto-rejecting/);
  });
  for (const [index, agent] of others.entries()) {
    const { offered, output } = otherCalls[index];
    await t.test(`${agent} is not offered MCP tools`, () => {
      // The read tool shows that the request came from the agent's own session.
      assert.ok(offered.includes('read'), `${agent} made no tool request: ${output}`);
      for (const name of [playwright, github]) {
        assert.equal(offered.includes(name), false, `${agent} was offered ${name}`);
      }
    });
  }
});
