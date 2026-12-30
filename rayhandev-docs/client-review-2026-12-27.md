# Client review 2026-12-27 (Rony): consumer side

Every request in the meeting transcript, checked against the code at 52ed07ce and with a read-only look at the live database (29 December). Nothing was run in the browser and nothing was changed.

The transcript has no date. 27 December, late evening, is taken from `landing page.pdf`, which Rony sent during the meeting (saved 23:07). No newer meeting was found in Drive, Downloads or these notes.

Sizes: XS, S, M, L. One item at a time, top to bottom.

**Built 2026-12-29:** items 4, 7, 8, 9 and 11, with before/after pictures in [changes-2026-12-29](changes-2026-12-29/README.md). Item 2 in [changes-2026-12-29-map-pin](changes-2026-12-29-map-pin/README.md): the dropdown emptied the saved address on opening, which also deleted the pin. Item 3 in [changes-2026-12-29-buyer-gps](changes-2026-12-29-buyer-gps/README.md): second GPS try, address search, clear messages. Item 1 in [changes-2026-12-29-open-orders](changes-2026-12-29-open-orders/README.md): shops are found by distance (10 km), no delivery areas needed. Items 10 and 12 in [changes-2026-12-29-order-steps-map](changes-2026-12-29-order-steps-map/README.md): "Out for delivery" only with a delivery man, small map on the order page.

Client documents used:
- `landing page.pdf` (Downloads, 27 December): home page, header, footer, phone bottom bar.
- **CONSUMER** Google Doc (changed 28 December): the same landing page, plus drawings of Profile, My Orders and the order page.

## A. Broken now: fix first

| # | Page | What happened in the meeting | What the check found | Size |
|---|------|------------------------------|----------------------|------|
| 1 | Open Order (Request Offers) | "No nearby retailer currently has every requested variant in full", although the shop has the product | **Not a product ID problem.** The product matches (same catalog variant, 5 in stock, exchange on). It fails because the live database has **no delivery areas** and the shop has **no map pin**. See below | M |
| 2 | Retailer → Edit Business Profile | Division and District disappear after using the map; the location does not stay | Two faults in the code: changing any address field deletes the map pin, and moving the pin empties every address field when the address lookup fails (`retailer-registration-profile-editor.tsx:1048-1074`, `location-picker-section.tsx:206-255`). The shop was saved again on 28 December with division and district, but without a pin. The disappearing District itself still has to be reproduced | S–M |
| 3 | Checkout → Use GPS | Location is slow, wrong (Himayetpur) or does not come; map does not load | Checkout asks once, for 10 seconds, then gives up (`address-picker.tsx:156-205`). The shop's form already has a second try and clear messages (`lib/browser-geolocation.ts`); use the same here, and add address search. A computer without GPS will always be less exact, so the buyer must be able to move the pin | S |
| 4 | Product page (the card itself shows no ID) | Product ID is wrong | The page prints the database row number (`PRD-000064`). The real Product ID is `0401010204` (`lib/storefront-product-details.ts:17`). Used on the landing product page, the shop's product page and the wholesaler's product page | XS |
| 5 | Product name | "Bashundhara" appears twice | The product is named "**Bashundara** LPG Cylinder", the brand is "**Bashundhara**". The system already skips a brand that is in the name, but only with the same spelling. See below | S |
| 6 | Log out | One of Rony's browsers cannot log out since the hosting change | Not confirmed. Likely cookies left by the old server, which the new one does not delete, so the login page keeps sending them back to the shop. For now: clear the bikalpo.com cookies in that browser. Then make log out clear every old cookie | S |

### Item 1: why every open order fails

A shop gets the request only if all of these are true (`open-order-matching.ts:87-265`):

| Check | Live database |
|-------|---------------|
| The buyer's pin is inside an admin delivery area | **No.** There are 0 areas |
| The shop is assigned to that area | **No.** 0 assignments |
| The shop has a map pin | **No.** |
| The shop is within 10 km | Cannot be measured without a pin |
| The shop has the same variant, enough stock, exchange on | Yes |

The first four give the same message as missing stock, which is why it looked like a product problem.

Suggested fix: use distance only, so no areas have to be drawn first; require the shop's pin and tell the shop when it is missing; give a different message for "no shop near you" and "not enough stock". Then test one full open order.

### Item 5: the brand name question (Shorno promised Rony an answer)

**Built 2026-12-29**, see [changes-2026-12-29-product-name-brand](changes-2026-12-29-product-name-brand/README.md). It replaces the suggestion here: Rony's product is a second copy of "LPG Cylinder", so renaming it is not possible ([product-name-and-brand.md](product-name-and-brand.md)). The clean-up of that copy is still open.

One product name can already hold many brands. "LPG Cylinder" (04010101) gives "Omera LPG Cylinder", "Fresh LPG Cylinder", "Bashundhara LPG Cylinder" and so on. A second "LPG Cylinder" is not needed.

Suggested answer: keep the rule, and write only "LPG Cylinder" as the name, never the brand. Also show a warning when a typed name contains a brand name or something close to it, and correct Rony's one product.

