/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the document management API. */
  readonly VITE_API_BASE_URL: string
  /** Optional client-side upload size cap in MB (default 10). */
  readonly VITE_MAX_UPLOAD_MB?: string
  /** Optional comma-separated override for the Personal minor-head names. */
  readonly VITE_MINOR_HEADS_PERSONAL?: string
  /** Optional comma-separated override for the Professional minor-head departments. */
  readonly VITE_MINOR_HEADS_PROFESSIONAL?: string
}
