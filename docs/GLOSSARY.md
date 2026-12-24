# Glossary

One word for one thing, in code, comments and conversation. Text for customers and staff uses the Vietnamese term.
"Today" is the name in `apps/web-ecommerce`, where it differs.

## Money received for an order

| Word                | Vietnamese            | Meaning                                                                                                                                    | Today                                              |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| payable             | khoản phải thu        | Something a customer pays the shop for: an order or a checkout session                                                                     | `orderId`, `checkoutSessionId` on the payment link |
| payment plan        | hình thức thanh toán  | What the customer chose to pay before shipping: `deposit` or `full`                                                                        |                                                    |
| upfront payment     | thanh toán trước      | The amount that must arrive before the order ships: the deposit or the whole total (`upfrontDueVnd`)                                       | prepayment, `prepaidVnd`                           |
| deposit             | tiền đặt cọc          | The smaller upfront payment: 10% of the merchandise, at least the shipping fee and what the carrier cannot collect                         |                                                    |
| payment link        | mã QR thanh toán      | One request to the payment provider for one amount, shown to the customer as a VietQR until it expires                                     | `order_payment_link`                               |
| payment deadline    | hạn thanh toán        | When an unpaid order stops being payable                                                                                                   | `paymentDueAt`                                     |
| payment provider    | cổng thanh toán       | The outside service that creates payment links and confirms transfers: payOS                                                               | gateway                                            |
| provider order code | mã đơn payOS          | The number that names one payment link at the provider; never reused                                                                       | `providerOrderCode`                                |
| transfer memo       | nội dung chuyển khoản | What the customer writes in the transfer, such as `MU42` for order 42                                                                      |                                                    |
| confirmed payment   | khoản đã xác nhận     | Money the provider confirmed with a signature or status check, or staff verified at the bank; never the customer's return to the shop page | verified payment                                   |
| receipt             | phiếu thu trả trước   | The first upfront payment in the ledger; one per order                                                                                     | `kind: 'receipt'` in `order_prepayment`            |
| top-up              | khoản trả thêm        | Another upfront payment before the waybill exists                                                                                          | `kind: 'topup'`                                    |
| collection          | thu hộ (COD)          | The balance collected on delivery and verified as received by the shop                                                                     | `order_receipt`, `confirmCollection`               |
| settled             | đã thu đủ             | Everything the order costs has been received                                                                                               | `paymentStatus: 'PAID'`                            |
| underpaid           | chuyển thiếu          | A transfer smaller than its payment link; staff decide, nothing enters the ledger                                                          |                                                    |
| excess              | tiền dư               | The part of a transfer above what the order can take; it belongs to the customer                                                           | `excessVnd`                                        |
| external reference  | mã giao dịch          | The bank or provider reference of one real transfer; it is recorded once across all money ledgers                                          |                                                    |
| payment source      | tài khoản nguồn       | The bank account that paid, exactly as the provider reported it                                                                            | `PaymentSource`                                    |
| ledger              | sổ tiền               | Append-only rows of real money: entries are added, never changed or deleted                                                                |                                                    |
| reconciliation      | đối soát              | Asking the provider about payment links that are still open, for confirmations that never arrived                                          | `sync`, `orderPayments`                            |

## Money given back

| Word               | Vietnamese                  | Meaning                                                                                                                                                         | Today                                   |
| ------------------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| refund             | khoản hoàn tiền             | Money the shop owes a customer: requested, approved by a second person or by the policy, completed only when the owner, the bank or payOS confirms the transfer | `money_operation`                       |
| refund purpose     | loại khoản hoàn             | What the money is given back for: a cancelled order, a cancelled hold, pawn credit or the surplus of a pawn sale                                                | `purpose`                               |
| refund source      | nơi ghi khoản hoàn          | The module that owes the money and records in its ledger that it was paid                                                                                       |                                         |
| refund decision    | quyết định hoàn tiền        | A second admin with the finance scope approves or rejects a requested refund                                                                                    | `decide`                                |
| refund to source   | hoàn về tài khoản đã trả    | Money of a cancelled record that goes back to the one account that paid it, as payOS signed it; within the owner's limits without a second person               | `refundToSource`, `refund_to_source_v1` |
| owner confirmation | chủ shop xác nhận đã chuyển | The owner paid the whole refund in the bank app and proves it with the bank reference and a photo; the default way (`REFUND_PAYOUT_WAY=manual`)                 |                                         |
| payout             | lệnh chi hộ                 | The transfer of a refund through the payout account of payOS; unknown until payOS reports its end, and never sent again by itself                               | `payos/send`, `details.payout`          |
| return to review   | trả về chờ duyệt            | An automatic refund that was not sent waits for a person                                                                                                        | `returnToReview`                        |
| bank confirmation  | xác nhận của ngân hàng      | The signed report that a payout really left the shop's account                                                                                                  | `bankConfirmation`                      |

