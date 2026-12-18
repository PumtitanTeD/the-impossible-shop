import { Prisma } from '../generated/postgresql/client.js';
import { ZodError } from 'zod';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export function notFound(name = 'Resource'): never { throw new ApiError(404, 'NOT_FOUND', `${name} not found`); }
export function conflict(message: string): never { throw new ApiError(409, 'CONFLICT', message); }
export function forbidden(): never { throw new ApiError(403, 'FORBIDDEN', 'You do not have permission for this action'); }

export function mapError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) return new ApiError(400, 'VALIDATION_ERROR', 'Invalid request input', error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })));
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return new ApiError(409, 'CONFLICT', 'A unique record already exists');
    if (error.code === 'P2003' || error.code === 'P2014') return new ApiError(409, 'CONFLICT', 'Related records prevent this operation');
    if (error.code === 'P2025') return new ApiError(404, 'NOT_FOUND', 'Resource not found');
    if (error.code === 'P2034' || error.code === 'P2028') return new ApiError(409, 'CONFLICT', 'Concurrent change; refresh and retry');
  }
  if (error && typeof error === 'object' && 'statusCode' in error && typeof error.statusCode === 'number') {
    if (error.statusCode === 413) return new ApiError(413, 'BODY_TOO_LARGE', 'Request body exceeds 16 KiB');
    if (error.statusCode === 429) return new ApiError(429, 'RATE_LIMITED', 'Too many requests');
    if (error.statusCode >= 400 && error.statusCode < 500) return new ApiError(error.statusCode, 'BAD_REQUEST', 'Invalid request');
  }
  return new ApiError(500, 'INTERNAL_ERROR', 'An internal error occurred');
}
