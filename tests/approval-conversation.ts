import type { Hooks, PluginInput } from '@kilocode/plugin';
import plugin from '../plugins/auto-approval/index.ts';

type HookInput<Name extends 'chat.message' | 'event'> = Parameters<NonNullable<Hooks[Name]>>;

interface JudgeRequest {
  readonly sessionID: string;
  readonly prompt: string;
  readonly body: Record<string, unknown>;
}

interface Part {
  readonly type: string;
  readonly text?: string;
  readonly synthetic?: boolean;
  readonly ignored?: boolean;
}

export interface Call {
  readonly tool?: string;
  readonly args: unknown;
  /** The kind of permission. Defaults to the tool. */
  readonly permission?: string;
  /** Defaults to the command of a shell call. */
  readonly patterns?: string[];
  readonly sessionID?: string;
}

/** The lines of the conversation in a request to the judging model. */
export const linesOf = (prompt: string): Record<string, unknown>[] =>
  prompt
    .slice(0, prompt.indexOf('THE ACTION TO JUDGE'))
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);

let projects = 0;

/**
 * Runs the auto-approval plugin on stored conversations that a test writes, one for each session ID. `answer` is what
 * the judging model says, and `parents` gives the parent of each subagent session.
 */
export const startConversation = async ({
  answer = 'yes',
  parents = {},
  directory = `/project-${String(projects++)}`,
  isReplyLost = false,
  options = { model: 'provider/vendor/small#medium' },
}: {
  readonly answer?: string | (() => string | Promise<string>);
  readonly parents?: Record<string, string>;
  /** The plugin remembers a project for as long as Kilo runs, so each test gets its own by default. */
  readonly directory?: string;
  /** True when Kilo does not take the replies of the plugin. */
  readonly isReplyLost?: boolean;
  /** The plugin options, which name the judging model. */
  readonly options?: Record<string, unknown>;
} = {}) => {
  const requests: JudgeRequest[] = [];
  const replies: string[] = [];
  const aborted: string[] = [];
  const open = new Set<string>();
  const stored = new Map<string, { info: Record<string, unknown>; parts: unknown[] }[]>();
  const messagesOf = (sessionID: string) => {
    const messages = stored.get(sessionID) ?? [];
    stored.set(sessionID, messages);
    return messages;
  };
  let count = 0;
  const unique = (prefix: string): string => `${prefix}_${String(count++).padStart(4, '0')}`;
  const client = {
    session: {
      get: ({ path }: { path: { id: string } }) =>
        Promise.resolve(path.id === 'unreadable' ? {} : { data: { id: path.id, parentID: parents[path.id] } }),
      messages: ({ path }: { path: { id: string } }) => Promise.resolve({ data: structuredClone(messagesOf(path.id)) }),
      create: ({ body }: { body: { parentID: string } }) => {
        const id = unique('judge');
        open.add(id);
        return Promise.resolve({ data: { id, parentID: body.parentID } });
      },
      prompt: async ({ path, body }: { path: { id: string }; body: { parts: Part[] } }) => {
        requests.push({ sessionID: path.id, prompt: body.parts.map(({ text = '' }) => text).join(''), body });
        return { data: { parts: [{ type: 'text', text: typeof answer === 'string' ? answer : await answer() }] } };
      },
      abort: ({ path }: { path: { id: string } }) => Promise.resolve(aborted.push(path.id)),
      delete: ({ path }: { path: { id: string } }) => Promise.resolve(open.delete(path.id)),
    },
    postSessionIdPermissionsPermissionId: ({
      path,
      body,
    }: {
      path: { permissionID: string };
      body: { response: string };
    }) => Promise.resolve(isReplyLost ? {} : { data: replies.push(`${path.permissionID}: ${body.response}`) > 0 }),
  };
  const hooks = await plugin.server({ client, directory } as unknown as PluginInput, options);
  let last = 0;
  /** The time, which grows with each call. It waits for that, because the plugin compares it with the real time. */
  const now = (): number => {
    const previous = last;
    while (last <= previous) {
      last = Date.now();
    }
    return last;
  };
  const emit = async (type: string, properties: Record<string, unknown> = {}): Promise<void> => {
    now();
    const event = { type, properties: { sessionID: 'session', ...properties } };
    await hooks.event?.({ event } as unknown as HookInput<'event'>[0]);
  };

  const store = (role: string, parts: unknown[], info: Record<string, unknown> = {}, sessionID = 'session') => {
    const id = unique('msg');
    messagesOf(sessionID).push({ info: { id, role, time: { created: now() }, ...info }, parts });
    return id;
  };

  let latest = '';
  /** Starts a tool call. */
  const begin = async (tool: string, args: unknown, sessionID = 'session') => {
    const callID = unique('call');
    const output = { args };
    const part: Record<string, unknown> = {
      type: 'tool',
      tool,
      callID,
      state: { status: 'running', input: args, time: { start: now() } },
    };
    const messageID = store('assistant', [part], {}, sessionID);
    now();
    await hooks['tool.execute.before']?.({ tool, sessionID, callID }, output);
    return {
      output,
      /** Asks for a permission. The result tells whether the plugin approved the request. */
      ask: async (permission: string, patterns: string[]): Promise<boolean> => {
        const id = unique('request');
        latest = id;
        const call = { messageID, callID };
        await emit('permission.asked', { id, sessionID, permission, patterns, metadata: {}, always: [], tool: call });
        const isApproved = replies.includes(`${id}: once`);
        if (isApproved) {
          await emit('permission.replied', { sessionID, requestID: id, reply: 'once' });
        }
        return isApproved;
      },
      end: async (state: Record<string, unknown> = { status: 'completed', metadata: {} }) => {
        const { start } = (part.state as { time: { start: number } }).time;
        part.state = { input: args, time: { start, end: now() }, ...state };
        // Kilo calls the hook only for a call that succeeded.
        if (state.status === 'completed') {
          await hooks['tool.execute.after']?.(
            { tool, sessionID, callID, args },
            { title: '', output: '', metadata: undefined },
          );
        } else {
          await emit('message.part.updated', { part: { ...part, sessionID } });
        }
      },
    };
  };

  return {
    hooks,
    requests,
    replies,
    aborted,
    open,
    emit,
    store,
    begin,
    /** The user's reply to the latest request of a tool call in the session `session`. */
    reply: (reply: string) => emit('permission.replied', { requestID: latest, reply }),
    /** Sends a message of the user. */
    say: async (text: string, { sessionID = 'session', parts = [{ type: 'text', text }] as Part[] } = {}) => {
      const id = unique('msg');
      const message = { id };
      await hooks['chat.message']?.({ sessionID }, { message, parts } as unknown as HookInput<'chat.message'>[1]);
      store('user', parts, { id }, sessionID);
      return id;
    },
    /** Adds text that the agent wrote. */
    write: (text: string) => {
      const start = now();
      return store('assistant', [{ type: 'text', text, time: { start, end: start } }]);
    },
    /** Adds a tool call that has ended and that needed no approval. */
    did: async (tool: string, args: unknown, state?: Record<string, unknown>) => (await begin(tool, args)).end(state),
    /** Runs a tool call that asks once. The result tells whether the plugin approved the request. */
    act: async ({ tool = 'bash', args, permission = tool, sessionID, patterns }: Call): Promise<boolean> => {
      const { command } = args as { command?: string };
      const call = await begin(tool, args, sessionID);
      const isApproved = await call.ask(permission, patterns ?? (command === undefined ? [] : [command]));
      await call.end();
      return isApproved;
    },
  };
};
