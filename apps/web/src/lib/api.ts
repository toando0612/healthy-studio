import type {
  ApiErrorResponse,
  HealthResponse,
  MediaAsset,
  MediaListResponse,
  MediaUploadConfig,
} from '@healthy-studio/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function toApiError(status: number, body: unknown, fallback: string): ApiError {
  const err = (body as Partial<ApiErrorResponse> | null)?.error;
  return err?.code && err.message
    ? new ApiError(status, err.code, err.message)
    : new ApiError(status, 'HTTP_ERROR', fallback);
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, body, `Request failed: ${res.status} ${res.statusText}`);
  return body as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health');
}

export async function listMedia(): Promise<MediaAsset[]> {
  return (await request<MediaListResponse>('/api/media')).items;
}

export function fetchUploadConfig(): Promise<MediaUploadConfig> {
  return request<MediaUploadConfig>('/api/media/upload-config');
}

export function deleteMedia(id: string): Promise<void> {
  return request<void>(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export const mediaStreamUrl = (id: string) => `/api/media/${encodeURIComponent(id)}/stream`;
export const mediaThumbnailUrl = (id: string) => `/api/media/${encodeURIComponent(id)}/thumbnail`;

export interface UploadOptions {
  signal?: AbortSignal;
  /** Fraction 0..1 of bytes sent. */
  onProgress?: (fraction: number) => void;
  /** All bytes sent; the server is now probing the video. */
  onProcessing?: () => void;
}

/** Raw-body upload via XHR (fetch has no upload progress). */
export function uploadMedia(file: File, { signal, onProgress, onProcessing }: UploadOptions = {}): Promise<MediaAsset> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.responseType = 'json';

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.upload.onload = () => onProcessing?.();
    xhr.onload = () => {
      if (xhr.status === 201) resolve(xhr.response as MediaAsset);
      else reject(toApiError(xhr.status, xhr.response, `Upload failed: ${xhr.status}`));
    };
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK_ERROR', 'Network error: is the server running?'));
    xhr.onabort = () => reject(new ApiError(0, 'UPLOAD_CANCELED', 'Upload canceled.'));

    if (signal?.aborted) return xhr.abort();
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}
