/**
 * Acuity LMS Enterprise — Unified Frontend API Client
 * Connects frontend stores and components directly to the production backend.
 */
import { AUTH_SESSION_EXPIRED_EVENT, AUTH_SESSION_KEY, LOGGED_OUT_KEY } from './authConstants.ts';
import { readStoredAuthSession } from './authSession.ts';
import { extractFileMetaFromFormData, useUploadSyncStore } from './uploadSyncStore.ts';
import { getStoredWebLanguage } from '../i18n/config.ts';

export function getApiBaseUrl(): string {
  const env = (import.meta as any)?.env;
  const configuredApiUrl = env?.VITE_API_BASE_URL || env?.VITE_API_URL;

  // Use relative requests by default for Vite proxy and LAN access; honor a configured remote API.
  if (typeof window !== 'undefined') {
    if (configuredApiUrl && !configuredApiUrl.includes('localhost') && !configuredApiUrl.includes('127.0.0.1')) {
      return configuredApiUrl as string;
    }
    return '/api/v1';
  }

  if (configuredApiUrl) {
    return configuredApiUrl as string;
  }
  return 'http://localhost:5000/api/v1';
}

export const API_BASE_URL = getApiBaseUrl();

export function buildFullUrl(endpoint: string): string {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (cleanEndpoint.startsWith('/storage')) {
    const baseOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
    return `${baseOrigin}${cleanEndpoint}`;
  }
  if (cleanEndpoint.startsWith('/api/v1')) {
    if (API_BASE_URL.endsWith('/api/v1')) {
      const basePrefix = API_BASE_URL.slice(0, -7);
      return `${basePrefix}${cleanEndpoint}`;
    }
    return cleanEndpoint;
  }
  return `${API_BASE_URL}${cleanEndpoint}`;
}

export interface ApiResponse<T = any> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    [key: string]: unknown;
  };
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  code: string;
  details?: unknown;
}

export class ApiError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(error: ApiErrorResponse) {
    let displayMessage = error.message;

    // Unpack structured validation details if available
    if (Array.isArray(error.details) && error.details.length > 0) {
      const fieldErrors = (error.details as any[])
        .map((d: any) => (d.message ? `${d.field ? d.field + ': ' : ''}${d.message}` : null))
        .filter(Boolean)
        .join(', ');
      if (fieldErrors) {
        displayMessage = displayMessage ? `${displayMessage} (${fieldErrors})` : fieldErrors;
      }
    }

    if (!displayMessage || displayMessage.trim() === '' || displayMessage === 'API request failed') {
      displayMessage = error.code ? `API Error [${error.code}]` : 'Unable to complete request to backend server.';
    }

    super(displayMessage);
    this.name = 'ApiError';
    this.statusCode = error.statusCode;
    this.code = error.code;
    this.details = error.details;
  }
}

function getStoredAuthSession() {
  return readStoredAuthSession(AUTH_SESSION_KEY);
}

function getStoredToken(): string | null {
  return getStoredAuthSession()?.session.token || null;
}

export function getStoredAccessToken(): string | null {
  return getStoredToken();
}

let refreshInFlight: Promise<string | null> | null = null;
let lastRefreshTerminalFailure = false;

function isMockAuthToken(token: string | null): boolean {
  if (!token) return false;
  return token.startsWith('venilearn-token-') || token.startsWith('demo-') || token.length < 20 || !token.includes('.');
}

function isJwtExpired(token: string | null): boolean {
  if (!token) return true;
  if (isMockAuthToken(token)) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);
    if (typeof payload.exp === 'number') {
      return Date.now() >= (payload.exp * 1000 - 30000);
    }
    return true;
  } catch {
    return true;
  }
}

/**
 * Standard authorized session refresh using HttpOnly cookie or stored refresh session.
 * Never elevates roles or falls back to hardcoded passwords.
 */
