import type { components } from '@mu/api-client';

type ApiError = components['schemas']['ApiError'];

const MESSAGES: Readonly<Record<string, string>> = {
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng.',
  ACCOUNT_LOCKED: 'Tài khoản này đang bị khóa. Hãy liên hệ chủ cửa hàng.',
  BACK_OFFICE_ONLY: 'Tài khoản này không dùng được trang quản trị.',
  WRONG_SECOND_FACTOR: 'Mã không đúng hoặc đã được dùng. Hãy nhập mã mới nhất trong ứng dụng.',
  SECOND_FACTOR_NOT_CONFIGURED: 'Máy chủ chưa cài đặt xác thực hai lớp. Hãy báo người quản lý hệ thống.',
  SECOND_FACTOR_SETUP_NOT_STARTED: 'Phiên cài đặt không còn hiệu lực. Hãy đăng nhập lại từ đầu.',
  TOO_MANY_SIGN_INS: 'Đăng nhập sai quá nhiều lần.',
  TOO_MANY_SECOND_FACTOR_CODES: 'Nhập sai mã quá nhiều lần.',
  TOO_MANY_REQUESTS: 'Có quá nhiều yêu cầu cùng lúc.',
  ALREADY_PAID: 'Đơn này đã thu đủ tiền.',
  ALREADY_RESOLVED: 'Yêu cầu này đã hoàn tất.',
  ALREADY_RESTOCKED: 'Hàng này đã được nhập lại kho.',
  ALREADY_REVIEWED: 'Yêu cầu này đã được kiểm tra. Hãy tải lại trang.',
  BALANCE_REQUIRED: 'Số tiền còn phải thu vừa thay đổi. Hãy tải lại trang và thu đúng số mới.',
  BULK_PRODUCT_CHANGED:
    'Có sản phẩm vừa thay đổi hoặc không đủ điều kiện, nên chưa sản phẩm nào được sửa. Hãy tải lại và chọn lại.',
  CANCEL_REASON_REQUIRED: 'Hãy chọn lý do; lý do khác hoặc lời từ chối cần ít nhất 10 ký tự.',
  CANCEL_REQUEST_PENDING: 'Khách đang yêu cầu hủy. Hãy xử lý yêu cầu hủy trước.',
  CATALOG_REVIEW_REQUIRED: 'Hãy kiểm tra và lưu loại hàng, tình trạng của sản phẩm trước.',
  CATEGORY_IN_USE: 'Nhóm vẫn còn sản phẩm. Hãy chuyển sản phẩm sang nhóm khác trước khi xóa.',
  CATEGORY_NAME_TAKEN: 'Đã có nhóm sản phẩm mang tên này.',
  CATEGORY_SLUG_TAKEN: 'Đã có nhóm sản phẩm dùng đường dẫn này.',
  COLLECTION_AMOUNT: 'Số tiền phải đúng bằng khoản còn lại của đơn.',
  COMBINATION_EXISTS: 'Mẫu này đã có sản phẩm với đúng loại hàng và tình trạng đó. Hãy nhập hàng vào sản phẩm ấy.',
  CONDITION_CHANGED: 'Tình trạng vừa được người khác sửa. Hãy tải lại trước khi lưu.',
  CONDITION_EXISTS: 'Đã có tình trạng mang mã này.',
  CONDITION_HAS_CHILDREN: 'Hãy chuyển hoặc ngừng dùng các nhánh con trước.',
  CONDITION_IMPACT_CONFIRMATION: 'Có sản phẩm đang dùng nhánh này. Hãy xác nhận trước khi chuyển hoặc ngừng dùng.',
  CONDITION_INVALID: 'Các tình trạng đã chọn không hợp lệ hoặc không áp dụng cho loại hàng này.',
  CONDITION_IN_USE: 'Có sản phẩm hoặc lịch sử đang dùng tình trạng này. Hãy ngừng dùng thay vì xóa.',
  CONDITION_PARENT_INVALID: 'Nhánh cha không tồn tại hoặc nằm bên dưới nhánh này.',
  FILE_CHANGED: 'Tệp bị thay đổi trong lúc kiểm tra. Hãy tải lên lại.',
  FILE_SIZE: 'Ảnh quá lớn.',
  FILE_TYPE: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.',
  FINANCE_SCOPE_REQUIRED: 'Việc này cần quyền tài chính do chủ cửa hàng cấp.',
  HANDOVER_CODE: 'Mã nhận hàng không đúng với đơn này.',
  HANDOVER_NOT_VERIFIED: 'Hãy xác nhận đã kiểm tra việc bàn giao.',
  MANUAL_REFUNDS_OFF: 'Khoản hoàn được chuyển qua payOS nên không xác nhận bằng tay được.',
  MEETING_CLOSED: 'Đơn đã bàn giao nên lịch hẹn không đổi được nữa.',
  MEETING_INVALID: 'Giờ hẹn đã qua. Hãy chọn giờ khác.',
  MEETING_NOT_CONFIRMED: 'Hãy xác nhận lịch hẹn trước khi bàn giao.',
  MODEL_UNKNOWN: 'Mẫu này không còn trong danh mục.',
  MONEY_NOT_VERIFIED: 'Hãy xác nhận đã kiểm tra khoản tiền.',
  NOT_THE_SAME_MODEL: 'Chỉ chuyển được giữa hai tổ hợp đã kiểm tra của cùng một mẫu.',
  NO_CANCEL_REQUEST: 'Khách không còn yêu cầu hủy đơn này. Hãy tải lại trang.',
  NO_OPEN_OFFER: 'Không có phương án nào đang chờ khách trả lời.',
  OFFER_ACCEPTED: 'Khách đã đồng ý phương án này nên không đổi được nữa.',
  OFFER_NOT_ACCEPTED: 'Khách chưa đồng ý phương án này.',
  ORDER_IN_TRANSIT: 'Đơn vị vận chuyển đã nhận hàng nên không hủy được nữa.',
  ORDER_NOT_CANCELLABLE: 'Đơn này không hủy được nữa.',
  ORDER_NOT_PAID: 'Đơn này chưa thu đủ tiền.',
  ORDER_NOT_PROCESSING: 'Đơn không còn ở bước chờ xử lý. Hãy tải lại trang.',
  OUT_OF_STOCK: 'Không đủ hàng sẵn bán.',
  OWNERSHIP_UNSETTLED: 'Cửa hàng chưa sở hữu món hàng cầm cố này.',
  OWNER_REQUIRED: 'Chỉ chủ cửa hàng làm được việc này.',
  PARTNER_LISTING_REQUIRED: 'Đối tác quản lý sản phẩm này trong tin bán của họ.',
  PAYMENT_REFERENCE_REUSED: 'Mã giao dịch này đã được ghi nhận cho một khoản khác.',
  PAYMENT_UNAVAILABLE: 'Chưa kết nối được payOS. Vui lòng thử lại sau ít phút.',
  PAYOUT_ACCOUNT: 'payOS không nhận tài khoản này. Hãy kiểm tra ngân hàng và số tài khoản.',
  PAYOUT_MISMATCH: 'Kết quả của payOS không khớp hồ sơ hoàn tiền. Hãy đối soát trước.',
  PAYOUT_NOT_CONFIGURED: 'Chưa cài đặt payOS chi hộ nên chưa chuyển tiền được từ đây.',
  PAYOUT_NOT_FOUND: 'payOS chưa thấy lệnh chi này.',
  PAYOUT_NOT_SENT: 'Khoản này chưa được gửi lệnh chi.',
  PAYOUT_OPEN: 'Lệnh chi của khoản này vẫn đang mở ở payOS.',
  PAYOUT_UNCONFIRMED: 'Chưa rõ kết quả lệnh chi. Hãy kiểm tra payOS trước khi gửi lại.',
  PREPAYMENT_AMOUNT: 'Số tiền không nằm trong khoảng cho phép của đơn này.',
  PREPAYMENT_REQUIRED: 'Khách chưa chuyển khoản trước nên đơn chưa đi tiếp được.',
  PRICE_CHANGED: 'Giá vừa được người khác thay đổi. Hãy tải lại trước khi lưu giá mới.',
  PRODUCT_NOT_FOUND: 'Có sản phẩm không còn tồn tại.',
  PRODUCT_NOT_RECEIVABLE: 'Có sản phẩm đang tạm giữ kiểm tra nên chưa nhập kho được.',
  REAL_PHOTO_REQUIRED: 'Hàng 2hand cần ảnh chính là ảnh thật đã tải lên trước khi bán.',
  REFERENCE_INVALID: 'Mã giao dịch cần 8 đến 128 chữ, số hoặc các dấu : _ . -',
  REFERENCE_REQUIRED: 'Hãy nhập mã giao dịch ngân hàng.',
  REFERENCE_UNKNOWN: 'Nhóm sản phẩm hoặc nhà cung cấp đã chọn không còn tồn tại.',
  REFUND_AMOUNT: 'Số tiền phải đúng bằng khoản cửa hàng còn phải hoàn.',
  REFUND_CHANGED: 'Hồ sơ hoàn tiền vừa thay đổi. Hãy tải lại trang.',
  REFUND_KEY_REUSED: 'Yêu cầu hoàn này đã được gửi trước đó. Hãy tải lại trang.',
  REFUND_NOT_ALLOCATED: 'Hãy ghi số tiền hoàn cho từng dòng hàng.',
  REFUND_NOT_FULL: 'Hoàn toàn bộ phải đúng bằng số khách đã trả cho hàng hóa.',
  REFUND_TOO_HIGH: 'Số tiền hoàn vượt quá số khách đã trả.',
  REFUND_TO_SOURCE_UNAVAILABLE: 'Chưa hoàn được về tài khoản đã thanh toán. Hãy lập yêu cầu hoàn với tài khoản nhận.',
  REPLACEMENT_CHANGED: 'Mô hình thay thế vừa thay đổi. Hãy gửi phương án mới.',
  REPLACEMENT_UNAVAILABLE: 'Mô hình thay thế không còn đủ hàng.',
  REQUEST_KEY_REUSED: 'Yêu cầu này đã được dùng cho một lần lưu khác. Hãy tải lại trang.',
  RETURN_CLOSED: 'Yêu cầu này đã đóng.',
  RETURN_DAMAGED: 'Hàng hư hỏng không nhập lại kho được.',
  RETURN_NOT_RECEIVED: 'Hãy ghi nhận đã nhận hàng trước.',
  SECOND_APPROVER_REQUIRED: 'Người duyệt phải khác người lập yêu cầu.',
  SKU_IDENTITY_LOCKED:
    'Sản phẩm đã có tồn kho hoặc lịch sử nên không đổi được loại hàng và tình trạng. Hãy thêm tổ hợp mới.',
  SKU_TAKEN: 'Đã có sản phẩm khác dùng SKU này.',
  SOURCE_PUBLICATION_REQUIRED: 'Hãy công bố món hàng này từ hồ sơ thu mua hoặc cầm cố.',
  STATUS_AUTOMATIC: 'Trạng thái của đơn này đổi theo vận đơn hoặc buổi bàn giao, không sửa bằng tay.',
  STATUS_NOT_ALLOWED: 'Đơn không chuyển sang trạng thái này được.',
  STOCK_CHANGED: 'Tồn kho vừa thay đổi. Hãy tải lại trước khi điều chỉnh.',
  STOCK_HELD: 'Mô hình này đang được giữ hoặc đã bán.',
  STOCK_PARTNER_OWNED: 'Đối tác quản lý tồn kho của sản phẩm này.',
  STOCK_RANGE: 'Tồn kho sau điều chỉnh phải từ 0 đến 100.000.',
  STOCK_UNCHANGED: 'Tồn kho không thay đổi.',
  SUPPLIER_UNAVAILABLE: 'Nhà cung cấp này không còn hoạt động.',
  VERSION_CONFLICT: 'Phương án vừa thay đổi. Hãy xem lại rồi thử lại.',
  WAYBILL_EXISTS: 'Đơn đã có vận đơn nên phần còn lại thu khi giao hàng.',
};

