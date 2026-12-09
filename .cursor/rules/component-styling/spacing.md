# Page spacing (CRM and admin)

One standard, so every screen breathes the same on a phone.

## Under the header

The layout gives the space, the page adds none.

- `CRMLayout` and `AdminLayout` put `pt-2` (8px) between the header and the page on phones, and their
  own top padding from `md` up.
- A page's outer wrapper never adds top space on phones: no `py-4`, `p-4` or `mt-*` there. If the page
  needs padding on other sides, add `max-md:pt-0` (e.g. `p-4 max-md:pt-0`), or put the top padding
  behind `md:` (`pb-4 md:pt-4`).

## Between sections

The page's outer wrapper spaces its sections: **8px on phones**, wider from `md` up.

```tsx
<div className="w-full space-y-2 md:space-y-4">
  <PageHeader … />
  <section …>…</section>
  <section …>…</section>
</div>
```

- Phones: `space-y-2` (or `gap-2` in a flex/grid column). Never `space-y-3`/`4`/`5`/`6` without the
  `md:` prefix on a page's outer wrapper.
- From `md` up, keep what suits the page (`md:space-y-3`, `md:space-y-4`, …).
- Inside a section (fields in a form, rows in a list) the spacing is the section's own business.

## Width on PC

A page that caps its width (`max-w-*`) also centers it from `md` up: `w-full max-w-3xl md:mx-auto`.

## Stats

Pages with numbers to show put them in `CrmStatCards` (or `MobileStatsAccordion`): on phones the stats are the
first thing under the menu, folded (tap to open); on PC they sit under the title. When the title stays visible on
phones, give the page wrapper `flex flex-col gap-2 md:gap-4` and the stats block `max-md:order-first`.

Reference: `components/crm/ProCalendar.tsx` (outer `div`) and `app/[locale]/crm/maintenance/page.tsx`.
