import { NextFunction, Response } from 'express';
import { ZodType } from 'zod';
import { AuthRequest } from './auth';

/**
 * Middleware валидации тела запроса по zod-схеме (ТЗ, п. 5.5).
 * При ошибке возвращает 400 с перечнем проблем, иначе кладёт
 * нормализованные данные обратно в req.body.
 */
export const validate =
  (schema: ZodType) => (req: AuthRequest, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));

      res.status(400).json({ error: 'Ошибка валидации данных', details });
      return;
    }

    req.body = result.data;
    next();
  };