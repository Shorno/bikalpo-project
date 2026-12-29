# Product name and brand: research and recommendation (2026-12-29)

Item 5 of [client-review-2026-12-27.md](client-review-2026-12-27.md). Live data was read on 29 December and not changed.

**Built on 29 December** (see [changes-2026-12-29-product-name-brand](changes-2026-12-29-product-name-brand/README.md)): steps 1 and 2 below, and the brand no longer written twice. **Not built:** the other naming versions in step 3, step 4 and the clean-up. The "No brand" choice was dropped by Shorno: loose goods stay as they are for now.

## The rule to keep

**Product Name says what it is. Brand is always picked from the list. The system joins them.**

`Bashundhara` + `LPG Cylinder` + `12 KG` = "Bashundhara LPG Cylinder", 12 KG

One product name holds many brands, and each brand holds many sizes. The database is already built this way. What is missing is on the Create Product screen.

## What really went wrong

Rony, in the meeting: "I wrote LPG Cylinder for one product. For another product I must write LPG Cylinder again, but the system will not take the same name twice."

1. "LPG Cylinder" already existed, with 7 brands under it, Bashundhara included.
2. Create Product shows an existing name in grey as "Already exists" and stops there. It does not say "add your brand to it".
3. So the brand was typed into the name to make it different: "Bashundara LPG Cylinder", one letter away from the brand "Bashundhara".
4. The system skips a repeated brand only when it is spelled the same and comes first, so the name became "Bashundhara Bashundara LPG Cylinder".

The double name is the visible part. The bigger problem is a **second copy of the same product**:

| Bashundhara 12 KG | Original (LPG Cylinder) | Copy (Bashundara LPG Cylinder) |
|---|---|---|
| Product ID | 0401010104 | 0401010204 |
| Retailer's stock | 63 | 5 |
| Buyers can see it on the main site | **No** | Yes |
| An open order can use this stock | No, buyers cannot order it | Yes, only these 5 |

Open orders match on the exact product and size, so a copy always splits stock and orders.

## The options

| Option | Double name | Wrong brand possible | Copies of one product | Fits other products |
|---|---|---|---|---|
| A. Leave it as it is | Yes, with any other spelling | Yes: "ACI Bashundhara LPG Cylinder" | Yes | No |
| B. Rony's idea: stop adding the brand | No | Yes: name says Bashundhara, brand says ACI | **Always**: one product per brand | No |
| C. Only rename the wrong product | Comes back next time | Yes | "LPG Cylinder" is taken, so this rename is refused | No |
| D. Clean up names silently | Mostly no | Yes | Yes | No: would damage real names such as "Fresh Milk" |
| **E. Lead to the existing product + check the name** | No | Asked about first | Stopped at the start | **Yes** |

Why not B: the Product ID has two digits for the product name inside a sub category, so 99 names. With one name per brand, 7 LPG brands use 7 of them instead of 1, and open orders, reports and stock by product no longer group.

## Recommendation: option E

**1. An existing name leads to the product.** Typing "LPG Cylinder" shows: *"LPG Cylinder already exists. Add your brand to it."* It opens the add page we already have (type, category and name locked; pick brand, sizes, prices). Names stay unique, as Rony asked on 8 December.

**2. A brand inside the name is caught, also with another spelling.** *"Bashundara" looks like the brand Bashundhara. Write only what the product is: LPG Cylinder.* It asks, it does not block, because some brands are ordinary words: "Fresh Milk" can be a real name. The check runs on the server too, for admin, retailer and wholesaler.

**3. One place makes the full name.** Four create paths share one rule, but the wholesaler's POS and the offers each have their own version. All should use the same one.

**4. A renamed brand or product updates its listings.** Today it does not: the listings keep the old name. Old orders and invoices keep the name they were made with, which is right.

**5. Clean up the one copy** (below).

No database change is needed for 1 to 4.

### Tested

A trial of the check in step 2, with the 14 live brands:

- 16 of 16 names with a brand in them were found, including Bashundara, Bosundhara, Total Gaz, Totalgas, Beximko and Jomuna.
- 28 of 29 other names passed (LPG Cylinder, Gas Regulator, Miniket Rice, Mango Juice, Prawn, Security Camera, T-Shirt ...). The one it asked about was "Aci Whitening", which does contain the brand ACI.
- "Fresh Milk", "Fresh Fish" and "Fresh Vegetables" were asked about, which is why it must ask and not block.

It compares with brands in the list, so a brand nobody has added yet is not caught. Brands of 5 letters or fewer are caught only when spelled the same.

## Other kinds of products

| Product | Brand | Product Name | Size / variant |
|---|---|---|---|
| LPG | Omera | LPG Cylinder | 12 KG, 33 KG |
| A different kind of cylinder | Beximco | Composite LPG Cylinder | 12 KG |
| Rice | ACI | Miniket Rice | 25 KG |
| Stove | Walton | Double Burner Stove | - |
| Juice | PRAN | Mango Juice | 250 ml |
| Shoes | Bata | Running Shoes | 42, Black |

If it is a different thing, it gets a new name. If only the maker differs, it is a new brand. If only the size differs, it is a new size.

## Cleaning up the copy (live data, needs a yes)

1. Admin adds Bashundhara under the original "LPG Cylinder", so buyers can see and order it. This needs Rony's price; the copy shows 2,200 for 12 KG.
2. Finish or cancel the pending order ORD-261226-00003 (3 pieces), which uses the copy.
3. Move the retailer's 5 pieces to the original with a stock adjustment. Add 18 KG there if Rony sells it.
4. Switch the copy off. Do not delete it: two orders and one purchase use it.

## If the structure may change (asked by Shorno, 29 December)

**Name + brand together is the product.** Today the name alone must be unique and the brand is a detail inside it, so a second brand cannot use the same name.

- Unique: name + brand, instead of the name alone.
- One shared record per name + brand. Today every seller has a copy (ACI Miniket Rice is saved 4 times), so names can drift apart. Sellers would add only price and stock.
- Type, Category and Sub category stay. They only help people find things.
- The Product ID already means name + brand (04010101 + 04), and sizes are already shared between sellers.

Order: Create Product first (no database change), then the shared record (large: database, stock, orders, all portals).

## Does it fit normal e-commerce?

The name + brand idea does. These parts of today's system do not yet:

| Needed for | Today | Change |
|---|---|---|
| Loose goods (rice, vegetables) | Admin create refuses a product without a brand ("Select at least one brand", `product.ts:327`) | A "No brand" choice |
| Clothes, shoes, phones | Colour is free text and not part of the shared product (`product-variant.ts:126`, `catalog-variant.ts:76`), so black and red of one size count as the same item in an open order | Colour + size (or storage) together as one choice |
| Many models or brands | Product ID has two digits each: 99 names in a sub category, 99 brands in all | Longer ID parts; Rony must agree |

For electronics the model is the product name: Samsung + "Galaxy A15", then 128 GB / Black.

## How others do it

- **GS1** (the barcode standard) keeps brand, sub-brand, product name, variant and net content apart, and joins them in that order for the description. [GS1 Australia](https://www.gs1au.org/services/data-and-content/national-product-catalogue/npc-data-dictionary/data-attribute/trade-item-description)
- **Amazon** allows one page per product. A seller of an existing product adds an offer to it and does not create a second one. [ASIN creation policy](https://sellercentral.amazon.com/help/hub/reference/external/G201844590), [Product detail page rules](https://sellercentral.amazon.com/help/hub/reference/external/G202024200) (read as search extracts)
- **Google** suggests brand + product type + other details for clothing titles, with the brand also in its own field. [Product situations](https://support.google.com/merchants/answer/7348545?hl=en-GB), [Brand](https://support.google.com/merchants/answer/6324351) (read as search extracts)
- **Daraz:** no official rule found.

## Code

`helpers/brand-product-name.ts` (the join), `product.ts`, `admin-product-config.ts`, `shop-product-config.ts`, `warehouse.ts` (create), `helpers/store-catalog.ts` and `admin-core-product.ts` (new and renamed names), `warehouse-pos.ts:367` and `owner-offers.ts` (own versions), `search-create-combobox.tsx` (the dead end).
