import type { Account } from '../db/models';
import { describeCfBody, mapCfUpstreamError } from './cfError';
import { decrypt, DecryptError } from './encryption';
import { logger } from './logger';

export class CfApiError extends Error {
  /** Cloudflare 上游真实状态码（仅用于日志 / 诊断，不对外透传） */
  status: number;
  /** 对外返回的状态码：上游 401/403 等一律折算为 502，避免被当成管理端鉴权失败（issue #68） */
  statusCode: number;
  /** 对外返回的错误码，如 CF_PERMISSION_DENIED */
  code: string;
  upstreamStatus: number;
  body: string;
  constructor(status: number, body: string) {
    const mapped = mapCfUpstreamError(status, describeCfBody(body));
    super(mapped.message);
    this.name = 'CfApiError';
    this.status = status;
    this.upstreamStatus = status;
    this.statusCode = mapped.statusCode;
    this.code = mapped.code;
    this.body = body;
  }
}

/** 错误提示里用的账号标识：让用户在几十个账号里知道是哪一个坏了。 */
function accountLabel(account: Account): string {
  return account.name ? `${account.name} (ID ${account.id})` : `ID ${account.id}`;
}

/**
 * 解密账号凭据。解密失败时补上账号标识后继续抛 DecryptError，
 * 让上层（errorHandler / 前端提示）能直接告诉用户「哪个账号、该怎么办」。
 */
async function decryptCredential(value: string, encryptionKey: string, account: Account): Promise<string> {
  try {
    return await decrypt(value, encryptionKey);
  } catch (err) {
    if (err instanceof DecryptError) throw new DecryptError(accountLabel(account), err);
    throw err;
  }
}

export async function getAuthHeaders(account: Account, encryptionKey: string): Promise<Record<string, string>> {
  if (account.auth_type === 'token') {
    if (!account.api_token) throw new Error(`Account ${account.id} missing api_token`);
    const token = await decryptCredential(account.api_token, encryptionKey, account);
    return { Authorization: `Bearer ${token}` };
  }
  if (!account.api_key) throw new Error(`Account ${account.id} missing api_key`);
  if (!account.email) throw new Error(`Account ${account.id} missing email`);
  const apiKey = await decryptCredential(account.api_key, encryptionKey, account);
  return { 'X-Auth-Email': account.email, 'X-Auth-Key': apiKey };
}

const CF_BASE = 'https://api.cloudflare.com/client/v4';

export async function cfFetch<T = any>(
  account: Account,
  path: string,
  encryptionKey: string,
  init?: RequestInit
): Promise<T> {
  const headers = await getAuthHeaders(account, encryptionKey);
  const resp = await fetch(`${CF_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...headers, ...(init?.headers as Record<string, string> || {}) },
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new CfApiError(resp.status, body);
  }
  return resp.json() as Promise<T>;
}

export async function cfFetchRaw(
  account: Account,
  path: string,
  encryptionKey: string,
  init?: RequestInit
): Promise<Response> {
  const headers = await getAuthHeaders(account, encryptionKey);
  return fetch(`${CF_BASE}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> || {}) },
  });
}

export async function cfGraphQL(
  account: Account,
  query: string,
  variables: Record<string, unknown>,
  encryptionKey: string
): Promise<any> {
  const headers = await getAuthHeaders(account, encryptionKey);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  let resp: Response;
  try {
    resp = await fetch(`${CF_BASE}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
  if (!resp.ok) {
    const body = await resp.text();
    throw new CfApiError(resp.status, body);
  }
  const json = await resp.json() as any;
  if (json.errors?.length) {
    const msg = `GraphQL errors for account ${account.id} (${account.name}): ${JSON.stringify(json.errors)}`;
    logger.error('cfApi', msg);
    throw new Error(msg);
  }
  return json;
}

interface CfListResponse<T> {
  result: T[];
  result_info?: { page: number; per_page: number; total_pages: number; total_count: number };
}

// perPage 传 0 表示不带 per_page 参数：Pages 项目列表接口拒绝 per_page
// （400 code 8000024），只认 page，默认每页 10 条，必须逐页拉完。
export async function cfFetchAll<T>(
  account: Account,
  path: string,
  encryptionKey: string,
  perPage = 50
): Promise<T[]> {
  const all: T[] = [];
  let page = 1;
  while (true) {
    const sep = path.includes('?') ? '&' : '?';
    const paging = perPage > 0 ? `page=${page}&per_page=${perPage}` : `page=${page}`;
    const data = await cfFetch<CfListResponse<T>>(account, `${path}${sep}${paging}`, encryptionKey);
    all.push(...(data.result || []));
    if (!data.result_info || page >= data.result_info.total_pages) break;
    page++;
  }
  return all;
}
