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
  /** Optional: field of a search row holding the document id. */
  readonly VITE_SEARCH_ID_KEY?: string
  /** Optional: field of a search row holding the file name. */
  readonly VITE_SEARCH_FILE_NAME_KEY?: string
  /** Optional: field of a search row holding the file URL (enables real preview/download). */
  readonly VITE_SEARCH_FILE_URL_KEY?: string
  /** Optional: origin used to resolve relative file URLs. */
  readonly VITE_FILE_BASE_URL?: string
  /** Optional: dot path to the token in the validateOTP success body (e.g. data.token). */
  readonly VITE_VALIDATE_OTP_TOKEN_PATH?: string
  /** Optional: "true" offers the AI mode of natural-language search (needs the /api/nl-search function). */
  readonly VITE_NL_SEARCH_LLM?: string
  /** Optional: "false" hides the demo-files option (default "true"). */
  readonly VITE_DEMO_FILES?: string
}
