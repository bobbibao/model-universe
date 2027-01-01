# Glossary

One word for one thing, in code, comments and conversation. Text for customers and staff uses the Vietnamese term.

## Money received for an order

| Word                | Vietnamese            | Meaning                                                                                                                                    |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| payable             | khoản phải thu        | Something a customer pays the shop for: an order or a checkout session                                                                     |
| payment plan        | hình thức thanh toán  | What the customer chose to pay before shipping: `deposit` or `full`                                                                        |
| upfront payment     | thanh toán trước      | The amount that must arrive before the order ships: the deposit or the whole total (`upfrontDueVnd`)                                       |
| deposit             | tiền đặt cọc          | The smaller upfront payment: 10% of the merchandise, at least the shipping fee and what the carrier cannot collect                         |
| payment link        | mã QR thanh toán      | One request to the payment provider for one amount, shown to the customer as a VietQR until it expires                                     |
| payment deadline    | hạn thanh toán        | When an unpaid order stops being payable                                                                                                   |
| payment provider    | cổng thanh toán       | The outside service that creates payment links and confirms transfers: payOS                                                               |
| provider order code | mã đơn payOS          | The number that names one payment link at the provider; never reused                                                                       |
| transfer memo       | nội dung chuyển khoản | What the customer writes in the transfer, such as `MU42` for order 42                                                                      |
| confirmed payment   | khoản đã xác nhận     | Money the provider confirmed with a signature or status check, or staff verified at the bank; never the customer's return to the shop page |
| receipt             | phiếu thu trả trước   | The first upfront payment in the ledger; one per order                                                                                     |
| top-up              | khoản trả thêm        | Another upfront payment before the waybill exists                                                                                          |
| collection          | thu hộ (COD)          | The balance collected on delivery and verified as received by the shop                                                                     |
| settled             | đã thu đủ             | Everything the order costs has been received                                                                                               |
| underpaid           | chuyển thiếu          | A transfer smaller than its payment link; staff decide, nothing enters the ledger                                                          |
| excess              | tiền dư               | The part of a transfer above what the order can take; it belongs to the customer                                                           |
| external reference  | mã giao dịch          | The bank or provider reference of one real transfer; it is recorded once across all money ledgers                                          |
| payment source      | tài khoản nguồn       | The bank account that paid, exactly as the provider reported it                                                                            |
| ledger              | sổ tiền               | Append-only rows of real money: entries are added, never changed or deleted                                                                |
| reconciliation      | đối soát              | Asking the provider about payment links that are still open, for confirmations that never arrived                                          |

## Money given back

| Word               | Vietnamese                  | Meaning                                                                                                                                                         |
| ------------------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| refund             | khoản hoàn tiền             | Money the shop owes a customer: requested, approved by a second person or by the policy, completed only when the owner, the bank or payOS confirms the transfer |
| refund purpose     | loại khoản hoàn             | What the money is given back for: a cancelled order, a cancelled hold, pawn credit or the surplus of a pawn sale                                                |
| refund source      | nơi ghi khoản hoàn          | The module that owes the money and records in its ledger that it was paid                                                                                       |
| refund decision    | quyết định hoàn tiền        | A second admin with the finance scope approves or rejects a requested refund                                                                                    |
| refund to source   | hoàn về tài khoản đã trả    | Money of a cancelled record that goes back to the one account that paid it, as payOS signed it; within the owner's limits without a second person               |
| owner confirmation | chủ shop xác nhận đã chuyển | The owner paid the whole refund in the bank app and proves it with the bank reference and a photo; the default way (`REFUND_PAYOUT_WAY=manual`)                 |
| payout             | lệnh chi hộ                 | The transfer of a refund through the payout account of payOS; unknown until payOS reports its end, and never sent again by itself                               |
| return to review   | trả về chờ duyệt            | An automatic refund that was not sent waits for a person                                                                                                        |
| bank confirmation  | xác nhận của ngân hàng      | The signed report that a payout really left the shop's account                                                                                                  |

## The owner's money and the weekly profit

