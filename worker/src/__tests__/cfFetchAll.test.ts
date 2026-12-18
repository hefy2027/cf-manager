import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../services/encryption', () => ({
  decrypt: vi.fn(async (v: string) => v),
  DecryptError: class extends Error {},
}));

import { cfFetchAll } from '../services/cfApi';

const account: any = { id: 1, name: 'test', auth_type: 'token', api_token: 'tok', account_id: 'acc' };

function pageResponse(items: string[], page: number, totalPages: number) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      result: items.map((name) => ({ name })),
      result_info: { page, per_page: 10, total_pages: totalPages, total_count: 25 },
    }),
    text: async () => '',
  };
}

describe('cfFetchAll 分页', () => {
  const urls: string[] = [];

  beforeEach(() => {
    urls.length = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(url);
      const page = Number(new URL(url).searchParams.get('page'));
      if (page === 1) return pageResponse(Array.from({ length: 10 }, (_, i) => `p${i}`), 1, 3);
      if (page === 2) return pageResponse(Array.from({ length: 10 }, (_, i) => `p${10 + i}`), 2, 3);
      return pageResponse(Array.from({ length: 5 }, (_, i) => `p${20 + i}`), 3, 3);
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('perPage=0 时不带 per_page 并逐页拉完（Pages 项目列表接口拒绝 per_page）', async () => {
    const all = await cfFetchAll<any>(account, '/accounts/acc/pages/projects', 'key', 0);
    expect(all).toHaveLength(25);
    expect(urls).toHaveLength(3);
    for (const u of urls) expect(u).not.toContain('per_page');
    expect(urls[0]).toContain('page=1');
    expect(urls[2]).toContain('page=3');
  });

  it('默认带 per_page 逐页拉完', async () => {
    const all = await cfFetchAll<any>(account, '/zones', 'key', 50);
    expect(all).toHaveLength(25);
    for (const u of urls) expect(u).toContain('per_page=50');
  });
});
