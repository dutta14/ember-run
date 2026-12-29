import { expect, test, type Page } from '@playwright/test';

/**
 * Studio S1 smoke (the `studio` project, against `npm run studio`): the Character Studio boots without console
 * errors, the stage draws the fox, a slider changes a value, and Save… opens the preview (a dry run: nothing is written).
 */

/** Distinct colours and lit samples on the first stage canvas, read on the next frame. */
async function canvasPixels(page: Page): Promise<{ colours: number; lit: number }> {
  return page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => {
          const c = document.querySelector<HTMLCanvasElement>('canvas.st-pane__canvas');
          if (!c || !c.width || !c.height) return resolve({ colours: 0, lit: 0 });
          const o = document.createElement('canvas');
          o.width = c.width;
          o.height = c.height;
          const g = o.getContext('2d');
          if (!g) return resolve({ colours: 0, lit: 0 });
          g.drawImage(c, 0, 0);
          const d = g.getImageData(0, 0, o.width, o.height).data;
          const seen = new Set<string>();
          let lit = 0;
          for (let i = 0; i < d.length; i += 4 * 97) {
            seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
            if ((d[i] ?? 0) + (d[i + 1] ?? 0) + (d[i + 2] ?? 0) > 30) lit++;
          }
          resolve({ colours: seen.size, lit });
        }),
      ),
  );
}

test('the studio boots, draws the fox, takes a slider change and opens the save preview', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('GPU stall')) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await expect(page).toHaveTitle(/Ember Run Studio/);
  await expect(page.getByText('Ember Run Studio').first()).toBeVisible();

  await page.getByRole('radio', { name: /^Fox/ }).click();
  await expect(page.locator('canvas.st-pane__canvas').first()).toBeVisible();
  await expect.poll(async () => (await canvasPixels(page)).colours, { timeout: 30_000 }).toBeGreaterThan(8);
  expect((await canvasPixels(page)).lit).toBeGreaterThan(0);

  await expect(page.getByRole('button', { name: 'Save…' })).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('searchbox', { name: 'Search values' }).fill('tail segment');
  const slider = page.getByRole('slider', { name: 'Tail segment length' });
  const field = page.getByRole('textbox', { name: 'Tail segment length value' });
  await expect(field).toHaveValue(/^\d/);
  await slider.focus();
  // Shift+Arrow is a ten-step nudge: one undo step, and the value is now unsaved.
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByRole('slider', { name: 'Tail segment length' }).locator('xpath=ancestor::*[@role="group"][1]')).toContainText('Unsaved');
  await expect(page.getByRole('button', { name: 'Save…' })).not.toHaveAttribute('aria-disabled', 'true');

  await page.getByRole('button', { name: 'Save…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Save 1 change' })).toBeVisible();
  await expect(dialog.getByRole('row', { name: /Tail segment length/ })).toBeVisible();
  await dialog.getByText('Show the code change').click();
  await expect(dialog.getByText(/src\/config\/look\/actors\/fox\.ts:\d+ · foxLook\.FOX_TAIL_SEG/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  expect(errors).toEqual([]);
});
