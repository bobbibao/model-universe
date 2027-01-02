import type { components } from '@mu/api-client';

type ApiError = components['schemas']['ApiError'];

const MESSAGES: Readonly<Record<string, string>> = {
  ACCOUNT_LOCKED: 'Tài khoản này đang bị khóa. Hãy liên hệ quản trị viên.',
  ADDRESS_INCOMPLETE: 'Đơn thiếu tên, số điện thoại hoặc địa chỉ đầy đủ của người nhận.',
  ADDRESS_INVALID: 'Địa chỉ không khớp danh mục của đơn vị vận chuyển.',
  AD_CLOSED: 'Quảng cáo này đã kết thúc.',
  AD_NOT_READY: 'Nền tảng chưa tạo xong quảng cáo. Vui lòng thử lại sau ít phút.',
  AGENT_NOT_CONFIGURED: 'Máy chủ chưa kết nối dịch vụ AI. Hãy báo người quản lý hệ thống.',
  AGENT_REFUSED_SHOP: 'Dịch vụ AI không nhận ra cửa hàng. Hãy báo người quản lý hệ thống.',
  AGENT_UNAVAILABLE: 'Dịch vụ AI tạm thời không trả lời. Vui lòng thử lại sau ít phút.',
  ALLOCATION_ALREADY_REVERSED: 'Lần chia này đã được hủy trước đó. Hãy tải lại trang.',
  ALREADY_PAID: 'Đơn này đã thu đủ tiền.',
  ALREADY_RESOLVED: 'Yêu cầu này đã hoàn tất.',
  ALREADY_RESTOCKED: 'Hàng này đã được nhập lại kho.',
  ALREADY_REVIEWED: 'Yêu cầu này đã được kiểm tra. Hãy tải lại trang.',
  ALREADY_SENT: 'Tin này đã được gửi rồi.',
  APPROVED_RECORD: 'Hồ sơ này đã duyệt nên không rút lại được. Hãy đề xuất hồ sơ mới.',
  BACK_OFFICE_ONLY: 'Tài khoản này không dùng được trang quản trị.',
  BALANCE_REQUIRED: 'Số tiền còn phải thu vừa thay đổi. Hãy tải lại trang và thu đúng số mới.',
  BRAND_NOT_APPROVED:
    'Hãy duyệt tài liệu thương hiệu trước. Trước đó các năng lực bán hàng chỉ được tắt hoặc quan sát.',
  BUDGET_EXCEEDED: 'Vượt ngân sách quảng cáo còn lại của tháng. Hãy giảm ngân sách hoặc số ngày.',
  BULK_PRODUCT_CHANGED: 'Có sản phẩm không còn nữa, nên chưa sản phẩm nào được sửa. Hãy tải lại và chọn lại.',
  CALLS_CHANGED: 'Thao tác chờ duyệt đã thay đổi. Hãy tải lại trang.',
  CAMPAIGN_CLOSED: 'Chiến dịch này đã kết thúc.',
  CANCEL_REASON_REQUIRED: 'Hãy chọn lý do; lý do khác hoặc lời từ chối cần ít nhất 10 ký tự.',
  CANCEL_REQUEST_PENDING: 'Khách đang yêu cầu hủy. Hãy xử lý yêu cầu hủy trước.',
  CARRIER_REFUSED: 'SuperAI từ chối yêu cầu này. Hãy kiểm tra địa chỉ, kiện hàng và kho lấy hàng.',
  CARRIER_UNAVAILABLE: 'Hãng này hiện không giao tới địa chỉ của khách. Hãy so sánh phí lại và chọn hãng khác.',
  CATALOG_REVIEW_REQUIRED: 'Hãy kiểm tra và lưu loại hàng, tình trạng của sản phẩm trước.',
  CATEGORIES_CHANGED: 'Danh mục vừa thay đổi. Hãy tải lại trước khi sắp xếp.',
  CATEGORY_CODE_INVALID: 'Mã của danh mục gốc gồm 2 đến 6 chữ hoa hoặc số, vì mã này nằm trong SKU.',
  CATEGORY_CODE_TAKEN: 'Đã có danh mục dùng mã này.',
  CATEGORY_IN_USE: 'Nhóm vẫn còn sản phẩm. Hãy chuyển sản phẩm sang nhóm khác trước khi xóa.',
  CATEGORY_LOOP: 'Không đặt danh mục vào chính nó hoặc vào danh mục con của nó.',
  CATEGORY_NAME_TAKEN: 'Đã có nhóm sản phẩm mang tên này.',
  CATEGORY_SLUG_TAKEN: 'Đã có nhóm sản phẩm dùng đường dẫn này.',
  CATEGORY_UNKNOWN: 'Danh mục này không còn tồn tại. Hãy tải lại trang.',
  CHANGE_DONE: 'Việc này đã làm xong rồi.',
  CHANGE_ENDED: 'Yêu cầu xác nhận này đã hết hạn. Hãy bảo ứng dụng chuẩn bị lại.',
  CHANGE_RUNNING: 'Việc này đang chạy, hoặc câu trả lời bị mất. Hãy xem lại dữ liệu trước khi làm lại.',
  CLAIM_REVIEWED: 'Giao dịch này đã được xử lý trước đó. Hãy tải lại trang.',
  COD_LIMIT: 'Tiền thu hộ vượt mức hãng nhận thu. Hãy ghi nhận khoản khách trả thêm trước.',
  COLLECTION_AMOUNT: 'Số tiền phải đúng bằng khoản còn lại của đơn.',
  COMBINATION_EXISTS: 'Mẫu này đã có sản phẩm với đúng loại hàng và tình trạng đó. Hãy nhập hàng vào sản phẩm ấy.',
  COMPETITOR_NAME_TAKEN: 'Đã có đối thủ mang tên này.',
  COMPETITOR_NOT_FOUND: 'Đối thủ này không còn trong danh sách. Hãy tải lại trang.',
  COMPETITOR_PRICE_INVALID:
    'Giá chưa hợp lệ. Hãy kiểm tra sản phẩm, ngày quan sát; chỉ theo dõi tự động được trang trên website riêng của đối thủ.',
  COMPLIANCE_SCOPE_REQUIRED: 'Việc này chỉ quản trị viên làm được.',
  CONDITION_CASE_PENDING: 'Hãy duyệt tổ hợp tình trạng và giá bán thực S trước khi báo giá.',
  CONDITION_CHANGED: 'Tình trạng vừa được người khác sửa. Hãy tải lại trước khi lưu.',
  CONDITION_EXISTS: 'Đã có tình trạng mang mã này.',
  CONDITION_HAS_CHILDREN: 'Hãy chuyển hoặc ngừng dùng các nhánh con trước.',
  CONDITION_IMPACT_CONFIRMATION: 'Có sản phẩm đang dùng nhánh này. Hãy xác nhận trước khi chuyển hoặc ngừng dùng.',
  CONDITION_INVALID: 'Các tình trạng đã chọn không hợp lệ hoặc không áp dụng cho loại hàng này.',
  CONDITION_IN_USE: 'Có sản phẩm hoặc lịch sử đang dùng tình trạng này. Hãy ngừng dùng thay vì xóa.',
  CONDITION_PARENT_INVALID: 'Nhánh cha không tồn tại hoặc nằm bên dưới nhánh này.',
  CONNECTIONS_NOT_CONFIGURED: 'Máy chủ chưa có khóa cho ứng dụng kết nối. Hãy báo người quản lý hệ thống.',
  CONNECTION_ENDED: 'Kết nối này đã kết thúc.',
  CONNECTION_REQUEST_ENDED: 'Yêu cầu kết nối này đã hết hạn. Hãy kết nối lại từ ứng dụng.',
  CONNECTION_SCOPES: 'Ứng dụng không xin quyền này. Hãy tải lại trang.',
  CORRECTION_REASON: 'Hãy ghi lý do sửa trạng thái.',
  COST_TOO_LARGE: 'Giá vốn của một dòng quá lớn.',
  COST_TYPE_CHANGED: 'Loại chi phí vừa thay đổi. Hãy tải lại trang để lấy đơn giá mới.',
  COST_TYPE_NAME_TAKEN: 'Đã có loại chi phí mang tên này.',
  COST_TYPE_UNAVAILABLE: 'Loại chi phí này đã ngừng dùng hoặc bị xóa.',
  COUPON_CODE_TAKEN: 'Đã có mã ưu đãi trùng tên này.',
  COUPON_IN_USE: 'Mã đã được dùng hoặc đã cấp cho khách. Hãy tạm dừng thay vì xóa.',
  COUPON_REWARD_IMMUTABLE: 'Voucher đã cấp cho khách không sửa hoặc xóa được.',
  COUPON_TERMS_INVALID: 'Điều kiện của mã không hợp lệ, hoặc thấp hơn phần khách đã dùng.',
  CUSTOMER_NOT_ACTIVE: 'Tài khoản khách này đang bị khóa. Hãy bán cho khách lẻ hoặc chọn tài khoản khác.',
  DRAFT_INCOMPLETE: 'Chiến dịch chưa đủ nội dung, lịch hoặc ngân sách để gửi.',
  DRAFT_SUBMITTED: 'Chiến dịch này đã được gửi nên không sửa được nữa. Hãy tạo bản sao.',
  EDIT_NOT_VALID: 'Nội dung điều chỉnh không hợp lệ.',
  ENTRY_ALREADY_REVERSED: 'Khoản này đã được đảo trước đó. Hãy tải lại trang.',
  ENTRY_BEFORE_OPENING: 'Vốn ban đầu phải là khoản sớm nhất. Hãy xem lại ngày.',
  ENTRY_IS_REVERSAL: 'Khoản đảo không đảo lại được. Hãy ghi nhận một khoản mới.',
  EXPENSE_ALREADY_PAID: 'Khoản này đã được ghi nhận là đã trả. Hãy tải lại trang.',
  EXPENSE_ALREADY_REVERSED: 'Khoản này đã được đảo trước đó.',
  EXPENSE_DRAFT_CHANGED: 'Khoản chờ thanh toán vừa thay đổi. Hãy tải lại trang.',
  EXPENSE_IS_REVERSAL: 'Khoản đảo không đảo lại được. Hãy ghi nhận một khoản mới.',
  EXPENSE_TOO_LARGE: 'Thành tiền vượt mức tối đa của một khoản chi phí.',
  FIELD_NOT_EDITABLE: 'Có ô không được phép sửa trong phương án này.',
  FILE_CHANGED: 'Tệp bị thay đổi trong lúc kiểm tra. Hãy tải lên lại.',
  FILE_SIZE: 'Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn hoặc bớt ảnh rồi lưu lại.',
  FILE_TYPE: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.',
  FINANCE_SCOPE_REQUIRED: 'Việc này chỉ quản trị viên làm được.',
  FUND_TOO_LOW: 'Tiền hiện có của cửa hàng không đủ để rút khoản này.',
  FUTURE_DAY: 'Không ghi nhận trước cho ngày chưa tới.',
  GIFT_ADDRESS_MISSING: 'Khách chưa gửi địa chỉ nhận quà.',
  GIFT_FULFILLED: 'Quà này đã được ghi nhận giao trước đó.',
  GOODS_NOT_AVAILABLE: 'Có mô hình vừa hết hàng hoặc cửa hàng không bán được. Hãy xem lại các dòng hàng.',
  HANDOVER_CODE: 'Mã nhận hàng không đúng với đơn này.',
  HANDOVER_NOT_VERIFIED: 'Hãy xác nhận đã kiểm tra việc bàn giao.',
  HIGH_RISK_NOT_EDITABLE: 'Phương án rủi ro cao không sửa trực tiếp được. Hãy yêu cầu AI phân tích thêm.',
  INSPECTION_EVIDENCE_REQUIRED: 'Hãy tải lên video hoặc ảnh kiểm hàng thực tế trước khi gửi giá chốt.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng.',
  INVALID_IMAGE_CONTENT: 'Có ảnh bị hỏng, không mở được. Hãy bỏ ảnh đó hoặc chọn ảnh khác.',
  INVALID_PERIOD: 'Hãy chọn kỳ từ 1 đến 366 ngày.',
  LABEL_NOT_PRINTABLE: 'Có kiện không còn ở cửa hàng. Hãy tải lại danh sách.',
  MANUAL_PRICE_REQUIRED: 'Yêu cầu này cần quản trị viên nhập giá thủ công.',
  MANUAL_REFUNDS_OFF: 'Khoản hoàn được chuyển qua payOS nên không xác nhận bằng tay được.',
  MEDIA_INVALID: 'Có ảnh hoặc video không còn dùng được hoặc không thuộc sản phẩm đã chọn.',
  MEETING_CLOSED: 'Đơn đã bàn giao nên lịch hẹn không đổi được nữa.',
  MEETING_INVALID: 'Giờ hẹn đã qua. Hãy chọn giờ khác.',
  MEETING_NOT_CONFIRMED: 'Hãy xác nhận lịch hẹn trước khi bàn giao.',
  MEMBER_NOT_FOUND: 'Không có tài khoản khách đang hoạt động này.',
  MODEL_UNKNOWN: 'Mẫu này không còn trong danh mục.',
  MONEY_NOT_VERIFIED: 'Hãy xác nhận đã kiểm tra khoản tiền.',
  NOTHING_TO_ALLOCATE: 'Tuần này không còn lợi nhuận để chia sau khi bù lỗ.',
  NOTHING_TO_DECIDE: 'Đề xuất này không còn chờ duyệt. Hãy tải lại trang.',
  NOTHING_TO_UNDO: 'Thao tác này không hoàn tác được.',
  NOT_A_DRAFT: 'Hồ sơ này đã được xử lý. Hãy tải lại trang.',
  NOT_EARNED_YET: 'Có năng lực chưa đủ kết quả tốt để tự làm.',
  NOT_FOR_COURIER: 'Đơn này không giao qua đơn vị vận chuyển.',
  NOT_ON_SALE: 'Chỉ sản phẩm đang bán mới bật nổi bật được.',
  NOT_THE_SAME_MODEL: 'Chỉ chuyển được giữa hai tổ hợp đã kiểm tra của cùng một mẫu.',
  NO_CANCEL_REQUEST: 'Khách không còn yêu cầu hủy đơn này. Hãy tải lại trang.',
  NO_CARRIER: 'Chưa có hãng nào giao tới địa chỉ này. Hãy kiểm tra lại địa chỉ.',
  NO_OPEN_OFFER: 'Không có phương án nào đang chờ khách trả lời.',
  NO_TARGET_PRICE: 'Sản phẩm chưa có giá bán thực S.',
  OFFER_ACCEPTED: 'Khách đã đồng ý phương án này nên không đổi được nữa.',
  OFFER_NOT_ACCEPTED: 'Khách chưa đồng ý phương án này.',
  OPENING_KNOWN: 'Vốn ban đầu đã được nhập. Hãy ghi khoản mới là góp thêm.',
  OPTION_NOT_FOUND: 'Phương án này không còn trong đề xuất. Hãy tải lại trang.',
  ORDER_IN_TRANSIT: 'Đơn vị vận chuyển đã nhận hàng nên không hủy được nữa.',
  ORDER_LINES_INCOMPLETE: 'Đơn vừa thay đổi. Hãy đóng và mở lại đơn này.',
  ORDER_NOT_CANCELLABLE: 'Đơn này không hủy được nữa.',
  ORDER_NOT_PAID: 'Đơn này chưa thu đủ tiền.',
  ORDER_NOT_PROCESSING: 'Đơn không còn ở bước chờ xử lý. Hãy tải lại trang.',
  ORDER_REQUIRED: 'Loại chi phí này tính theo đơn, cần mã đơn hàng.',
  ORDER_REVIEW_CHANGED: 'Đơn vừa được người khác đối soát. Hãy đóng và mở lại để xem bản mới.',
  OUT_OF_STOCK: 'Không đủ hàng sẵn bán.',
  OWNERSHIP_UNSETTLED: 'Cửa hàng chưa sở hữu món hàng cầm cố này.',
  OWNER_REQUIRED: 'Không ai đổi vai trò, khóa hay đặt lại xác thực của quản trị viên chính.',
  OWN_ACCOUNT: 'Bạn không đổi được vai trò hoặc khóa tài khoản của chính mình.',
  PACKAGE_REQUIRED: 'Đơn này chưa có phương án đóng gói. Hãy đo kiện hàng.',
  PACKING_REVIEW: 'Chưa xếp được đơn này vào các thùng đang dùng. Hãy kiểm tra danh mục thùng và số kiện tối đa.',
  PARCEL_UNKNOWN: 'Phương án đóng gói đã đổi nên không còn kiện này. Hãy tải lại trang.',
  PARTNER_BANK_REQUIRED: 'Đối tác cần tài khoản ngân hàng đã xác minh trước khi đổi tài khoản.',
  PARTNER_GUARANTEE_BANK: 'Hãy xác nhận đã chuyển hoàn về đúng tài khoản trong điều khoản tiền đảm bảo.',
  PARTNER_GUARANTEE_HELD: 'Tin đăng đang giữ tiền đảm bảo nên chưa đổi được ở trạng thái này.',
  PARTNER_GUARANTEE_OBLIGATIONS: 'Tin đăng vẫn còn đơn hoặc nghĩa vụ chưa kết thúc nên chưa hoàn tiền đảm bảo được.',
  PARTNER_GUARANTEE_REQUIRED: 'Chưa nhận tiền đảm bảo của tin này nên chưa đăng bán được.',
  PARTNER_GUARANTEE_TRANSFER: 'Khoản chuyển tiền đảm bảo không khớp hoặc không còn hợp lệ. Hãy tải lại trang.',
  PARTNER_LIMIT_EXCEEDED: 'Vượt quá hạn mức số tin hoặc giá trị tin được cấp cho đối tác.',
  PARTNER_LISTING_INVALID: 'Thông tin tin đăng không hợp lệ hoặc vượt mức cho phép.',
  PARTNER_LISTING_REQUIRED: 'Đối tác quản lý sản phẩm này trong tin bán của họ.',
  PARTNER_OBLIGATIONS_OPEN: 'Đối tác vẫn còn tin đang bán, tiền đảm bảo hoặc nghĩa vụ chưa kết thúc.',
  PARTNER_PHOTOS_INVALID: 'Ảnh thực tế của tin đăng không còn hợp lệ.',
  PARTNER_REVIEW_REQUIRED: 'Tin đăng không ở trạng thái phù hợp để thực hiện thao tác này.',
  PARTNER_STATE_CHANGED: 'Hồ sơ hoặc tin đăng vừa thay đổi. Hãy tải lại trang trước khi thao tác.',
  PARTNER_VERIFICATION_REQUIRED: 'Đối tác chưa được xác minh để thực hiện thao tác này.',
  PART_CATEGORY_IN_USE: 'Danh mục còn đồ lẻ hoặc danh mục con nên không xóa được. Hãy ẩn danh mục thay vì xóa.',
  PART_CATEGORY_TWICE: 'Mỗi danh mục chỉ chọn một lần.',
  PART_CHANGED: 'Đồ lẻ này vừa được người khác sửa. Hãy tải lại trước khi lưu.',
  PART_CONDITION_NAME_TAKEN: 'Đã có tình trạng mang tên này.',
  PART_CONDITION_UNKNOWN: 'Tình trạng này không còn tồn tại. Hãy tải lại trang.',
  PART_CONDITION_UNSAID: 'Mô hình tương thích có điều kiện cần ghi rõ điều kiện.',
  PART_DEFECT_REQUIRED: 'Hàng có lỗi cần ghi vị trí lỗi, mức độ và ảnh hưởng trước khi bán.',
  PART_FIELD_RESERVED: 'Bạn không có quyền sửa thông tin này. Hãy nhờ quản trị viên.',
  PART_MODEL_CODE_TAKEN: 'Đã có mô hình mang mã này.',
  PART_MODEL_EXISTS: 'Mô hình này đã có trong danh sách. Hãy tìm lại theo tên.',
  PART_MODEL_TWICE: 'Mỗi mô hình tương thích chỉ chọn một lần.',
  PART_NOT_DRAFT: 'Đồ lẻ đã từng đăng bán nên không về bản nháp được. Hãy ẩn hoặc ngừng bán.',
  PART_PHOTO_REQUIRED: 'Đồ lẻ cần ảnh chính là ảnh thật đã tải lên trước khi bán.',
  PART_PRICE_REQUIRED: 'Hãy nhập giá bán trước khi đăng.',
  PART_STOCK_RESERVED: 'Chỉ người phụ trách kho nhập được số lượng ban đầu.',
  PAWN_PAYMENT_AMOUNT_INVALID: 'Số tiền vượt quá dư nợ còn lại của hợp đồng cầm cố.',
  PAWN_STATEMENT_STALE: 'Phụ lục thanh lý đã cũ so với khoản thu hoặc ngày tính lãi hiện tại. Hãy lập phụ lục mới.',
  PAYMENT_REFERENCE_REUSED: 'Mã giao dịch này đã được ghi nhận cho một khoản khác.',
  PAYMENT_UNAVAILABLE: 'Chưa kết nối được payOS. Vui lòng thử lại sau ít phút.',
  PAYOUT_ACCOUNT: 'payOS không nhận tài khoản này. Hãy kiểm tra ngân hàng và số tài khoản.',
  PAYOUT_MISMATCH: 'Kết quả của payOS không khớp hồ sơ hoàn tiền. Hãy đối soát trước.',
  PAYOUT_NOT_CONFIGURED: 'Chưa cài đặt payOS chi hộ nên chưa chuyển tiền được từ đây.',
  PAYOUT_NOT_FOUND: 'payOS chưa thấy lệnh chi này.',
  PAYOUT_NOT_SENT: 'Khoản này chưa được gửi lệnh chi.',
  PAYOUT_OPEN: 'Lệnh chi của khoản này vẫn đang mở ở payOS.',
  PAYOUT_TOO_LARGE: 'Số tiền rút lớn hơn khoản đang chờ trả.',
  PAYOUT_UNCONFIRMED: 'Chưa rõ kết quả lệnh chi. Hãy kiểm tra payOS trước khi gửi lại.',
  PLAN_CHANGED: 'Phương án đóng gói vừa được người khác đổi. Hãy tải lại trang.',
  PLAN_IN_USE: 'Hãy hủy các vận đơn của đơn này trước.',
  PLAN_LOCKED: 'Chỉ đơn đang chờ giao mới đổi được cách đóng gói.',
  PLAN_UNKNOWN: 'Không còn phương án này. Hãy tải lại trang.',
  PLATFORM_ERROR: 'Facebook hoặc nền tảng quảng cáo đang báo lỗi. Vui lòng thử lại sau ít phút.',
  PLATFORM_NOT_CONNECTED: 'Nền tảng này chưa được kết nối.',
  POLICY_APPROVAL_REQUIRED: 'Cần duyệt chính sách thành viên trước.',
  POLICY_CHANGED: 'Chính sách vừa được duyệt bản mới. Hãy tải lại trang trước khi duyệt.',
  POLICY_SETTINGS_INVALID: 'Có điều khoản ngoài mức cho phép hoặc không đi cùng nhau được. Hãy kiểm tra lại từng ô.',
  POST_NOT_READY: 'Facebook chưa xử lý xong bài đăng. Vui lòng thử lại sau ít phút.',
  POST_UNCONFIRMED: 'Chưa rõ Facebook đã đăng bài hay chưa. Hãy kiểm tra trên trang Facebook của shop.',
  PREPAYMENT_AMOUNT: 'Số tiền không nằm trong khoảng cho phép của đơn này.',
  PREPAYMENT_REQUIRED: 'Khách chưa chuyển khoản trước nên đơn chưa đi tiếp được.',
  PRICE_BELOW_COST: 'Có mô hình đang bán dưới giá vốn đã duyệt. Hãy kiểm tra giá của sản phẩm trước.',
  PRODUCT_UNSORTED: 'Hãy mở sản phẩm này và lưu lại một lần để xếp vào danh mục, rồi duyệt.',
  PROFIT_CHANGED: 'Lợi nhuận vừa thay đổi. Hãy tải lại trang và xem số mới.',
  PROFIT_PAID: 'Đã có tiền rút từ lần chia này. Hãy đảo khoản rút trước.',
  PROFIT_UNKNOWN: 'Sổ sách chưa đủ để biết lợi nhuận của tuần này. Hãy đối soát đơn hoặc nhập số đã kiểm tra.',
  PROPOSAL_CLOSED: 'Đề xuất này đã được xử lý.',
  PRICE_CHANGED: 'Giá vừa được người khác thay đổi. Hãy tải lại trước khi lưu giá mới.',
  PRICE_FILE_COLUMNS: 'Tệp thiếu cột. Hãy dùng đúng tệp mẫu.',
  PRICE_FILE_INVALID: 'Có dòng chưa đúng nên chưa giá nào được nhập.',
  PRICE_FILE_SIZE: 'Mỗi tệp chứa từ 1 đến 1.000 giá.',
  PRICE_FILE_UNREADABLE: 'Không đọc được tệp này. Hãy lưu lại dưới dạng CSV.',
  PRODUCT_CHANGED: 'Vừa được sửa ở nơi khác. Hãy tải lại danh sách.',
  PRODUCT_MERGED: 'Sản phẩm này đã gộp vào sản phẩm khác.',
  PRODUCT_NOT_FOUND: 'Có sản phẩm không còn tồn tại.',
  PRODUCT_NOT_RECEIVABLE: 'Có sản phẩm đang tạm giữ kiểm tra nên chưa nhập kho được.',
  PUBLISH_BLOCKED: 'Chưa đủ điều kiện đăng bán. Hãy kiểm tra lại QC, giá S, tồn kho và ảnh thật.',
  PURCHASE_RECORDED: 'Giao dịch này đã có trong hệ thống nên điểm được cộng tự động.',
  CLAIM_INSUFFICIENT_POINTS: 'Khách không đủ điểm để thu hồi. Số dư chưa thay đổi.',
  PURCHASE_REWARDED: 'Mã giao dịch này đã được cộng điểm rồi.',
  QC_REQUIRED: 'Hãy hoàn tất và đạt kiểm duyệt QC cho đúng sản phẩm này trước.',
  QUANTITY_DOES_NOT_FIT_BASIS: 'Lượng dùng không hợp với cách tính của loại chi phí này.',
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
  SALE_BELOW_PROFIT_FLOOR:
    'Có sản phẩm không còn đủ lợi nhuận ở mức giảm này, hoặc chưa rõ giá vốn. Hãy tải lại và chọn lại.',
  SALE_PERIOD: 'Ngày kết thúc khuyến mãi phải sau ngày bắt đầu.',
  SALE_PERIOD_INVALID: 'Sự kiện phải kết thúc trong tương lai và kéo dài tối đa 90 ngày.',
  SALE_PRICE_TOO_HIGH: 'Giá khuyến mãi phải thấp hơn giá bán.',
  SALE_PRICE_TOO_LOW: 'Giá khuyến mãi chỉ giảm tối đa 90%.',
  SALE_PRODUCT_UNAVAILABLE: 'Có sản phẩm đã hết hàng hoặc không còn bán. Hãy tải lại và chọn lại.',
  SECOND_ADMIN_REQUIRED: 'Đã ghi nhận phê duyệt của bạn. Cần thêm một quản trị viên khác duyệt phương án này.',
  SECOND_APPROVER_REQUIRED: 'Người duyệt phải khác người lập yêu cầu.',
  PAWN_TWO_APPROVERS_REQUIRED: 'Tuân thủ duyệt trước, rồi một người khác duyệt tài chính.',
  SECOND_FACTOR_NOT_CONFIGURED: 'Máy chủ chưa cài đặt xác thực hai lớp. Hãy báo người quản lý hệ thống.',
  SECOND_FACTOR_SETUP_NOT_STARTED: 'Phiên cài đặt không còn hiệu lực. Hãy đăng nhập lại từ đầu.',
  SEPARATE_APPROVER: 'Người đề xuất không tự duyệt được. Hãy nhờ quản trị viên khác.',
  SETTING_CHANGED: 'Cài đặt vừa được người khác thay đổi. Hãy tải lại trang trước khi lưu.',
  SHIPMENT_PICKED_UP: 'Hãng đã lấy hàng nên không hủy vận đơn được nữa.',
  SHIPMENT_TRANSITION: 'Vận đơn không chuyển sang trạng thái này được. Hãy tải lại trang.',
  SHIPPING_ORIGIN_MISSING: 'Chưa chọn kho lấy hàng. Quản trị viên chọn ở Cài đặt giao hàng.',
  SKU_FIXED: 'SKU đã có đơn hàng hoặc phiếu kho nên không đổi được.',
  SKU_IDENTITY_LOCKED:
    'Sản phẩm đã có tồn kho hoặc lịch sử nên không đổi được loại hàng và tình trạng. Hãy thêm tổ hợp mới.',
  SKU_TAKEN: 'Đã có sản phẩm khác dùng SKU này.',
  SOURCE_PUBLICATION_REQUIRED: 'Hãy công bố món hàng này từ hồ sơ thu mua hoặc cầm cố.',
  STATE_CHANGED: 'Số liệu vừa thay đổi. Hãy bảo ứng dụng chuẩn bị lại và xem số mới.',
  STATUS_AUTOMATIC: 'Trạng thái của đơn này đổi theo vận đơn hoặc buổi bàn giao, không sửa bằng tay.',
  STATUS_NOT_ALLOWED: 'Đơn không chuyển sang trạng thái này được.',
  STEP_UP_REQUIRED: 'Hãy nhập lại mật khẩu trước.',
  STOCK_CHANGED: 'Tồn kho vừa thay đổi. Hãy tải lại trước khi điều chỉnh.',
  STOCK_HELD: 'Mô hình này đang được giữ hoặc đã bán.',
  STOCK_PARTNER_OWNED: 'Đối tác quản lý tồn kho của sản phẩm này.',
  STOCK_RANGE: 'Tồn kho sau điều chỉnh phải từ 0 đến 100.000.',
  STOCK_UNCHANGED: 'Tồn kho không thay đổi.',
  STORAGE_UNAVAILABLE: 'Máy chủ chưa kết nối kho ảnh nên chưa lưu được ảnh. Hãy báo người quản lý hệ thống.',
  SUPPLIER_IN_USE: 'Nhà cung cấp vẫn còn sản phẩm hoặc phiếu nhập kho. Hãy chuyển sang ngừng hợp tác thay vì xóa.',
  SUPPLIER_UNAVAILABLE: 'Nhà cung cấp này không còn hoạt động.',
  TASK_CANCELLED: 'AI đã rút lại công việc này.',
  TOO_MANY_REQUESTS: 'Có quá nhiều yêu cầu cùng lúc.',
  TOO_MANY_SECOND_FACTOR_CODES: 'Nhập sai mã quá nhiều lần.',
  TOO_MANY_SIGN_INS: 'Đăng nhập sai quá nhiều lần.',
  TOTAL_NOT_CONFIRMED: 'Tổng số tiền bạn gõ không khớp với phương án.',
  TRADE_IN_PHOTOS_INVALID: 'Tệp ảnh hoặc video không hợp lệ. Hãy tải lên lại ít nhất 3 tệp khác nhau.',
  TRADE_ITEM_UNAVAILABLE: 'Món shop chọn để đổi hiện không còn sẵn hàng.',
  SETTINGS_CHANGED: 'Có người vừa đổi cài đặt này. Hãy xem lại rồi thử lại.',
  SCOPE_OF_ANOTHER_ROLE: 'Vai trò của người này vừa thay đổi. Hãy tải lại trang.',
  UNIT_MODEL_CODE: 'Mã kit của mẫu bạn chọn khác mã khách khai. Hãy chọn đúng mẫu, hoặc yêu cầu khách bổ sung.',
  UNIT_MODEL_EMPTY: 'Mẫu này chưa có sản phẩm nào để lấy thông tin. Hãy thêm sản phẩm trong danh mục trước.',
  UNIT_MODEL_UNKNOWN:
    'Mẫu này chưa có trong danh mục. Hãy thêm mẫu ở Danh mục mô hình (có thể để ẩn), rồi chọn mẫu đó ở đây để duyệt.',
  UNIT_PRICE_EXISTS: 'Tổ hợp này đã có giá bán. Muốn đổi giá, hãy sửa ở trang sản phẩm.',
  UNIT_PRICE_MISSING: 'Hãy nhập giá bán thực S của tổ hợp này.',
  UNIT_PRODUCT_UNAPPROVED:
    'Sản phẩm của tổ hợp này chưa được duyệt giá hoặc chưa bật "Dùng giá đã duyệt để báo giá thu mua, trade và cầm cố". Hãy mở sản phẩm để duyệt trước.',
  VERSION_CONFLICT: 'Phương án vừa thay đổi. Hãy xem lại rồi thử lại.',
  WAREHOUSE_INVALID: 'Kho này không còn hoạt động trên SuperAI. Hãy chọn kho khác.',
  WAYBILL_EXISTS: 'Đã có vận đơn: phần còn lại thu khi giao hàng.',
  WAYBILL_IN_PROGRESS: 'Hãng đang tạo vận đơn này. Hãy thử lại sau hai phút.',
  WAYBILL_UNANSWERED: 'Hãng chưa trả lời đã tạo vận đơn hay chưa. Hãy tìm trên SuperAI trước khi tạo lại.',
  WEBHOOK_NOT_CONFIGURED: 'Cần khóa SuperAI, mã bí mật webhook và địa chỉ https công khai của máy chủ.',
  WEEK_ALLOCATED: 'Lợi nhuận của tuần này đã được chia. Hãy hủy lần chia trước nếu cần sửa.',
  WEEK_CHANGED: 'Tuần này vừa được chốt lại. Hãy tải lại trang.',
  WEEK_NOT_CLOSED: 'Hãy chốt lợi nhuận của tuần trước khi chia.',
  WEEK_NOT_FINISHED: 'Tuần chưa kết thúc nên chưa chốt được.',
  WRONG_PAYMENT_DAY: 'Chọn ngày từ tuần đó đến hôm nay.',
  WRONG_SECOND_FACTOR: 'Mã không đúng hoặc đã được dùng. Hãy nhập mã mới nhất trong ứng dụng.',
  GIFT_PRODUCT_INVALID: 'Chỉ chọn được sản phẩm của cửa hàng, không chọn hàng của đối tác.',
  GIFT_STOCK_TOO_LOW: 'Kho quà không còn đủ số lượng để trừ. Hãy tải lại rồi thử lại.',
  WHEEL_FULL: 'Vòng quay chỉ đủ chỗ cho 12 giải. Hãy tắt bớt một giải trước.',
};

