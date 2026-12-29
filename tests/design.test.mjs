import assert from 'node:assert/strict';
import test from 'node:test';
import { cutListFor, designProblems, parseDesignRequest, runDesign } from '../server/src/design.ts';
import { handle } from '../server/src/app.ts';
import { quoteOrder } from '../app/lib/steel-price.ts';

// A simple gate leaf, 3000 x 2000, frame in 50x50 tube, 5 vertical infill bars in 20x20 tube.
const gate = {
  title: 'Swing gate, 3m', summary: 'A welded gate.', assumptions: ['Frame in 50 x 50 tube'], units: 2, needsEngineer: false, engineerReason: '',
  members: [
    { label: 'Frame top', sectionId: 'tube-50x50x2', from: [0, 2000, 0], to: [3000, 2000, 0], ends: 'mitre-both', holes: 0 },
    { label: 'Frame bottom', sectionId: 'tube-50x50x2', from: [0, 0, 0], to: [3000, 0, 0], ends: 'mitre-both', holes: 0 },
    { label: 'Frame side', sectionId: 'tube-50x50x2', from: [0, 0, 0], to: [0, 2000, 0], ends: 'mitre-both', holes: 2 },
    { label: 'Frame side', sectionId: 'tube-50x50x2', from: [3000, 0, 0], to: [3000, 2000, 0], ends: 'mitre-both', holes: 2 },
    ...[500, 1000, 1500, 2000, 2500].map((x) => ({ label: 'Infill bar', sectionId: 'tube-20x20x1.5', from: [x, 0, 0], to: [x, 2000, 0], ends: 'square', holes: 0 })),
  ],
  plates: [{ label: 'Lock plate', thickness: 3, plane: 'xy', origin: [2850, 900, 0], width: 150, height: 200, holes: 4, holeDiameter: 10, bends: 0 }],
};

const reply = (name, input) => ({ content: [{ type: 'tool_use', id: `tu_${name}`, name, input }] });

test('identical pieces are grouped and multiplied by the number of units', () => {
  const { design } = designProblems(gate);
  const list = cutListFor(design);
  const top = list.find((item) => item.label.includes('Frame top'));
  assert.equal(top.line.length, 3000);
  assert.equal(top.line.quantity, 4); // top and bottom are the same piece, 2 gates
  const sides = list.find((item) => item.label === 'Frame side');
  assert.equal(sides.line.quantity, 4);
  assert.equal(sides.line.holes, 2);
  const infill = list.find((item) => item.label === 'Infill bar');
  assert.equal(infill.line.quantity, 10);
  const plate = list.find((item) => item.label === 'Lock plate');
  assert.deepEqual([plate.line.width, plate.line.length, plate.line.quantity], [150, 200, 2]);
});

test('the price comes from the steel engine, not from Claude', async () => {
  const result = await runDesign({ turns: [{ role: 'user', text: 'Two gates 3m wide' }] }, async () => reply('present_design', gate), 'model');
  assert.equal(result.kind, 'design');
  const { design } = designProblems(gate);
  const expected = quoteOrder(cutListFor(design).map((item) => item.line), { primer: false, delivery: 'collect' }, new Date()).total;
  assert.equal(result.total, expected);
  assert.equal(result.parts.reduce((sum, part) => sum + part.price, 0) + 0 <= result.total, true);
});

test('a design with stock Qutlas does not carry goes back to Claude to fix', async () => {
  const bodies = [];
  const broken = { ...gate, members: [{ ...gate.members[0], sectionId: 'tube-45x45x9' }, { ...gate.members[1], to: [7000, 0, 0] }] };
  const result = await runDesign({ turns: [{ role: 'user', text: 'A gate' }] }, async (body) => {
    bodies.push(structuredClone(body));
    return reply('present_design', bodies.length === 1 ? broken : gate);
  }, 'model');
  assert.equal(result.kind, 'design');
  assert.equal(bodies.length, 2);
  const feedback = bodies[1].messages.at(-1).content[0];
  assert.equal(feedback.type, 'tool_result');
  assert.match(feedback.content, /unknown section tube-45x45x9/);
  assert.match(feedback.content, /longer than a 6000mm bar/);
});

test('questions and hand-offs reach the customer as they are', async () => {
  const question = await runDesign({ turns: [{ role: 'user', text: 'A gate' }] }, async () => reply('ask_customer', { question: 'How wide is the opening?', options: ['3m', '4m', '5m'] }), 'model');
  assert.deepEqual(question, { kind: 'question', question: 'How wide is the opening?', options: ['3m', '4m', '5m'] });
  const refer = await runDesign({ turns: [{ role: 'user', text: 'A granite top' }] }, async () => reply('refer_to_team', { message: 'Our team will price the granite.' }), 'model');
  assert.equal(refer.kind, 'refer');
});

test('it gives up after three broken designs and hands over to the team', async () => {
  let calls = 0;
  const result = await runDesign({ turns: [{ role: 'user', text: 'x' }] }, async () => { calls += 1; return reply('present_design', { ...gate, members: [], plates: [] }); }, 'model');
  assert.equal(calls, 3);
  assert.equal(result.kind, 'refer');
});

test('design requests are checked before anything is sent to Claude', () => {
  assert.equal(parseDesignRequest({ turns: [] }), null);
  assert.equal(parseDesignRequest({ turns: [{ role: 'assistant', text: 'hi' }] }), null);
  assert.equal(parseDesignRequest({ turns: [{ role: 'user', text: 'a' }, { role: 'user', text: 'b' }] }), null);
  assert.equal(parseDesignRequest({ turns: [{ role: 'user', text: 'a' }], image: { mediaType: 'image/gif', data: 'x' } }), null);
  assert.ok(parseDesignRequest({ turns: [{ role: 'user', text: 'a gate' }, { role: 'assistant', text: '{}' }, { role: 'user', text: 'make it 4m' }] }));
});

test('the design route calls Claude with the server key and returns a priced design', async () => {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return Response.json(reply('present_design', gate));
  };
  const request = new Request('https://api.qutlas.com/api/design', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://qutlas.com' }, body: JSON.stringify({ turns: [{ role: 'user', text: 'Two gates 3m wide' }] }) });
  const env = { ONLINE_PRICES: 'on', ANTHROPIC_API_KEY: 'sk-ant-test', ANTHROPIC_MODEL: 'claude-sonnet-5-5', ALLOWED_ORIGINS: 'https://qutlas.com' };
  const response = await handle(request, env);
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.kind, 'design');
  assert.equal(sent[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent[0].headers['x-api-key'], 'sk-ant-test');
  assert.equal(sent[0].body.model, 'claude-sonnet-5-5');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://qutlas.com');

  const off = await handle(new Request('https://api.qutlas.com/api/design', { method: 'POST', body: '{}' }), { ONLINE_PRICES: 'on' });
  assert.equal(off.status, 503);
  const limited = await handle(new Request('https://api.qutlas.com/api/design', { method: 'POST', body: '{}' }), { ...env, DESIGN_LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal(limited.status, 429);
});
