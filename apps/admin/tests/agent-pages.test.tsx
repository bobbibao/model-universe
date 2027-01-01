import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EDITABLE_FIELDS } from '../src/features/ai/utils/copilot';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T02:00:00.000Z';
const SERVER = 'agent/server';

const openPage = (path: string, answers: Answers) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    [`POST ${SERVER}/threads/search`]: () => ({ body: [] }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { sent, user: userEvent.setup(), ...openAdmin(path) };
};

const action = (type: string, body: object, fields: readonly string[] = []) => ({
  action_id: type,
  type,
  body,
  description: '',
  editable_fields: fields,
});
const discount = {
  option_id: 'o1',
  title: 'Giảm giá nhẹ',
  rationale: '',
  estimate: {},
  tier: 'low',
  actions: [action('apply_discount', { skus: ['MG-1'], percent: 15, duration_days: 7 }, ['percent', 'duration_days'])],
};
const ads = {
  option_id: 'o2',
  title: 'Quảng cáo cả tháng',
  rationale: '',
  estimate: {},
  tier: 'high',
  total_vnd: 9_000_000,
  actions: [
    action('create_ad', { platform: 'meta', daily_budget_vnd: 300_000, duration_days: 30 }, ['daily_budget_vnd']),
  ],
};
const review = {
  type: 'proposal_review',
  summary: 'Không bán được chiếc nào.',
  causes: [],
  sop_refs: [],
  options: [discount, ads],
  recommended_option_id: 'o1',
  allowed_decisions: ['approve', 'edit', 'reject', 'respond'],
  expires_at: null,
  error: null,
};
const stateOf = (values: object, waitsFor?: object) => ({
  values,
  next: [],
  tasks: waitsFor ? [{ id: 'task', name: 'review', interrupts: [{ id: 'i', value: waitsFor }] }] : [],
  metadata: {},
  created_at: AT,
  checkpoint: { thread_id: 't1', checkpoint_id: 'c', checkpoint_ns: '' },
  parent_checkpoint: null,
});
const threadOf = (id: string, status: string, values?: object) => ({
  thread_id: id,
  status,
  created_at: AT,
  updated_at: AT,
  metadata: { kind: 'dead_stock', title: `Đề xuất ${id}`, severity: 'high' },
  values,
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('the inbox of the agent', () => {
  it('asks for what waits, and reads the values that the list leaves out', async () => {
    const { sent, user, address } = openPage('/ai/inbox', {
      [`POST ${SERVER}/threads/search`]: () => ({ body: [threadOf('t1', 'interrupted')] }),
      [`GET ${SERVER}/threads/t1/state`]: () => ({
        body: stateOf({ stage: 'reviewing', opportunity: { summary: 'Tồn quá 90 ngày' } }),
      }),
    });
    expect(await screen.findByRole('link', { name: 'Đề xuất t1' })).toHaveAttribute('href', '/ai/threads/t1');
    expect(screen.getByText('Tồn quá 90 ngày')).toBeInTheDocument();
    expect(sent(`POST ${SERVER}/threads/search`)).toContainEqual(
      expect.objectContaining({ metadata: { graph: 'improvement' }, status: 'interrupted' }),
    );
    await user.click(screen.getByRole('tab', { name: 'Đã đóng' }));
    expect(
      await screen.findByText('Không có đề xuất nào. Các đề xuất cải tiến của AI sẽ hiện tại đây.'),
    ).toBeInTheDocument();
    expect(address()).toBe('/ai/inbox?status=closed');
  });

  it('says when the AI service does not answer', async () => {
    openPage('/ai/inbox', { [`POST ${SERVER}/threads/search`]: () => refusal(503, 'AGENT_UNAVAILABLE') });
    expect(await screen.findByText(/Dịch vụ AI tạm thời không trả lời/)).toBeInTheDocument();
  });

  it('keeps the list when a refresh in the background fails, and asks again on request', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let answer: () => object = () => ({ body: [threadOf('t1', 'interrupted', { stage: 'reviewing' })] });
    openPage('/ai/inbox', { [`POST ${SERVER}/threads/search`]: () => answer() });
    expect(await screen.findByRole('link', { name: 'Đề xuất t1' })).toBeInTheDocument();

    answer = () => refusal(503, 'AGENT_UNAVAILABLE');
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(await screen.findByText(/Dịch vụ AI tạm thời không trả lời/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đề xuất t1' })).toBeInTheDocument();

    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      const retry = screen.getByRole('button', { name: 'Thử lại' });
      expect(retry).toBeEnabled();
      expect(retry).toHaveFocus();
    });

    answer = () => ({ body: [threadOf('t2', 'interrupted', { stage: 'reviewing' })] });
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('link', { name: 'Đề xuất t2' })).toBeInTheDocument();
    expect(screen.queryByText(/Dịch vụ AI tạm thời không trả lời/)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Hộp phê duyệt' })).toHaveFocus();
    });
  });

  it('does not move focus when a background refresh clears the problem on its own', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let answer: () => object = () => ({ body: [threadOf('t1', 'interrupted', { stage: 'reviewing' })] });
    openPage('/ai/inbox', { [`POST ${SERVER}/threads/search`]: () => answer() });
    const link = await screen.findByRole('link', { name: 'Đề xuất t1' });
    link.focus();

    answer = () => refusal(503, 'AGENT_UNAVAILABLE');
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(await screen.findByText(/Dịch vụ AI tạm thời không trả lời/)).toBeInTheDocument();

    answer = () => ({ body: [threadOf('t1', 'interrupted', { stage: 'reviewing' })] });
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    await waitFor(() => {
      expect(screen.queryByText(/Dịch vụ AI tạm thời không trả lời/)).not.toBeInTheDocument();
    });
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(link).toHaveFocus();
  });
});

