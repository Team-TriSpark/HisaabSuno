/** The one error type use cases throw; route handlers turn it into an HTTP status and a plain message. */
export class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
