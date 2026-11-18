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
});
