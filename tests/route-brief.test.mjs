import assert from 'node:assert/strict';
import test from 'node:test';
import { routeBrief } from '../app/lib/route-brief.ts';

test('a request goes to the page for the one material it names', () => {
  assert.equal(routeBrief('A steel gate, 3m wide'), '/materials/steel/made');
  assert.equal(routeBrief('plywood shelves for a shop'), '/materials/wood');
  assert.equal(routeBrief('Granite kitchen top with a sink'), '/materials/granite');
});

test('no material, or more than one, goes to the page that suggests a material', () => {
  assert.equal(routeBrief(''), '/project');
  assert.equal(routeBrief('a goat feeder that will not rust'), '/project');
  assert.equal(routeBrief('steel table with a wooden top'), '/project');
});
