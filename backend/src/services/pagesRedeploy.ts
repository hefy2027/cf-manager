// Pages 配置型重新部署策略：
// - Git 集成项目：retry 最新 deployment 即可生成新部署记录（CF 只允许
//   retry 构建型部署，Direct Upload 会报 8000055）。
// - Direct Upload 项目：retry/rollback 都不可用，只能重新上传文件；
//   用上次经本面板部署时缓存的 zip 重新部署。
// - 没有缓存 zip：无法自动重新部署，提示用户上传 zip 部署一次。
export type PagesRedeployStrategy = 'retry' | 'cached-zip' | 'need-zip';

export function decidePagesRedeploy(sourceType: string | undefined, hasCachedZip: boolean): PagesRedeployStrategy {
  if (sourceType === 'github' || sourceType === 'gitlab' || sourceType === 'git') return 'retry';
  return hasCachedZip ? 'cached-zip' : 'need-zip';
}

// 缓存 zip 大小上限：D1/SQLite 单行不宜过大，超限不缓存（重新部署时提示上传 zip）
export const PAGES_ZIP_CACHE_MAX_BYTES = 1500 * 1024;
