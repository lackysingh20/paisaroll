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
import { pageOfList } from '../../core/paging';
import type { Router } from '../../core/router';
import { createBill, deleteBill, listBills, markBillPaid, skipBill, updateBill } from './service';

/** Bills are online only (offline-sync.md §1). */
export function registerBillRoutes(app: Router, deps: AppDeps) {
  app.openapi(listBillsRoute, async (c) => {
    const { bills } = await listBills(deps, authOf(c).userId);
    const { rows, nextCursor } = pageOfList(
      bills,
      c.req.valid('query'),
      ['asc', 'asc', 'asc', 'asc'],
      (b) => [b.current.status === 'unpaid' ? '0' : '1', b.current.dueDate, b.name, b.id],
    );
    return c.json({ bills: rows, nextCursor }, 200);
  });

  app.openapi(createBillRoute, async (c) => {
    const key = c.req.valid('header')['idempotency-key'];
    return c.json(await createBill(deps, authOf(c).userId, key, c.req.valid('json')), 201);
  });

  app.openapi(updateBillRoute, async (c) => {
    const { id } = c.req.valid('param');
    const bill = await updateBill(deps, authOf(c).userId, id, c.req.valid('json'));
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
