import { OFFERED_MODEL, photo, SKU, uploadPhotos } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

const DAY = 86_400_000;

/** A loan against a model: quote, signatures, custody, payout, extension, repayment and return. */
export const pawn: IScenario = {
  name: '09-pawn',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    const photos = await uploadPhotos(shop, 'customer', 'pawn', [21, 22, 23]);
    const request = {
      requestKey: 'acceptance-pawn',
      asset: OFFERED_MODEL,
      evidenceIds: photos,
      referenceProductId: await shop.productId(SKU.service),
    };
    await shop.post('guest', '/api/pawn', request);
    await shop.post('customer', '/api/pawn', { ...request, evidenceIds: photos.slice(1) });
    await shop.post('stranger', '/api/pawn', request);
    const created = await shop.post('customer', '/api/pawn', request);
    await shop.post('customer', '/api/pawn', request);
    const id = created.number('data.id');
    const [mine, admin] = [`/api/pawn/${id}`, `/api/admin/pawn/${id}`];
    for (const visitor of ['guest', 'stranger', 'customer'] as const) await shop.get(visitor, mine);

    let version = created.number('data.version');
    const send = async (as: 'customer' | 'admin', path: string, body: object) => {
      const answer = await shop.post(as, path, { expectedVersion: version, ...body });
      if (answer.status === 200) version = answer.number('data.version');
      return answer;
    };
    const act = (as: 'customer' | 'admin', body: object) => send(as, `${as === 'admin' ? admin : mine}/actions`, body);
    const quote = {
      action: 'quote',
      appraisalVnd: 900_000,
      principalVnd: 600_000,
      termDays: 30,
      disposalAfterGrace: false,
      details: 'Lãi ngày theo chính sách đã duyệt; không xử lý tài sản khi chưa có thỏa thuận.',
    };
    await shop.post('staff', `${admin}/actions`, { ...quote, expectedVersion: version });
    await act('admin', { ...quote, principalVnd: 899_999 });
    await act('admin', quote);
    await act('customer', { action: 'accept', termsAccepted: false, disposalTermsAccepted: false });
    await act('customer', { action: 'accept', termsAccepted: true, disposalTermsAccepted: false });
    await act('admin', {
      action: 'confirm_contract',
      contractReference: 'ACCEPTANCE-1',
      bilateralSignatureVerified: true,
    });
    await act('customer', {
      action: 'attach_contract',
      evidenceIds: [await shop.upload('customer', 'pawn', photo(24))],
    });
    await act('admin', {
      action: 'confirm_contract',
      contractReference: 'ACCEPTANCE-1',
      bilateralSignatureVerified: true,
    });
    await act('admin', {
      action: 'verify_documents',
      identityVerified: true,
      ownershipVerified: true,
      evidenceIds: [await shop.upload('admin', 'pawn', photo(25))],
      details: 'Đã xem giấy tờ',
    });

    const money = (kind: string, amountVnd: number, extra: object = {}) =>
      send('admin', `${admin}/${kind}`, {
        amountVnd,
        externalReference: `ACCEPTANCE-PAWN-${kind.toUpperCase()}`,
        moneyVerified: true,
        details: 'Đã đối chiếu sao kê',
        ...extra,
      });
    await money('disbursement', 600_000);
    await act('admin', {
      action: 'receive_asset',
      custodyReference: 'ACCEPTANCE-CUSTODY',
      handoverVerified: true,
      conditionMatchesAgreement: true,
      details: 'Nhận đúng tình trạng',
    });
    await money('disbursement', 599_999);
    await money('disbursement', 600_000, { moneyVerified: false });
    const paidOut = await money('disbursement', 600_000);
    await shop.get('customer', mine);

    const due = Date.parse(paidOut.text('data.dueAt'));
    const extended = await act('customer', {
      action: 'request_extension',
      proposedDueAt: new Date(due + 5 * DAY).toISOString(),
      details: 'Xin thêm 5 ngày',
    });
    await act('admin', { action: 'extension_decision', accepted: true, details: 'Chưa nhận tiền' });
    await money('extension-credit', extended.number('data.extensionRequest.creditDueVnd'));
    const agreed = await act('admin', {
      action: 'extension_decision',
      accepted: true,
      details: 'Đã nhận tiền gia hạn',
    });
    await act('admin', { action: 'handback', handoverVerified: true, details: 'Chưa trả nợ' });
    const remaining = agreed.number('data.estimate.remainingVnd');
    await money('redemption', remaining + 1);
    await money('redemption', remaining);
    await act('admin', { action: 'handback', handoverVerified: true, details: 'Đã trả lại mô hình' });

    await shop.get('customer', mine);
    await shop.get('customer', '/api/pawn');
    await shop.get('stranger', '/api/pawn');
    await shop.get('customer', '/api/pawn/notifications');
    await shop.get('admin', admin);
    await shop.get('admin', '/api/admin/pawn');
  },
};