## B. Consumer orders and profile

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 7 | Account → Recent Orders, phone | Same as on a computer: the amount must not drop to a new line. Status stays where it is | Amount goes under the order on a phone (`account-overview-client.tsx:371-409`) | XS |
| 8 | My Orders list | Several products: first product's picture with the **number of products** on it (2 products = 2, not the quantity). Not the product names | Name of the largest product, then "+1 more" (`order-card.tsx`) | XS |
| 9 | My Orders tabs | Remove **Closed**. Add **Cancelled** and **Returned** as two tabs | One Closed tab for both (`order-tabs.tsx:19-29`). Six tabs on a phone will need to slide sideways | XS |
| 10 | Order page → steps | "Out for delivery" only when a delivery man or third party brings it. Not when the shop hands it over | Always five steps (`consumer-order-journey.ts:1-7`) | S |
| 11 | Order page → totals | Always show Discount, VAT and Other charge with Subtotal and Delivery | Already there, but hidden when the amount is 0 (`order-detail-client.tsx:245-270`) | XS |
| 12 | Order page → Order information | Small map of the delivery location | Address text only. The order already stores the location, and a small map component exists (`static-map.tsx`). Add a link that opens Google Maps | S |
| 13 | Order page → buttons | Rony remembered action buttons that are gone | Only Reorder and Report an issue. The CONSUMER doc draws **View Invoice, Payment, Cancel/Issue**. Ask first, see questions | S |
| 14 | Personal Profile | One page. Remove **Address Book** and **Security** from the menu; their content moves into the profile | Three separate pages (`account-navigation.ts:47-52`). The CONSUMER doc draws the page: Home / Delivery Address, name, phone, email, WhatsApp, address, location, password | M |
| 15 | Open Order pages | Same look as the normal order pages (Shorno's promise) | Own older design (`consumer-open-order-page.tsx`, `consumer-open-order-history.tsx`) | M |

## C. Header, landing page, sellers

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 16 | Header, everywhere | No search at the top. **Products, Sellers, To-Let** take its place. On a phone they take the search row under the logo | Search in the middle, the three links in a second row. On a phone the links are only inside ☰ (`public-header.tsx`) | M |
| 17 | A seller's store page | The blue header is always Bikalpo's: same logo, name and links, phone too. Everything below stays like My Store | The store's logo and name replace Bikalpo's, so there is no way back to the home page (`shop-header.tsx`). The store's own product search sits in that header and has to move into the page | S |
| 18 | Products page | A **Category** filter beside the search. Category list at the side stays | Search only; categories only at the side, on a computer (`products/page.tsx`) | S |
| 19 | Sellers page | Banner and search like To-Let: type a **location**, choose **type or category**, Search. Narrower bar. Same on phone and computer | Green banner without pictures; search by shop name and area (`stores/page.tsx`). Location can already be searched; type/category cannot | M |
| 20 | Footer | At most **one phone screen** | More than one screen (`landing-footer.tsx`). The PDF gives the three blocks to keep | S |
| 21 | Home page | Build it as in `landing page.pdf`; banner pictures come from admin | See below | L |

### Item 21: `landing page.pdf` against the home page

| In the PDF | Now |
|------------|-----|
| Banner slides, set in admin | Text and a category list. Only To-Let has admin slides |
| Categories strip, fades by itself when there are many | Category boxes, no movement |
| Products per category: 2 rows × 5 on a computer, 2 × 2 on a phone, "See All" | One "Recently added" block with 12 products |
| Order of categories: what the buyer visits or buys most, then the admin's number | Newest first. The admin number exists; visits are not recorded |
| Brand strip, fades by itself | Fixed list |
| ☰ opens categories; on profile pages it opens the profile menu | ☰ is on phones only and shows the three links |
| Phone bottom bar: Home, + (search or cart), Profile | Only on the To-Let page |
| Bell with a count, notification list with Property and System tabs, `/notifications` page | **Built 2026-12-30** as a bell in the header with a live unread count, for orders and open orders ([pictures](changes-2026-12-30-buyer-notifications/README.md)). The Property / System tabs and the `/notifications` page are not built: only in the PDF, not talked about in the meeting |

The PDF names some addresses we already have under another name (`/profile/orders` = `/account/orders`, `/help` = `/help-center`, `/category/…` = `/products/…`). Suggested: keep ours.

The live landing page has only **one** product today, so the new rows will look empty until admin adds more.

## Suggested order

1. Items 4, 7, 8, 9, 11: very small, one batch.
2. Items 2, 3, then 1: the shop's pin, the buyer's pin, then the open order, tested once from start to end.
3. Items 5 and 6.
4. Items 10, 12, 13, then 14 and 15.
5. Items 16 and 17 together, then 18, 19, 20.
6. Item 21, in parts: banner, category and product rows, brands, bottom bar. The notification bell was added on 2026-12-30.

## Questions for Rony

1. Open order distance: **5 km or 10 km**? The meeting spoke of 5 km; the system uses 10.
2. Home page search: in the meeting he wanted one like To-Let; the PDF shows none on the page, only behind the + at the bottom of the phone. (Suggested: put it on the banner, product name + category.)
3. Order page buttons: View Invoice, Payment and Cancel/Issue are in his doc, but on 23 December he asked for no payment information. Which ones? (Suggested: View Invoice, and Cancel while the shop has not accepted.)
4. What price should Bashundhara have under "LPG Cylinder"? The wrong copy shows 2,200 for 12 KG.

## Said in the meeting, nothing to do

- To-Let page: this is the example for the others, no change asked.
- Reorder from a delivered order worked.
