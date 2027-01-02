# Business rules

The rules of the shop that a person decides: sale events, the owner's capital and profit, loose parts, goods of partners
and visits. The other rules are in `docs/business/`.

## Sale events and calculated catalog prices

The owner workspace is `/vi/admin/sales` (also available in English). Public offers appear at `/vi/uu-dai`, at the
top of the homepage, and above an unsearched catalog. No sample campaigns or artificial countdowns are installed.

### Pricing

The specification remains [pricing and vouchers 4.0](business/pricing-voucher-specification.md).
The product editor accepts a market reference **S** (the desired member price), and the number of ordinary issues.
It derives these outputs on both client and server:

- Expected buyback **B = S − tier deduction − 50,000 × ordinary issue count**.
- Public list **R ≈ S / 0.9**, with the existing whole-VND rounding so the standard member code returns S exactly.

The API rejects attempts to replace calculated buyback/list outputs. Creation requires a reference. The migration
derives S and B for existing shop-owned, defect-free products inside the standard tiers from their real published R,
without changing published R or actual cost. Known defects / out-of-table references remain pending appraisal. Legacy
products awaiting appraisal can retain the existing published price during metadata edits, but cannot submit a new
manual price. Price changes
use the loaded `expectedPrice` and are audited in `promotion_audit`. A stale editor must reload before changing price.

Actual acquisition cost **C / importPrice** remains the amount actually paid, separately from the expected buyback
offer. It must not be fabricated from a theoretical quote. Normal intake / purchase workflows keep recording actual C.
Products beyond the standard table (S > 5 million, serious damage or non-positive B) need the existing appraisal
workflow; the editor does not invent another formula or permit arbitrary output overrides. Partner-owned prices
remain in their seller workflow and are excluded from shop promotions.

Every ordinary product card shows the separate conditional member offer. It is not an unconditional direct 10% off.
Direct sale cards show the actual sale amount and discount; list R is labelled explicitly rather than presented as a
fictional old selling price. On sale details, additional member savings are checked in the cart before quoting a number.

### Manual events

Search name/SKU/grade, select products across searches or select all eligible results, set 1–25%, and schedule dates
with the shared calendar. Dates are entered in the browser's timezone, submitted as ISO instants and stored as dates.
The maximum duration is 90 days. Every selected SKU is rechecked inside a transaction; missing cost, unavailable,
partner-owned or unsafe products prevent the complete event from being saved.

Each event is idempotent by request key. Only the highest overlapping direct discount applies; direct events never
multiply each other. The event list supports stopping a campaign and copying a public marketing brief (SKU, actual
discounted prices, dates, conditions and event URL, without internal costs). A stopped campaign cannot be resurrected
by the weekly worker. Confirmed orders retain their existing snapshots.

### Weekly inventory picks

Enable **Bật chọn sale hàng tuần** in the owner workspace, then save. This is off until the owner configures it.
The existing server job checks once a minute, including startup. The first run creates the current Vietnam week;
thereafter a new event is selected from Monday 00:00 Vietnam time until the next Monday. A database lock and unique
week key make concurrent workers/restarts idempotent, including weeks with no qualifying products.

The default rule selects up to 12 products held at least 60 days. Latest recorded receipt time determines age,
falling back to the received date / creation time when no receipt exists. Oldest first, then greater available stock;
currently discounted, held, archived, unpublished, sold-out, partner-owned and unknown-cost stock is skipped.
Targets are 15% for 60+ days, 20% for 90+ days, and 25% for 120+ days, capped by the owner's maximum and reduced only
while selecting the offer to the highest safe integer above 10%. The published percentage is the actual selected
percentage. This selection is audited. The storefront banner uses the maximum **currently active, safe** discount,
never a hard-coded claim about savings.

### Combined member codes and margin

Direct sale publication must retain at least 80% of standard profit **L10 = memberPrice(original R) − actual C**.
One eligible member / money-off voucher may subsequently apply to sale prices. For these managed sales, the combined
check retains 80% of the original L10 on a single-product basket, 78% on a basket of at least two eligible products.
It does not reset the profit baseline to an already-discounted price. Published code caps/terms remain unchanged;
if the combined offer fails, the code is refused with a reason. Existing loyalty tier/reward exclusivity is retained.
Pricing fees remain f = 0, as specified in the current rules.

Sale amounts are shared by public products, cart and final checkout through `ProductDiscountService`. Current cost
and price are rechecked on reads; an event discount becoming unsafe after a cost/price change is withheld. Final
orders recheck locked product rows. Public campaign APIs exclude internal cost / audit settings.

### Deployment and verification

The additive migration creates `sale_campaign` and adds the catalog pricing fields on normal server startup.
After integrating this branch, rebuild web. Google/SMTP configuration is documented separately in
`docs/RUNBOOK.md` section 14.

