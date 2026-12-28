# The shop's map pin and address stay (2026-12-29)

Item 2 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## What was wrong
Opening Edit Business Profile emptied Division, District, Thana and Area by itself, although they were saved. Each emptied field also deleted the map pin. So a pin could never stay, and the page said "You have unsaved changes" before anyone touched it.

The cause was in the dropdown used across the whole site: inside a form it can report an empty choice by itself when a saved value loads.

## Now
- **Opening the page** shows the saved division, district, thana and area.
- **The pin stays** when the address or a dropdown is changed. Only moving the pin changes it.
- **Search, GPS and dragging** fill in the address. If the address of a pin can't be found, the pin still moves, the old address stays and a message asks to check it.
- **A missing thana** is worked out from the area when only one thana can be meant (Mirpur → Mirpur Model). Otherwise the page asks for it.
- The text under Map location says that open orders reach only shops with a map pin.
- On a phone the map no longer covers the bottom menu.

| Opening the page, before | Now |
|---|---|
| ![](open-before.png) | ![](open-after.png) |

| Choosing a place on the map, before | Now |
|---|---|
| ![](search-before.png) | ![](search-after.png) |

| GPS on a phone | Saved and opened again |
|---|---|
| ![](gps-phone.png) | ![](reopened-phone.png) |

## Good to know
- The dropdown fix applies to every form on the site, not only this page.
- The registration form and the To-Let property forms share the map or the address dropdowns, so they get the same fix.

## Checked
- On the live Mirpur Bazar Store: open, search, GPS, drag, typing in the address, choosing a district by hand, a failed address lookup, save and open again.
- The shop's original address was put back after the test, so it still has **no pin**. The shop has to set it once.
- Six new tests for the address rules pass. Website type check: no errors.
- Not opened: the registration form and the To-Let property forms.

## Code
`components/ui/select.tsx`, `lib/business-map-location.ts`, `retailer-registration-profile-editor.tsx`, `location-picker-section.tsx`, `location-picker-map.tsx`.
