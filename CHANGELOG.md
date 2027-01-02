# Changelog

What changed in each release, newest first. How releases are made: `docs/RUNBOOK.md`, section 19.

## 1.2.0

- The bell of the admin site counts what this person has not looked at, the same on every page and device. An alert about an
  order comes once, then as a reminder every 10 minutes until somebody looked; each browser chooses how often, or never.
- What concerns the shop's own machinery (errors, missing product data, the AI and the ads) is told to the main admin alone.
- Every message of the admin site names the address or the Telegram group it went to, and why one did not arrive.
- The page of alerts is a dense list by day, with the facts of an alert side by side.
- Complaints: a customer reports a fault and is told that the shop has it. An admin confirms it, asks for more evidence,
  which the customer may send for 24 hours, or refuses it. A confirmed complaint has a code such as `KN12`, and only then goods
  are taken back or an offer is made. An admin opens one that came by Zalo, Messenger or phone.
- In the lists of the admin site a click anywhere in a row opens its page, not only one on the code or the name.
- Loose parts: the form lists everything that is missing or wrong, each leading to its field, and suggests the shop's own
  models. Photos of parts above 1 MB together are accepted.

Tables: one new table and a few new columns, added at the start by the migrations 0017, 0018 and 0019. Nothing is renamed or
removed, so the way back to `v1.1.0` needs no backup. That version does not show whether a complaint was confirmed or what
evidence the shop asked for; it is kept, and shows again with the next one. Make a backup all the same.

By hand at the deploy: whoever has the admin site open loads the page again. Who should be told about the shop's own machinery
is the account whose email is `ADMIN_EMAIL`. To keep those messages out of the main Telegram group, write `/ketnoi hethong` in
a group of their own.

## 1.1.0

The new platform takes over from the first shop, with its data.

- The shop for customers keeps its addresses, and its prices and rules but for those below.
- A new site for the people who run the shop, at an address of its own, with a second factor for every employee.
- Held goods can be collected at the shop at a time the customer chooses.
- Goods of partners can be put on sale once their guarantee is held; customers order them by a message to the shop.
- Refunds are sent by the owner and confirmed with the reference of the bank and a photo.
- Every admin may do what the main admin may. Nobody changes the role of the main admin or locks them.
- Free shipping: one code of 10,000 ₫ for orders from 500,000 ₫. More is paid with points, won on the wheel or part of a sale.
- A fault is reported on the site within 24 hours of the delivery, with a video of the opening. Orders from before the
  switch keep their 30 days.
- A gift can come with a group of goods: new or pre-owned, kits or metal build, a brand, a category.
- Alerts lead to the page of their work and close once it is done. The search of the admin menu forgives typing slips.
- Everybody signs in again after the switch. Passwords stay as they are.

Tables: all new. The data is moved once, as described in section 15 of the runbook.

## 1.0.0

The first shop, `apps/web-ecommerce`, as it ran before the switch.