describe('a proposal', () => {
  const RUN = `POST ${SERVER}/threads/t1/runs/stream`;
  const openProposal = (answers: Answers = {}) => {
    const done = { events: [{ event: 'values', data: { stage: 'measuring' } }] };
    return openPage('/ai/threads/t1', {
      [`GET ${SERVER}/threads/t1`]: () => ({ body: threadOf('t1', 'interrupted') }),
      [`GET ${SERVER}/threads/t1/state`]: () => ({ body: stateOf({ stage: 'reviewing' }, review) }),
      [`POST ${SERVER}/threads/t1/history`]: () => ({ body: [stateOf({ stage: 'reviewing' })] }),
      [RUN]: () => done,
      ...answers,
    });
  };

  it('is approved with only the fields that somebody changed, as numbers', async () => {
    const { sent, user } = openProposal();
    const percent = await screen.findByLabelText('Mức giảm (%)');
    await user.clear(percent);
    await user.type(percent, '12,5');
    await user.click(screen.getByRole('button', { name: 'Duyệt phương án' }));
    expect(sent(RUN)).toEqual([]);
    await user.click(await screen.findByRole('button', { name: 'Duyệt' }));
    expect(await screen.findByText('Đã ghi nhận quyết định.')).toBeInTheDocument();
    expect(sent(RUN)).toEqual([
      expect.objectContaining({
        assistant_id: 'improvement',
        command: { resume: { type: 'edit', option_id: 'o1', args: { percent: 12.5 } } },
      }),
    ]);
  });

  it('is not sent with a number that is none, nor refused without a reason', async () => {
    const { sent, user } = openProposal();
    await user.type(await screen.findByLabelText('Mức giảm (%)'), 'x');
    await user.click(screen.getByRole('button', { name: 'Duyệt phương án' }));
    expect(screen.getByText('Hãy nhập một số hợp lệ (ví dụ: 10).')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Từ chối' }));
    expect(screen.getByText(/^Hãy ghi lý do/)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(sent(RUN)).toEqual([]);
  });

  it('of high risk needs the typed total and the password, and changes nothing without them', async () => {
    let isRight = false;
    const { sent, user } = openProposal({
      'POST step-up': () =>
        isRight ? { body: { steppedUpAt: AT, validSeconds: 300 } } : refusal(401, 'INVALID_CREDENTIALS'),
      [RUN]: () => refusal(409, 'SECOND_ADMIN_REQUIRED'),
    });
    await user.click(await screen.findByRole('radio', { name: /Quảng cáo cả tháng/ }));
    expect(screen.queryByLabelText('Ngân sách ngày')).not.toBeInTheDocument();
    const approve = async (): Promise<void> => {
      await user.click(screen.getByRole('button', { name: 'Duyệt phương án' }));
      await user.click(await screen.findByRole('button', { name: 'Duyệt' }));
    };
    await user.type(screen.getByLabelText(/Nhập lại mật khẩu/), 'sai');
    await user.type(screen.getByLabelText(/Gõ tổng số tiền/), '8000000');
    await user.click(screen.getByRole('button', { name: 'Duyệt phương án' }));
    expect(screen.getByRole('alert')).toHaveTextContent('gõ đúng tổng số tiền');
    await user.clear(screen.getByLabelText(/Gõ tổng số tiền/));
    await user.type(screen.getByLabelText(/Gõ tổng số tiền/), '9000000');
    await approve();
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('mật khẩu không đúng');
    });
    expect(sent(RUN)).toEqual([]);
    isRight = true;
    await user.type(screen.getByLabelText(/Nhập lại mật khẩu/), 'đúng');
    await approve();
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Cần thêm một quản trị viên khác');
    });
    expect(sent(RUN)).toEqual([
      expect.objectContaining({
        command: { resume: { type: 'approve', option_id: 'o2', confirm_total_vnd: 9_000_000 } },
      }),
    ]);
  });

  it('keeps the edited decision and note when the AI service errors mid-stream', async () => {
    const { user } = openProposal({
      [RUN]: () => ({
        events: [
          { event: 'values', data: { stage: 'acting' } },
          { event: 'error', data: 'failed' },
        ],
      }),
    });
    const percent = await screen.findByLabelText('Mức giảm (%)');
    await user.clear(percent);
    await user.type(percent, '18');
    await user.type(screen.getByLabelText('Ghi chú'), 'Giữ lại ghi chú này');
    await user.click(screen.getByRole('button', { name: 'Duyệt phương án' }));
    await user.click(await screen.findByRole('button', { name: 'Duyệt' }));
    expect(
      await screen.findByText('AI gặp lỗi khi xử lý quyết định. Hãy tải lại trang để kiểm tra trạng thái rồi thử lại.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Mức giảm (%)')).toHaveValue('18');
    expect(screen.getByLabelText('Ghi chú')).toHaveValue('Giữ lại ghi chú này');
  });

  it('shows Vietnamese channel names instead of raw channel codes in planned actions', async () => {
    const channelReview = {
      ...review,
      options: [
        {
          ...discount,
          actions: [
            action('switch_channel', { to_channel: 'web', skus: ['MG-1'] }),
            { ...action('switch_channel', { to_channel: 'outlet', skus: ['MG-2'] }), action_id: 'move-2' },
            action('update_sop_checklist', { sop_id: 'QT-01', add_items: ['Chụp góc hộp'] }),
          ],
        },
      ],
    };
    openPage('/ai/threads/t1', {
      [`GET ${SERVER}/threads/t1`]: () => ({ body: threadOf('t1', 'interrupted') }),
      [`GET ${SERVER}/threads/t1/state`]: () => ({ body: stateOf({ stage: 'reviewing' }, channelReview) }),
      [`POST ${SERVER}/threads/t1/history`]: () => ({ body: [stateOf({ stage: 'reviewing' })] }),
    });
    expect(await screen.findByText('Trang bán hàng')).toBeInTheDocument();
    expect(screen.getByText(/Bổ sung vào quy trình QT-01: Chụp góc hộp/)).toBeInTheDocument();
    expect(screen.getByText('Kênh bán giảm giá')).toBeInTheDocument();
  });
});

