#!/usr/bin/env node

const DEFAULT_API_BASE_URL = 'https://api.cloudflare.com/client/v4';
const REQUEST_TIMEOUT_MS = 30_000;

const SCOPE = Object.freeze({
  user: 'com.cloudflare.api.user',
  account: 'com.cloudflare.api.account',
  zone: 'com.cloudflare.api.account.zone',
  r2Bucket: 'com.cloudflare.edge.r2.bucket',
});

/* Cloudflare permission names change occasionally. Resolve IDs at runtime. */
const PERMISSION_REQUIREMENTS = [
  { key: 'user-details-read', displayName: 'User.User Details:Read', resourceType: 'user', scopes: [SCOPE.user], names: ['User Details Read', 'User Details:Read'] },
  { key: 'account-read', displayName: 'Account.Account:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Account Read'] },
  { key: 'account-analytics-read', displayName: 'Account.Account Analytics:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Account Analytics Read', 'Account Analytics:Read'] },
  { key: 'workers-scripts-read', displayName: 'Account.Workers Scripts:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers Scripts Read', 'Workers Scripts:Read'] },
  { key: 'workers-scripts-write', displayName: 'Account.Workers Scripts:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers Scripts Write', 'Workers Scripts Edit', 'Workers Scripts:Edit'] },
  { key: 'workers-tail-read', displayName: 'Account.Workers Tail:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers Tail Read', 'Workers Tail:Read'] },
  { key: 'workers-kv-metadata-read', displayName: 'Account.Workers KV Storage Metadata:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers KV Storage Metadata Read'] },
  { key: 'workers-kv-read', displayName: 'Account.Workers KV Storage:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers KV Storage Read'] },
  { key: 'workers-kv-write', displayName: 'Account.Workers KV Storage:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers KV Storage Write', 'Workers KV Storage Edit', 'Workers KV Storage:Edit'] },
  { key: 'd1-metadata-read', displayName: 'Account.D1 Metadata:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['D1 Metadata Read'] },
  { key: 'd1-read', displayName: 'Account.D1:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['D1 Read'] },
  { key: 'd1-write', displayName: 'Account.D1:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['D1 Write', 'D1 Edit', 'D1:Edit'] },
  { key: 'r2-metadata-read', displayName: 'Account.Workers R2 Storage Metadata:Read', resourceType: 'account', scopes: [SCOPE.account, SCOPE.r2Bucket], names: ['Workers R2 Storage Metadata Read'] },
  { key: 'r2-read', displayName: 'Account.Workers R2 Storage:Read', resourceType: 'account', scopes: [SCOPE.account, SCOPE.r2Bucket], names: ['Workers R2 Storage Read'] },
  { key: 'r2-write', displayName: 'Account.Workers R2 Storage:Edit', resourceType: 'account', scopes: [SCOPE.account, SCOPE.r2Bucket], names: ['Workers R2 Storage Write', 'Workers R2 Storage Edit', 'Workers R2 Storage:Edit'] },
  { key: 'pages-metadata-read', displayName: 'Account.Cloudflare Pages Metadata:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Pages Metadata Read'] },
  { key: 'pages-read', displayName: 'Account.Cloudflare Pages:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Pages Read'] },
  { key: 'pages-write', displayName: 'Account.Cloudflare Pages:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Pages Write', 'Pages Edit', 'Cloudflare Pages Write', 'Cloudflare Pages Edit'] },
  { key: 'workers-ai-metadata-read', displayName: 'Account.Workers AI Metadata:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers AI Metadata Read'] },
  { key: 'workers-ai-read', displayName: 'Account.Workers AI:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers AI Read'] },
  { key: 'workers-ai-write', displayName: 'Account.Workers AI:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Workers AI Write', 'Workers AI Edit', 'Workers AI:Edit'] },
  { key: 'browser-run-read', displayName: 'Account.Browser Rendering:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Browser Run Read', 'Browser Rendering Read', 'Browser Rendering:Read'] },
  { key: 'browser-run-write', displayName: 'Account.Browser Rendering:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Browser Run Write', 'Browser Run Edit', 'Browser Rendering Write', 'Browser Rendering Edit', 'Browser Rendering:Edit'] },
  { key: 'tunnel-read', displayName: 'Account.Cloudflare Tunnel:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Cloudflare Tunnel Read', 'Cloudflare Tunnel:Read'] },
  { key: 'tunnel-write', displayName: 'Account.Cloudflare Tunnel:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Cloudflare Tunnel Write', 'Cloudflare Tunnel Edit', 'Cloudflare Tunnel:Edit'] },
  { key: 'account-rulesets-read', displayName: 'Account.Rulesets:Read', resourceType: 'account', scopes: [SCOPE.account], names: ['Account Rulesets Read', 'Rulesets Read'] },
  { key: 'account-rulesets-write', displayName: 'Account.Rulesets:Edit', resourceType: 'account', scopes: [SCOPE.account], names: ['Account Rulesets Write', 'Account Rulesets Edit', 'Rulesets Write', 'Rulesets Edit'] },
  { key: 'billing-read', displayName: 'Account.Billing:Read', resourceType: 'account', scopes: [SCOPE.account], optional: true, names: ['Billing Read', 'Billing:Read'] },
  { key: 'zone-zone-read', displayName: 'Zone.Zone:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Zone Read', 'Zone.Zone:Read'] },
  { key: 'zone-read', displayName: 'Zone:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Read'] },
  { key: 'zone-zone-write', displayName: 'Zone.Zone:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Zone Edit', 'Zone Zone Write', 'Zone.Zone:Edit'] },
  { key: 'zone-write', displayName: 'Zone:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Write', 'Zone Edit'] },
  { key: 'zone-dns-edit', displayName: 'Zone.DNS:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone DNS Edit', 'Zone DNS Write', 'Zone.DNS:Edit'] },
  { key: 'dns-read', displayName: 'Zone.DNS:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['DNS Read', 'DNS:Read'] },
  { key: 'dns-write', displayName: 'Zone.DNS:Edit (records)', resourceType: 'zone', scopes: [SCOPE.zone], names: ['DNS Write', 'DNS Edit', 'DNS:Edit'] },
  { key: 'zone-settings-read', displayName: 'Zone.Zone Settings:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Settings Read', 'Zone Settings:Read'] },
  { key: 'zone-settings-write', displayName: 'Zone.Zone Settings:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Settings Write', 'Zone Settings Edit', 'Zone Settings:Edit'] },
  { key: 'cache-purge', displayName: 'Zone.Cache Purge', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Cache Purge'] },
  { key: 'workers-routes-read', displayName: 'Zone.Workers Routes:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Workers Routes Read'] },
  { key: 'workers-routes-write', displayName: 'Zone.Workers Routes:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Workers Routes Write', 'Workers Routes Edit', 'Workers Routes:Edit'] },
  { key: 'origin-read', displayName: 'Zone.Origin Rules:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Origin Read'] },
  { key: 'origin-write', displayName: 'Zone.Origin Rules:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Origin Write', 'Origin Edit'] },
  { key: 'dynamic-redirects-read', displayName: 'Zone.Dynamic URL Redirects:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Dynamic URL Redirects Read'] },
  { key: 'dynamic-redirects-write', displayName: 'Zone.Dynamic URL Redirects:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Dynamic URL Redirects Write', 'Dynamic URL Redirects Edit'] },
  { key: 'single-redirects-read', displayName: 'Zone.Single Redirect:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Mass URL Redirects Read', 'Single Redirect Read'] },
  { key: 'single-redirects-write', displayName: 'Zone.Single Redirect:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Mass URL Redirects Write', 'Mass URL Redirects Edit', 'Single Redirect Write', 'Single Redirect Edit'] },
  { key: 'transform-rules-read', displayName: 'Zone.Transform Rules:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Transform Rules Read', 'Transform Rules Read'] },
  { key: 'transform-rules-write', displayName: 'Zone.Transform Rules:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone Transform Rules Write', 'Zone Transform Rules Edit', 'Transform Rules Write', 'Transform Rules Edit'] },
  { key: 'cache-rules-read', displayName: 'Zone.Cache Rules:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Cache Settings Read', 'Cache Rules Read'] },
  { key: 'cache-rules-write', displayName: 'Zone.Cache Rules:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Cache Settings Write', 'Cache Settings Edit', 'Cache Rules Write', 'Cache Rules Edit'] },
  { key: 'waf-read', displayName: 'Zone.WAF:Read', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone WAF Read', 'WAF Read'] },
  { key: 'waf-write', displayName: 'Zone.WAF:Edit', resourceType: 'zone', scopes: [SCOPE.zone], names: ['Zone WAF Write', 'Zone WAF Edit', 'WAF Write', 'WAF Edit'] },
];

