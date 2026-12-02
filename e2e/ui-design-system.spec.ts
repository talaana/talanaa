import { expect, test } from '@playwright/test';
import { toUserError } from '../src/lib/errors';

test('style guide exposes token-backed controls with bound labels', async ({ page }) => {
  await page.goto('/#/styleguide');

  await expect(page.getByRole('heading', { name: 'سیستم طراحی طلانا', level: 1 })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'نام فروشگاه' })).toBeVisible();

  const primary = page.getByRole('button', { name: 'ذخیره تغییرات' });
  await expect(primary).toHaveCSS('background-color', 'rgb(202, 138, 4)');
  await expect(primary).toHaveCSS('border-radius', '10px');

  const card = page.locator('[data-styleguide-card]');
  await expect(card).toHaveCSS('border-radius', '14px');
  await expect(card).toHaveCSS('border-color', 'rgb(223, 227, 234)');
});

test('RTL tabs skip disabled items and wrap in visual order', async ({ page }) => {
  await page.goto('/#/styleguide');

  const tabs = page.getByRole('tablist', { name: 'نمایش تب‌ها' });
  const gold = tabs.getByRole('tab', { name: 'طلا' });
  const cash = tabs.getByRole('tab', { name: 'نقد' });

  await gold.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(cash).toBeFocused();
  await expect(cash).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('Home');
  await expect(gold).toBeFocused();
  await expect(gold).toHaveAttribute('aria-selected', 'true');

  await page.keyboard.press('End');
  await expect(cash).toBeFocused();
  await expect(cash).toHaveAttribute('aria-selected', 'true');
});

test('stat cards keep long financial values readable on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/styleguide');

  const value = page.getByText('موجودی طلا', { exact: true }).locator('..').locator('[data-numeric="true"]');
  await value.evaluate(element => {
    element.textContent = '۹۹۹,۹۹۹,۹۹۹,۹۹۹,۹۹۹,۹۹۹ تومان';
  });

  await expect.poll(() => value.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(value).toHaveCSS('text-overflow', 'clip');
  await expect(value).toContainText('۹۹۹,۹۹۹,۹۹۹,۹۹۹,۹۹۹,۹۹۹ تومان');
});

test('browser and server failures become actionable Persian messages', () => {
  expect(toUserError(new TypeError('Failed to fetch'))).toBe(
    'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.',
  );
  expect(toUserError(new TypeError('Load failed'))).toBe(
    'ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.',
  );
  expect(toUserError(new Error('HTTP 401 Unauthorized'))).toBe(
    'نشست شما پایان یافته است. دوباره وارد شوید.',
  );
  expect(toUserError(new Error('The mobile field is required.'))).toBe(
    'شماره موبایل را درست وارد کنید.',
  );
  expect(toUserError(new Error('رمز عبور قبلی پذیرفته نشد'), 'خطای جایگزین')).toBe(
    'رمز عبور قبلی پذیرفته نشد',
  );
});