async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const refreshPromise = (async (): Promise<string | null> => {
    lastRefreshTerminalFailure = false;
    const storedAuth = getStoredAuthSession();
    if (!storedAuth) {
      lastRefreshTerminalFailure = true;
      return null;
    }
    const { session, storage } = storedAuth;

    try {
      const refreshRes = await fetch(buildFullUrl('/auth/refresh-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(session.refreshToken ? { refreshToken: session.refreshToken } : {}),
      });
      if (!refreshRes.ok) {
        console.warn(`Access-token refresh failed with HTTP ${refreshRes.status}`);
        lastRefreshTerminalFailure = refreshRes.status === 401 || refreshRes.status === 403;
        return null;
      }

      const isJson = refreshRes.headers.get('content-type')?.includes('application/json');
      const body = isJson ? await refreshRes.json() : null;
      const accessToken = body?.success && typeof body.data?.accessToken === 'string'
        ? body.data.accessToken
        : null;
      if (!accessToken) {
        console.warn('Access-token refresh response did not contain an access token');
        lastRefreshTerminalFailure = true;
        return null;
      }

      // Guard against cross-tab cookie collisions: verify the refreshed JWT matches this tab's user & role
      try {
        const parts = accessToken.split('.');
        if (parts.length === 3) {
          const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(atob(base64));
          if (session.userId && payload.userId && payload.userId !== session.userId) {
            console.warn('Refreshed token userId does not match active tab session; ignoring cross-tab token.');
            return null;
          }
        }
      } catch {
        // Ignore decode failure if opaque
      }

      const nextRefreshToken =
        typeof body?.data?.refreshToken === 'string' ? body.data.refreshToken : session.refreshToken;

      storage.setItem(AUTH_SESSION_KEY, JSON.stringify({
        ...session,
        token: accessToken,
        ...(nextRefreshToken ? { refreshToken: nextRefreshToken } : {}),
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      }));
      return accessToken;
    } catch (err) {
      console.warn('Silent refresh-token failed:', err);
      return null;
    }
  })();

  refreshInFlight = refreshPromise;
  try {
    return await refreshPromise;
  } finally {
    if (refreshInFlight === refreshPromise) {
      refreshInFlight = null;
    }
  }
}

function isAuthenticationEndpoint(endpoint: string): boolean {
  const normalized = endpoint.replace(/\/+$/, '');
  return [
    '/auth/login',
    '/auth/register',
    '/auth/refresh-token',
    '/auth/forgot-password',
    '/auth/verify-password-reset-otp',
  ].some((path) => normalized.endsWith(path));
}

function sessionExpiredError(): ApiError {
  return new ApiError({
    success: false,
    statusCode: 401,
    message: 'Your session expired or is no longer valid. Please sign in again.',
    code: 'SESSION_EXPIRED',
  });
}

export function expireStoredSession(): void {
  if (typeof window === 'undefined') return;

  for (const storage of [sessionStorage, localStorage]) {
    try {
      storage.removeItem(AUTH_SESSION_KEY);
      storage.removeItem('venilearn_auth_token');
    } catch (error) {
      console.warn('Unable to clear expired authentication storage:', error);
    }
  }
  try {
    sessionStorage.setItem(LOGGED_OUT_KEY, 'true');
  } catch (error) {
    console.warn('Unable to persist the expired-session state:', error);
  }
  window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
}

async function ensureValidSession(endpoint: string): Promise<void> {
  if (isAuthenticationEndpoint(endpoint)) return;

  const token = getStoredToken();
  if (!token || isMockAuthToken(token) || !isJwtExpired(token)) return;

  if (!(await refreshAccessToken())) {
    if (lastRefreshTerminalFailure) {
      expireStoredSession();
      throw sessionExpiredError();
    }
    throw new ApiError({
      success: false,
      statusCode: 503,
      message: 'Temporary connection issue while refreshing your session. Please retry.',
      code: 'SESSION_REFRESH_TRANSIENT_ERROR',
    });
  }
}

export function hasBackendAccessToken(): boolean {
  const token = getStoredToken();
  return Boolean(token && !isMockAuthToken(token));
}

