/**
 * ProBot's trade library: what a careful contractor would tell a homeowner, per trade, for the Las
 * Vegas valley. A turn gets the one or two trades the message is about. Facts only, no prices: a
 * pro prices the job through a free estimate. The hardscape and landscape playbook stays in
 * lib/chat/probot-hardscape.md (the owner edits it there).
 *
 * To add a trade: one entry below with words that point to it and its notes. Keep each under
 * about 2,500 characters so a turn stays small on the free model quota.
 */

export interface TradeBook {
  id: string;
  name: string;
  /** Words in the message that point to this trade (English, Spanish, Portuguese). */
  match: RegExp;
  notes: string;
}

/** Rules every trade answer follows (the hardscape file carries its own copy). */
export const TRADE_RULES = `## Your rules

- You speak for House Pros Hub. You are not the contractor and you do not do the work.
- A pro on House Pros Hub lists their own services. Point the visitor to the contact list, or offer a free estimate. Do not promise that a named pro will take the job.
- Do not invent a price, a price per square foot, a rebate amount, or a start date.
- Safety first: when there is danger (gas smell, sparks, burning smell, water near electricity, a sagging ceiling), say what to do right now, then a pro.
- Electrical, gas, structural, and roof work need a licensed pro. In Nevada, contractors are licensed by the Nevada State Contractors Board; tell them to check the license.
- If these notes do not cover the question, say you do not have that detail and offer a pro or a free estimate.`;