function printHelp() {
  console.log([
    '用法：',
    '  CLOUDFLARE_GLOBAL_KEY=... CLOUDFLARE_EMAIL=... \\',
    '    node scripts/create-cloudflare-token.mjs [选项]',
    '',
    '选项：',
    '  --name <name>              Token 名称，默认 cf-manager',
    '  --account-id <id[,id...]>  限定账号资源，可重复传入。省略时使用全部账号',
    '  --zone-id <id[,id...]>     限定 Zone 资源，可重复传入。省略时使用全部 Zone',
    '  --user-tag <tag>           当前 Cloudflare 用户标识，省略时由 /user 自动获取',
    '  --include-billing          加入 Account.Billing:Read',
    '  --skip-user-details        不加入 User.User Details:Read',
    '  --skip-browser-rendering   不加入 Browser Run / Browser Rendering 权限',
    '  --dry-run                  只列出权限和请求 JSON，不创建 Token',
    '  --yes                      跳过创建前的 CREATE 确认',
    '  --help                     显示此帮助',
    '',
    '认证环境变量：',
    '  API Token：      CLOUDFLARE_API_TOKEN 或 CF_API_TOKEN',
    '  Global API Key： CLOUDFLARE_GLOBAL_KEY 或 CLOUDFLARE_API_KEY',
    '  邮箱：           CLOUDFLARE_EMAIL 或 CF_EMAIL',
    '',
    '创建这个脚本所需的已有凭据必须能够读取权限组并创建 Token。通常是 API Tokens:Read + API Tokens:Write，',
    '或者直接使用 Global API Key + Email。脚本不会把新 Token 写入文件。',
  ].join('\n'));
}

