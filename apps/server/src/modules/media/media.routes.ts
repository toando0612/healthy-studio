import { Router } from 'express';
import {
  deleteMediaHandler,
  getMediaHandler,
  listMediaHandler,
  streamMediaHandler,
  thumbnailHandler,
  uploadConfigHandler,
  uploadMediaHandler,
} from './media.controller.js';

export const mediaRouter = Router();

mediaRouter.get('/', listMediaHandler);
mediaRouter.post('/', uploadMediaHandler);
// Static paths must be registered before '/:id'.
mediaRouter.get('/upload-config', uploadConfigHandler);
mediaRouter.get('/:id', getMediaHandler);
mediaRouter.get('/:id/stream', streamMediaHandler);
mediaRouter.get('/:id/thumbnail', thumbnailHandler);
mediaRouter.delete('/:id', deleteMediaHandler);
