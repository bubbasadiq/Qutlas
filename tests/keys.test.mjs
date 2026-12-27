// Every key does one thing.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve: (name, context, next) => { try { return next(name, context); } catch (error) { if (/^\.\.?\//.test(name)) return next(`${name}.ts`, context); throw error; } } });
const { everyCommand } = await import('../app/draw/commands.ts');

test('every command has words and a key, and no key is used twice', () => {
  const nothing = () => {};
  const all = everyCommand({ unit: 'mm', view: 'front', tool: 'select', own: true, edits: {}, ids: [], change: nothing, choose: nothing, act: nothing });
  assert.ok(all.length > 120, `${all.length} commands`);
  const seen = new Map();
  for (const { id, words, key } of all) {
    assert.ok(words && !/undefined|NaN/.test(words), id);
    assert.ok(key || id === 'remove', `${id} has no key`);
    const same = seen.get(key);
    if (key && key !== 'Delete') assert.equal(same, undefined, `${key} is both ${same} and ${id}`);
    seen.set(key, id);
  }
});

test('every tool on the right is a command', async () => {
  const { toolGroups } = await import('../app/draw/tool-list.ts');
  const nothing = () => {};
  const ids = new Set(everyCommand({ unit: 'mm', view: 'front', tool: 'select', own: true, edits: {}, ids: [], change: nothing, choose: nothing, act: nothing }).map((one) => one.id));
  const tools = toolGroups.flatMap((group) => group.tools);
  assert.ok(tools.length > 110, `${tools.length} tools`);
  for (const [id] of tools) assert.ok(ids.has(id), `${id} is not a command`);
  for (const group of toolGroups) assert.equal(new Set(group.tools.map(([, , name]) => name)).size, group.tools.length, group.name);
});
