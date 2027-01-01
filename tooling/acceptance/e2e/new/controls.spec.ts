import { type Locator, type Page } from '@playwright/test';
import { expect, open, test } from '../test.ts';
import { continueAs } from './admin-session.ts';
import { closeNews } from './desk.ts';

/** What narrows or switches a page. Tabs, buttons and headers are all tried; a choice has a name of its own. */
interface ISwitches {
  readonly tabs?: true;
  /** Buttons that stay down. */
  readonly toggles?: true;
  /** Figures that lead to the rows they count. */
  readonly shortcuts?: true;
  /** The ready-made periods of a report. */
  readonly periods?: true;
  /** Headers of a list that the server sorts. */
  readonly sorts?: true;
  readonly choices?: readonly string[];
  /** Choices of which several hold at once. */
  readonly menus?: readonly string[];
  /** A form of filters waits for this button. */
  readonly apply?: string;
}

const SWITCHES: Readonly<Record<string, ISwitches>> = {
  dashboard: { periods: true },
  analytics: { tabs: true, periods: true },
  'analytics?tab=customers': { toggles: true },
  'analytics?tab=months': { choices: ['Khoảng thời gian'] },
  finance: {
    ...{ tabs: true, periods: true },
    choices: ['Nhóm chi', 'Phân loại chi phí', 'Lọc theo cách trả tiền', 'Người ghi'],
  },
  'finance/refunds': { tabs: true },
  alerts: { tabs: true, choices: ['Trạng thái'] },
  'alerts?tab=deliveries': { choices: ['Trạng thái'] },
  'alerts?status=all': { toggles: true },
  incidents: { choices: ['Trạng thái'] },
  audit: { choices: ['Kết quả'], apply: 'Lọc' },
  products: { choices: ['Nhóm sản phẩm', 'Trạng thái', 'Tồn kho'], sorts: true },
  suppliers: { choices: ['Trạng thái'], sorts: true },
  orders: { shortcuts: true, menus: ['Trạng thái đơn', 'Kênh bán'], choices: ['Cần xử lý'], sorts: true },
  returns: { choices: ['Trạng thái'] },
  reservations: { choices: ['Trạng thái'] },
  'shipping/print': { tabs: true, toggles: true },
  customers: { shortcuts: true, choices: ['Vai trò', 'Tài khoản'], sorts: true },
  contacts: { choices: ['Trạng thái'] },
  coupons: { choices: ['Trạng thái'], sorts: true },
  recommendations: { choices: ['Khoảng thời gian'] },
  buyback: { choices: ['Loại yêu cầu', 'Trạng thái'] },
  pawn: { choices: ['Cần chú ý', 'Trạng thái'] },
  partners: { toggles: true, choices: ['Trạng thái'] },
  'commerce/policies': { shortcuts: true },
  'pricing/approvals': { shortcuts: true },
};

/** What runs in the page knows this; the tests themselves are typed without a browser. */
declare const getComputedStyle: (
  part: unknown,
) => Readonly<Record<'color' | 'backgroundColor' | 'borderColor' | 'boxShadow' | 'fontWeight', string>>;
interface IDrawn {
  readonly querySelectorAll: (all: string) => Iterable<unknown>;
}

/** How the colours, lines and weight of something and its parts are drawn. */
const lookOf = (control: Locator): Promise<string> =>
  control.evaluate((element: IDrawn) =>
    [element, ...element.querySelectorAll('*')]
      .map((part) => {
        const { color, backgroundColor, borderColor, boxShadow, fontWeight } = getComputedStyle(part);
        return [color, backgroundColor, borderColor, boxShadow, fontWeight].join();
      })
      .join('|'),
  );

const attributeOf =
  (name: string) =>
  async (control: Locator): Promise<string> =>
    (await control.getAttribute(name)) ?? 'false';

interface IControl {
  readonly at: Locator;
  readonly say: (control: Locator) => Promise<string>;
  readonly switchOn: () => Promise<void>;
  /** A choice shows its value in words; everything else has to look switched on as well. */
  readonly isWords?: true;
}

/** Leaves the control alone, so that neither the pointer nor the focus colours it. */
const lookAway = async (page: Page): Promise<void> => {
  await page.mouse.move(0, 0);
  await page.evaluate('document.activeElement?.blur()');
};

