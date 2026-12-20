import type { Request, Response } from 'express';
import type { HealthResponse } from '@healthy-studio/shared';
import { getHealth } from './health.service.js';

export function getHealthHandler(_req: Request, res: Response<HealthResponse>): void {
  res.json(getHealth());
}
