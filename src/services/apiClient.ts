import axios from 'axios'
import { env } from '@/config/env'

/**
 * Central Axios instance. Every API call goes through this client so the base
 * URL lives in one place.
 *
 * Phase 2 adds: `token` header injection, normalisation of HTTP-200 /
 * `status: false` errors and 401 handling (see API_INTEGRATION_DOCUMENTATION.md).
 *
 * NOTE: no default Content-Type is set on purpose. Axios derives it from the
 * body, which keeps multipart uploads working (the browser must generate the
 * boundary itself).
 */
export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 30_000,
  headers: { Accept: 'application/json' },
})
