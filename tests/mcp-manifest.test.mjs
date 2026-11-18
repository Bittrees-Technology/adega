import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {kioskiTools} from '../lib/mcp.mjs';
import {agentEndpoint} from '../shared/agent-access.mjs';

test('published MCP manifest matches the live tool definitions', () => {
  const {connections:[connection]} = JSON.parse(readFileSync(new URL('../bittrees.tools.json',import.meta.url)));
  const operations = {};
  for (const tool of kioskiTools) (operations[tool.operation] ??= []).push(tool.spec.name);
  assert.equal(connection.endpoint,agentEndpoint);
  assert.equal(connection.setup.authentication,'bearer');
  assert.deepEqual(connection.operations,operations);
  const {rewrites} = JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)));
  const mcpRewrite = rewrites.findIndex(rewrite=>rewrite.source===new URL(agentEndpoint).pathname);
  // The generic rewrite appends a captured query parameter, which the MCP route rejects.
  assert.ok(mcpRewrite>=0 && mcpRewrite<rewrites.findIndex(rewrite=>rewrite.source==='/api/:path*'));
});