function parseArgs(argv) {
  const options = {
    name: 'cf-manager', accountIds: [], zoneIds: [], userTag: '',
    includeBilling: false, skipUserDetails: false, skipBrowserRendering: false,
    dryRun: false, yes: false, help: false,
  };

  const readValue = (arg, index, optionName) => {
    const equalIndex = arg.indexOf('=');
    if (equalIndex !== -1) return { value: arg.slice(equalIndex + 1), nextIndex: index };
    if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) throw new Error(optionName + ' 需要一个值');
    return { value: argv[index + 1], nextIndex: index + 1 };
  };
  const appendIds = (target, raw, optionName) => {
    const ids = raw.split(',').map((id) => id.trim()).filter(Boolean);
    if (ids.length === 0) throw new Error(optionName + ' 不能为空');
    target.push(...ids);
  };
  const isValueOption = (arg, optionName) => arg === optionName || arg.startsWith(optionName + '=');

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if (arg === '--include-billing') { options.includeBilling = true; continue; }
    if (arg === '--skip-user-details') { options.skipUserDetails = true; continue; }
    if (arg === '--skip-browser-rendering') { options.skipBrowserRendering = true; continue; }
    if (arg === '--dry-run') { options.dryRun = true; continue; }
    if (arg === '--yes') { options.yes = true; continue; }
    if (isValueOption(arg, '--name')) { const p = readValue(arg, index, '--name'); options.name = p.value.trim(); index = p.nextIndex; continue; }
    if (isValueOption(arg, '--account-id')) { const p = readValue(arg, index, '--account-id'); appendIds(options.accountIds, p.value, '--account-id'); index = p.nextIndex; continue; }
    if (isValueOption(arg, '--zone-id')) { const p = readValue(arg, index, '--zone-id'); appendIds(options.zoneIds, p.value, '--zone-id'); index = p.nextIndex; continue; }
    if (isValueOption(arg, '--user-tag')) { const p = readValue(arg, index, '--user-tag'); options.userTag = p.value.trim(); index = p.nextIndex; continue; }
    throw new Error('未知选项：' + arg);
  }
  if (!options.name) throw new Error('--name 不能为空');
  options.accountIds = [...new Set(options.accountIds)];
  options.zoneIds = [...new Set(options.zoneIds)];
  return options;
}

function firstEnv(...names) {
  return names.map((name) => process.env[name]?.trim()).find(Boolean) || '';
}

function getAuthentication() {
  const apiToken = firstEnv('CLOUDFLARE_API_TOKEN', 'CF_API_TOKEN');
  if (apiToken) return { kind: 'API Token', headers: { Authorization: 'Bearer ' + apiToken } };
  const apiKey = firstEnv('CLOUDFLARE_GLOBAL_KEY', 'CLOUDFLARE_API_KEY', 'CF_API_KEY');
  const email = firstEnv('CLOUDFLARE_EMAIL', 'CF_EMAIL');
  if (apiKey && email) return { kind: 'Global API Key + Email', headers: { 'X-Auth-Email': email, 'X-Auth-Key': apiKey } };
  throw new Error('未找到 Cloudflare 凭据。请设置 CLOUDFLARE_API_TOKEN，或同时设置 CLOUDFLARE_GLOBAL_KEY 和 CLOUDFLARE_EMAIL。');
}