function getStoredTenantId(): string | null {
  try {
    const authSession = getStoredAuthSession()?.session;
    const token = getStoredToken();
    let jwtTenantId: string | null = null;
    let jwtRole: string | null = null;

    if (token && !isMockAuthToken(token)) {
      const parts = token.split('.');
      if (parts.length === 3) {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(atob(base64));
        if (typeof payload?.tenantId === 'string' && payload.tenantId) {
          jwtTenantId = payload.tenantId;
        }
        if (typeof payload?.role === 'string' && payload.role) {
          jwtRole = payload.role;
        }
      }
    }

    const activeRole = jwtRole || (authSession?.user as any)?.activeRole;
    if (activeRole === 'platform_admin') {
      const override =
        (typeof window !== 'undefined' ? sessionStorage.getItem('venilearn_active_org_id') : null) ||
        localStorage.getItem('venilearn_active_tenant_id');
      return override || jwtTenantId || authSession?.tenantId || authSession?.user?.tenantId || null;
    }

    // Non-platform-admin roles must always match the JWT's tenantId; never send stale storage IDs
    return jwtTenantId || authSession?.tenantId || authSession?.user?.tenantId || null;
  } catch {
    return null;
  }
}

async function request<T = any>(
  endpoint: string,
  options: RequestInit = {},
  authRetry = false
): Promise<ApiResponse<T>> {
  await ensureValidSession(endpoint);
  const url = buildFullUrl(endpoint);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept-Language': getStoredWebLanguage(),
    ...(options.headers as Record<string, string>),
  };

  const token = getStoredToken();
  if (token && (!headers['Authorization'] || authRetry)) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const isAuthRoute = isAuthenticationEndpoint(endpoint);
  const tenantId = getStoredTenantId();
  if (tenantId && !headers['X-Tenant-Id'] && !isAuthRoute) {
    headers['X-Tenant-Id'] = tenantId;
  }

  if (!headers['X-Request-Id'] && !headers['X-Correlation-Id']) {
    headers['X-Request-Id'] = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  }

  // Guard against hanging requests: 60-second client timeout
  const abortController = new AbortController();
  const timeoutMs = 60000;
  const timeoutId = setTimeout(() => {
    abortController.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      signal: options.signal || abortController.signal,
    });
  } catch (fetchErr: any) {
    if (fetchErr.name === 'AbortError') {
      throw new ApiError({
        success: false,
        statusCode: 408,
        message: 'Request timed out after 60 seconds. The server may still be processing your request.',
        code: 'REQUEST_TIMEOUT',
      });
    }
    const isNetworkError =
      fetchErr.name === 'TypeError' ||
      fetchErr.message?.includes('Failed to fetch') ||
      fetchErr.message?.includes('NetworkError');

    if (isNetworkError) {
      const isLocalOrigin =
        typeof window !== 'undefined' &&
        ['localhost', '127.0.0.1'].includes(window.location.hostname);
      throw new ApiError({
        success: false,
        statusCode: 503,
        message: isLocalOrigin
          ? `Cannot connect to LMS backend server (${API_BASE_URL}). Please ensure the backend server is running.`
          : `Unable to reach the LMS server (${API_BASE_URL}). Please check your internet connection or try again shortly.`,
        code: 'BACKEND_OFFLINE',
      });
    }
    throw fetchErr;
  } finally {
    clearTimeout(timeoutId);
  }

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    // Only attempt silent token refresh on 401 Unauthorized (expired token).
    // On 403 Forbidden, NEVER retry with another role or elevate permissions.
    if (response.status === 401 && !authRetry && !isAuthRoute) {
      const refreshedToken = await refreshAccessToken();
      if (refreshedToken) {
        return request<T>(endpoint, options, true);
      }
      if (lastRefreshTerminalFailure) {
        expireStoredSession();
        throw sessionExpiredError();
      }
      throw new ApiError({
        success: false,
        statusCode: 503,
        message: 'Temporary connection issue while refreshing your session. Please retry.',
        code: 'SESSION_REFRESH_TRANSIENT_ERROR',
      });
    }

    if (isJson && body && body.success === false) {
      throw new ApiError(body as ApiErrorResponse);
    }

    const bodyStr = typeof body === 'string' ? body : '';
    const isProxyError =
      bodyStr.includes('ECONNREFUSED') ||
      bodyStr.includes('ECONNRESET') ||
      bodyStr.includes('AggregateError') ||
      response.status === 502 ||
      response.status === 504;

    let friendlyMessage: string;
    if (isProxyError) {
      friendlyMessage = `Cannot connect to LMS backend server (${API_BASE_URL}). Please ensure the backend server is running.`;
    } else if (typeof body === 'string' && body.trim() && !body.includes('<!DOCTYPE')) {
      friendlyMessage = body.trim();
    } else if (body && typeof body === 'object') {
      const b = body as any;
      friendlyMessage = b.message || b.error || (b.details ? JSON.stringify(b.details) : '');
    } else {
      friendlyMessage = `Server returned HTTP ${response.status} ${response.statusText || 'Error'}`.trim();
    }

    if (!friendlyMessage || friendlyMessage === 'API request failed') {
      friendlyMessage = `Server request failed (HTTP ${response.status}). Please check backend console.`;
    }

    throw new ApiError({
      success: false,
      statusCode: response.status,
      message: friendlyMessage,
      code: isProxyError ? 'BACKEND_OFFLINE' : `HTTP_${response.status}`,
    });
  }

  return body as ApiResponse<T>;
}

