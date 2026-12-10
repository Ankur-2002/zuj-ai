export class AppError extends Error {
  constructor(message, { code = "BAD_REQUEST", status = 400 } = {}) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export function toHttpError(err, res) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
}