| Word                    | Vietnamese           | Meaning                                                                                                       |
| ----------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------- |
| capital                 | vốn góp              | Money the owner puts into the shop, `ADD`, or takes back, `WITHDRAW`; never revenue and never an expense      |
| opening capital         | vốn ban đầu          | What was put in before this book was kept, `OPENING`; entered once, without the goods on the shelf            |
| net contributed capital | vốn góp ròng         | Everything put in without what was taken back                                                                 |
| business capital        | vốn kinh doanh       | Net contributed capital and the profit that stayed in the business                                            |
| spending group          | nhóm chi             | How the owner looks at money that left: `PURCHASE`, `OPERATING`, `INVESTMENT_OTHER`                           |
| planned expense         | khoản chờ thanh toán | Something the shop still has to pay; no report counts it before the money left (`expense_draft`)              |
| profit week             | tuần lợi nhuận       | Monday to Sunday in Vietnam, named by its Monday                                                              |
| close a week            | chốt lợi nhuận tuần  | The owner writes down what a finished week earned; a correction is a new version                              |
| eligible profit         | lợi nhuận được chia  | The profit of a week that is left after the losses nobody made up for                                         |
| allocation              | lần chia lợi nhuận   | How the eligible profit of a week is divided: the part that is reinvested and the owner's part, 100% together |
| owner payout            | khoản rút lợi nhuận  | Money the owner took of their part; unlike a refund payout the shop transfers nothing by it (`profit_payout`) |

## Loose parts

| Word              | Vietnamese             | Meaning                                                                                        |
| ----------------- | ---------------------- | ---------------------------------------------------------------------------------------------- |
| part              | đồ lẻ                  | A piece of a model kit sold by itself: a weapon, an arm, a joint; a product of the kind `part` |
| compatible model  | mô hình tương thích    | A kit a part fits, whether the shop sells it or not (`part_model`)                             |
| compatibility     | mức tương thích        | How sure the shop is that a part fits: `confirmed`, `conditional`, `unconfirmed`               |
| part condition    | tình trạng đồ lẻ       | What state a part is in, from a list the admins keep; it says whether the part counts as new   |
| receipt of a part | phiếu nhập             | Units that come in with their source, cost and shelf                                           |
| issue             | xuất kho không qua đơn | Units that leave without an order, with a reason                                               |
| count             | kiểm kho               | What somebody counted, without the units in orders                                             |
| held units        | đang trong đơn         | Units of orders and open checkouts that still lie in the shop                                  |

## Events

| Word         | Vietnamese          | Meaning                                                                                       |
| ------------ | ------------------- | --------------------------------------------------------------------------------------------- |
| domain event | sự kiện             | A fact of the past other modules may react to, such as `payments.PaymentConfirmed.v1`         |
| outbox       | hộp gửi sự kiện     | Events stored in the same transaction as the change they describe, delivered after it commits |
| inbox        | sổ sự kiện đã xử lý | Which handler already finished which event, so a second delivery does nothing                 |

## Applications that work for an admin

| Word               | Vietnamese            | Meaning                                                                                                                                                                        |
| ------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| application        | ứng dụng              | A program of another company that an admin or a customer connects: Claude, Claude Code, ChatGPT                                                                                |
| connection         | kết nối               | The access of one application in the name of one admin or customer, until it ends or is withdrawn                                                                              |
| connection request | yêu cầu kết nối       | An application that waits for the answer of an admin or a customer                                                                                                             |
| scope              | quyền                 | What a connection may do in one area: `products:read`, `products:write`, `orders:read` and so on; `customers:read` for personal data; `my-orders:read` and so on for customers |
| area               | khu vực               | A part of the admin site that an admin opens to an application or does not                                                                                                     |
| operation          | thao tác              | One route of the API, as an application finds and runs it: `AdminOrder.list`                                                                                                   |
| bridge             | cầu nối               | What lets an application run the operations of the API as its admin                                                                                                            |
| application change | việc ứng dụng xin làm | A change an application prepared; a person confirms it, with a code where the shop pays                                                                                        |
| proposal           | đề xuất               | A price or a stock correction of an application that waits for an admin                                                                                                        |
| content version    |                       | A short hash of what the page of a product says, to notice that somebody changed it in between                                                                                 |
