export type MediaContainer = 'mp4' | 'mov';
export type Rotation = 0 | 90 | 180 | 270;

export interface MediaVideoStream {
  /** FFprobe codec name, e.g. 'hevc', 'h264'. */
  codec: string;
  /** Container codec tag, e.g. 'hvc1', 'hev1', 'avc1'. Matters for browser playback. */
  codecTag: string | null;
  profile: string | null;
  /** Pixel dimensions as stored in the file (before rotation). */
  codedWidth: number;
  codedHeight: number;
  /** Display dimensions (rotation applied). */
  width: number;
  height: number;
  /** Clockwise rotation a player must apply for correct display. */
  rotation: Rotation;
  /** Average frame rate; iPhone footage is often variable frame rate. */
  fps: number | null;
  pixelFormat: string | null;
  colorTransfer: string | null;
  colorPrimaries: string | null;
  /** True for HLG / PQ transfer (iPhone records HDR by default). */
  isHdr: boolean;
}

export interface MediaAudioStream {
  codec: string;
  sampleRate: number | null;
  channels: number | null;
}

export interface MediaAsset {
  /** UUID v4. */
  id: string;
  /** Sanitized original file name, for display only. */
  originalName: string;
  container: MediaContainer;
  sizeBytes: number;
  durationSec: number;
  /** ISO 8601 import time. */
  createdAt: string;
  hasThumbnail: boolean;
  video: MediaVideoStream;
  /** null when the file has no audio track. */
  audio: MediaAudioStream | null;
}

export interface MediaListResponse {
  items: MediaAsset[];
}

/** GET /api/media/upload-config — the server is the single source of truth for upload limits. */
export interface MediaUploadConfig {
  maxFileBytes: number;
  /** Lowercase, with leading dot, e.g. ['.mp4', '.mov']. */
  allowedExtensions: string[];
}

/*
 * Upload contract: POST /api/media with the raw file bytes as the request body and
 * the URI-encoded original file name in the `X-File-Name` header.
 * Size and extension limits come from MediaUploadConfig.
 */
