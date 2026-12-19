type EnvName = 'WORKER_API_URL' | 'BUILD_API_KEY' | 'SITE_URL';

function readEnv(name: EnvName): string {
  const value = import.meta.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

export function getWorkerApiUrl(): string {
  return readEnv('WORKER_API_URL').replace(/\/+$/g, '');
}

export function getBuildApiKey(): string {
  return readEnv('BUILD_API_KEY');
}

export function getSiteUrl(): string {
  return readEnv('SITE_URL').replace(/\/+$/g, '');
}
