// A stdio MCP server for native tests. It offers one tool, named by the first argument, that returns a fixed text.
import { createInterface } from 'node:readline';

const tool = process.argv[2] ?? 'fixture_tool';
const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const results = {
  initialize: () => ({
    protocolVersion: '2025-06-18',
    capabilities: { tools: {} },
    serverInfo: { name: 'native-fixture', version: '1.0.0' },
  }),
  ping: () => ({}),
  'tools/list': () => ({
    tools: [{ name: tool, description: 'Native test tool.', inputSchema: { type: 'object', properties: {} } }],
  }),
  'tools/call': () => ({ content: [{ type: 'text', text: `synthetic-mcp-result ${tool}` }] }),
};

createInterface({ input: process.stdin }).on('line', (line) => {
  if (line.trim() === '') {
    return;
  }
  const message = JSON.parse(line);
  if (message.id === undefined) {
    return;
  }
  const result = results[message.method];
  send(
    result === undefined
      ? { id: message.id, error: { code: -32601, message: `Unsupported method ${message.method}` } }
      : { id: message.id, result: result() },
  );
});
