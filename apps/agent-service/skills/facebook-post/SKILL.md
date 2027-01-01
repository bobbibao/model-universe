---
name: facebook-post
description: Playbook for the Facebook Page post lever in growth options. Use when an option includes `post`, or for content cadence and new arrivals.
---

# Facebook posts

- One post per option, linked to the featured category or the shop; the image is the first featured product.
- `message`: Vietnamese, in the owner's post template (its format for this occasion, its voice and emoji). Always
  include the shop's name, the service line ("Trade – Thu mua – Cầm – Nhận lắp model"), "📍 Gò Vấp – TP.HCM",
  "🚚 Ship COD toàn quốc" and "📩 Inbox". Name the products as the shop lists them.
- Every product has its condition and its price, or `IB` when you do not know the price. Write a price after the name
  of its product and exactly: `1.800K` only for whole thousands, otherwise `1.435.500đ`. Never round one.
- Quote a percent or minimum order only if it is this option's own number. The numbers in the template (COD
  deposit 10%, pre-order deposit, assembly prices, free shipping) are examples: leave them out, code refuses them.
- A post with no price claim is low risk; a post that states a price or percent needs the owner unless the
  promotion itself is low risk and allowed to run automatically.
- `scheduled_at` (optional): an ISO time at least 10 minutes and at most 30 days ahead; posts are at least 4 hours
  apart and at most 2 a day.