/** On after a click, after a reload too, and as before after Back. */
const expectToHold = async (page: Page, { at, say, switchOn, isWords }: IControl, name: string): Promise<void> => {
  await lookAway(page);
  const [address, off] = [page.url(), await say(at)];
  const look = isWords ? '' : await lookOf(at);
  await switchOn();
  await expect.poll(() => say(at), `${name} says that it is on`).not.toBe(off);
  const on = await say(at);
  await expect.poll(() => page.url(), `the address keeps ${name}`).not.toBe(address);
  await page.reload();
  await expect.poll(() => say(at), `${name} is still on after a reload`).toBe(on);
  await lookAway(page);
  if (!isWords) await expect.poll(() => lookOf(at), `${name} looks as if it is on`).not.toBe(look);
  await page.goBack();
  await expect.poll(() => page.url(), `Back undoes ${name}`).toBe(address);
  await expect.poll(() => say(at), `${name} is as before after Back`).toBe(off);
};

const nameOf = async (control: Locator): Promise<string> =>
  (await control.getAttribute('aria-label')) ?? (await control.innerText()).replaceAll(/\s+/g, ' ').trim();

/** One after the other, those that are off to begin with. */
const tryEach = async (page: Page, controls: Locator, attribute: string): Promise<void> => {
  await expect(controls.first()).toBeVisible();
  for (const control of await controls.all()) {
    const say = attributeOf(attribute);
    if (!['false', 'none'].includes(await say(control))) continue;
    const switchOn = () => control.click();
    await expectToHold(page, { at: control, say, switchOn }, await nameOf(control));
  }
};

const sayText = async (control: Locator): Promise<string> => (await control.innerText()).trim();

const tryChoice = async (page: Page, name: string, apply?: string): Promise<void> => {
  const choice = page.getByRole('main').getByRole('combobox', { name, exact: true });
  const switchOn = async () => {
    await choice.click();
    await page.getByRole('option', { selected: false }).last().click();
    if (apply) await page.getByRole('main').getByRole('button', { name: apply, exact: true }).click();
  };
  await expectToHold(page, { at: choice, say: sayText, switchOn, isWords: true }, name);
};

/** Each means other days than the one before it, also on the first day of a month. */
const PERIODS = ['Hôm qua', '7 ngày', '90 ngày', 'Tháng trước'] as const;

/** The periods lie behind one button, which says the shown one. */
const tryPeriod = async (page: Page, name: (typeof PERIODS)[number]): Promise<void> => {
  const period = page.getByRole('main').getByRole('button', { name: /^Khoảng thời gian: / });
  const switchOn = async () => {
    await period.click();
    await page.getByRole('dialog', { name: 'Khoảng thời gian' }).getByRole('button', { name, exact: true }).click();
  };
  await expectToHold(page, { at: period, say: attributeOf('aria-label'), switchOn, isWords: true }, name);
};

