export interface BinaryStatus {
  available: boolean;
  version: string | null;
  error?: string;
}

export interface HealthResponse {
  status: 'ok';
  version: string;
  mode: 'development' | 'production';
  timestamp: string;
  uptimeSeconds: number;
  ffmpeg: BinaryStatus;
  ffprobe: BinaryStatus;
}