## Events

| Word         | Vietnamese          | Meaning                                                                                       | Today |
| ------------ | ------------------- | --------------------------------------------------------------------------------------------- | ----- |
| domain event | sự kiện             | A fact of the past other modules may react to, such as `payments.PaymentConfirmed.v1`         |       |
| outbox       | hộp gửi sự kiện     | Events stored in the same transaction as the change they describe, delivered after it commits |       |
| inbox        | sổ sự kiện đã xử lý | Which handler already finished which event, so a second delivery does nothing                 |       |

## Words of the shop

What customers read, in the pages of the shop, its emails and its notices. Use the same word everywhere, also where
another one would sound nicer.

| Vietnamese                                    | English                                         | Meaning                                                                                                         | Not                        |
| --------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------- |
| mô hình                                       | model                                           | What the shop sells; mẫu only asks which one (chọn mẫu); kit only in model kit and kit Trung Quốc               | sản phẩm, mẫu mô hình      |
| New, 2hand                                    | New, Pre-owned                                  | The two conditions                                                                                              | mới, cũ, used, second-hand |
| chưa ráp, ráp dở, đã ráp, đã sơn hoặc custom  | unbuilt, partly built, built, painted or custom | How far a model is assembled                                                                                    |                            |
| tỷ lệ                                         | scale                                           | 1/144, 1/100                                                                                                    | tỉ lệ                      |
| mã sản phẩm                                   | model code                                      | The code the maker or the shop gives a model                                                                    | SKU                        |
| giỏ hàng                                      | bag                                             |                                                                                                                 | cart                       |
| giá niêm yết, giá thành viên, giá sale        | list price, member price, sale price            | The three prices of a model                                                                                     | giá gốc                    |
| đợt sale                                      | sale                                            | Days on which some models are cheaper                                                                           | flash sale                 |
| voucher                                       | voucher                                         | Voucher giảm giá takes money off the goods, voucher vận chuyển off the shipping fee; mã is only the code of one | mã ưu đãi, coupon          |
| hạng thành viên, ưu đãi hạng                  | tier, tier discount                             | What a member has reached, and what it takes off                                                                | hội viên, rank             |
| điểm thưởng, điểm xét hạng                    | points, qualifying points                       | Points to spend, and points that count for the tier                                                             |                            |
| ví phần thưởng                                | rewards wallet                                  | Where points and vouchers are                                                                                   |                            |
| đặt cọc, tiền cọc                             | deposit                                         | The part paid before the rest                                                                                   | trả trước                  |
| giữ hàng, lượt giữ hàng                       | hold                                            | A model kept for one customer after a deposit                                                                   | đơn giữ hàng, reservation  |
| thu mua                                       | buyback                                         | The shop buys a model                                                                                           | thu cũ                     |
| trade                                         | trade                                           | A model of the customer for one of the shop                                                                     | đổi máy, thu cũ đổi mới    |
| cầm cố, tiền cầm, lãi, chuộc lại              | pawn, loan, interest, redeem                    | A loan with a model as security                                                                                 | cầm đồ                     |
| giá dự kiến, giá sơ bộ, giá chốt              | expected price, first offer, final price        | By the form, after the photos, after the model was looked at                                                    | giá thu chính thức         |
| kiểm tra                                      | inspect                                         | What the shop does with a model it receives                                                                     | kiểm định                  |
| đổi trả                                       | return                                          | A request after the delivery                                                                                    |                            |
| video mở hộp                                  | unboxing video                                  | One take, from the closed parcel on                                                                             | video mở hàng              |
| đơn vị vận chuyển, phí vận chuyển, mã vận đơn | carrier, shipping fee, tracking code            |                                                                                                                 | hãng vận chuyển, phí ship  |
| showroom                                      | showroom                                        | The place                                                                                                       |                            |
| shop                                          | the shop                                        | The people; cửa hàng is only the page with all models                                                           | admin                      |
| yêu thích                                     | saved                                           | Models the customer marked                                                                                      | wishlist                   |
| đối tác, gian hàng, tin đăng, ký quỹ          | partner, store, listing, guarantee              | Selling on the shop as a partner                                                                                |                            |
| người sưu tầm                                 | collector                                       |                                                                                                                 |                            |

Spelling: hủy, xóa, tùy, lũy (not huỷ, xoá, tuỳ, luỹ). A text promises only what a rule of the shop keeps: no hours for
an answer or a payment, no warranty and nothing about storage, because no rule holds them.