Tests: unit pricing boundaries, tier arithmetic, combined profit floors and Vietnam week boundary;
`tests/db/sale-campaigns.test.ts` exercises real Postgres, idempotence/concurrency, quote parity, overlap/cancellation,
scheduling, live margin checks, receipt age and API formula tampering. `e2e/sale-studio-ui.spec.ts` covers desktop/mobile
in Vietnamese/English with mocked APIs. All database tests require an isolated `*_test` database and recreate data.

## Capital, spending and the weekly profit

On the new server only, at `/admin/finance` and `/admin/finance/capital`, for every admin. Three kinds of money never
mix: capital is not revenue, taking capital or profit out is not an expense, and paying for goods does not lower the profit.

### Formulas

- **Net contributed capital** = opening capital + added − taken back. **Business capital** = that + all reinvested profit.
- **Net profit of a week** = what the owner closed: the profit of the report (net revenue − cost of the goods − expenses),
  or an amount the owner checked by hand where the books cannot know it yet.
- **Unallocated** = the net profit of all closed weeks, losses included, − everything that was divided.
- **Eligible** = the smaller of the week's net profit and the unallocated profit, never below 0.
- **Reinvested** = eligible × share, rounded half up to a whole VND. **The owner's part** = eligible − reinvested, so the two
  parts are always the whole.
- **Pending** = the owner's parts − what was paid of them.

### Rules

- A week runs from Monday to Sunday in Vietnam and can be closed after its Sunday. It belongs to the period its Monday is in.
  A finished week nobody closed is counted as missing, never as a profit of 0.
- A closed week can be corrected with a new version and a reason, but not while it is divided. A division can be taken back
  while nothing of it is paid.
- The owner types the share that stays; the rest is theirs. A payout is refused above what is pending or above the money the
  owner counted in the shop just then: the system does not know the balance of the shop by itself.
- Nothing in these books is changed or deleted. A mistake gets an opposite entry with a reason. A transfer is booked once in
  all books of the shop, by its bank reference.
- Opening capital is entered once and no entry is older than it. It leaves out the goods on the shelf.

### What an expense does

| Category                                                      | Group                | Lowers the profit                                   |
| ------------------------------------------------------------- | -------------------- | --------------------------------------------------- |
| Packaging, shipping, labour, operating, marketing, technology | Operating            | on its day                                          |
| Other                                                         | Investment and other | on its day, as before                               |
| Purchase of goods                                             | Purchase             | no: the goods do, as their cost, when they are sold |
| Equipment                                                     | Investment and other | no                                                  |

The owner decided on 30 December 2026 that equipment does not lower the profit and that "other" still does.
What the shop pays a customer for a unit (buyback, or the difference of a trade) books itself as a purchase. Loans on a unit
are not spending. Receipts of goods keep no payments, so an admin records what was paid for them, with the code of the document.

Tests: `apps/server/test/operations/capital` (AC01 to AC22 of the specification of 13 December 2026, by name) and
`packages/domain/tests/profit-split.test.ts`.

## Points outside orders

Constants in `packages/domain/src/review.ts` and `referral.ts`; `docs` only explains them.

- A review gives 5 points, with photos or a video 15. Points given before the change stay as they were.
- Every member has a code for friends, computed from the account number. A new account that enters it while signing up, or
  within 7 days, gets 20 points and the member 50: at once, once per new account, not for the tier.
- A member gets points for at most 10 friends in 30 days; the friends always get theirs. The code must belong to an older
  account, so two people cannot bring each other.

## Free shipping, gifts, reports of faults and notices

The owner's decisions of 2 January 2027.

**Free shipping.** Everybody has one code, `FREESHIP10`: up to 10,000 ₫ off the delivery for orders from 500,000 ₫. More than
that is paid with points (35 points for 30,000 ₫ on orders from 500,000 ₫; 60 points for 50,000 ₫ on orders from 2,000,000 ₫),
won on the wheel, or part of a sale: a code that an admin gives a start and an end. `/admin/free-shipping` holds all of it. The
codes `FREESHIP30` and `FREESHIP50` from before are stopped once, when `FREESHIP10` is added; an admin may start them again.

**Gifts.** A gift can also ask for a group: new or pre-owned goods, metal build or kits, brands, categories. Kinds of a group
narrow each other (new _and_ Bandai), values of one kind widen it (Bandai _or_ Kotobukiya). Goods added later belong to their
groups by themselves. Loose parts and goods of partners are in no group. A card shows the gift when it is in stock and that
product alone is enough for it.

**Reporting a fault.** An order can be reported on the site for 24 hours after its delivery, for every reason, and always with
a video of the opening of the parcel. Later the customer writes to the shop. Each order keeps the hours it was sold with, so
orders from before keep their 720 (30 days). The points of an order may still wait for up to 30 days, as the policy says.

**Complaints.** A report becomes a complaint once an admin confirms it: only then it has a code, `KN` and its number, such as
`KN12`, and only then goods are taken in or an offer is made. Confirming promises no money; every offer keeps its limit, what
the customer paid for the goods. When the evidence is not enough, the shop asks for more: the customer has 24 hours from that
moment (`EVIDENCE_HOURS`), nobody rejects the report meanwhile, and afterwards the shop decides with what it has. A report that
came by Zalo, Messenger or phone, also after the 24 hours on the site, is opened by an admin at `/admin/returns/new` and is
confirmed at once. Cases from before this rule count as confirmed when the goods were back or an offer was made.

