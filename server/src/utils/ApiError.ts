export interface ErrorDetail {
  path?: string;
  index?: number;
  message: string;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ErrorDetail[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: ErrorDetail[]
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  static badRequest(message: string, details?: ErrorDetail[]): ApiError {
    return new ApiError(400, 'VALIDATION_ERROR', message, details);
  }

  static unauthorized(message = 'Authentication required'): ApiError {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }

  static notFound(message = 'Resource not found'): ApiError {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  static conflict(message: string): ApiError {
    return new ApiError(409, 'CONFLICT', message);
  }

  static tooManyRequests(message = 'Too many requests, please try again later'): ApiError {
    return new ApiError(429, 'RATE_LIMIT_EXCEEDED', message);
  }

  static badGateway(message = 'Upstream AI provider failed to generate a response'): ApiError {
    return new ApiError(502, 'AI_PROVIDER_ERROR', message);
  }

  static serviceUnavailable(message = 'Service temporarily unavailable, please try again shortly'): ApiError {
    return new ApiError(503, 'SERVICE_UNAVAILABLE', message);
  }

  static gatewayTimeout(message = 'AI analysis timed out, please try again'): ApiError {
    return new ApiError(504, 'AI_TIMEOUT', message);
  }
}
