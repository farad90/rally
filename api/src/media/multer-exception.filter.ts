import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Response } from 'express';
import { MulterError } from 'multer';

/**
 * Multer's own errors (e.g. LIMIT_FILE_SIZE) are thrown outside Nest's
 * HttpException hierarchy and would otherwise surface as an opaque 500 —
 * this turns them into the same clean 400 JSON shape as everything else,
 * per Phase 1's "no silent fail, no unclear error" requirement.
 */
@Catch(MulterError)
export class MulterExceptionFilter implements ExceptionFilter {
  catch(exception: MulterError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const message =
      exception.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large — max 5MB'
        : exception.message;
    response.status(400).json({ statusCode: 400, message });
  }
}
