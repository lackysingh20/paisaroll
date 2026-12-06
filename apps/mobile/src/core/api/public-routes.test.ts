import openapi from '../../../../../packages/contracts/openapi/openapi.json';
import { PUBLIC_ROUTES } from './auth-fetch';

interface Operation {
  security?: unknown[];
}

describe('PUBLIC_ROUTES', () => {
  it('lists exactly the operations that take no bearer token in the contract', () => {
    const open: string[] = [];
    for (const [path, item] of Object.entries(
      openapi.paths as Record<string, Record<string, Operation>>,
    )) {
      for (const [method, op] of Object.entries(item)) {
        if (!op.security || op.security.length === 0) open.push(`${method.toUpperCase()} ${path}`);
      }
    }
    expect([...PUBLIC_ROUTES].sort()).toEqual(open.sort());
  });
});
