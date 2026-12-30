import { describe, expect, it } from 'vitest';

import { findBroken, marker, planAlert } from '../scripts/alert_scanners.js';

describe('scanner alerts', () => {
  const doc = (saunaName, sessions, errors = []) => ({ saunaName, periods: [{ sessions }], errors });

  it('reports saunas with no sessions or no output', () => {
    const broken = findBroken(['A', 'B', 'C'], [doc('A', [{}]), doc('B', [], [{ message: 'boom\nlog' }])]);
    expect(broken).toEqual([
      { name: 'B', reason: 'boom' },
      { name: 'C', reason: 'no output (the run stopped before it finished)' },
    ]);
  });

  it('never reports excluded saunas', () => {
    expect(findBroken(['Sunnd Sauna'], [doc('Sunnd Sauna', [])])).toEqual([]);
  });

  it('only acts when the broken list changes', () => {
    const b = [{ name: 'B' }];
    expect(planAlert(b, undefined)).toBe('open');
    expect(planAlert(b, { body: marker(b) })).toBe('none');
    expect(planAlert([...b, { name: 'C' }], { body: marker(b) })).toBe('update');
    expect(planAlert([], { body: marker(b) })).toBe('close');
    expect(planAlert([], undefined)).toBe('none');
  });
});