describe('the copilot', () => {
  const MESSAGES = [{ id: 'm1', type: 'human', content: 'Tạo mã giảm giá' }];
  const coupon = { code: 'AI-KHACH10', title: 'Khách cũ', percent: 10, duration_days: 7 };
  const toolReview = {
    action_requests: [
      { name: 'create_coupon', args: coupon },
      { name: 'write_file', args: { file_path: '/memories/a.md', content: 'Ghi nhớ' } },
    ],
    review_configs: [
      { allowed_decisions: ['approve', 'edit', 'reject'] },
      { allowed_decisions: ['approve', 'reject'] },
    ],
  };

  it('starts a chat, shows the answer and keeps the chat in the address', async () => {
    const answered = { messages: [...MESSAGES, { id: 'm2', type: 'ai', content: 'Xong rồi.' }] };
    const { sent, user, address } = openPage('/ai/copilot', {
      [`POST ${SERVER}/threads`]: () => ({ body: threadOf('c1', 'idle') }),
      [`POST ${SERVER}/threads/c1/runs/stream`]: () => ({ events: [{ event: 'values', data: answered }] }),
      [`GET ${SERVER}/threads/c1/state`]: () => ({ body: stateOf(answered) }),
      [`POST ${SERVER}/threads/c1/history`]: () => ({ body: [stateOf(answered)] }),
    });
    await user.type(await screen.findByLabelText('Câu hỏi hoặc công việc'), 'Tạo mã giảm giá{Enter}');
    expect(await screen.findByText('Xong rồi.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Gửi' })).toBeInTheDocument();
    expect(address()).toBe('/ai/copilot?chat=c1');
    expect(sent(`POST ${SERVER}/threads/c1/runs/stream`)).toEqual([
      expect.objectContaining({
        assistant_id: 'assistant',
        input: { messages: [{ type: 'human', content: 'Tạo mã giảm giá' }] },
      }),
    ]);
  });

  it('keeps the typed question and hides the empty starter screen when the AI service does not answer', async () => {
    const { user } = openPage('/ai/copilot', {
      [`POST ${SERVER}/threads`]: () => refusal(503, 'AGENT_UNAVAILABLE'),
    });
    const box = await screen.findByLabelText('Câu hỏi hoặc công việc');
    await user.type(box, 'Kiểm tra hàng tồn lâu{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Dịch vụ AI tạm thời không trả lời/);
    expect(box).toHaveValue('Kiểm tra hàng tồn lâu');
    expect(screen.queryByText('Hôm nay mình cùng làm gì?')).not.toBeInTheDocument();
  });

  it('keeps tool review edits when resuming fails', async () => {
    const waiting = stateOf({ messages: MESSAGES }, toolReview);
    const { user } = openPage('/ai/copilot?chat=c4', {
      [`GET ${SERVER}/threads/c4/state`]: () => ({ body: waiting }),
      [`POST ${SERVER}/threads/c4/history`]: () => ({ body: [waiting] }),
      [`POST ${SERVER}/threads/c4/runs/stream`]: () => refusal(503, 'AGENT_UNAVAILABLE'),
    });
    const card = within(await screen.findByRole('region', { name: 'Cần bạn duyệt' }));
    await user.click(card.getByText('Sửa trước khi duyệt'));
    const days = card.getByLabelText('Thời gian (ngày)');
    await user.clear(days);
    await user.type(days, '5');
    await user.click(card.getByRole('button', { name: 'Gửi quyết định' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Dịch vụ AI tạm thời không trả lời/);
    expect(card.getByLabelText('Thời gian (ngày)')).toHaveValue('5');
  });

  // Another chat than above: the client shares a read of the same chat that is still on its way.
  it('changes nothing before each call has its answer', async () => {
    const RUN = `POST ${SERVER}/threads/c2/runs/stream`;
    const waiting = stateOf({ messages: MESSAGES }, toolReview);
    let isAnswered = false;
    const current = () => (isAnswered ? stateOf({ messages: MESSAGES }) : waiting);
    const { sent, user } = openPage('/ai/copilot?chat=c2', {
      [`GET ${SERVER}/threads/c2/state`]: () => ({ body: current() }),
      [`POST ${SERVER}/threads/c2/history`]: () => ({ body: [current()] }),
      [RUN]: () => {
        isAnswered = true;
        return { events: [{ event: 'values', data: { messages: MESSAGES } }] };
      },
    });
    const card = within(await screen.findByRole('region', { name: 'Cần bạn duyệt' }));
    expect(screen.getByLabelText('Câu hỏi hoặc công việc')).toBeDisabled();
    await user.click(card.getByText('Sửa trước khi duyệt'));
    const days = card.getByLabelText('Thời gian (ngày)');
    await user.clear(days);
    await user.type(days, '3');
    await user.click(card.getAllByRole('radio', { name: 'Từ chối' })[1]!);
    await user.click(card.getByRole('button', { name: 'Gửi quyết định' }));
    await waitFor(() => {
      expect(sent(RUN)).toEqual([
        expect.objectContaining({
          command: { resume: { decisions: [{ type: 'edit', args: { duration_days: 3 } }, { type: 'reject' }] } },
        }),
      ]);
    });
    // The chat reads its state again at the end of the run.
    await waitFor(() => {
      expect(screen.getByLabelText('Câu hỏi hoặc công việc')).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Gửi' })).toBeInTheDocument();
    });
  });

  it('shows Vietnamese tool names while the assistant uses tools', async () => {
    const withTool = {
      messages: [
        ...MESSAGES,
        {
          id: 'm2',
          type: 'ai',
          content: '',
          tool_calls: [
            { id: 'tc1', name: 'create_coupon', args: {} },
            { id: 'tc2', name: 'get_sales_summary', args: {} },
          ],
        },
      ],
    };
    openPage('/ai/copilot?chat=c5', {
      [`GET ${SERVER}/threads/c5/state`]: () => ({ body: stateOf(withTool) }),
      [`POST ${SERVER}/threads/c5/history`]: () => ({ body: [stateOf(withTool)] }),
    });
    expect(await screen.findByText('Đang dùng: Tạo mã ưu đãi, Xem tổng kết bán hàng')).toBeInTheDocument();
    expect(screen.queryByText(/create_coupon/)).not.toBeInTheDocument();
  });

  it('lets a person edit the fields of the contract', () => {
    const vectors = JSON.parse(
      readFileSync(
        resolve(import.meta.dirname, '../../../packages/contracts/test-vectors/copilot/write-tools.json'),
        'utf8',
      ),
    ) as { cases: { tool: string; editable_fields: string[] }[] };
    for (const { tool, editable_fields: fields } of vectors.cases) expect(EDITABLE_FIELDS[tool] ?? []).toEqual(fields);
  });
});

describe('what the agent did', () => {
  it('is taken back where there is a way back', async () => {
    const row = (id: number, canRevert: boolean) => ({
      id,
      idempotencyKey: `t1:a${id}`,
      endpoint: 'pricing/discounts',
      status: 'applied',
      answer: { ref: 'r', detail: `giảm giá ${id}` },
      canRevert,
      revertedAt: null,
      threadId: 't1',
      writeClass: 'shop_change',
      approvalMode: 'grant',
      approverUserId: 1,
      riskTier: 'low',
      traceId: null,
      createdAt: AT,
    });
    const { sent, user } = openPage('/ai/audit', {
      'GET agent/actions': () => ({ body: { items: [row(1, true), row(2, false)], page: 1, perPage: 20, total: 2 } }),
      'POST agent/actions/t1%3Aa1/revert': () => ({ body: { ref: 'r', detail: 'reverted' } }),
    });
    const buttons = await screen.findAllByRole('button', { name: /^Hoàn tác Giảm giá sản phẩm/ });
    expect(buttons).toHaveLength(1);
    await user.click(buttons[0]!);
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    expect(await screen.findByText('Đã hoàn tác.')).toBeInTheDocument();
    expect(sent('POST agent/actions/t1%3Aa1/revert')).toHaveLength(1);
  });
});

describe('the settings of the agent', () => {
  const MODES = {
    promotion: 'ask',
    facebook_post: 'ask',
    ads_meta: 'off',
    ads_google: 'off',
    ads_tiktok: 'off',
    inventory: 'ask',
    ops_tasks: 'ask',
  };
  const setting = (key: string, value: unknown) => ({ key, value, version: 4, updatedAt: AT });
  const SETTINGS = {
    settings: [
      setting('growth.enabled', true),
      setting('growth.goal', { revenue_target_vnd: 'auto', margin_floor_pct: 15, max_spend_ratio_pct: 5 }),
      setting('growth.caps', { monthly_ad_cap_vnd: 'auto', per_campaign_vnd: 3_000_000, per_day_vnd: 500_000 }),
      setting('autonomy', MODES),
      setting('brand.approved', true),
      setting('approvals.high.two_person', false),
      setting('market.trend_keywords', []),
    ],
    targets: null,
    history: [],
  };

  it('let a capability act alone against its record only with a reason', async () => {
    let isRefused = true;
    const { sent, user } = openPage('/ai/settings', {
      'GET agent/settings': () => ({ body: SETTINGS }),
      'PUT agent/settings': () =>
        isRefused
          ? {
              status: 400,
              body: {
                error: 'no',
                code: 'invalid_request',
                reason: 'NOT_EARNED_YET',
                details: [{ path: 'promotion', message: 'x' }],
              },
            }
          : { status: 204 },
    });
    await user.click(await screen.findByRole('combobox', { name: /Khuyến mãi/ }));
    await user.click(await screen.findByRole('option', { name: 'Tự làm việc rủi ro thấp' }));
    await user.click(screen.getByRole('button', { name: 'Lưu mức tự chủ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Khuyến mãi (giảm giá, mã giảm giá)');
    const force = screen.getByRole('button', { name: 'Vẫn cho phép, tôi chịu rủi ro' });
    expect(force).toBeDisabled();
    await user.type(screen.getByLabelText('Lý do thay đổi'), 'Đã theo dõi');
    isRefused = false;
    await user.click(force);
    expect(await screen.findByText('Đã lưu cài đặt.')).toBeInTheDocument();
    expect(sent('PUT agent/settings')).toMatchObject([
      { isForced: false, expectedVersion: 4 },
      {
        isForced: true,
        reason: 'Đã theo dõi',
        change: { key: 'autonomy', value: { ...MODES, promotion: 'auto_low' } },
      },
    ]);
  });

  it('are not saved while an amount is missing', async () => {
    const { sent, user } = openPage('/ai/settings', {
      'GET agent/settings': () => ({ body: SETTINGS }),
      'PUT agent/settings': () => ({ status: 204 }),
    });
    await user.click(await screen.findByRole('switch', { name: /Doanh thu mục tiêu/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu mục tiêu' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy điền đầy đủ các ô');
    expect(sent('PUT agent/settings')).toEqual([]);
    await user.type(screen.getByRole('textbox', { name: /^Doanh thu mục tiêu/ }), '90000000');
    await user.click(screen.getByRole('button', { name: 'Lưu mục tiêu' }));
    await waitFor(() => {
      expect(sent('PUT agent/settings')).toMatchObject([{ change: { value: { revenue_target_vnd: 90_000_000 } } }]);
    });
  });
});

describe('the settings of the customer assistant', () => {
  const NAMES = ['orders', 'wishlist', 'viewed', 'points', 'addresses', 'reviews', 'returns', 'habits', 'preferences'];
  const categories = Object.fromEntries(NAMES.map((name) => [name, true]));
  const SETTINGS = {
    settings: [
      { key: 'assistant.budget', value: { daily_vnd: null }, version: 0, updatedAt: null },
      {
        key: 'assistant.memory',
        value: { enabled: true, retention_days: null, categories },
        version: 2,
        updatedAt: AT,
      },
      { key: 'assistant.reflexes', value: false, version: 0, updatedAt: null },
    ],
    targets: null,
    assistantSpentTodayVnd: 12_345,
    history: [],
  };
  const OVERVIEW = {
    ...{ days: 7, spentTodayVnd: 12_345, spentThisMonthVnd: 340_000, handoffCount: 2 },
    ...{ correctedCount: 3, shortenedCount: 1 },
    tiers: [
      { tier: 'code', count: 1 },
      { tier: 'fast', count: 3 },
    ],
    firstWordMs: { median: 900, p95: 2_400 },
    totalMs: null,
  };
  const REFLEX = {
    ...{ id: 'r-1', locale: 'vi', template: 'Đơn đang {order_status}.', examples: ['đơn # đâu'] },
    ...{ isTaught: false, status: 'on', ownerOff: false, hits: 12, unhelped: 1, matches: 0, misses: 0 },
  };
  const open = (answers: Answers = {}, path = '/ai/assistant') =>
    openPage(path, {
      'GET agent/assistant/overview': () => ({ body: OVERVIEW }),
      'GET agent/assistant/reflexes': () => ({ body: [REFLEX] }),
      'GET agent/settings': () => ({ body: SETTINGS }),
      'PUT agent/settings': () => ({ status: 204 }),
      ...answers,
    });

  it('are apart from what it did, what it cost and who answered', async () => {
    open({}, '/ai');
    const overview = within(await screen.findByRole('region', { name: 'Trợ lý đã làm gì' }));
    expect(overview.getByText('0,9 giây')).toBeInTheDocument();
    expect(overview.getByText('95% câu trong 2,4 giây')).toBeInTheDocument();
    expect(overview.getByText('3 (75%)')).toBeInTheDocument();
    expect(overview.getByText(/3 viết lại, 1 bỏ câu sai/)).toBeInTheDocument();
    expect(overview.getByText(/12\.345/)).toBeInTheDocument();
  });

  it('let an admin allow learned answers, and switch one of them off', async () => {
    const { sent, user } = open({
      'PUT agent/assistant/reflexes/r-1': () => ({ body: { ...REFLEX, ownerOff: true } }),
    });
    await user.click(await screen.findByRole('switch', { name: 'Dùng câu: đơn # đâu' }));
    expect(await screen.findByText('Bạn đã tắt')).toBeInTheDocument();
    expect(sent('PUT agent/assistant/reflexes/r-1')).toEqual([{ isOn: false }]);
    await user.click(screen.getByRole('switch', { name: /trả lời ngay những câu hay gặp/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu cách học' }));
    await waitFor(() => {
      expect(sent('PUT agent/settings')).toMatchObject([
        { change: { key: 'assistant.reflexes', value: true }, expectedVersion: 0 },
      ]);
    });
  });

  it('stay on the overview and explain when the AI service does not answer, with a retry', async () => {
    let isUp = false;
    const { user } = open(
      {
        [`POST ${SERVER}/threads/search`]: () =>
          isUp ? { body: [threadOf('t1', 'interrupted')] } : refusal(503, 'AGENT_UNAVAILABLE'),
      },
      '/ai',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/Dịch vụ AI tạm thời không trả lời/);
    expect(screen.getByRole('region', { name: 'Trợ lý đã làm gì' })).toBeInTheDocument();
    isUp = true;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Mở hộp phê duyệt')).toBeInTheDocument();
  });

  it('stay on the page when the agent does not answer, and let staff retry reflexes', async () => {
    let isUp = false;
    const { user } = open({
      'GET agent/assistant/reflexes': () => (isUp ? { body: [REFLEX] } : refusal(503, 'AGENT_UNAVAILABLE')),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Dịch vụ AI tạm thời không trả lời/);
    expect(screen.getByRole('button', { name: 'Lưu ngân sách' })).toBeInTheDocument();
    isUp = true;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('switch', { name: 'Dùng câu: đơn # đâu' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('have no limit of a day until an admin sets an amount', async () => {
    const { sent, user } = open();
    await user.click(await screen.findByRole('switch', { name: 'Giới hạn chi phí mỗi ngày' }));
    await user.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy điền đầy đủ các ô');
    await user.type(screen.getByRole('textbox', { name: /^Tối đa mỗi ngày/ }), '50000');
    await user.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    await waitFor(() => {
      expect(sent('PUT agent/settings')).toMatchObject([
        { change: { key: 'assistant.budget', value: { daily_vnd: 50_000 } }, expectedVersion: 0 },
      ]);
    });
  });

  it('switch off one kind of data and keep the rest for some days', async () => {
    const { sent, user } = open();
    await user.click(await screen.findByRole('switch', { name: 'Địa chỉ nhận hàng' }));
    await user.click(screen.getByRole('switch', { name: 'Tự xóa sau một thời gian' }));
    await user.type(screen.getByRole('textbox', { name: /^Số ngày giữ/ }), '1.5');
    await user.click(screen.getByRole('button', { name: 'Lưu trí nhớ' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy điền đầy đủ các ô');
    await user.clear(screen.getByRole('textbox', { name: /^Số ngày giữ/ }));
    await user.type(screen.getByRole('textbox', { name: /^Số ngày giữ/ }), '180');
    await user.click(screen.getByRole('button', { name: 'Lưu trí nhớ' }));
    const value = { enabled: true, retention_days: 180, categories: { ...categories, addresses: false } };
    await waitFor(() => {
      expect(sent('PUT agent/settings')).toMatchObject([
        { change: { key: 'assistant.memory', value }, expectedVersion: 2 },
      ]);
    });
  });
});
