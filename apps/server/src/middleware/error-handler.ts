import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorResponse } from '@healthy-studio/shared';
import { HttpError } from '../lib/http-error.js';

export function apiNotFound(req: Request, res: Response<ApiErrorResponse>): void {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Not found: ${req.method} ${req.originalUrl}` } });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction,
): void {
  // Client already gone (e.g. aborted upload) or response started: nothing more to send.
  if (res.headersSent || res.destroyed) {
    if (!(err instanceof HttpError)) console.error(err);
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
}
