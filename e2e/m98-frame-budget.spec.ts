import { expect, test } from '@playwright/test';
import { ConsoleWatch, open, startRun } from './helpers';

/**
 * M9.8 frame budget overlay: its lazy chunk loads with `?debug=1` and fills every field from the real loop and
 * renderer. `open` hides the debug text, so this reads the text content. Timings aren't judged: CI's software WebGL
 * is always over budget.
 */
test('the debug overlay shows every frame budget field on a calm Low scene', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await open(page);
  await startRun(page);
  const ms = String.raw`\d+\.\d`;
  await expect(page.locator('.app-budget')).toHaveText(
    new RegExp(
      [
        String.raw`^budget low \(provisional,\s+M12 replaces\)\s+ms\s+p50\s+p95\s+target`,
        String.raw`frame\s+${ms}\s+${ms}\s+16\.7\s+(ok|OVER)`,
        String.raw`sim\s+${ms}\s+${ms}\s+-`,
        String.raw`render\s+${ms}\s+${ms}\s+-`,
        String.raw`draws\s+[1-9]\d*\s+47\s+(ok|OVER)`,
        String.raw`tris\s+[1-9][\d.]*k?\s+53\.8k\s+(ok|OVER)`,
        String.raw`parts\s+[\d.]+k?\s+-`,
        String.raw`lights\s+\d+\s+-$`,
      ].join(String.raw`\s+`),
    ),
    { timeout: 30_000 },
  );
  watch.expectClean();
});