// In-flight request deduplication map (eliminates identical concurrent requests)
const inFlightRequests = new Map<string, Promise<ApiResponse<any>>>();

// Short-lived in-memory cache for fast page transitions (TTL 3000ms)
const clientCache = new Map<string, { data: ApiResponse<any>; expiresAt: number }>();

export function clearApiClientCache(): void {
  clientCache.clear();
}

function invalidateCacheForEndpoint(endpoint: string): void {
  const clean = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  const resource = clean.split('?')[0].split('/')[0] || '';
  if (!resource) {
    clientCache.clear();
    return;
  }
  for (const key of clientCache.keys()) {
    if (key.includes(resource)) {
      clientCache.delete(key);
    }
  }
}

export const apiClient = {
  get: <T = any>(endpoint: string, headers?: Record<string, string>, cacheTtlMs = 15000): Promise<ApiResponse<T>> => {
    const cacheKey = `GET:${endpoint}:${getStoredToken() || ''}:${getStoredTenantId() || ''}`;

    if (cacheTtlMs > 0) {
      const cached = clientCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return Promise.resolve(cached.data as ApiResponse<T>);
      }
    }

    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey)! as Promise<ApiResponse<T>>;
    }

    const promise = request<T>(endpoint, { method: 'GET', headers })
      .then((res) => {
        if (cacheTtlMs > 0 && res && res.success !== false) {
          if (clientCache.size > 200) {
            const firstKey = clientCache.keys().next().value;
            if (firstKey) clientCache.delete(firstKey);
          }
          clientCache.set(cacheKey, { data: res, expiresAt: Date.now() + cacheTtlMs });
        }
        return res;
      })
      .finally(() => {
        inFlightRequests.delete(cacheKey);
      });

    inFlightRequests.set(cacheKey, promise);
    return promise;
  },

  post: <T = any>(endpoint: string, body?: unknown, headers?: Record<string, string>) => {
    if (body instanceof FormData) {
      return uploadFormDataWithXhr<T>(endpoint, body, headers);
    }
    invalidateCacheForEndpoint(endpoint);
    return request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  },

  put: <T = any>(endpoint: string, body?: unknown, headers?: Record<string, string>) => {
    invalidateCacheForEndpoint(endpoint);
    return request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  },

  patch: <T = any>(endpoint: string, body?: unknown, headers?: Record<string, string>) => {
    invalidateCacheForEndpoint(endpoint);
    return request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  },

  delete: <T = any>(endpoint: string, headers?: Record<string, string>) => {
    invalidateCacheForEndpoint(endpoint);
    return request<T>(endpoint, { method: 'DELETE', headers });
  },

  upload: async <T = any>(endpoint: string, formData: FormData): Promise<ApiResponse<T>> => {
    return uploadFormDataWithXhr<T>(endpoint, formData);
  },

  download: async (endpoint: string, fallbackFilename: string): Promise<void> => {
    const executeFetch = async (): Promise<Response> => {
      const headers: Record<string, string> = {};
      const token = getStoredToken();
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const tenantId = getStoredTenantId();
      if (tenantId) headers['X-Tenant-Id'] = tenantId;

      return fetch(buildFullUrl(endpoint), {
        method: 'GET',
        headers,
        credentials: 'include',
      });
    };

    let response = await executeFetch();
    if (response.status === 401 && !endpoint.includes('/auth/')) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        response = await executeFetch();
      }
    }

    if (!response.ok) {
      let message = `Download failed with HTTP ${response.status}`;
      try {
        const text = await response.text();
        if (text) {
          const parsed = JSON.parse(text);
          if (typeof parsed?.message === 'string' && parsed.message) {
            message = parsed.message;
          }
        }
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(message);
    }

    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
    const filename = match?.[1] ? decodeURIComponent(match[1]) : fallbackFilename;

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  },
};