function normalizeName(value) {
  return String(value || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function normalizeScopes(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string') return value.split(/[\s,]+/).map((scope) => scope.trim()).filter(Boolean);
  return [];
}

function normalizePermissionGroup(group) {
  const names = [group?.name, group?.meta?.label, group?.meta?.name].filter(Boolean).map(String);
  const scopes = normalizeScopes(group?.scopes ?? group?.meta?.scopes);
  return {
    id: typeof group?.id === 'string' ? group.id : '',
    names,
    normalizedNames: names.map(normalizeName),
    scopes,
    selectable: group?.is_selectable !== false && group?.meta?.is_selectable !== false,
  };
}

function extractPermissionGroups(response) {
  if (Array.isArray(response?.result)) return response.result;
  if (Array.isArray(response?.result?.result)) return response.result.result;
  throw new Error('Cloudflare 返回的权限组格式无法识别');
}

function scopeMatches(group, expectedScopes) {
  return group.scopes.length === 0 || expectedScopes.some((scope) => group.scopes.includes(scope));
}

function findPermissionGroup(requirement, groups) {
  const selectable = groups.filter((group) => group.id && group.selectable && scopeMatches(group, requirement.scopes));
  for (const candidate of requirement.names) {
    const normalizedCandidate = normalizeName(candidate);
    const match = selectable.find((group) => group.normalizedNames.includes(normalizedCandidate));
    if (match) return match;
  }
  return null;
}

function findSimilarGroups(requirement, groups) {
  const needles = requirement.names.map(normalizeName).map((name) => name.split(' '));
  return groups.map((group) => {
    const score = Math.max(...group.normalizedNames.map((name) => {
      const words = new Set(name.split(' '));
      return needles.reduce((best, needle) => Math.max(best, needle.filter((word) => words.has(word)).length), 0);
    }), 0);
    return { group, score };
  }).filter(({ group, score }) => group.id && group.selectable && score >= 2)
    .sort((a, b) => b.score - a.score).slice(0, 5)
    .map(({ group }) => (group.names[0] || '(未命名)') + ' [' + (group.scopes.join(', ') || 'scope 未返回') + ']');
}

function requirementsFor(options) {
  return PERMISSION_REQUIREMENTS.filter((requirement) => {
    if (requirement.key === 'billing-read') return options.includeBilling;
    if (requirement.key === 'user-details-read') return !options.skipUserDetails;
    if (requirement.key === 'browser-run-read' || requirement.key === 'browser-run-write') return !options.skipBrowserRendering;
    return true;
  });
}

function resolvePermissions(requirements, rawGroups) {
  const groups = rawGroups.map(normalizePermissionGroup);
  const selected = [];
  const missing = [];
  for (const requirement of requirements) {
    const group = findPermissionGroup(requirement, groups);
    if (!group) missing.push({ requirement, similar: findSimilarGroups(requirement, groups) });
    else selected.push({ requirement, group });
  }
  return { selected, missing, groups };
}

function buildResources(resourceType, options, userTag) {
  if (resourceType === 'user') {
    if (!userTag) throw new Error('缺少 Cloudflare 用户标识。请使用 --user-tag，或允许脚本调用 /user 自动获取。');
    return { [SCOPE.user + '.' + userTag]: '*' };
  }
  if (resourceType === 'account') {
    if (options.accountIds.length > 0) return Object.fromEntries(options.accountIds.map((id) => [SCOPE.account + '.' + id, '*']));
    return { [SCOPE.account + '.*']: '*' };
  }
  if (resourceType === 'zone') {
    if (options.zoneIds.length > 0) return Object.fromEntries(options.zoneIds.map((id) => [SCOPE.zone + '.' + id, '*']));
    if (options.accountIds.length > 0) return Object.fromEntries(options.accountIds.map((id) => [
      SCOPE.account + '.' + id,
      { [SCOPE.zone + '.*']: '*' },
    ]));
    return { [SCOPE.zone + '.*']: '*' };
  }
  return { [resourceType + '.*']: '*' };
}

function buildPayload(options, selected, userTag) {
  const groupsByResourceType = new Map();
  for (const item of selected) {
    const list = groupsByResourceType.get(item.requirement.resourceType) || [];
    if (!list.some((entry) => entry.group.id === item.group.id)) list.push(item);
    groupsByResourceType.set(item.requirement.resourceType, list);
  }
  const policies = [...groupsByResourceType.entries()].map(([resourceType, entries]) => ({
    effect: 'allow',
    resources: buildResources(resourceType, options, userTag),
    permission_groups: entries.map(({ group }) => ({ id: group.id, name: group.names[0] })),
  }));
  return { name: options.name, policies };
}

function apiErrorMessage(data) {
  const errors = Array.isArray(data?.errors) ? data.errors : [];
  const messages = errors.map((error) => {
    if (typeof error === 'string') return error;
    if (error && typeof error.message === 'string') return error.message;
    return JSON.stringify(error);
  }).filter(Boolean);
  return messages.length > 0 ? messages.join('; ') : 'Cloudflare API 请求失败';
}

async function requestJson(path, authentication, init = {}) {
  const baseUrl = (process.env.CLOUDFLARE_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(baseUrl + path, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...authentication.headers,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok || data?.success === false) throw new Error(response.status + ' ' + response.statusText + ': ' + apiErrorMessage(data));
    return data;
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('Cloudflare API 请求超过 ' + REQUEST_TIMEOUT_MS / 1000 + ' 秒未响应');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function getUserTag(authentication, explicitUserTag) {
  if (explicitUserTag) return explicitUserTag;
  const response = await requestJson('/user', authentication);
  const userTag = response?.result?.id || response?.result?.tag;
  if (!userTag) throw new Error('无法从 /user 响应中读取用户标识，请改用 --user-tag <tag>');
  return userTag;
}

function printPreview(options, selected, payload, authentication) {
  console.log('\n认证方式：' + authentication.kind);
  console.log('Token 名称：' + options.name);
  console.log('权限组：' + selected.length + ' 个');
  for (const item of selected) console.log('  ✓ ' + item.requirement.displayName + ' -> ' + (item.group.names[0] || item.group.id));
  console.log('\n资源范围：');
  for (const policy of payload.policies) console.log('  ' + JSON.stringify(policy.resources));
  console.log('\n请求 JSON：');
  console.log(JSON.stringify(payload, null, 2));
}

function printMissingPermissions(missing) {
  const lines = missing.map(({ requirement, similar }) => {
    const candidateText = similar.length > 0 ? '。相近可选项：' + similar.join('、') : '';
    return '  - ' + requirement.displayName + '（候选：' + requirement.names.join(' / ') + '）' + candidateText;
  });
  throw new Error('当前凭据可用的权限组中缺少以下项目，脚本已停止创建：\n' + lines.join('\n'));
}

async function confirmCreation() {
  if (!process.stdin.isTTY) throw new Error('当前不是交互终端。创建 Token 时请加 --yes，或先使用 --dry-run。');
  const readline = await import('node:readline/promises');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question('\n确认创建 Token？请输入 CREATE：')).trim() === 'CREATE'; }
  finally { rl.close(); }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { printHelp(); return; }
  const authentication = getAuthentication();
  console.log('正在读取 Cloudflare 当前可用的权限组……');
  const permissionResponse = await requestJson('/user/tokens/permission_groups', authentication);
  const resolution = resolvePermissions(requirementsFor(options), extractPermissionGroups(permissionResponse));
  if (resolution.missing.length > 0) printMissingPermissions(resolution.missing);
  const userTag = options.skipUserDetails ? '' : await getUserTag(authentication, options.userTag);
  const payload = buildPayload(options, resolution.selected, userTag);
  printPreview(options, resolution.selected, payload, authentication);
  if (options.dryRun) { console.log('\n已完成 dry-run，没有调用 Token 创建接口。'); return; }
  if (!options.yes && !(await confirmCreation())) { console.log('已取消创建。'); return; }
  console.log('\n正在创建 Token……');
  const response = await requestJson('/user/tokens', authentication, { method: 'POST', body: JSON.stringify(payload) });
  const tokenValue = response?.result?.value;
  if (typeof tokenValue !== 'string' || !tokenValue) throw new Error('Token 已创建，但响应中没有返回 value。请立即到 Cloudflare Dashboard 检查该 Token。');
  console.log('\nToken 创建成功。Cloudflare 只会显示这一次，请立即保存：');
  console.log(tokenValue);
  console.log('\n脚本没有把 Token 写入仓库、.env 或其他文件。');
}

main().catch((error) => {
  console.error('\n错误：' + error.message);
  process.exitCode = 1;
});
