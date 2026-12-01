import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

interface ErrorResponseBody {
  statusCode: number;
  message: string;
  timestamp: string;
  code?: string;
}

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  readonly #logger = new Logger(HttpExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    this.#logger.error(
      `[HTTP ${status}] ${request.method} ${request.url} — ${
        typeof exceptionResponse === 'object' ? JSON.stringify(exceptionResponse) : String(exceptionResponse)
      }`
    );

    const errorBody: ErrorResponseBody = {
      statusCode: status,
      message: this.#extractMessage(exceptionResponse),
      timestamp: new Date().toISOString(),
    };

    if (
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'code' in exceptionResponse &&
      typeof exceptionResponse.code === 'string'
    ) {
      errorBody.code = exceptionResponse.code;
    }

    response.status(status).json(errorBody);
  }

  #extractMessage(exceptionResponse: unknown): string {
    if (typeof exceptionResponse === 'string') {
      return exceptionResponse;
    }
    if (!exceptionResponse || typeof exceptionResponse !== 'object' || !('message' in exceptionResponse)) {
      return 'An error occurred';
    }

    const raw: unknown = exceptionResponse.message;
    if (Array.isArray(raw)) {
      return raw.join('; ');
    }
    if (typeof raw === 'string') {
      return raw;
    }
    return 'An error occurred';
  }
}