/** For a refusal without a reason of its own. */
const MESSAGES_BY_CODE: Readonly<Partial<Record<ApiError['code'], string>>> = {
  invalid_request: 'Có thông tin chưa hợp lệ. Hãy kiểm tra lại các ô đã nhập.',
  unauthorized: 'Phiên đăng nhập đã hết hạn. Hãy tải lại trang để đăng nhập.',
  forbidden: 'Bạn không có quyền thực hiện việc này.',
  not_found: 'Không tìm thấy dữ liệu này. Có thể nó vừa bị xóa.',
  conflict: 'Trạng thái hiện tại không cho phép việc này. Hãy tải lại trang để xem thay đổi mới.',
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
  readonly details: NonNullable<ApiError['details']>;

  constructor(response: Response, error: ApiError | undefined) {
    super(`${textOf(error)}${waitText(response)}`);
    this.name = 'ApiProblem';
    this.status = response.status;
    this.reason = error?.reason;
    this.details = error?.details ?? [];
    this.paths = this.details.map(({ path }) => path);
  }
}

/** One record of a write for many that the server left as it was. */
export class LeftOut extends Error {
  constructor(reason: string) {
    super(MESSAGES[reason] ?? FALLBACK);
    this.name = 'LeftOut';
  }
}

const MAX_NAMED = 5;

/** A write for many that changed nothing, because the server refused some of them: a line for each, up to a few. */
export class RefusedTogether extends Error {
  constructor(heading: string, noun: string, { details }: ApiProblem, nameOf: (index: number) => string | undefined) {
    const lines = details.slice(0, MAX_NAMED).map(({ path, reason = '' }) => {
      const index = Number(/^items\.(\d+)/.exec(path)?.[1]);
      return `${nameOf(index) ?? path}: ${MESSAGES[reason] ?? MESSAGES_BY_CODE.conflict ?? FALLBACK}`;
    });
    const more = details.length - lines.length;
    super([heading, ...lines, ...(more > 0 ? [`… và ${more} ${noun} khác.`] : [])].join('\n'));
    this.name = 'RefusedTogether';
  }
}

export const problemMessage = (error: unknown): string => {
  if (error instanceof ApiProblem || error instanceof LeftOut || error instanceof RefusedTogether) return error.message;
  // What `fetch` throws when no answer came.
  if (error instanceof TypeError) return 'Không kết nối được với máy chủ. Hãy kiểm tra mạng rồi thử lại.';
  return FALLBACK;
};
