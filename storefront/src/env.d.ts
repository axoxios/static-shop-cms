/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly WORKER_API_URL?: string;
  readonly BUILD_API_KEY?: string;
  readonly SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
