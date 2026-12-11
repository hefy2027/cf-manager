import { describe, expect, it } from 'vitest';
import { buildPagesConfigsFromInput } from '../src/services/bindings';

describe('buildPagesConfigsFromInput', () => {
  it('omits keep secrets so PATCH merge preserves them, and nulls removed vars', () => {
    const configs = buildPagesConfigsFromInput(
      [
        { name: 'KEEP_SECRET', value: '', secret: true, keep: true },
        { name: 'PLAIN', value: 'v', secret: false },
      ],
      [],
      ['KEEP_SECRET', 'PLAIN', 'REMOVED'],
    );
    expect(configs?.production.env_vars).toEqual({
      PLAIN: { value: 'v', type: 'plain_text' },
      REMOVED: null,
    });
    expect(configs?.preview.env_vars.REMOVED).toBeNull();
  });

  it('without existing names, never emits null deletions', () => {
    const configs = buildPagesConfigsFromInput([{ name: 'A', value: '1', secret: false }], []);
    expect(configs?.production.env_vars).toEqual({ A: { value: '1', type: 'plain_text' } });
  });
});
