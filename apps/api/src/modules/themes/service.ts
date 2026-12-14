import { ThemeKey, type Theme as ThemeSchema } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { DbOrTx } from '../../core/db';
import type { AppDeps } from '../../core/deps';
import { coinErrors, coinsNow, spendByKey, spendCoins } from '../coins';
import { istToday } from '../tracker/dates';
import { lockUser } from '../tracker/lock';

const { userThemes } = schema;
type Key = z.infer<typeof ThemeKey>;
type ThemeBody = z.infer<typeof ThemeSchema>;

/**
 * Prices in coins (engine-spec §12.4 rule 4; SH §13.5–13.6). Classic is free and always owned. The
 * display names are open question Q4. The engine doesn't export these.
 */
export const THEME_PRICES: Record<Key, number> = { classic: 0, sunset: 50, royal_night: 100 };

/** Every theme with whether the user owns it and which one is in use (PRD §9.4). */
export async function themesOf(db: DbOrTx, userId: string): Promise<{ themes: ThemeBody[] }> {
  const rows = await db.select().from(userThemes).where(eq(userThemes.userId, userId));
  const owned = new Set<Key>(['classic', ...rows.map((r) => r.theme)]);
  const selected = rows.find((r) => r.selected)?.theme ?? 'classic';
  return {
    themes: ThemeKey.options.map((theme) => ({
      theme,
      priceCoins: THEME_PRICES[theme],
      owned: owned.has(theme),
      selected: theme === selected,
    })),
  };
}

/**
 * POST /themes/{theme}/purchase: bought once with coins, kept forever (SH §13.5). A retry with the
 * same Idempotency-Key returns the state after the first purchase; the key on another theme is 409.
 */
export async function buyTheme(deps: AppDeps, userId: string, theme: Key, idempotencyKey: string) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const prior = await spendByKey(tx, userId, idempotencyKey);
    if (prior) {
      const [bought] = await tx
        .select({ theme: userThemes.theme })
        .from(userThemes)
        .where(and(eq(userThemes.userId, userId), eq(userThemes.coinEntryId, prior.id)));
      if (bought?.theme !== theme) throw coinErrors.idempotencyKeyReused();
    } else {
      const { themes } = await themesOf(tx, userId);
      if (themes.find((t) => t.theme === theme)!.owned) throw coinErrors.themeOwned();
      const spent = await spendCoins(tx, deps, userId, {
        coins: THEME_PRICES[theme],
        reason: 'wrap_theme',
        on: istToday(deps.clock),
        idempotencyKey,
      });
      if (spent === null) throw coinErrors.insufficientCoins();
      await tx
        .insert(userThemes)
        .values({ userId, theme, coinEntryId: spent, acquiredAt: deps.clock.now() });
    }
    return { themes: (await themesOf(tx, userId)).themes, coins: await coinsNow(tx, deps, userId) };
  });
}

/** PUT /themes/selected: the theme for monthly reads and share cards; it must be owned. */
export async function selectTheme(deps: AppDeps, userId: string, theme: Key) {
  return deps.db.transaction(async (tx) => {
    await lockUser(tx, userId);
    const { themes } = await themesOf(tx, userId);
    if (!themes.find((t) => t.theme === theme)!.owned) throw coinErrors.themeNotOwned();
    await tx
      .update(userThemes)
      .set({ selected: false })
      .where(and(eq(userThemes.userId, userId), eq(userThemes.selected, true)));
    await tx
      .insert(userThemes)
      .values({ userId, theme, selected: true, acquiredAt: deps.clock.now() })
      .onConflictDoUpdate({
        target: [userThemes.userId, userThemes.theme],
        set: { selected: true },
      });
    return themesOf(tx, userId);
  });
}
