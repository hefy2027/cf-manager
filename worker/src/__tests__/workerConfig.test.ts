import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/cfApi', () => ({
  cfFetch: vi.fn(async () => ({ success: true })),
  cfFetchRaw: vi.fn(),
  CfApiError: class CfApiError extends Error {
    status: number;
    constructor(status: number, body: string) {
      super(body);
      this.status = status;
    }
  },
}));

vi.mock('../services/assetsDeploy', () => ({
  deployWorker: vi.fn(async () => undefined),
}));

import { cfFetchRaw } from '../services/cfApi';
import { deployWorker } from '../services/assetsDeploy';
import { applyWorkerConfigDiff } from '../services/workerConfig';

const account = { id: 1, account_id: 'account-1', name: 'test' } as any;

function workerResponse(): Response {
  const boundary = 'test-boundary';
  const metadata = {
    compatibility_date: '2025-01-01',
    compatibility_flags: ['nodejs_compat'],
    bindings: [
      { type: 'plain_text', name: 'FOO', text: 'bar' },
      { type: 'secret_text', name: 'TOKEN' },
      { type: 'kv_namespace', name: 'CACHE', namespace_id: 'kv-1' },
      { type: 'assets', name: 'ASSETS' },
    ],
  };
  const body = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="metadata"',
    'Content-Type: application/json',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Disposition: form-data; name="worker.js"; filename="worker.js"',
    'Content-Type: application/javascript+module',
    '',
    'export default { fetch() { return new Response("old") } }',
    `--${boundary}--`,
    '',
  ].join('\r\n');
  return new Response(body, {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  });
}

describe('applyWorkerConfigDiff：只更新代码', () => {
  beforeEach(() => {
    vi.mocked(cfFetchRaw).mockReset();
    vi.mocked(deployWorker).mockClear();
  });

  it('变量和绑定不变时仍上传新代码，并保留全部现有配置', async () => {
    vi.mocked(cfFetchRaw).mockImplementation(async () => workerResponse());

    await applyWorkerConfigDiff(account, 'key', 'demo', {
      vars: [
        { name: 'FOO', value: 'bar', secret: false, type: 'plain_text' },
        { name: 'TOKEN', value: '', secret: true, type: 'secret_text', keep: true },
      ],
      bindings: [
        { type: 'plain_text', name: 'FOO', text: 'bar' },
        { type: 'kv_namespace', name: 'CACHE', namespace_id: 'kv-1' },
      ],
      scriptContent: 'export default { fetch() { return new Response("new") } }',
    });

    expect(deployWorker).toHaveBeenCalledTimes(1);
    const [, , , content, options] = vi.mocked(deployWorker).mock.calls[0];
    expect(new TextDecoder().decode(content)).toContain('"new"');
    expect(options).toMatchObject({
      bindings: [],
      keepAssets: true,
      compatibilityDate: '2025-01-01',
      compatibilityFlags: ['nodejs_compat'],
    });
    expect(options?.keepBindings).toEqual(
      expect.arrayContaining(['plain_text', 'secret_text', 'kv_namespace', 'assets']),
    );
  });

  it('目标 Worker 不存在时报错，不再假成功', async () => {
    vi.mocked(cfFetchRaw).mockResolvedValue(
      new Response(JSON.stringify({ success: false, errors: [{ code: 10007, message: 'not found' }] }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await expect(applyWorkerConfigDiff(account, 'key', 'missing', {
      vars: [],
      bindings: [],
      scriptContent: 'export default {}',
    })).rejects.toThrow('not found');
    expect(deployWorker).not.toHaveBeenCalled();
  });
});