/** For a refusal without a reason of its own. */
const MESSAGES_BY_CODE: Readonly<Partial<Record<ApiError['code'], string>>> = {
  invalid_request: 'Có thông tin chưa hợp lệ. Hãy kiểm tra lại các ô đã nhập.',
  unauthorized: 'Phiên đăng nhập đã hết hạn. Hãy tải lại trang để đăng nhập.',
  forbidden: 'Bạn không có quyền thực hiện việc này.',
  not_found: 'Không tìm thấy dữ liệu này. Có thể nó vừa bị xóa.',
};

const FALLBACK = 'Chưa thực hiện được. Vui lòng thử lại sau ít phút.';

const waitText = (response: Response): string => {
  const seconds = Number(response.headers.get('Retry-After'));
  return seconds > 0 ? ` Hãy thử lại sau ${Math.ceil(seconds / 60)} phút.` : '';
};

const textOf = (error: ApiError | undefined): string =>
  (error && (MESSAGES[error.reason ?? ''] ?? MESSAGES_BY_CODE[error.code])) ?? FALLBACK;

/** A refusal of the server; its message is for the person at the screen. */
export class ApiProblem extends Error {
  readonly status: number;
  readonly reason: string | undefined;

  constructor(response: Response, error: ApiError | undefined) {
    super(`${textOf(error)}${waitText(response)}`);
    this.name = 'ApiProblem';
    this.status = response.status;
    this.reason = error?.reason;
  }
}

/** One record of a write for many that the server left as it was. */
export class LeftOut extends Error {
  constructor(reason: string) {
    super(MESSAGES[reason] ?? FALLBACK);
    this.name = 'LeftOut';
  }
}

export const problemMessage = (error: unknown): string => {
  if (error instanceof ApiProblem || error instanceof LeftOut) return error.message;
  // What `fetch` throws when no answer came.
  if (error instanceof TypeError) return 'Không kết nối được với máy chủ. Hãy kiểm tra mạng rồi thử lại.';
  return FALLBACK;
};
