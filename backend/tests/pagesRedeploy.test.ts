import { describe, expect, it } from 'vitest';
import { decidePagesRedeploy } from '../src/services/pagesRedeploy';

describe('decidePagesRedeploy', () => {
  it('git-integrated projects retry the latest deployment', () => {
    expect(decidePagesRedeploy('github', false)).toBe('retry');
    expect(decidePagesRedeploy('gitlab', true)).toBe('retry');
  });
  it('direct upload projects redeploy the cached zip', () => {
    expect(decidePagesRedeploy(undefined, true)).toBe('cached-zip');
  });
  it('direct upload without cache needs a zip upload first', () => {
    expect(decidePagesRedeploy(undefined, false)).toBe('need-zip');
  });
});
