/**
 * A known, expected error with an HTTP status attached. Thrown anywhere in
 * a service/controller and caught by the central error handler, which
 * trusts its `message` to be safe to show the client (unlike an unexpected
 * exception, whose message is never shown to the client in production).
 */
class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details; // optional field-level detail (e.g. zod issues)
    this.isAppError = true;
  }

  static badRequest(message, details) {
    return new AppError(400, message, details);
  }
  static unauthorized(message = "Authentication is required.") {
    return new AppError(401, message);
  }
  static forbidden(message = "You do not have permission to perform this action.") {
    return new AppError(403, message);
  }
  static notFound(message = "The requested resource was not found.") {
    return new AppError(404, message);
  }
  static conflict(message, details) {
    return new AppError(409, message, details);
  }
  static unprocessable(message, details) {
    return new AppError(422, message, details);
  }
}

module.exports = { AppError };
