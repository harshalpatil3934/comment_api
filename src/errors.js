// Single error type -> consistent response shape: { error: { code, message, details? } }
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, details) => new ApiError(400, 'VALIDATION_ERROR', message, details);
const unauthorized = (message = 'Missing or invalid token') => new ApiError(401, 'UNAUTHORIZED', message);
const forbidden = (message = 'You can only modify your own comments') => new ApiError(403, 'FORBIDDEN', message);
const notFound = (message = 'Comment not found') => new ApiError(404, 'NOT_FOUND', message);

module.exports = { ApiError, badRequest, unauthorized, forbidden, notFound };
