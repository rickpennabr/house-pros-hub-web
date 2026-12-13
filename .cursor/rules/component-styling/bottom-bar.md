# Mobile Bottom Bar Rule

## Rule
**The mobile bottom bar is `BusinessListMobileBottomBar` (`components/pageslayout/BusinessListMobileBottomBar.tsx`). Any page that needs a mobile bottom menu uses it; never build another one.**

## Look
- Solid black bar, full width, five equal spots, a small white label under each icon (like Venmo).
- Side icons sit in a thin outlined square: `rounded-lg border-2 border-white` (open on the bar).
- The center button is raised: a 53px black square (`rounded-lg bg-black`), sitting in a rounded notch so the bar rises as a black tab around it. The gap between that tab and the button is solid white, never a see-through hole. For a signed-in pro the button is a calendar and opens their calendar (`/{locale}/crm/calendar`). Everyone else gets the house. The notification counter sits on the house's corner.
- House icons use `HouseMark` with `tone="light"` (white walls on the black bar). Variants: `plain` (person, center for customers and guests), `business` (briefcase, CRM), `plus` (Add), `gear` (Accounts). The pro's center calendar is the Lucide calendar icon, white on the same black square.
- Bottom padding uses `env(safe-area-inset-bottom)` so labels clear the iPhone home bar.
- Mobile is card view only, so the bar has no view buttons. Settings lives in the profile menu.

## Spots by user
| | 1 | 2 | Center | 4 | 5 |
|---|---|---|---|---|---|
| Pro, business profile | Job cam | ProBot | Calendar | CRM | Add (CRM menu) |
| Pro, personal profile | Job cam | ProBot | Calendar | Accounts | Add (customer menu) |
| Signed-in customer | Help | ProBot | My Places | Accounts | Add (customer menu) |
| Guest | Help | ProBot | My Places → sign up | Sign in | Estimate |

- Add follows the active profile (`useHomeShortcut` / `useBusinessProfileActive` in `HomeShortcutButton.tsx`). The center calendar is for any signed-in pro (`isHubPro`), on a business or personal profile. The center house for customers and guests still follows the active profile.
- Guests tapping My Places go to `/signup?role=customer&returnUrl=/{locale}/myplaces`.
- Every label comes from the en/es/pt messages.
- Account management shows the same bar (`AccountBottomBar`) with **Home** in place of Accounts (`fourthHome`), since that page is the Accounts target. CRM stays in spot 4 on a business profile.

## CRM list pages (view bar)
CRM pages that switch views use `ViewToggle` (`components/pageslayout/ViewToggle.tsx`), whose phone bar has the same look:
black, full width, flush with the bottom, five spots of the same width, the raised center button (a pro's calendar, otherwise the house).
- Left two spots: the page's views (e.g. Customer portal: Recent, Table, Map). Right two spots: CRM, Accounts, Add.
- Each side shows at most three buttons: one or two are a spot wide each, three or more are a third of the side each. From the fourth on, that side scrolls sideways inside its own area, up to the house, which stays in the center. The picked view scrolls into sight.
- In the CRM the right side has ProBot just left of Add (same icon, online dot, unread count and black-screen opening as the home bar). PC keeps the floating bot instead.
- `centerHome` turns the center house into Home (the Hub home page), for pages that are themselves the house's target (Customer portal). A signed-in pro still gets the calendar in the center.
- Never wrap the fixed bar in an element with a transform (`translate-*`, even `translate-y-0`): it would pin the bar to that element instead of the screen.
- `CRMLayout` keeps `pb-24` on phones so the last row clears the bar.
