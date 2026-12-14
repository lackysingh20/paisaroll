import {
  createBill as createBillRoute,
  deleteBill as deleteBillRoute,
  listBills as listBillsRoute,
  markBillPaid as markBillPaidRoute,
  skipBill as skipBillRoute,
  updateBill as updateBillRoute,
} from '@paisaroll/contracts';
import { authOf } from '../../core/auth';
import type { AppDeps } from '../../core/deps';
import type { Router } from '../../core/router';
import { createBill, deleteBill, listBills, markBillPaid, skipBill, updateBill } from './service';

/** Bills are online only (offline-sync.md §1). */
export function registerBillRoutes(app: Router, deps: AppDeps) {
  app.openapi(listBillsRoute, async (c) => c.json(await listBills(deps, authOf(c).userId), 200));

  app.openapi(createBillRoute, async (c) => {
    return c.json(await createBill(deps, authOf(c).userId, c.req.valid('json')), 201);
  });

  app.openapi(updateBillRoute, async (c) => {
    const { id } = c.req.valid('param');
    const sent = new Set(Object.keys((await c.req.json()) as object));
    const bill = await updateBill(deps, authOf(c).userId, id, c.req.valid('json'), sent);
    return c.json(bill, 200);
  });

  app.openapi(deleteBillRoute, async (c) => {
    await deleteBill(deps, authOf(c).userId, c.req.valid('param').id);
    return c.body(null, 204);
  });

  app.openapi(markBillPaidRoute, async (c) => {
    const { id } = c.req.valid('param');
    const key = c.req.valid('header')['idempotency-key'];
    const body = c.req.valid('json');
    return c.json(await markBillPaid(deps, authOf(c).userId, id, key, body), 200);
  });

  app.openapi(skipBillRoute, async (c) => {
    return c.json(await skipBill(deps, authOf(c).userId, c.req.valid('param').id), 200);
  });
}
