import { expect, it } from 'vitest';
import { intentForm, intentKey, intentResolved } from './dice-intent';
it.each([['ok',true],['refused',true],['conflict',true],['pre_refused',false],['unknown',false]] as const)('classifies %s', (status, expected) => expect(intentResolved(status)).toBe(expected));
it('reconstructs exactly the frozen request and scopes storage to actor, story, turn and form', () => {
  const intent = { form: 'free' as const, requestId: 'id', values: { notation: '1d6', entityId: '' } };
  expect([...intentForm(intent).entries()]).toEqual([['notation','1d6'],['entityId',''],['requestId','id']]);
  expect(intentKey('u','s','t','free')).not.toBe(intentKey('u','s','t','check'));
});
