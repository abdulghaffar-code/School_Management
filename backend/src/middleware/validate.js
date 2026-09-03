const { AppError } = require("../utils/appError");

/**
 * validate(schema, "body" | "query" | "params") — Zod middleware factory.
 * Parses the given request part, replaces it with the parsed (and
 * coerced/defaulted) value, and rejects with a 422 field-error map on
 * failure — never a stack trace, never a 500.
 */
function validate(schema, part = "body") {
  return function validateMiddleware(req, res, next) {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const fieldErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "_";
        if (!fieldErrors[key]) fieldErrors[key] = [];
        fieldErrors[key].push(issue.message);
      }
      throw AppError.unprocessable("Validation failed.", fieldErrors);
    }
    // Express 5 exposes `req.query` as a getter with no setter (it
    // re-parses req.url on every access), so a plain `req.query = ...`
    // silently no-ops — the coerced/defaulted values would never actually
    // reach the controller. Redefining the property replaces the getter
    // with a real writable value on this request object.
    Object.defineProperty(req, part, { value: result.data, writable: true, enumerable: true, configurable: true });
    next();
  };
}

module.exports = { validate };
