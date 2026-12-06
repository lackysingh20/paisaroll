import { OpenAPIHono } from '@hono/zod-openapi';
import type { ErrorResponse } from '@paisaroll/contracts';
import type { z } from '@hono/zod-openapi';

type ErrorBody = z.infer<typeof ErrorResponse>;

/** An OpenAPIHono app whose request-validation failures use the contracts' ErrorResponse shape. */
export function createRouter() {
  return new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        const body: ErrorBody = {
          error: { code: 'invalid_request', message: 'Some details are missing or not valid.' },
        };
        return c.json(body, 400);
      }
    },
  });
}

export function notFound(): ErrorBody {
  return { error: { code: 'not_found', message: 'Not found.' } };
}
