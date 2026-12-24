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
  AGENT_NOT_CONFIGURED: 'Máy chủ chưa kết nối dịch vụ AI. Hãy báo người quản lý hệ thống.',
  AGENT_REFUSED_SHOP: 'Dịch vụ AI không nhận ra cửa hàng. Hãy báo người quản lý hệ thống.',
  AGENT_UNAVAILABLE: 'Dịch vụ AI tạm thời không trả lời. Vui lòng thử lại sau ít phút.',
  BRAND_NOT_APPROVED:
    'Hãy duyệt tài liệu thương hiệu trước. Trước đó các năng lực bán hàng chỉ được tắt hoặc quan sát.',
  BULK_PRODUCT_CHANGED:
    'Có sản phẩm vừa thay đổi hoặc không đủ điều kiện, nên chưa sản phẩm nào được sửa. Hãy tải lại và chọn lại.',
  CALLS_CHANGED: 'Thao tác chờ duyệt đã thay đổi. Hãy tải lại trang.',
  CATALOG_REVIEW_REQUIRED: 'Hãy kiểm tra và lưu loại hàng, tình trạng của sản phẩm trước.',
  CATEGORY_IN_USE: 'Nhóm vẫn còn sản phẩm. Hãy chuyển sản phẩm sang nhóm khác trước khi xóa.',
  CATEGORY_NAME_TAKEN: 'Đã có nhóm sản phẩm mang tên này.',
  CATEGORY_SLUG_TAKEN: 'Đã có nhóm sản phẩm dùng đường dẫn này.',
  COMBINATION_EXISTS: 'Mẫu này đã có sản phẩm với đúng loại hàng và tình trạng đó. Hãy nhập hàng vào sản phẩm ấy.',
  CONDITION_CHANGED: 'Tình trạng vừa được người khác sửa. Hãy tải lại trước khi lưu.',
  CONDITION_EXISTS: 'Đã có tình trạng mang mã này.',
  CONDITION_HAS_CHILDREN: 'Hãy chuyển hoặc ngừng dùng các nhánh con trước.',
  CONDITION_IMPACT_CONFIRMATION: 'Có sản phẩm đang dùng nhánh này. Hãy xác nhận trước khi chuyển hoặc ngừng dùng.',
  CONDITION_INVALID: 'Các tình trạng đã chọn không hợp lệ hoặc không áp dụng cho loại hàng này.',
  CONDITION_IN_USE: 'Có sản phẩm hoặc lịch sử đang dùng tình trạng này. Hãy ngừng dùng thay vì xóa.',
  CONDITION_PARENT_INVALID: 'Nhánh cha không tồn tại hoặc nằm bên dưới nhánh này.',
  EDIT_NOT_VALID: 'Nội dung điều chỉnh không hợp lệ.',
  FIELD_NOT_EDITABLE: 'Có ô không được phép sửa trong phương án này.',
  FILE_CHANGED: 'Tệp bị thay đổi trong lúc kiểm tra. Hãy tải lên lại.',
  FILE_SIZE: 'Ảnh quá lớn.',
  FILE_TYPE: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.',
  HIGH_RISK_NOT_EDITABLE: 'Phương án rủi ro cao không sửa trực tiếp được. Hãy yêu cầu Agent phân tích thêm.',
  MODEL_UNKNOWN: 'Mẫu này không còn trong danh mục.',
  NOTHING_TO_DECIDE: 'Đề xuất này không còn chờ duyệt. Hãy tải lại trang.',
  NOTHING_TO_UNDO: 'Thao tác này không hoàn tác được.',
  NOT_EARNED_YET: 'Có năng lực chưa đủ kết quả tốt để tự làm.',
  NOT_THE_SAME_MODEL: 'Chỉ chuyển được giữa hai tổ hợp đã kiểm tra của cùng một mẫu.',
  OPTION_NOT_FOUND: 'Phương án này không còn trong đề xuất. Hãy tải lại trang.',
  OUT_OF_STOCK: 'Không đủ hàng sẵn bán.',
  OWNERSHIP_UNSETTLED: 'Cửa hàng chưa sở hữu món hàng cầm cố này.',
  PARTNER_LISTING_REQUIRED: 'Đối tác quản lý sản phẩm này trong tin bán của họ.',
  PLATFORM_ERROR: 'Facebook hoặc nền tảng quảng cáo đang báo lỗi. Vui lòng thử lại sau ít phút.',
  PLATFORM_NOT_CONNECTED: 'Nền tảng này chưa được kết nối.',
  PRICE_CHANGED: 'Giá vừa được người khác thay đổi. Hãy tải lại trước khi lưu giá mới.',
  PRODUCT_NOT_FOUND: 'Có sản phẩm không còn tồn tại.',
  PRODUCT_NOT_RECEIVABLE: 'Có sản phẩm đang tạm giữ kiểm tra nên chưa nhập kho được.',
  REAL_PHOTO_REQUIRED: 'Hàng 2hand cần ảnh chính là ảnh thật đã tải lên trước khi bán.',
  REFERENCE_UNKNOWN: 'Nhóm sản phẩm hoặc nhà cung cấp đã chọn không còn tồn tại.',
  REQUEST_KEY_REUSED: 'Yêu cầu này đã được dùng cho một lần lưu khác. Hãy tải lại trang.',
  SECOND_ADMIN_REQUIRED: 'Đã ghi nhận phê duyệt của bạn. Cần thêm một quản trị viên khác duyệt phương án này.',
  SETTING_CHANGED: 'Cài đặt vừa được người khác thay đổi. Hãy tải lại trang trước khi lưu.',
  SKU_IDENTITY_LOCKED:
    'Sản phẩm đã có tồn kho hoặc lịch sử nên không đổi được loại hàng và tình trạng. Hãy thêm tổ hợp mới.',
  SKU_TAKEN: 'Đã có sản phẩm khác dùng SKU này.',
  SOURCE_PUBLICATION_REQUIRED: 'Hãy công bố món hàng này từ hồ sơ thu mua hoặc cầm cố.',
  STEP_UP_REQUIRED: 'Hãy nhập lại mật khẩu trước khi duyệt.',
  STOCK_CHANGED: 'Tồn kho vừa thay đổi. Hãy tải lại trước khi điều chỉnh.',
  STOCK_PARTNER_OWNED: 'Đối tác quản lý tồn kho của sản phẩm này.',
  STOCK_RANGE: 'Tồn kho sau điều chỉnh phải từ 0 đến 100.000.',
  STOCK_UNCHANGED: 'Tồn kho không thay đổi.',
  SUPPLIER_UNAVAILABLE: 'Nhà cung cấp này không còn hoạt động.',
  TASK_CANCELLED: 'Agent đã rút lại công việc này.',
  TOTAL_NOT_CONFIRMED: 'Tổng số tiền bạn gõ không khớp với phương án.',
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
  /** The fields it is about. */
  readonly paths: readonly string[];

  constructor(response: Response, error: ApiError | undefined) {
    super(`${textOf(error)}${waitText(response)}`);
    this.name = 'ApiProblem';
    this.status = response.status;
    this.reason = error?.reason;
    this.paths = error?.details?.map(({ path }) => path) ?? [];
  }
}

export const problemMessage = (error: unknown): string => {
  if (error instanceof ApiProblem) return error.message;
  // What `fetch` throws when no answer came.
  if (error instanceof TypeError) return 'Không kết nối được với máy chủ. Hãy kiểm tra mạng rồi thử lại.';
  return FALLBACK;
};
