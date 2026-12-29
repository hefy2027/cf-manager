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

import { cfFetch, cfFetchRaw } from '../services/cfApi';
import { deployWorker } from '../services/assetsDeploy';
import { applyWorkerConfigDiff, getWorkerConfig } from '../services/workerConfig';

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
    vi.mocked(cfFetch).mockReset();
    vi.mocked(cfFetch).mockResolvedValue({ success: true });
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

describe('getWorkerConfig：优先读 settings 接口', () => {
  beforeEach(() => {
    vi.mocked(cfFetch).mockReset();
    vi.mocked(cfFetchRaw).mockReset();
  });

  it('settings 返回明文/机密变量与绑定，不再下载脚本包解析', async () => {
    vi.mocked(cfFetch).mockResolvedValue({
      success: true,
      result: {
        compatibility_date: '2026-06-26',
        compatibility_flags: [],
        bindings: [
          { type: 'plain_text', name: 'EDGE_EVER_AUTH_USERNAME', text: 'adminnote' },
          { type: 'secret_text', name: 'EDGE_EVER_AUTH_PASSWORD' },
          { type: 'd1', name: 'DB', id: 'db-1', database_id: 'db-1' },
          { type: 'assets', name: 'ASSETS' },
          { type: 'durable_object_namespace', name: 'EVENTS', class_name: 'Events', namespace_id: 'ns-1' },
        ],
      },
    });

    const config = await getWorkerConfig(account, 'key', 'edgeever');

    expect(cfFetch).toHaveBeenCalledWith(
      account,
      '/accounts/account-1/workers/scripts/edgeever/settings',
      'key',
    );
    expect(cfFetchRaw).not.toHaveBeenCalled();
    expect(config.vars).toEqual([
      { name: 'EDGE_EVER_AUTH_USERNAME', value: 'adminnote', secret: false, type: 'plain_text' },
      { name: 'EDGE_EVER_AUTH_PASSWORD', value: null, secret: true, type: 'secret_text' },
    ]);
    expect(config.bindings).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'd1', name: 'DB', resourceName: 'db-1' }),
      expect.objectContaining({ type: 'durable_object', name: 'EVENTS', className: 'Events' }),
    ]));
    expect(config.hasAssets).toBe(true);
    expect(config.compatibilityDate).toBe('2026-06-26');
  });

  it('settings 失败时回退到脚本包 metadata 解析', async () => {
    vi.mocked(cfFetch).mockRejectedValue(new Error('settings unavailable'));
    vi.mocked(cfFetchRaw).mockImplementation(async () => workerResponse());

    const config = await getWorkerConfig(account, 'key', 'demo');

    expect(config.vars).toEqual(expect.arrayContaining([
      { name: 'FOO', value: 'bar', secret: false, type: 'plain_text' },
      { name: 'TOKEN', value: null, secret: true, type: 'secret_text' },
    ]));
    expect(config.hasAssets).toBe(true);
  });
});
