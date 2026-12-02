import { expect, test } from '@playwright/test';

test('homepage menu content and mobile actions stay centered at common phone widths', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.addStyleTag({ content: '#preva-app:has(.pk-ref-home) .site-header .container { transition: none !important; }' });

  const widths = [320, 360, 375, 393, 414, 480];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });

    const layout = await page.evaluate(() => {
      const categories = document.querySelector('.pk-ref-categories .pk-ref-wrap');
      const favorites = document.querySelector('.pk-ref-signatures .pk-ref-wrap');
      const header = document.querySelector('.site-header .container');
      const orderBar = document.querySelector('.mobile-sticky-cta');
      return {
        widths: Object.fromEntries(
          Object.entries({ categories, favorites, header, orderBar })
            .map(([name, element]) => [name, element?.getBoundingClientRect().width])
        ),
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth
      };
    });

    for (const elementName of ['categories', 'favorites', 'header']) {
      expect(layout.widths[elementName], elementName).toBeCloseTo(width * 0.79, 0);
    }
    expect(layout.widths.orderBar, 'full-width order bar').toBeCloseTo(width, 0);
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  }

  await page.setViewportSize({ width: 393, height: 800 });
  const menuToggle = page.locator('.menu-toggle');
  await menuToggle.click();
  const navigation = page.locator('#primary-menu');
  await expect(navigation).toBeVisible();
  const navigationWidth = await navigation.evaluate((element) => element.getBoundingClientRect().width);
  expect(navigationWidth).toBeCloseTo(393 * 0.79, 0);
});

test('mobile menu product cards match the narrow reference layout', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/menu', { waitUntil: 'domcontentloaded', timeout: 180_000 });

  const firstCard = page.locator('.ps-grid > .ps-card').first();
  await expect(firstCard).toBeVisible();

  for (const width of [320, 360, 375, 393, 414, 480]) {
    await page.setViewportSize({ width, height: 852 });
    const dimensions = await firstCard.evaluate((card) => ({
      card: card.getBoundingClientRect().width,
      image: card.querySelector('.ps-card__shot').getBoundingClientRect().width
    }));

    expect(dimensions.card).toBeCloseTo(width * 0.79, 0);
    expect(dimensions.image).toBeCloseTo(dimensions.card, 0);
  }
});

test('mobile Instagram cards use the screenshot-scale width', async ({ page }) => {
  await page.route('**/api/preva-instagram', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: '{}'
  }));
  await page.route('**/api/galleries/instagram-feed', (route) => route.fulfill({
    status: 404,
    contentType: 'application/json',
    body: '{}'
  }));
  await page.setViewportSize({ width: 393, height: 800 });
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 180_000 });

  const firstCard = page.locator('#gallery [data-post-id]').first();
  await expect(firstCard).toBeVisible();

  for (const width of [320, 360, 375, 393, 414, 480]) {
    await page.setViewportSize({ width, height: 800 });
    const dimensions = await firstCard.evaluate((card) => ({
      card: card.getBoundingClientRect().width,
      feed: card.closest('[role="region"]').parentElement.getBoundingClientRect().width
    }));
    expect(dimensions.card).toBeCloseTo(dimensions.feed * 0.75, 0);
  }
});

test('narrow mobile navigation keeps actions readable and closes with Escape', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 280, height: 700 });
  await page.goto('/contact', { waitUntil: 'domcontentloaded', timeout: 180_000 });

  const menuToggle = page.locator('.menu-toggle');
  await expect(menuToggle).toBeVisible();
  await menuToggle.click();
  await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');

  const menu = page.locator('#primary-menu');
  await expect(menu).toBeVisible();

  const orderOnline = page.locator('.nav-order-cta a');
  const actionFits = await orderOnline.evaluate((element) => element.scrollWidth <= element.clientWidth);
  expect(actionFits).toBe(true);

  await page.keyboard.press('Escape');
  await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(menuToggle).toBeFocused();
});
