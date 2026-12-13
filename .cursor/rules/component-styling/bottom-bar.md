# Mobile Bottom Bar Rule

## Rule
**The mobile bottom bar is `BusinessListMobileBottomBar` (`components/pageslayout/BusinessListMobileBottomBar.tsx`). Any page that needs a mobile bottom menu uses it; never build another one.**

## Look
- Solid black bar, full width, five equal spots, a small white label under each icon (like Venmo).
- Side icons sit in a thin outlined square: `rounded-lg border-2 border-white` (open on the bar).
- The center button is the raised house: 53px black square (`rounded-lg bg-black`), sitting in a rounded notch so the bar rises as a black tab around it. The gap between that tab and the house is solid white, never a see-through hole. The notification counter sits on its corner.
- House icons use `HouseMark` with `tone="light"` (white walls on the black bar), including the center house. Variants: `plain` (person, center), `business` (briefcase, CRM), `plus` (Add), `gear` (Accounts). A signed-in pro also gets a Lucide calendar on the right, between CRM or Accounts and Add. It opens their calendar (`/{locale}/crm/calendar`). Those three share the two right spots.
- Bottom padding uses `env(safe-area-inset-bottom)` so labels clear the iPhone home bar.
- Mobile is card view only, so the bar has no view buttons. Settings lives in the profile menu.

## Spots by user
| | 1 | 2 | Center | 4 | 5 |
|---|---|---|---|---|---|
| Pro, business profile | Job cam | ProBot | Client portal | CRM, then Calendar | Add (CRM menu) |
| Pro, personal profile | Job cam | ProBot | My Places | Accounts, then Calendar | Add (customer menu) |
| Signed-in customer | Help | ProBot | My Places | Accounts | Add (customer menu) |
| Guest | Help | ProBot | My Places → sign up | Sign in | Estimate |

- The center house and Add follow the active profile (`useHomeShortcut` / `useBusinessProfileActive` in `HomeShortcutButton.tsx`). The calendar is for any signed-in pro (`isHubPro`), on a business or personal profile, and sits on the right between CRM or Accounts and Add.
- Guests tapping My Places go to `/signup?role=customer&returnUrl=/{locale}/myplaces`.
- Every label comes from the en/es/pt messages.
- Account management shows the same bar (`AccountBottomBar`) with **Home** in place of Accounts (`fourthHome`), since that page is the Accounts target. CRM stays in spot 4 on a business profile.

## CRM list pages (view bar)
CRM pages that switch views use `ViewToggle` (`components/pageslayout/ViewToggle.tsx`), whose phone bar has the same look:
black, full width, flush with the bottom, five spots of the same width, the raised house in the center. A signed-in pro's calendar sits on the right, just left of Add.
- Left two spots: the page's views (e.g. Customer portal: Recent, Table, Map). Right two spots: CRM, Accounts, Add.
- Each side shows at most three buttons: one or two are a spot wide each, three or more are a third of the side each. From the fourth on, that side scrolls sideways inside its own area, up to the house, which stays in the center. The picked view scrolls into sight.
- In the CRM the right side has ProBot, then the pro's calendar, just left of Add (same ProBot icon, online dot, unread count and black-screen opening as the home bar). PC keeps the floating bot instead, and the calendar stays just left of Add.
- `centerHome` turns the center house into Home (the Hub home page), for pages that are themselves the house's target (Customer portal).
- Never wrap the fixed bar in an element with a transform (`translate-*`, even `translate-y-0`): it would pin the bar to that element instead of the screen.
- `CRMLayout` keeps `pb-24` on phones so the last row clears the bar.