**Notices for the owner.** An alert leads to the page where its work is done, and closes by itself once that work is done
there; the one about a cancelled order only once all of its money went back. The dashboard counts what waits for an answer: partners and their goods, buyback, pawn, returns, holds, messages, point
claims, costs to approve, and proposals of the AI and of connected applications.

What concerns the shop's own machinery (errors, missing product data, promotion reconciliation, the agent and the ads) is
told to the main admin alone, by email and on the bell; the other admins and staff do not see it in their alerts. While the
main account cannot sign in, every admin hears of it. Telegram writes to groups: a group of the topic `hethong` keeps these
messages out of the main one. A card about an order comes again, every 10 minutes unless somebody chose otherwise for their
browser, until that person opened the order, looked at the alert or closed the card.

Tests: `apps/server/test/customers/loyalty`, `apps/server/test/sales/gifts`, `apps/server/test/sales/returns`,
`apps/server/test/operations/notifications`, `apps/storefront/tests/shop-offers.test.tsx`.

## Loose parts

On the new server only: `/do-le` for customers, `/admin/parts` for staff.

- **SKU** = `UM-DL-` + the code of the top category + a number that is never used twice, such as `UM-DL-VK-0001`. An admin
  may type another one until an order or a receipt has it. A new code of a category changes no SKU.
- **Status**: draft, on sale, hidden, discontinued. Sold out shows by itself at 0 units and ends with the next ones; a hidden
  or discontinued part stays so.
- **To go on sale** a part needs a photo uploaded to the shop, a price above 0 and, in a condition that asks for it, its
  defect: where, how bad, what it changes.
- **Compatible models** are confirmed, conditional (with the condition written down) or unconfirmed. Customers never see an
  unconfirmed one. The form suggests the shop's own models, sold out and hidden ones too, by the name of the part or by a
  search; a person chooses, and the chosen one becomes a compatible model with its code, brand, scale and picture.
- **A form that cannot be saved** lists everything that is missing or wrong at its top, each leading to its field. It checks
  the same limits as the server.
- **A sale** has a price below the list price, at most 90% off, a first and a last moment.
- **Expected gross profit** = what the customer pays − the price of the latest receipt; the margin is that ÷ what the customer
  pays. Unknown costs give no profit, not 0.
- **Stock** changes only by a receipt, an issue with a reason, a count, an order or a return, each with its person. Units of
  orders and open checkouts are counted apart: available + held = what lies on the shelf.
- **A category** with parts or categories below it is hidden, never deleted. A hidden one hides what is below it.

| Who              | Reads parts | Prepares drafts, photos, models | Receives and issues | Sees costs | Counts | Prices, publishes, categories |
| ---------------- | ----------- | ------------------------------- | ------------------- | ---------- | ------ | ----------------------------- |
| Collaborator     | yes         | yes                             |                     |            |        |                               |
| Warehouse        | yes         |                                 | yes                 |            |        |                               |
| Warehouse costs  | yes         |                                 |                     | yes        |        |                               |
| Warehouse counts | yes         |                                 |                     |            | yes    |                               |
| Admin            | yes         | yes                             | yes                 | yes        | yes    | yes                           |

Tests: `apps/server/test/catalog/parts` and `tooling/acceptance/e2e/new/parts.spec.ts`.

## Goods of a partner

1. An admin approves what the seller wrote. The listing is not on sale yet.
2. The seller accepts the guarantee of 10% and pays it; staff record the transfer from the bank statement.
3. An admin puts the listing on sale. The server refuses this without the guarantee of exactly this price and quantity,
   for a seller who may not sell, and above the seller's limits.
4. Customers see the goods, and order them by a message to the shop. The bag and the holds refuse them: how the money of a
   sale is shared with the seller (commission, when it is paid out, returns) still needs the owner's decision.
5. Hiding the listing ends its sale. The guarantee goes back once an admin confirms that no sale, return or complaint is
   open. A listing that is part of an order of the shop keeps its guarantee.

## Held goods collected at the shop

The customer chooses a day and a time the shop can keep, as in a checkout. Once staff confirm the request, the order waits
for that visit: staff confirm the appointment, and hand the goods over for the customer's code and the rest of the money.
Requests from before customers chose a time become an order without a visit, and staff arrange it by hand.

## Who may do what

One admin is the main one: the account whose email is `ADMIN_EMAIL`. Every other admin may do the same, money, capital,
refunds and roles included. Only the main account is out of their reach: nobody changes its role, locks it or resets its
second factor. So there is always somebody who can sign in and put things right.

Staff work in the areas an admin chose for them (`docs/RUNBOOK.md` and the page of the person). Two rules hold for
everybody: nobody changes their own role, and nobody approves a refund they asked for themselves. An admin who pays it by hand proves it with the bank reference and a
photo of the transfer, and may do so for a refund of their own.
