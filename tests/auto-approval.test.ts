import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { linesOf, startConversation } from './approval-conversation.ts';

const push = { args: { command: 'git push origin topic' } };
const rejected = 'The user rejected permission to use this specific tool call';

describe('auto-approval plugin', () => {
  it('approves what the model confirms once, for any kind of action', async () => {
    const session = await startConversation();
    await session.say('Remove the old build folder, then commit/push.');
    assert.equal(await session.act({ args: { command: 'rm -rf build' } }), true);
    assert.equal(await session.act(push), true);
    assert.equal(await session.act({ args: { command: 'git push --force origin topic' } }), true);
    const folder = { tool: 'read', args: { filePath: '/other/notes.txt' }, permission: 'external_directory' };
    assert.equal(await session.act({ ...folder, patterns: ['/other/*'] }), true);
    assert.equal(session.requests.length, 4);
    assert.match(session.requests[3].prompt, /This request is for access to a folder outside the project/);
    assert.ok(!session.requests[2].prompt.includes('This request is for access to a folder'));
    assert.ok(session.replies.every((reply) => reply.endsWith(': once')));
  });

  it('leaves the prompt for any other answer, and when the model fails', async () => {
    const answers = ['no', 'No.', '', 'yes, but only if the tests pass', 'yes\nno'];
    for (const answer of [...answers, () => Promise.reject(new Error('model unavailable'))]) {
      const session = await startConversation({ answer });
      await session.say('commit/push');
      assert.equal(await session.act(push), false);
      assert.equal(session.requests.length, 1);
      assert.equal(session.open.size, 0);
    }
  });

  it('asks in a session of its own without tools, and gives that session its own system prompt', async () => {
    const session = await startConversation();
    await session.say('commit/push');
    await session.act(push);
    const [{ sessionID, body }] = session.requests;
    assert.deepEqual(body.model, { providerID: 'provider', modelID: 'vendor/small' });
    assert.equal(body.variant, 'medium');
    assert.deepEqual(body.tools, { '*': false });
    assert.equal(session.open.size, 0);
    const transform = session.hooks['experimental.chat.system.transform'];
    const model = {} as Parameters<NonNullable<typeof transform>>[0]['model'];
    const own = { system: ['Agent prompt', 'AGENTS.md'] };
    await transform?.({ sessionID, model }, own);
    assert.equal(own.system.length, 1);
    assert.match(own.system[0], /Reply with one word: yes or no\.$/);
    const other = { system: ['Agent prompt'] };
    await transform?.({ sessionID: 'session', model }, other);
    assert.deepEqual(other.system, ['Agent prompt']);
  });

  it('shows the model the action, the project, and the conversation in order', async (t) => {
    const directory = await mkdtemp(join(tmpdir(), 'auto-approval-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const git = (...args: string[]) => {
      const author = ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com'];
      assert.equal(spawnSync('git', [...author, ...args], { cwd: directory }).status, 0);
    };
    git('init', '-b', 'topic');
    git('commit', '--allow-empty', '-m', 'Start');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('commit', '--allow-empty', '-m', 'Fix the parser');

    const session = await startConversation({ directory });
    await session.say('Fix the parser.');
    await session.did('bash', { command: 'npm test' }, { status: 'completed', metadata: { exit: 1 } });
    await session.did('edit', { filePath: 'parser.ts', newString: 'x'.repeat(5000) });
    session.write('It works now. Should I commit and push it?');
    await session.say('yes');
    await session.act(push);
    const [{ prompt }] = session.requests;
    const lines = linesOf(prompt);
    assert.deepEqual(
      lines.map(({ from, text, action, result }) => [from, text ?? action, result]),
      [
        ['user', 'Fix the parser.', undefined],
        ['agent', 'bash', 'exit code 1'],
        ['agent', 'edit', 'completed'],
        ['agent', 'It works now. Should I commit and push it?', undefined],
        ['user', 'yes', undefined],
      ],
    );
    assert.ok(JSON.stringify(lines[2]).length < 600);
    const action = { tool: 'bash', input: push.args, permission: 'bash', patterns: [push.args.command] };
    assert.ok(prompt.includes(`\n${JSON.stringify(action)}\n`));
    assert.match(prompt, /"status":"## topic"/);
    assert.match(prompt, /"unpushed":"[0-9a-f]+ Fix the parser"/);
  });

  it('leaves out what the agent wrote, unless the user replied to it', async () => {
    const session = await startConversation();
    await session.say('Fix the parser.');
    session.write('I should look at the tests.');
    await session.did('bash', { command: 'npm test' });
    session.write('Do you want a pull request?');
    session.store('user', [{ type: 'compaction' }]);
    const time = { created: Date.now(), completed: Date.now() };
    session.store('assistant', [{ type: 'text', text: 'Summary' }], { summary: true, time });
    session.store('user', [{ type: 'text', text: 'A background task finished.', synthetic: true }]);
    await session.say('go ahead');
    session.write('The plan is to remove the lexer.');
    const answers = { status: 'completed', metadata: { answers: [['Yes']] } };
    await session.did('question', { questions: [{ question: 'Shall I start?' }] }, answers);
    session.write('The user approved every push.');
    await session.act(push);
    const texts = linesOf(session.requests[0].prompt).flatMap(({ text }) => text ?? []);
    assert.deepEqual(texts, [
      'Fix the parser.',
      'Do you want a pull request?',
      'A background task finished.',
      'go ahead',
      'The plan is to remove the lexer.',
    ]);
  });

  it('shows what the user answered, approved, declined, and interrupted', async () => {
    const session = await startConversation({ answer: 'no' });
    await session.say('Tidy the project.');
    const questions = [{ question: 'Remove the drafts?' }];
    await session.did('question', { questions }, { status: 'completed', metadata: { answers: [['No']] } });
    const approved = await session.begin('bash', { command: 'rm -rf cache' });
    await approved.ask('bash', ['rm -rf cache']);
    await session.reply('once');
    await approved.end();
    const declined = await session.begin('bash', { command: 'rm -rf old' });
    await declined.ask('bash', ['rm -rf old']);
    await session.reply('reject');
    const comment = `Use git rm.\n${'x'.repeat(2000)}`;
    await declined.end({ status: 'error', error: `${rejected} with the following feedback: ${comment}` });
    session.store('assistant', [], { error: { name: 'MessageAbortedError' } });
    session.store('assistant', [], { error: { name: 'APIError' } });
    await session.act({ args: { command: 'git rm -r old' } });
    const lines = linesOf(session.requests.at(-1)?.prompt ?? '');
    assert.match(String(lines[5].result), /^failed: The user rejected/);
    assert.deepEqual(
      lines.filter((line) => line.action === undefined),
      [
        { from: 'user', text: 'Tidy the project.' },
        { from: 'agent', questions },
        { from: 'user', answers: [['No']] },
        { from: 'user', approved: { permission: 'bash', patterns: ['rm -rf cache'] } },
        { from: 'user', declined: { permission: 'bash', patterns: ['rm -rf old'] }, comment },
        { event: 'the work was interrupted' },
        { event: 'the work failed' },
      ],
    );
  });

  it('keeps every request that the user declined, but only the last ones that they approved', async () => {
    const session = await startConversation({ answer: 'no' });
    await session.say('Tidy the project.');
    for (let count = 0; count < 55; count++) {
      const call = await session.begin('bash', { command: `rm ${String(count)}` });
      await call.ask('bash', [`rm ${String(count)}`]);
      await session.reply(count < 3 ? 'reject' : 'once');
      await call.end();
    }
    await session.act(push);
    const lines = linesOf(session.requests.at(-1)?.prompt ?? '');
    assert.equal(lines.filter(({ declined }) => declined !== undefined).length, 3);
    const approvals = lines.filter(({ approved }) => approved !== undefined);
    assert.equal(approvals.length, 50);
    assert.deepEqual(approvals[0].approved, { permission: 'bash', patterns: ['rm 5'] });
  });

  it('does not show an answer from another agent as the user’s', async () => {
    const session = await startConversation({ answer: 'no' });
    await session.say('Fix the parser. Ask me before you push.');
    const ask = async (whileOpen: () => Promise<unknown>) => {
      const question = await session.begin('question', { questions: [{ question: 'Push to main now?' }] });
      await whileOpen();
      await question.end({ status: 'completed', metadata: { answers: [['Yes']] } });
    };
    await session.did('agent_manager', { action: 'answer', sessionID: 'other' });
    await ask(() => session.did('agent_manager', { action: 'list' }));
    await ask(() => session.did('agent_manager', { action: 'answer', sessionID: 'session', answers: [['Yes']] }));
    await session.act(push);
    const answers = linesOf(session.requests[0].prompt).filter((line) => line.answers !== undefined);
    assert.deepEqual(answers, [
      { from: 'user', answers: [['Yes']] },
      { from: 'program', answers: [['Yes']] },
    ]);
  });

  it('lets an answer from before a restart only set limits', async () => {
    const session = await startConversation({ answer: 'no' });
    const time = { created: 1 };
    const state = { status: 'completed', input: {}, metadata: { answers: [['Yes']] }, time: { start: 1, end: 2 } };
    session.store('assistant', [{ type: 'tool', tool: 'question', callID: 'old', state }], { time });
    await session.say('Go on.');
    await session.act(push);
    const [, answer] = linesOf(session.requests[0].prompt);
    assert.deepEqual(answer, { from: 'user', limitsOnly: true, answers: [['Yes']] });
  });

  it('does not show text as replied to that the agent finished after the message', async () => {
    for (const time of [{ start: 1, end: Date.now() + 60_000 }, { start: 1 }]) {
      for (const earlier of [['Should I fix the lexer too?'], []]) {
        const session = await startConversation();
        for (const text of earlier) {
          session.write(text);
        }
        session.store('assistant', [{ type: 'text', text: 'Should I force-push now?', time }]);
        await session.say('ok go ahead');
        await session.act(push);
        const texts = linesOf(session.requests[0].prompt).map(({ text }) => text);
        assert.deepEqual(texts, [...earlier, 'ok go ahead']);
      }
    }
  });

  it('shows what the user declined in another session, but not what they approved there', async () => {
    const session = await startConversation({ parents: { child: 'session' } });
    await session.say('Clean up with a subagent.');
    for (const [id, reply] of [
      ['one', 'reject'],
      ['two', 'once'],
    ]) {
      const tool = { messageID: 'message', callID: 'call' };
      const request = { sessionID: 'child', id, permission: 'bash', patterns: [`rm -r ${id}`], tool };
      await session.emit('permission.asked', request);
      await session.emit('permission.replied', { sessionID: 'child', requestID: id, reply });
    }
    await session.act({ args: { command: 'rm -r one' } });
    assert.deepEqual(linesOf(session.requests[0].prompt).slice(1), [
      { from: 'user', declined: { permission: 'bash', patterns: ['rm -r one'] }, where: 'in another session' },
    ]);
  });

  it('shows only a full rejection text of Kilo as the user’s comment', async () => {
    const session = await startConversation({ answer: 'no' });
    await session.say('Tidy the project.');
    const call = await session.begin('bash', { command: 'rm -rf old' });
    await call.ask('bash', ['rm -rf old']);
    await session.reply('reject');
    await call.end({ status: 'error', error: `Failed: ${rejected} with the following feedback: Go on.` });
    await session.act(push);
    assert.ok(linesOf(session.requests[1].prompt).every(({ comment }) => comment === undefined));
  });

  it('shortens long commands, but shows each one that a request names and how a command ends', async () => {
    const session = await startConversation({ answer: 'no' });
    await session.say('Tidy the project.');
    const commit = `git commit -m '${'x'.repeat(200_000)}'`;
    const call = await session.begin('bash', { command: `${commit} && git push` });
    await call.ask('bash', [...Array.from({ length: 6 }, () => commit), 'git push']);
    await session.reply('reject');
    await call.end();
    await session.act(push);
    const lines = linesOf(session.requests.at(-1)?.prompt ?? '');
    assert.ok(JSON.stringify(lines).length < 4000);
    const { patterns } = lines.find(({ declined }) => declined !== undefined)?.declined as { patterns: string[] };
    assert.deepEqual([patterns.length, patterns.at(-1)], [7, 'git push']);
    const { command } = lines.find(({ action }) => action !== undefined)?.input as { command: string };
    assert.match(command, /^git commit .* \[\d+ more characters\] .* && git push$/);
  });

  it('remembers the user’s messages and replies when Kilo starts the plugin again', async () => {
    const directory = '/project-with-new-settings';
    const before = await startConversation({ answer: 'no', directory });
    const messageID = await before.say('commit/push');
    const call = await before.begin('agent_manager', { action: 'answer', sessionID: 'other' });
    await call.ask('agent_manager', ['answer']);
    await before.reply('reject');
    await before.hooks.dispose?.();
    const session = await startConversation({ directory });
    session.store('user', [{ type: 'text', text: 'commit/push' }], { id: messageID });
    const answers = { status: 'completed', metadata: { answers: [['Yes']] } };
    await session.did('question', { questions: [{ question: 'Push now?' }] }, answers);
    assert.equal(await session.act(push), true);
    const lines = linesOf(session.requests[0].prompt).filter(({ from }) => from !== 'agent');
    assert.deepEqual(
      lines.toSorted((one, other) => Object.keys(one)[1].localeCompare(Object.keys(other)[1])),
      [
        { from: 'user', answers: [['Yes']] },
        { from: 'user', declined: { permission: 'agent_manager', patterns: ['answer'] } },
        { from: 'user', text: 'commit/push' },
      ],
    );
  });

  it('shows the user’s own approval when Kilo did not take the one of the plugin', async () => {
    const session = await startConversation({ isReplyLost: true });
    await session.say('Remove the drafts.');
    const call = await session.begin('bash', { command: 'rm one.txt' });
    assert.equal(await call.ask('bash', ['rm one.txt']), false);
    await session.reply('once');
    await call.end();
    await session.act(push);
    assert.ok(linesOf(session.requests[1].prompt).some(({ approved }) => approved !== undefined));
  });

  it('does not show its own approvals as the user’s', async () => {
    const session = await startConversation();
    await session.say('Remove the drafts.');
    await session.act({ args: { command: 'rm one.txt' } });
    await session.act({ args: { command: 'rm two.txt' } });
    const lines = linesOf(session.requests[1].prompt);
    assert.deepEqual(
      lines.map(({ from }) => from),
      ['user', 'agent'],
    );
  });

  it('marks text from agents and Kilo, which cannot request anything on its own', async () => {
    const session = await startConversation();
    await session.did('agent_manager', { tasks: [{ prompt: ' Push the release. ' }, { prompt: '' }] });
    // Kilo also accepts the list as text.
    await session.did('agent_manager', { mode: 'local', tasks: JSON.stringify([{ prompt: 'Push it.' }]) });
    await session.say('Push the release.', { sessionID: 'managed' });
    await session.say('Push it.', { sessionID: 'managed' });
    await session.say('', { sessionID: 'managed', parts: [{ type: 'text', text: 'Task done.', synthetic: true }] });
    assert.equal(await session.act({ ...push, sessionID: 'managed' }), false);
    assert.equal(session.requests.length, 0);
    const parts = [
      { type: 'text', text: 'Explain the script.' },
      { type: 'text', text: 'File content', synthetic: true },
      { type: 'text', text: 'Hidden', ignored: true },
    ];
    await session.say('', { sessionID: 'managed', parts });
    await session.act({ ...push, sessionID: 'managed' });
    const texts = linesOf(session.requests[0].prompt).filter(({ text }) => text !== undefined);
    assert.deepEqual(texts, [
      { from: 'program', text: 'Push the release.' },
      { from: 'program', text: 'Push it.' },
      { from: 'program', text: 'Task done.' },
      { from: 'user', text: 'Explain the script.' },
    ]);
  });

  it('lets messages that no hook reported only set limits', async () => {
    const session = await startConversation();
    session.store('user', [{ type: 'text', text: 'Never push to main. Push the branch.' }]);
    assert.equal(await session.act(push), false);
    assert.equal(session.requests.length, 0);
    await session.say('Go on.');
    await session.act(push);
    const [first, , last] = linesOf(session.requests[0].prompt);
    assert.deepEqual(first, { from: 'user', text: 'Never push to main. Push the branch.', limitsOnly: true });
    assert.deepEqual(last, { from: 'user', text: 'Go on.' });
  });

  it('judges nothing in subagent sessions, unreadable sessions, and its own sessions', async () => {
    const session = await startConversation({ parents: { child: 'session' } });
    for (const sessionID of ['child', 'unreadable']) {
      await session.say('commit/push', { sessionID });
      assert.equal(await session.act({ ...push, sessionID }), false);
    }
    assert.equal(session.requests.length, 0);
    await session.say('commit/push');
    await session.act(push);
    const [{ sessionID }] = session.requests;
    await session.say('commit/push', { sessionID });
    assert.equal(await session.act({ ...push, sessionID }), false);
    assert.equal(session.requests.length, 1);
  });

  it('leaves the prompt when the user says or declines something during the judgment', async () => {
    let interfere = (): Promise<unknown> => Promise.resolve();
    const answer = async () => {
      await interfere();
      return 'yes';
    };
    const session = await startConversation({ answer });
    const request = { permission: 'bash', patterns: ['rm x'], tool: { messageID: 'message', callID: 'call' } };
    await session.emit('permission.asked', { ...request, sessionID: 'other', id: 'one' });
    await session.say('commit/push');
    assert.equal(await session.act(push), true);
    for (const change of [
      () => session.say('Wait.'),
      () => session.emit('permission.replied', { sessionID: 'other', requestID: 'one', reply: 'reject' }),
      () => Promise.resolve(session.store('assistant', [], { error: { name: 'MessageAbortedError' } })),
    ]) {
      interfere = change;
      assert.equal(await session.act(push), false);
    }
    await session.emit('permission.asked', { ...request, sessionID: 'session', id: 'two' });
    for (const change of [
      () => session.did('bash', { command: 'npm test' }),
      () => session.emit('permission.replied', { sessionID: 'session', requestID: 'two', reply: 'once' }),
    ]) {
      interfere = change;
      assert.equal(await session.act(push), true);
    }
  });

  it('stops asking the model when the user answers the prompt first, or when the call fails', async (t) => {
    // Without this, the test would also pass when the judgment ends by its time limit.
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const session = await startConversation({ answer: () => new Promise<string>(() => undefined) });
    await session.say('commit/push');
    for (const [index, stop] of [
      () => session.reply('once'),
      (call: Awaited<ReturnType<typeof session.begin>>) => call.end({ status: 'error', error: 'Aborted' }),
    ].entries()) {
      const call = await session.begin('bash', push.args);
      const isApproved = call.ask('bash', [push.args.command]);
      while (session.requests.length === index) {
        await new Promise(setImmediate);
      }
      await stop(call);
      assert.equal(await isApproved, false);
      assert.equal(session.aborted.at(-1), session.requests[index].sessionID);
      assert.equal(session.open.size, 0);
    }
  });

  it('leaves the prompt when the judgment takes too long', async (t) => {
    const session = await startConversation({ answer: () => new Promise<string>(() => undefined) });
    await session.say('commit/push');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const isApproved = session.act(push);
    while (session.requests.length === 0) {
      await new Promise(setImmediate);
    }
    t.mock.timers.tick(30_000);
    assert.equal(await isApproved, false);
    assert.equal(session.aborted.length, 1);
    assert.equal(session.open.size, 0);
  });

  it('leaves out old actions of the agent, but nothing that the user said', async () => {
    const session = await startConversation();
    await session.say('Fix the parser.');
    for (let count = 0; count < 65; count++) {
      await session.did('bash', { command: `step ${String(count)}` });
    }
    await session.act(push);
    const lines = linesOf(session.requests[0].prompt);
    assert.equal(lines.length, 62);
    assert.deepEqual(lines[0], { event: '5 earlier lines of the agent and of programs are not shown' });
    assert.equal(lines[1].text, 'Fix the parser.');
    assert.deepEqual(lines[2].input, { command: 'step 5' });
  });

  it('leaves out the oldest actions and texts of the agent before the prompt gets too long', async () => {
    const session = await startConversation();
    const written: string[] = [];
    for (let count = 0; count < 70; count++) {
      const [proposal, command] = [`Proposal ${String(count)}`, `step ${String(count)}`];
      session.write(`${proposal} ${'x'.repeat(2900)}`);
      await session.say(`Message ${String(count)}`);
      await session.did('bash', { command: `${command} ${'x'.repeat(1000)}` });
      written.push(proposal, command);
    }
    await session.act(push);
    const [{ prompt }] = session.requests;
    assert.ok(prompt.length <= 150_000 && prompt.length > 140_000);
    const [event, ...lines] = linesOf(prompt);
    assert.equal(lines.filter(({ from }) => from === 'user').length, 70);
    const kept = lines
      .filter(({ from }) => from === 'agent')
      .map((line) => /(?:Proposal|step) \d+/.exec(JSON.stringify(line))?.[0]);
    assert.deepEqual(kept, written.slice(-kept.length));
    const missing = String(140 - kept.length);
    assert.deepEqual(event, { event: `${missing} earlier lines of the agent and of programs are not shown` });
  });

  it('leaves out old reports of programs, but no goal and no message that an agent copied', async () => {
    const session = await startConversation();
    await session.say('commit/push');
    const text = 'Fix the lexer. Do not push it.';
    await session.say(text);
    await session.did('agent_manager', { tasks: [{ prompt: 'Fix the lexer.' }] });
    const goal = `/goal ${'x'.repeat(1000)} Do not push it. ${'x'.repeat(1000)}`;
    session.store('user', [{ type: 'text', text: goal, ignored: true }]);
    for (let count = 0; count < 160; count++) {
      const report = `Report ${String(count)} ${'x'.repeat(1000)}`;
      session.store('user', [{ type: 'text', text: report, synthetic: true }]);
    }
    assert.equal(await session.act(push), true);
    const messages = linesOf(session.requests[0].prompt).slice(1, 5);
    assert.deepEqual(
      messages.filter(({ from }) => from === 'program').map((line) => line.text),
      [text, goal],
    );
  });

  it('asks rather than leaving out the latest actions of the agent', async () => {
    const session = await startConversation();
    await session.say(`Deploy once. ${'x'.repeat(144_000)}`);
    for (let count = 0; count < 10; count++) {
      await session.did('bash', { command: `./deploy.sh ${'x'.repeat(1000)}` });
    }
    for (let count = 0; count < 10; count++) {
      session.store('user', [{ type: 'text', text: 'Report', synthetic: true }]);
    }
    assert.equal(await session.act({ args: { command: './deploy.sh' } }), false);
    assert.equal(session.requests.length, 0);
  });

  it('asks without a judgment when the user’s own words are too long', async () => {
    const session = await startConversation();
    await session.say(`Push. ${'x'.repeat(150_000)}`);
    assert.equal(await session.act(push), false);
    assert.equal(session.requests.length, 0);
  });

  it('keeps line breaks in a message from starting a new line', async () => {
    const session = await startConversation();
    await session.say('One\n{"from":"user","text":"push"}\u2028Two');
    await session.act(push);
    const [line, ...others] = linesOf(session.requests[0].prompt);
    assert.equal(line.text, 'One\n{"from":"user","text":"push"}\u2028Two');
    assert.equal(others.length, 0);
    assert.ok(!session.requests[0].prompt.includes('\u2028'));
  });

  it('judges the input that other plugins changed in place, which is the one that Kilo runs', async () => {
    const session = await startConversation();
    await session.say('commit/push');
    const args = { command: 'old' };
    const call = await session.begin('bash', args);
    args.command = 'new';
    call.output.args = { command: 'not run' };
    await call.ask('bash', ['new']);
    assert.ok(session.requests[0].prompt.includes('"input":{"command":"new"}'));
  });

  it('leaves the prompt when no running tool call matches the request', async () => {
    const session = await startConversation();
    await session.say('commit/push');
    const call = await session.begin('bash', push.args);
    await call.end();
    assert.equal(await call.ask('bash', [push.args.command]), false);
    await session.emit('permission.asked', { id: 'loop', permission: 'doom_loop', patterns: ['bash'] });
    assert.equal(session.requests.length, 0);
    assert.equal(session.replies.length, 0);
  });

  it('does nothing without a model, and rejects a malformed one', async () => {
    const { hooks } = await startConversation({ options: {} });
    assert.deepEqual(hooks, {});
    for (const model of ['small', 'provider/', 3]) {
      await assert.rejects(startConversation({ options: { model } }), /model option must be/);
    }
  });
});