const tryMenu = async (page: Page, name: string): Promise<void> => {
  const menu = page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}: `) });
  const switchOn = async () => {
    await menu.click();
    await page.getByRole('menuitemcheckbox').last().click();
    // Escape closes what opened last: when an order is told meanwhile, that is the message, and the menu comes next.
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toBeHidden({ timeout: 500 });
    }).toPass();
  };
  await expectToHold(page, { at: menu, say: sayText, switchOn, isWords: true }, name);
};

const tryEverySwitch = async (page: Page, path: string, switches: ISwitches): Promise<void> => {
  const main = page.getByRole('main');
  if (switches.tabs) await tryEach(page, main.getByRole('tab'), 'aria-selected');
  if (switches.toggles)
    await tryEach(page, main.locator('button[aria-pressed]').filter({ hasNotText: 'Hàng gọn' }), 'aria-pressed');
  if (switches.shortcuts) await tryEach(page, main.locator(`a[href^="/admin/${path}?"]`), 'aria-current');
  if (switches.periods) for (const name of PERIODS) await tryPeriod(page, name);
  for (const name of switches.choices ?? []) await tryChoice(page, name, switches.apply);
  for (const name of switches.menus ?? []) await tryMenu(page, name);
  if (switches.sorts) {
    const headers = main.getByRole('columnheader').filter({ has: page.getByRole('button') });
    for (const header of await headers.all()) {
      const switchOn = () => header.getByRole('button').click();
      await expectToHold(page, { at: header, say: attributeOf('aria-sort'), switchOn }, await nameOf(header));
    }
  }
};

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.beforeEach(async ({ context, page }) => {
  await continueAs(context, 'finance');
  await closeNews(page);
});

for (const [path, switches] of Object.entries(SWITCHES))
  test(`what is switched on at /admin/${path} says so, stays over a reload and goes with Back`, async ({ page }) => {
    test.setTimeout(180_000);
    await open(page, `/admin/${path}`);
    await tryEverySwitch(page, path, switches);
  });

/** The menu stands beside the page, or behind a button where the screen is narrow; every group of it is unfolded. */
const openMenu = async (page: Page): Promise<Locator> => {
  const menu = page.getByRole('navigation', { name: 'Điều hướng nhân viên' }).filter({ visible: true });
  const opener = page.getByRole('button', { name: 'Mở điều hướng' });
  await expect(menu.or(opener).first()).toBeVisible();
  if (!(await menu.isVisible())) await opener.click();
  const folded = menu.getByRole('button', { expanded: false });
  while ((await folded.count()) > 0) await folded.first().click();
  return menu;
};

const expectMarked = async (page: Page, href: string): Promise<void> => {
  const menu = await openMenu(page);
  const marked = menu.locator('[aria-current]');
  await expect(marked, `the menu marks ${href} alone`).toHaveCount(1);
  await expect(marked).toHaveAttribute('href', href);
};

/** Without the service of the agent, its pages say so and offer the way back. */
const expectContent = async (page: Page, href: string): Promise<void> => {
  const content = page.getByRole('heading', { level: 1 }).or(page.getByRole('link', { name: 'Về trang chủ' }));
  await expect(content.first(), href).toBeVisible();
};

/** The shop and the AI have a menu each. */
const MENUS = [
  { area: 'shop', first: '/admin/dashboard', atLeast: 30 },
  { area: 'AI', first: '/admin/ai', atLeast: 12 },
];
for (const { area, first, atLeast } of MENUS)
  test(`the menu of the ${area} leads to every page, marks the one that is open, and Back returns`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await page.goto(first);
    await expectContent(page, first);
    const links = (await openMenu(page)).getByRole('link');
    const hrefs = await links.evaluateAll((all: { getAttribute: (name: string) => string }[]) =>
      all.map((link) => link.getAttribute('href')),
    );
    expect(hrefs.length).toBeGreaterThanOrEqual(atLeast);
    let previous = first;
    for (const href of hrefs.filter((other) => other !== first)) {
      const link = (await openMenu(page)).locator(`a[href="${href}"]`);
      await lookAway(page);
      const look = await lookOf(link);
      await link.click();
      await expect(page).toHaveURL(href);
      await expectContent(page, href);
      await expectMarked(page, href);
      await lookAway(page);
      expect(await lookOf(link), `${href} looks marked`).not.toBe(look);
      await page.reload();
      await expectMarked(page, href);
      await page.goBack();
      await expect(page).toHaveURL(previous);
      await expectMarked(page, previous);
      await page.goForward();
      await expect(page).toHaveURL(href);
      // The address changes before the page does, and the page that arrives folds the other groups of the menu.
      await expectMarked(page, href);
      previous = href;
    }
  });

for (const [theme, button] of Object.entries({ light: 'Dùng giao diện sáng', dark: 'Dùng giao diện tối' }))
  test(`a button that waits for a tick shows which one, in the ${theme} theme`, async ({ page }) => {
    await open(page, '/admin/commerce/policies');
    const other = page.getByRole('button', { name: button });
    if (await other.isVisible()) await other.click();
    const main = page.getByRole('main');
    const tick = main.getByRole('checkbox', { name: /^Tôi duyệt đúng các điều khoản này/ }).first();
    await lookAway(page);
    const look = await lookOf(tick);
    await main.getByRole('button', { name: 'Duyệt chính sách' }).first().click();
    await expect(tick).toHaveAttribute('aria-invalid', 'true');
    await lookAway(page);
    await expect.poll(() => lookOf(tick), 'the missing tick looks different').not.toBe(look);
  });
