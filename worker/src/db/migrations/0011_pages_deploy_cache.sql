-- Direct Upload Pages 项目无法 retry 部署，缓存上次经面板部署的 zip 以便配置型重新部署
CREATE TABLE IF NOT EXISTS pages_deploy_cache (
  account_id   INTEGER NOT NULL,
  project_name TEXT NOT NULL,
  zip_base64   TEXT NOT NULL,
  updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, project_name)
);
