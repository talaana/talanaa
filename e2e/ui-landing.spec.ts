import { expect, test } from '@playwright/test';
import { noHorizontalOverflow, shot } from './live/support/helpers';

const RING = 'انگشتر سولیتر الماس';

test.describe('Cinematic landing UI', () => {
  test('hotspot targets are large, restore focus, and hand off cleanly to VIP booking', async ({ page }, info) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'سرسرای اصلی بوتیک', level: 2 })).toBeVisible();

    const hotspot = page.getByRole('button', { name: RING, exact: true });
    await expect(hotspot).toHaveCSS('width', '44px');
    await expect(hotspot).toHaveCSS('height', '44px');
    await expect.poll(async () => (await hotspot.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await hotspot.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await hotspot.focus();
    await expect(hotspot.locator('span').last()).toHaveCSS('opacity', '1');
    await page.keyboard.press('Enter');

    const productDialog = page.getByRole('dialog');
    await expect(productDialog.getByRole('heading', { name: /انگشتر سولیتر الماس ۱.۵ قیراط/ })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await shot(page, info, 'talana-ui', 'landing-product-desktop');

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(hotspot).toBeFocused();

    await hotspot.click();
    await page.getByRole('button', { name: 'رزرو سالن VIP برای این قطعه' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'رزرو VIP و مشاوره اختصاصی' })).toBeVisible();
    await expect(page.getByRole('dialog')).toContainText('انگشتر سولیتر الماس ۱.۵ قیراط');
    await expect(page.getByRole('dialog').getByRole('heading', { name: /انگشتر سولیتر الماس ۱.۵ قیراط/ })).toHaveCount(0);
  });

  test('map teleports to the selected hall and closes with Escape', async ({ page }, info) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'نقشه بوتیک' }).click();

    const map = page.getByRole('dialog');
    await expect(map.getByRole('heading', { name: 'نقشه بوتیک' })).toBeVisible();
    await shot(page, info, 'talana-ui', 'landing-map-desktop');
    await map.getByRole('button', { name: 'سالن خصوصی VIP', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'سالن خصوصی VIP', level: 2 })).toBeVisible();
    await expect(page.getByText('تالار ۴ از ۵')).toBeVisible();

    await page.getByRole('button', { name: 'نقشه بوتیک' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('VIP booking validates the phone and resets after success', async ({ page }, info) => {
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'رزرو VIP و مشاوره', exact: true });
    await trigger.click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^تأیید رزرو/ }).click();
    await expect(dialog.getByText('شماره موبایل باید ۱۱ رقم باشد.')).toBeVisible();

    await dialog.getByRole('textbox', { name: 'شماره موبایل' }).fill('09123456789');
    await dialog.getByRole('button', { name: /^تأیید رزرو/ }).click();
    await expect(dialog.getByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeVisible();
    await shot(page, info, 'talana-ui', 'landing-vip-success-desktop');

    await dialog.getByRole('button', { name: 'ثبت درخواست جدید' }).click();
    await expect(dialog.getByRole('textbox', { name: 'شماره موبایل' })).toHaveValue('');
    await expect(dialog.getByText('شماره موبایل باید ۱۱ رقم باشد.')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('mobile layout has no overflow and keeps the booking sheet reachable', async ({ page }, info) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'سرسرای اصلی بوتیک', level: 2 })).toBeVisible();
    expect(await noHorizontalOverflow(page)).toBe(0);
    await shot(page, info, 'talana-ui', 'landing-mobile');

    await page.getByRole('button', { name: 'رزرو VIP و مشاوره', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const box = await dialog.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect(box?.width).toBeLessThanOrEqual(375);
    expect(await noHorizontalOverflow(page)).toBe(0);
    await shot(page, info, 'talana-ui', 'landing-vip-mobile');
  });
});
