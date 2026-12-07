import type { Request, Response } from 'express';
import { checkDbHealth } from '../config/db';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const dbUp = await checkDbHealth();
  if (!dbUp) {
    res.status(503).json({
      status: 'degraded',
      db: 'down'
    });
    return;
  }

  res.status(200).json({
    status: 'ok',
    db: 'up'
  });
}