function isSilentUploadEndpoint(endpoint: string): boolean {
  return (
    endpoint.includes('/proctoring/sessions/') &&
    (endpoint.includes('/video-chunk') || endpoint.includes('/warning-video'))
  );
}

function uploadFormDataWithXhr<T = any>(
  endpoint: string,
  formData: FormData,
  customHeaders?: Record<string, string>,
  hasRetriedAuth = false
): Promise<ApiResponse<T>> {
  invalidateCacheForEndpoint(endpoint);
  const url = buildFullUrl(endpoint);
  const silent = isSilentUploadEndpoint(endpoint);
  const store = useUploadSyncStore.getState();

  const { fileName, fileSize } = extractFileMetaFromFormData(formData);
  const uploadId = silent
    ? null
    : store.startUpload({
        fileName,
        fileSize,
        retryFn: () => uploadFormDataWithXhr<T>(endpoint, formData, customHeaders),
      });

  return new Promise<ApiResponse<T>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;

    const token = getStoredToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    const tenantId = getStoredTenantId();
    if (tenantId) xhr.setRequestHeader('X-Tenant-Id', tenantId);

    if (customHeaders) {
      Object.entries(customHeaders).forEach(([key, value]) => {
        if (key.toLowerCase() !== 'content-type' && value !== undefined) {
          xhr.setRequestHeader(key, value);
        }
      });
    }

    if (uploadId) {
      store.setUploadControls(uploadId, {
        abortFn: () => xhr.abort(),
        retryFn: () => uploadFormDataWithXhr<T>(endpoint, formData, customHeaders),
      });
    }

    xhr.upload.onprogress = (event) => {
      if (uploadId && event.lengthComputable) {
        useUploadSyncStore.getState().updateProgress(uploadId, event.loaded, event.total);
      }
    };

    xhr.onload = async () => {
      if (xhr.status === 401 && !hasRetriedAuth && !endpoint.includes('/auth/')) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          if (uploadId) {
            useUploadSyncStore.getState().completeUpload(uploadId);
          }
          uploadFormDataWithXhr<T>(endpoint, formData, customHeaders, true)
            .then(resolve)
            .catch(reject);
          return;
        }
      }

      const contentType = xhr.getResponseHeader('content-type') || '';
      const isJson = contentType.includes('application/json');
      let body: any = xhr.responseText;

      if (isJson && xhr.responseText) {
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          body = xhr.responseText;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (uploadId) {
          useUploadSyncStore.getState().completeUpload(uploadId);
        }
        resolve(body as ApiResponse<T>);
        return;
      }

      const errorMessage =
        (isJson && body && typeof body.message === 'string' && body.message) ||
        (typeof body === 'string' && body.trim() ? body : xhr.statusText || 'Upload failed');

      if (uploadId) {
        useUploadSyncStore.getState().failUpload(uploadId, errorMessage);
      }

      if (isJson && body && body.success === false) {
        reject(new ApiError(body as ApiErrorResponse));
        return;
      }

      reject(
        new ApiError({
          success: false,
          statusCode: xhr.status,
          message: errorMessage,
          code: `HTTP_${xhr.status}`,
        })
      );
    };

    xhr.onerror = () => {
      const msg = 'Network error while uploading file';
      if (uploadId) {
        useUploadSyncStore.getState().failUpload(uploadId, msg);
      }
      reject(
        new ApiError({
          success: false,
          statusCode: 0,
          message: msg,
          code: 'NETWORK_ERROR',
        })
      );
    };

    xhr.onabort = () => {
      reject(
        new ApiError({
          success: false,
          statusCode: 0,
          message: 'Upload cancelled',
          code: 'UPLOAD_CANCELLED',
        })
      );
    };

    xhr.send(formData);
  });
}
