import type { FastifyReply } from 'fastify';
import { ZodError, type TypeOf, type ZodTypeAny } from 'zod';

/** Thrown by route handlers for expected failures; mapped to a status code below. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);
export const badRequest = (msg: string) => new HttpError(400, msg);
export const conflict = (msg: string) => new HttpError(409, msg);

/**
 * Parse with a zod schema, converting a failure into a 400 that names the offending
 * fields — far more useful than a bare "invalid body" when debugging from a phone.
 */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): TypeOf<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new HttpError(400, formatZod(result.error));
}

export function formatZod(err: ZodError): string {
  return err.issues
    .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
    .join('; ');
}

export function sendError(reply: FastifyReply, err: unknown) {
  if (err instanceof HttpError) {
    return reply.status(err.status).send({ error: err.message });
  }
  if (err instanceof ZodError) {
    return reply.status(400).send({ error: formatZod(err) });
  }
  reply.log.error(err);
  const message = err instanceof Error ? err.message : 'internal error';
  return reply.status(500).send({ error: message });
}
