/**
 * Acuity LMS Enterprise — Unified Frontend API Client
 * Connects frontend stores and components directly to the production backend.
 */
import { AUTH_SESSION_KEY } from './authConstants';
import { extractFileMetaFromFormData, useUploadSyncStore } from './uploadSyncStore';

export function getApiBaseUrl(): string {
  const env = (import.meta as any)?.env;

  // In browser, use relative '/api/v1' so Vite dev proxy forwards requests cleanly
  // without CORS or Private Network Access (PNA) issues when accessed via LAN IP (e.g. 192.168.0.9)
  if (typeof window !== 'undefined') {
    if (env?.VITE_API_BASE_URL && !env.VITE_API_BASE_URL.includes('localhost') && !env.VITE_API_BASE_URL.includes('127.0.0.1')) {
      return env.VITE_API_BASE_URL as string;
    }
    return '/api/v1';
  }

  if (env?.VITE_API_BASE_URL) {
    return env.VITE_API_BASE_URL as string;
  }
  if (env?.VITE_API_URL) {
    return env.VITE_API_URL as string;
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

interface StoredAuthSession {
  userId: string;
  email: string;
  activeRole?: string;
  token?: string;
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

function getStoredToken(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    return session.token || null;
  } catch {
    return null;
  }
}

let refreshInFlight: Promise<boolean> | null = null;
let lastFailedReauthTime = 0;

function isMockAuthToken(token: string | null): boolean {
  if (!token) return false;
  return token.startsWith('venilearn-token-') || token.startsWith('demo-') || token.length < 20 || !token.includes('.');
}

function isJwtExpired(token: string | null): boolean {
  if (!token) return true;
  if (isMockAuthToken(token)) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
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
    return false;
  } catch {
    return false;
  }
}

/**
 * Standard authorized session refresh using HttpOnly cookie or stored refresh session.
 * Never elevates roles or falls back to hardcoded passwords.
 */
async function refreshAccessToken(): Promise<boolean> {
  const rawSession = localStorage.getItem(AUTH_SESSION_KEY);
  if (!rawSession) return false;

  let session: StoredAuthSession;
  try {
    session = JSON.parse(rawSession) as StoredAuthSession;
  } catch {
    return false;
  }

  try {
    const refreshRes = await fetch(buildFullUrl('/auth/refresh-token'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const isJson = refreshRes.headers.get('content-type')?.includes('application/json');
      const body = isJson ? await refreshRes.json() : null;
      if (body?.success && body.data?.accessToken) {
        localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({
          ...session,
          token: body.data.accessToken,
          expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
        }));
        return true;
      }
    }
  } catch (err) {
    console.warn('Silent refresh-token failed:', err);
  }

  return false;
}

async function ensureValidSession(endpoint: string): Promise<void> {
  if (endpoint.replace(/\/+$/, '').endsWith('/auth/login')) return;
  if (endpoint.replace(/\/+$/, '').endsWith('/auth/refresh-token')) return;
  if (Date.now() - lastFailedReauthTime < 60000) return;

  const rawSession = localStorage.getItem(AUTH_SESSION_KEY);
  if (!rawSession) return;

  let session: StoredAuthSession;
  try {
    session = JSON.parse(rawSession) as StoredAuthSession;
  } catch {
    return;
  }

  const token = session.token || null;
  if (!token || isJwtExpired(token)) {
    if (!refreshInFlight) {
      refreshInFlight = refreshAccessToken().then((success) => {
        if (!success) {
          lastFailedReauthTime = Date.now();
        } else {
          lastFailedReauthTime = 0;
        }
        return success;
      });
    }
    await refreshInFlight;
    refreshInFlight = null;
  }
}

export function hasBackendAccessToken(): boolean {
  const token = getStoredToken();
  return Boolean(token && !isMockAuthToken(token));
}

function getStoredTenantId(): string | null {
  try {
    const raw = localStorage.getItem('venilearn_active_tenant_id') || (typeof window !== 'undefined' ? sessionStorage.getItem('venilearn_active_org_id') : null);
    if (raw) return raw;

    const authRaw = localStorage.getItem(AUTH_SESSION_KEY);
    if (authRaw) {
      const parsed = JSON.parse(authRaw);
      if (parsed.tenantId) return parsed.tenantId;
      if (parsed.user?.tenantId) return parsed.user.tenantId;
    }
    return 'ac807a3b-9a16-463c-9bc6-242e2c00d550';
  } catch {
    return 'ac807a3b-9a16-463c-9bc6-242e2c00d550';
  }
}

async function request<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  await ensureValidSession(endpoint);
  const url = buildFullUrl(endpoint);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const token = getStoredToken();
  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const isAuthRoute = endpoint.includes('/auth/login') || endpoint.includes('/auth/register');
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
      throw new ApiError({
        success: false,
        statusCode: 503,
        message: 'Cannot connect to LMS backend server at http://localhost:5000. Please ensure the backend server is running.',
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
    if (response.status === 401 && !(options.headers as any)?._isRetry) {
      const recovered = await refreshAccessToken();
      if (recovered) {
        return request<T>(endpoint, {
          ...options,
          headers: {
            ...(options.headers as Record<string, string>),
            _isRetry: 'true',
            Authorization: `Bearer ${getStoredToken()}`,
          },
        });
      }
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
      friendlyMessage = 'Cannot connect to LMS backend server on port 5000. Please ensure the backend server is running.';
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
  get: <T = any>(endpoint: string, headers?: Record<string, string>, cacheTtlMs = 3000): Promise<ApiResponse<T>> => {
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
  customHeaders?: Record<string, string>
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

    xhr.onload = () => {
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