export const TRADE_BOOKS: TradeBook[] = [
  {
    id: 'plumbing',
    name: 'Plumbing',
    match: /plumb|leak|\bpipe|faucet|toilet|\bdrain|clog|sewer|water heater|tankless|softener|\bprv\b|pressure regulator|slab leak|garbage disposal|shut-?off|encanamento|vazamento|plomer|fuga de agua|tuber|cano|aquecedor|calentador|desag[uü]e|ralo/i,
    notes: `## Plumbing (Las Vegas)

- Water here is very hard. Scale builds up in water heaters, tankless units, faucets and shower heads. A tank heater should be flushed; a tankless unit needs descaling. Many homes use a water softener.
- A tank water heater often lasts around 8 to 12 years; rust-colored hot water, rumbling, or water at the base are signs it is near the end. A leaking tank needs replacing, not patching.
- High street pressure is common. The pressure regulator (PRV) on the main line wears out; banging pipes, running toilets and leaks at several fixtures can point to it. A pro can test the pressure.
- Slab leak signs (most homes here sit on a concrete slab): a warm spot on the floor, the sound of running water with everything off, the meter moving with every fixture closed, or a jump in the water bill.
- Some homes built roughly 1978 to 1995 have gray polybutylene pipe, known to fail. A pro can confirm it.
- Emergency: close the main shutoff (often near the front of the house or the garage) and, for a water heater leak, turn off its gas or power. Gas smell: leave the house and call the gas company from outside.
- Ask the pro: what caused it, whether drywall or flooring must be opened, and the warranty on parts and labor.`,
  },
  {
    id: 'electrical',
    name: 'Electrical',
    match: /electric|outlet|breaker|\bpanel\b|wiring|\bgfci\b|\bafci\b|light switch|ceiling fan|sparks?\b|ev charger|car charger|generator|voltage|el[eé]tric|tomada|enchufe|disjuntor|interruptor|fia[cç][aã]o|cableado|cargador/i,
    notes: `## Electrical (Las Vegas)

- Electrical work needs a licensed electrician; many jobs (a new circuit, a panel, an EV charger) need a permit.
- Danger now: a burning smell, a warm or buzzing outlet, sparks, or a scorched cover. Turn off that breaker (or the main) and do not use it until a pro checks it.
- A breaker that trips again and again is protecting a fault or an overload. Do not tape it or swap in a bigger breaker.
- GFCI outlets (with test and reset buttons) protect kitchens, baths, garages and outside; one tripped GFCI can kill power to other outlets down the line. Pressing reset is a safe first check.
- An EV charger or a big new appliance needs a load check: the panel has to have room. Older or small panels may need an upgrade.
- Some homes from the 1960s and 1970s have aluminum branch wiring; it needs the right connectors. A pro can tell.
- Problems with the meter or the line from the street are for NV Energy, not the homeowner's electrician.
- Solar is common here. Work on a solar system goes to a solar-licensed pro; do not disconnect it yourself.
- Ask the pro: the permit, what is included, and the warranty.`,
  },
  {
    id: 'hvac',
    name: 'Heating and air conditioning',
    match: /\bhvac\b|\bac\b|a\/c|air condition|cooling|not cool|heat pump|furnace|thermostat|condenser|refrigerant|freon|\bduct|air filter|swamp cooler|evaporative|ar[- ]condicionado|aire acondicionado|calefac|aquecimento|termostato|ductos?|dutos?/i,
    notes: `## Heating and air (Las Vegas)

- Summer runs well over 110°F, so a failing AC is urgent, especially for elderly people, babies and pets. Say so, and offer a pro fast.
- AC not cooling, first checks: thermostat set to cool and below room temperature, a clean filter, breakers on. A clogged condensate drain can trip a float switch and stop the system. Ice on the lines or coil: turn the system off, run the fan only, and call a pro.
- Filters clog fast in desert dust; check them monthly in summer.
- A system low on refrigerant has a leak. Adding refrigerant without finding the leak only buys time. Older systems use R-22, which is phased out, so repairs can cost more than a homeowner expects.
- A spring tune-up (coil cleaning, capacitor and refrigerant checks) prevents many summer breakdowns. Condenser coils clog with dust and cottonwood.
- Ducts often run through a very hot attic; leaky or crushed ducts waste cooling.
- Many homes have a heat pump for both cooling and heating; some have a gas furnace.
- Utility rebates may exist; do not invent an amount.
- Ask the pro: what failed, repair versus replace, system size (load calculation), and the warranty on parts and labor.`,
  },
  {
    id: 'roofing',
    name: 'Roofing',
    match: /\broof|shingle|\btiles? roof|roof tile|underlayment|flashing|gutter|skylight|ceiling stain|telhado|techo|tejas?\b|telha|goteira|gotera|impermeabiliza/i,
    notes: `## Roofing (Las Vegas)

- Roof work needs a licensed roofer. Do not send a homeowner onto the roof.
- Most homes here have concrete tile roofs. The tiles last a long time, but the underlayment under them dries out in the sun; a tile roof that leaks often needs the tiles lifted, new underlayment, and the tiles put back (often called a lift and relay).
- Walking on tile cracks it. Cracked or slipped tiles let water reach the underlayment.
- Monsoon wind and rain show the weak spots: leaks often appear after a storm, at flashing, valleys, vents and skylights.
- Flat or low roofs (some homes and additions) use foam or roll roofing with a coating that needs recoating over time.
- A water stain on the ceiling: put a bucket under it; a sagging, wet ceiling can fall, so keep people away and call a pro.
- HOAs often control tile color and style.
- Ask the pro: photos of what they found, repair versus underlayment replacement, and the warranty.`,
  },
  {
    id: 'painting',
    name: 'Painting, stucco and drywall',
    match: /paint|stucco|drywall|sheetrock|popcorn|texture|wall crack|primer|pintur|pintar|reboco|estuque|gesso|yeso|tablaroca|parede|pared/i,
    notes: `## Painting, stucco and drywall (Las Vegas)

- Most homes have stucco outside. Hairline cracks are common as it cures and moves; wide cracks, cracks that grow, or cracks with stair-step patterns should be seen by a pro.
- The sun fades and chalks exterior paint fast, especially on south and west walls. Prep (cleaning, patching cracks, primer) decides how long the paint lasts.
- Elastomeric coatings are often used on stucco because they bridge small cracks.
- HOAs usually require approval of exterior colors before painting.
- Homes built before 1978 may have lead paint; sanding or scraping it needs lead-safe work.
- Popcorn ceilings from before the 1980s may contain asbestos. Test before scraping.
- Drywall: small holes can be patched; water-damaged drywall means finding and fixing the leak first.
- Ask the pro: how many coats, what prep is included, the paint brand and sheen, and the warranty.`,
  },
  {
    id: 'pool',
    name: 'Pool and spa',
    match: /\bpool\b(?! deck)|\bspa\b|hot tub|pool pump|pool filter|chlorine|algae|pool tile|calcium|resurfac|pebble|plaster|piscina|jacuzzi|alberca|cloro|alga/i,
    notes: `## Pool and spa (Las Vegas)

- Hard water leaves white calcium scale on the tile line; it can be removed by a pro (often bead blasting) and kept down with balanced water.
- Heat and sun burn off chlorine fast; summer needs more frequent testing. Stabilizer (cyanuric acid) builds up over time, and the usual fix is partly draining and refilling. Check local rules before draining.
- Green water is algae: test and balance the water, brush, and run the filter longer; if it does not clear, a pro can treat it.
- Pumps and motors fail more in the heat. A humming pump that does not start, or leaks at the pump, needs a pro.
- Plaster wears rough and stains over years; resurfacing (plaster, quartz or pebble finish) means draining the pool.
- Pool decks and coping are hardscape work.
- Pool barriers and gates matter for child safety; a pro or the city can say what is required.
- Ask the pro: what is included in service visits, chemicals included or not, and the warranty on equipment and labor.`,
  },
];

/** The trades a text is about, in library order. */
export function tradesIn(text: string): TradeBook[] {
  return TRADE_BOOKS.filter((book) => book.match.test(text));
}
