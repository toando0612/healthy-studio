/** An error that maps directly to an HTTP status and a stable machine-readable code. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function notFound(message = 'Resource not found', code = 'NOT_FOUND'): HttpError {
  return new HttpError(404, code, message);
}
