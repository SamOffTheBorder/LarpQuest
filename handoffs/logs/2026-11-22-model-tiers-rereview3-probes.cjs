const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../..');
const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
const ts = webRequire('typescript');
function evaluate(relative, overrides = {}) {
  const filename = path.join(root, relative);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  }}).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((id) => id in overrides ? overrides[id] : webRequire(id), mod, mod.exports);
  return mod.exports;
}
const roles = evaluate('apps/web/src/lib/ai/roles.ts');
let hookValues = [], cursor = 0;
const fakeReact = { useState(initial) {
  const index = cursor++;
  if (!(index in hookValues)) hookValues[index] = initial;
  return [hookValues[index], value => { hookValues[index] = value; }];
}};
const { RoleModelPicker } = evaluate('apps/web/src/app/stories/[storyId]/role-model-picker.tsx', {
  react: fakeReact, '@/components/ui/input': { Input: 'input' },
  '@/lib/ai/model-labels': { isLikelyUncensoredModel: () => false, labelModel: x => x },
  '@/lib/ai/roles': roles,
});
function hidden(node) {
  if (!node || typeof node !== 'object') return undefined;
  if (node.type === 'input' && node.props.type === 'hidden') return node.props.value;
  for (const child of [node.props?.children].flat(Infinity)) {
    const found = hidden(child); if (found !== undefined) return found;
  }
}
function pickerSubmitted(committed, pending) {
  // Initialize the real picker from its original committed props, then replay
  // its custom-input hook state as if onChange had set the pending value.
  hookValues = []; cursor = 0;
  RoleModelPicker({ role: 'probe', label: 'probe', current: committed, effectiveModel: 'default', freeModels: [], localModels: [] });
  hookValues = ['', pending ?? '', true]; cursor = 0;
  return hidden(RoleModelPicker({ role: 'probe', label: 'probe', current: committed, effectiveModel: 'default', freeModels: [], localModels: [] }));
}
function freshPicker(value) {
  hookValues = []; cursor = 0;
  return hidden(RoleModelPicker({ role: 'probe', label: 'probe', current: value, effectiveModel: 'default', freeModels: [], localModels: [] }));
}
function check(state, committed) {
  const next = roles.reconcileModelFormState(state, committed);
  for (const role of roles.MODEL_ROLES) {
    const changed = (state.committed[role] ?? '') !== (committed[role] ?? '');
    const submitted = changed ? freshPicker(committed[role]) : pickerSubmitted(state.committed[role], state.explicit[role]);
    assert.equal(next.explicit[role] ?? '', submitted, role);
  }
  for (const tier of Object.keys(roles.MODEL_TIER_ROLES)) {
    const changed = (state.committed.tiers?.[tier] ?? '') !== (committed.tiers?.[tier] ?? '');
    const submitted = changed ? freshPicker(committed.tiers?.[tier]) : pickerSubmitted(state.committed.tiers?.[tier], state.tiers[tier]);
    assert.equal(next.tiers[tier] ?? '', submitted, tier);
    assert.equal(roles.countTierOverrides(tier, next.explicit), roles.MODEL_TIER_ROLES[tier].filter(r => next.explicit[r]?.trim()).length);
  }
  return next;
}
const initial = { narrator: 'saved/A' };
const pending = { committed: initial, explicit: { narrator: 'saved/A', validator: 'pending/B' }, tiers: { author: 'pending/C' } };
const first = check(pending, { narrator: 'saved/D' });
assert.equal(first.explicit.validator, 'pending/B');
assert.equal(first.tiers.author, 'pending/C');
assert.equal(roles.resolveInheritedModel('researcher', { ...first.explicit, tiers: first.tiers }), 'pending/C');
console.log('PASS Re-review 2 narrator-only refresh: pending validator/author retained; actual hidden inputs agree.');
const second = check(first, { narrator: 'saved/D', extractor: 'saved/E' });
assert.equal(second.explicit.validator, 'pending/B');
assert.equal(second.tiers.author, 'pending/C');
assert.equal(roles.reconcileModelFormState(second, { extractor: 'saved/E', narrator: 'saved/D' }), second);
console.log('PASS two sequential partial refreshes plus equal-value refresh.');
let cases = 0;
for (const role of roles.MODEL_ROLES) {
  for (const target of ['pending/target', undefined, 'server/new']) {
    const saved = { [role]: 'saved/old' };
    const state = { committed: saved, explicit: { [role]: 'pending/target' }, tiers: { author: 'pending/author' } };
    const next = check(state, target === undefined ? {} : { [role]: target });
    assert.equal(next.explicit[role], target);
    cases++;
  }
}
for (const tier of Object.keys(roles.MODEL_TIER_ROLES)) {
  for (const target of ['pending/target', undefined, 'server/new']) {
    const role = roles.MODEL_TIER_ROLES[tier][0];
    const saved = { tiers: { [tier]: 'saved/old' } };
    const next = check({ committed: saved, explicit: { [role]: 'pending/role' }, tiers: { [tier]: 'pending/target' } }, target === undefined ? {} : { tiers: { [tier]: target } });
    assert.equal(next.tiers[tier], target);
    assert.equal(next.explicit[role], 'pending/role');
    assert.equal(roles.countTierOverrides(tier, next.explicit), 1);
    cases++;
  }
}
console.log(`PASS ${cases} role/tier cases: commits equal to pending, server clears, new values; pending role survives its tier commit.`);
// Run the actual checked-in reconciliation test bodies with the former reset
// behavior injected into the module exports, without editing any source.
const mutant = { ...roles, reconcileModelFormState(state, committed) {
  const fields = [...roles.MODEL_ROLES];
  const changed = fields.some(r => (state.committed[r] ?? '') !== (committed[r] ?? '')) ||
    Object.keys(roles.MODEL_TIER_ROLES).some(t => (state.committed.tiers?.[t] ?? '') !== (committed.tiers?.[t] ?? '')) ||
    state.committed.defaults_version !== committed.defaults_version;
  return changed ? { committed, explicit: committed, tiers: committed.tiers ?? {} } : state;
}};
const tests = [];
const it = (name, fn) => { if (/retains unrelated pending|drops pending edits|reconciles counts/.test(name)) tests.push({ name, fn }); };
it.each = () => () => {};
const describe = (_name, fn) => fn();
evaluate('apps/web/src/lib/ai/roles.test.ts', {
  './roles': mutant,
  vitest: { describe, it, expect: actual => ({ toBe: expected => assert.equal(actual, expected), toEqual: expected => assert.deepEqual(actual, expected) }) },
});
let failed = 0;
for (const test of tests) {
  try { test.fn(); console.log(`MUTANT SURVIVED: ${test.name}`); }
  catch (error) { failed++; console.log(`MUTANT REJECTED: ${test.name}: ${error.message}`); }
}
assert.equal(tests.length, 3);
assert.equal(failed, 1);
console.log('PASS actual new partial-refresh regression rejects whole-form reset; all-fields-change and scoped-clear tests alone do not.');
