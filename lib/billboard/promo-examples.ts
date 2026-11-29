/**
 * Promotion templates for ProBillboard. Every trade has several ready offers (built from the offers
 * contractors really run in home magazines and mailers: $ off over a minimum, free add-on with a job,
 * flat-price service, financing, seasonal sales), plus general offers any company can use.
 * The business's own trade is matched from what it says about itself (trade, licenses, services, name);
 * painting when nothing matches.
 */

export interface PromoExample {
  /** Trade this example is for (shown on the button: "Example: Pavers"). */
  trade: string;
  /** Short name in the template list ("$ off a new roof"). Defaults to the headline. */
  name?: string;
  headline: string;
  body: string;
  badge: string;
  ctaLabel: string;
  /** Days the offer runs, from today. */
  days: number;
}

/** A template in the picker list. */
export interface PromoTemplate extends PromoExample {
  /** Stable id: trade + position ("roofing-2", "general-0"). */
  id: string;
  name: string;
  /** True for the business's own trade (shown first). */
  forThisBusiness: boolean;
}

interface TradeTemplates {
  trade: string;
  /** Words that point to this trade (lowercase, matched as word starts). */
  keywords: string[];
  /** Checked before every trade's keywords, for phrases that would match an earlier trade. */
  firstKeywords?: string[];
  /** First one is the default example for the trade. */
  templates: Array<Omit<PromoExample, 'trade'>>;
}

const ESTIMATE = 'Get a free estimate';

/** Order matters: the first trade with a match wins, so specific trades come before general ones. */
const TRADES: TradeTemplates[] = [
  {
    trade: 'Pavers',
    keywords: ['paver', 'hardscape', 'travertine', 'porcelain', 'coping', 'flagstone', 'retaining wall', 'mason', 'block wall'],
    templates: [
      { name: 'Free sealing with a new patio', headline: 'Free Paver Sealing With Any New Patio', body: 'Install a new paver patio, walkway or pool deck this month and we seal it for free. Protects the color and keeps weeds out.', badge: 'FREE sealing', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Clean & reseal special', headline: 'Paver Clean & Reseal, 15% Off', body: 'Faded, stained or full of weeds? We wash, re-sand and seal your pavers so they look new again. 15% off this month.', badge: '15% off', ctaLabel: 'Book a cleaning', days: 30 },
      { name: '$ off a big hardscape job', headline: '$750 Off Your Backyard Hardscape', body: 'Patios, walkways, fire pits and seat walls. Save $750 on any hardscape job over $10,000. Free 3D layout.', badge: '$750 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Pool deck makeover', headline: 'Pool Deck Makeover, Free Coping Upgrade', body: 'Replace your cracked pool deck with cool-to-the-touch pavers and get the coping upgrade at no charge.', badge: 'FREE upgrade', ctaLabel: ESTIMATE, days: 45 },
    ],
  },
  {
    trade: 'Garage floors',
    keywords: ['epoxy', 'garage floor', 'polyaspartic', 'polyurea', 'floor coating', 'pebble stone', 'overhead storage', 'garage rack'],
    templates: [
      { name: '$ off a garage floor', headline: '$200 Off Your Garage Floor Coating', body: 'Polyurea base and polyaspartic top coat, done in one day. Walk on it tonight, park on it tomorrow. 10-year warranty.', badge: '$200 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Floor + racks bundle', headline: 'Coat the Floor, Get a Free Storage Rack', body: 'Book a garage floor coating and we install a 4x8 ceiling storage rack for free. Get the boxes off the floor.', badge: 'FREE rack', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Racks installed price', headline: 'Ceiling Storage Racks, Installed From $275', body: 'Heavy-duty overhead racks hold up to 1,000 lbs. Installation included. Two 4x8 racks with bike hooks for $699.', badge: 'From $275', ctaLabel: 'Book an install', days: 30 },
    ],
  },
  {
    trade: 'Turf & landscaping',
    keywords: ['turf', 'landscap', 'lawn', 'irrigation', 'sprinkler', 'tree', 'garden', 'yard', 'xeriscape'],
    templates: [
      { name: '$ off artificial turf', headline: 'Artificial Turf: $500 Off Your Yard', body: 'Say goodbye to watering and mowing. Save $500 on any turf installation over 500 sq ft, booked this month.', badge: '$500 off', ctaLabel: 'Book a free visit', days: 30 },
      { name: 'Water-smart conversion', headline: 'Swap Grass for Desert Landscape', body: 'Cut your water bill and skip the mowing. We design and install water-smart yards and help you apply for the water rebate.', badge: 'Rebate help', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Backyard packages', headline: 'Backyard Packages From $3,149', body: 'Plants, trees, rock and a drip system, all installed. Small, medium and large packages with one clear price.', badge: 'From $3,149', ctaLabel: 'Pick a package', days: 45 },
      { name: 'Spring cleanup', headline: 'Yard Cleanup $99 First Visit', body: 'Trimming, weeding, leaf and debris haul-away. Start a monthly plan and your first cleanup is $99.', badge: '$99', ctaLabel: 'Book a cleanup', days: 30 },
      { name: 'Sprinkler check', headline: 'Free Sprinkler Check With Any Visit', body: 'Broken heads and leaks waste water and money. We check every zone and set your timer for the season.', badge: 'FREE check', ctaLabel: 'Book a visit', days: 30 },
    ],
  },
  {
    trade: 'Pool',
    keywords: ['pool', 'spa', 'hot tub'],
    templates: [
      { name: 'Half-price first month', headline: 'First Month of Pool Service, Half Price', body: 'Weekly cleaning, chemicals balanced and equipment checked. New customers pay half for the first month.', badge: '50% off', ctaLabel: 'Start service', days: 45 },
      { name: 'Free tile clean with resurfacing', headline: 'Free Tile Clean With Every Pool Resurface', body: 'New year, new look for your pool. Resurface with us this season and we clean all the waterline tile for free.', badge: 'FREE tile clean', ctaLabel: ESTIMATE, days: 60 },
      { name: '$ off a pool remodel', headline: '$1,000 Off Your Pool Remodel', body: 'New plaster, tile, coping or water features. Save $1,000 on any remodel over $15,000. Pool done in weeks, not months.', badge: '$1,000 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Equipment upgrade', headline: 'Variable-Speed Pump, Installed', body: 'A variable-speed pump can cut pool energy costs by more than half. Ask about utility rebates. Free equipment check.', badge: 'Save energy', ctaLabel: 'Book a check', days: 30 },
      { name: 'Green-to-clean', headline: 'Green Pool? Clean in 72 Hours', body: 'Algae, cloudy water or a pool left all winter: we bring it back to blue, then keep it there with weekly service.', badge: '72 hours', ctaLabel: 'Call now', days: 30 },
    ],
  },
  {
    trade: 'Water treatment',
    keywords: ['water softener', 'softener', 'water filtration', 'filtration', 'reverse osmosis', 'water treatment', 'hard water'],
    templates: [
      { name: 'Free water test', headline: 'Free In-Home Water Test', body: 'Hard water spots, dry skin, scale on fixtures? We test your water and show you exactly what is in it. No pressure.', badge: 'FREE test', ctaLabel: 'Book a test', days: 30 },
      { name: '$ off a whole-house system', headline: '$500 Off a Whole-House Water System', body: 'Softener plus filtration protects your pipes, water heater and glass shower doors from scale.', badge: '$500 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Free drinking water system', headline: 'Free Drinking Water System', body: 'Get a reverse osmosis drinking water system free with any whole-house softener installed this month.', badge: 'FREE RO', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Plumbing',
    keywords: ['plumb', 'drain', 'water heater', 'leak', 'pipe', 'sewer', 'repipe'],
    templates: [
      { name: 'Water heater flush', headline: 'Water Heater Flush for $79', body: 'Sediment shortens your water heater’s life. We flush it, check the valve and look for leaks, all for one flat price.', badge: '$79', ctaLabel: 'Book now', days: 30 },
      { name: '$ off any repair', headline: '$50 Off Any Plumbing Repair', body: 'Leaks, clogs, running toilets, low pressure. Upfront price before we start, and $50 off any repair over $300.', badge: '$50 off', ctaLabel: 'Book a plumber', days: 30 },
      { name: 'Drain cleaning flat price', headline: 'Drain Cleaning $99', body: 'Kitchen, bath or main line. One flat price, camera check available, and we clean up when we are done.', badge: '$99', ctaLabel: 'Book now', days: 30 },
      { name: 'Tankless upgrade', headline: '$300 Off a Tankless Water Heater', body: 'Endless hot water and more room in the garage. Save $300 on a tankless install, old tank haul-away included.', badge: '$300 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Free leak check', headline: 'Free Leak Check With Any Service', body: 'Hidden leaks cost money every month. Book any plumbing service and we check every fixture and the water meter.', badge: 'FREE check', ctaLabel: 'Book a visit', days: 30 },
    ],
  },
  {
    trade: 'Outdoor lighting',
    keywords: ['permanent lighting', 'permanent light', 'outdoor lighting', 'holiday light', 'christmas light', 'landscape lighting', 'eave light'],
    templates: [
      { name: '10% off permanent lights', headline: 'Permanent Outdoor Lights, 10% Off', body: 'No ladders, no tangled cords, no storage bins. App-controlled lights for every holiday and every night of the year.', badge: '10% off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Holiday lights installed', headline: 'Holiday Lights Up, Down & Stored', body: 'We hang them, take them down after the holidays and store them for next year. Book early, dates fill fast.', badge: 'All in one', ctaLabel: 'Book a date', days: 30 },
      { name: 'Landscape lighting', headline: 'Free Path Lights With Landscape Lighting', body: 'Light up trees, walls and walkways. Add 4 path lights free with any landscape lighting job over $2,000.', badge: '4 FREE lights', ctaLabel: ESTIMATE, days: 45 },
    ],
  },
  {
    trade: 'Solar & energy',
    keywords: ['solar', 'battery backup', 'powerwall', 'energy audit', 'insulation', 'radiant barrier'],
    templates: [
      { name: 'Free solar consultation', headline: 'See What Solar Saves You', body: 'Free consultation with a real savings report for your roof and your bill. Ask about tax credits and financing.', badge: 'FREE report', ctaLabel: 'Book a consultation', days: 30 },
      { name: 'Attic insulation', headline: 'Attic Insulation, $300 Off', body: 'Most of your home’s heat comes through the attic. Add insulation and a radiant barrier and save $300 this month.', badge: '$300 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Battery backup', headline: 'Keep the Lights On: Battery Backup', body: 'Store your solar power for nights and outages. Free install on any battery system ordered this month.', badge: 'FREE install', ctaLabel: ESTIMATE, days: 45 },
    ],
  },
  {
    trade: 'Skylights & fans',
    keywords: ['skylight', 'solatube', 'tubular', 'whole house fan', 'attic fan'],
    templates: [
      { name: 'Free solar nightlight', headline: 'Brighten Your Home With Daylight', body: 'A 2-hour skylight install brings sunlight into dark halls and baths. Free solar nightlight with every install.', badge: 'FREE nightlight', ctaLabel: 'Book a consultation', days: 30 },
      { name: 'Whole house fan', headline: 'Hot Stale Air Out, Cool Fresh Air In', body: 'A whole house fan cools your home in minutes and cuts A/C bills. $200 off any fan installed this month.', badge: '$200 off', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Electrical',
    keywords: ['electric', 'lighting', 'panel', 'ev charger', 'outlet', 'wiring', 'generator'],
    templates: [
      { name: 'Free safety check', headline: 'Free Safety Check With Any Electrical Job', body: 'Book any electrical service and we inspect your panel, outlets and smoke detectors at no extra cost.', badge: 'FREE check', ctaLabel: 'Schedule a visit', days: 30 },
      { name: 'EV charger install', headline: 'EV Charger Installed, $150 Off', body: 'Charge at home overnight. Level 2 charger installation with permit, $150 off this month.', badge: '$150 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Panel upgrade', headline: '$250 Off a Panel Upgrade', body: 'Old panel, breakers tripping, adding solar or an EV? Upgrade safely with permits and inspection included.', badge: '$250 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Flat-price service call', headline: '$49 Electrical Service Call', body: 'Outlets, switches, lights and fans. $49 to diagnose, and it is free if you go ahead with the repair.', badge: '$49', ctaLabel: 'Book now', days: 30 },
    ],
  },
  {
    trade: 'HVAC',
    keywords: ['hvac', 'air condition', 'a/c', 'heating', 'furnace', 'cooling', 'duct', 'heat pump'],
    templates: [
      { name: 'A/C tune-up', headline: 'A/C Tune-Up for $89', body: 'Beat the heat before it hits. Full tune-up, filter change and refrigerant check so your system runs cool and efficient.', badge: '$89 tune-up', ctaLabel: 'Book a tune-up', days: 30 },
      { name: 'Furnace tune-up', headline: 'Furnace Tune-Up $49', body: 'Get ready for the cold nights. Safety check, burners cleaned and filter changed for one low price.', badge: '$49', ctaLabel: 'Book a tune-up', days: 30 },
      { name: '$ off a new system', headline: '$1,500 Off a New A/C System', body: 'High-efficiency system, installed with permits. Free maintenance for the first year and financing available.', badge: '$1,500 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Maintenance plan', headline: 'Comfort Club: Tune-Ups Twice a Year', body: 'Spring and fall tune-ups, priority service and 15% off repairs for one small monthly price.', badge: '$15/month', ctaLabel: 'Join now', days: 60 },
      { name: 'Duct sealing', headline: 'Duct Sealing, 20% Off', body: 'Leaky attic ducts waste up to a third of your cooling. We test, seal and show you the before and after.', badge: '20% off', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Roofing',
    keywords: ['roof', 'roofer', 'roofing', 'gutter', 'shingle'],
    templates: [
      { name: 'Free roof inspection', headline: 'Free Roof Inspection', body: 'Small leaks become big repairs. We check tiles, flashing and underlayment and send you photos of everything we find.', badge: 'FREE', ctaLabel: 'Book an inspection', days: 30 },
      { name: '$ off a tile restack', headline: '$1,000 Off a Complete Tile Restack', body: 'New underlayment under your existing tiles, over 15 squares. Stop leaks before the next storm.', badge: '$1,000 off', ctaLabel: ESTIMATE, days: 45 },
      { name: '$ off a repair', headline: '$500 Off Any Roof Repair Over $1,500', body: 'Leaks, broken tiles, flashing and vents. Honest recommendations based on the roof, not the upsell.', badge: '$500 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Gutter cleaning', headline: 'Gutter Cleaning $99', body: 'Clogged gutters damage fascia and foundations. Full clean and downspout flush, one flat price.', badge: '$99', ctaLabel: 'Book now', days: 30 },
      { name: 'Insurance claim help', headline: 'Storm Damage? We Handle the Claim', body: 'Free inspection, photos for your insurance company and we meet the adjuster with you.', badge: 'Claim help', ctaLabel: 'Book an inspection', days: 30 },
    ],
  },
  {
    trade: 'Patio covers',
    keywords: ['patio cover', 'pergola', 'awning', 'louver', 'sunroom', 'patio enclosure', 'screen room', 'carport', 'rv port', 'shade structure', 'exterior shade', 'retractable', 'deck', 'decking', 'outdoor living', 'outdoor kitchen'],
    templates: [
      { name: '$ off any patio cover', headline: '$555 Off Any Patio Cover Over $5,000', body: 'Solid, lattice, louvered or freestanding. Many colors to choose from, built to last in any season.', badge: '$555 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Sunroom sale', headline: 'Sunrooms & Enclosures, 25% Off', body: 'Turn your patio into usable space all year. 25% off plus no payments for 24 months on approved credit.', badge: '25% off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Free fan with a cover', headline: 'Free Ceiling Fan With Any Patio Cover', body: 'Shade and a breeze. Every patio cover ordered this month comes with an outdoor fan, installed.', badge: 'FREE fan', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Retractable shades', headline: 'Retractable Shades, Free Motor Upgrade', body: 'Block the sun and the bugs with one touch. Motor upgrade free on any 3 shades or more.', badge: 'FREE motor', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Window coverings',
    keywords: ['shutter', 'blind', 'window covering', 'window fashion', 'drape', 'solar screen', 'roller shade', 'cellular shade'],
    templates: [
      { name: 'Buy 3, get 1 free', headline: 'Buy 3 Shades, Get the 4th Free', body: 'Shutters, blinds and shades measured and installed by our team. Free in-home design consultation.', badge: '4th FREE', ctaLabel: 'Book a consultation', days: 30 },
      { name: 'New home buyer special', headline: 'New Home Buyer Special: $500 Off', body: 'Just moved in? Save up to $500 on shutters or blinds for the whole house. Ask about full-house discounts.', badge: 'Up to $500 off', ctaLabel: ESTIMATE, days: 60 },
      { name: 'Solar screens', headline: 'Solar Screens 20% Off', body: 'Block up to 90% of the sun’s heat before it reaches the glass. Cooler rooms, lower bills. 3-window minimum.', badge: '20% off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Motorized upgrade', headline: 'Free Motorization on Smart Shades', body: 'Open and close every shade from your phone or on a schedule. Motor upgrade free this month.', badge: 'FREE motors', ctaLabel: 'Book a consultation', days: 30 },
    ],
  },
  {
    trade: 'Garage doors',
    keywords: ['garage door', 'opener', 'liftmaster', 'broken spring'],
    templates: [
      { name: 'Spring repair price', headline: 'Broken Spring? Fixed Today', body: 'Same-day spring replacement with a safety check of cables, rollers and opener. Upfront price, no surprises.', badge: 'Same day', ctaLabel: 'Call now', days: 30 },
      { name: '$ off a new door', headline: '$200 Off a New Garage Door', body: 'Insulated, quiet and built for the heat. Old door haul-away included. Financing available.', badge: '$200 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Tune-up', headline: 'Garage Door Tune-Up $69', body: 'Lube, balance, tighten and safety-test the whole door. A noisy door is a door asking for help.', badge: '$69', ctaLabel: 'Book a tune-up', days: 30 },
      { name: 'Smart opener', headline: 'Free Keypad With a New Opener', body: 'Quiet belt-drive opener with phone control. Wireless keypad included free this month.', badge: 'FREE keypad', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Iron & gates',
    keywords: ['iron', 'security door', 'gate', 'welding', 'welder', 'railing', 'powder coat', 'fence', 'fencing', 'rolling shutter'],
    templates: [
      { name: 'Security door special', headline: 'Security Door Special From $985', body: 'Hardware, lock, perforated screen, powder coating and installation all included. Pick a design or bring your idea.', badge: 'From $985', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Free powder coat', headline: '1 Free Powder Coat With Any Job', body: 'Gates, railings, fences and security doors. Book any service this month and get one powder coat free.', badge: 'FREE coat', ctaLabel: ESTIMATE, days: 30 },
      { name: '$ off over a minimum', headline: '$100 Off When You Spend $1,000', body: 'Custom gates, fences and railings built locally. Save $100 on any job of $1,000 or more.', badge: '$100 off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Fence replacement', headline: 'New Fence, Old One Hauled Free', body: 'Wood, vinyl, iron or block. We remove and haul away your old fence free with any new fence.', badge: 'FREE haul-away', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Windows & doors',
    keywords: ['window', 'door', 'glass', 'entry door', 'patio door', 'glazing'],
    templates: [
      { name: 'Buy more, save more', headline: 'Save $100 on Every Window', body: 'Low-E dual-pane windows built for the heat. Save $100 per window on 4 or more. Lifetime warranty.', badge: '$100 per window', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Free install', headline: 'Free Installation Before the Holidays', body: 'Order your new entry door or glass insert this month and installation is on us. Done in as little as 2 hours.', badge: 'FREE install', ctaLabel: ESTIMATE, days: 30 },
      { name: 'No payments for 12 months', headline: 'New Windows, No Payments for 12 Months', body: 'Start saving on energy now and pay later. No interest if paid in full in 12 months, on approved credit.', badge: '0% 12 months', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Inventory sale', headline: 'Entry Door Blowout Sale', body: 'Over 20 in-stock designs at sale prices. Standard sizes, installed fast, many open with a screen.', badge: 'Sale', ctaLabel: 'See the doors', days: 30 },
    ],
  },
  {
    trade: 'Closets & storage',
    keywords: ['closet', 'pantry', 'wall bed', 'murphy', 'garage cabinet', 'organiz', 'storage', 'shelving'],
    templates: [
      { name: '$ off over a minimum', headline: 'Up to $500 Off Your Custom Closet', body: 'Closets, pantries, offices and wall beds designed for your space. Up to $500 off with a $3,000 minimum.', badge: 'Up to $500 off', ctaLabel: 'Book a free design', days: 45 },
      { name: 'Free accessories', headline: 'Free Lighting With Any Closet', body: 'LED closet lighting free with any custom closet ordered this month. See everything you own.', badge: 'FREE lighting', ctaLabel: 'Book a free design', days: 30 },
      { name: 'Garage cabinets', headline: 'Garage Cabinets, 15% Off', body: 'Get the garage back. Custom cabinets, wall storage and workbenches, installed in one day.', badge: '15% off', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Flooring',
    keywords: ['floor', 'tile', 'carpet', 'hardwood', 'vinyl', 'laminate', 'grout'],
    templates: [
      { name: '% off new floors', headline: '15% Off New Floors', body: 'Tile, vinyl plank or hardwood: save 15% on installation for any room booked this month. Free measuring.', badge: '15% off', ctaLabel: 'Get a free quote', days: 30 },
      { name: '0% financing', headline: 'New Floors, 0% Financing', body: 'Pick your floors in our showroom and pay over time with 0% financing on approved credit.', badge: '0% financing', ctaLabel: 'Visit the showroom', days: 45 },
      { name: 'Free removal', headline: 'Free Removal of Your Old Floors', body: 'We tear out and haul away your old carpet or tile free with any new floor over 500 sq ft.', badge: 'FREE removal', ctaLabel: 'Get a free quote', days: 30 },
      { name: 'Grout cleaning', headline: 'Grout Clean & Seal, 20% Off', body: 'Make old tile look new without replacing it. Deep clean, color seal and caulk refresh.', badge: '20% off', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Cleaning',
    keywords: ['clean', 'maid', 'janitor', 'window wash', 'pressure wash', 'power wash'],
    firstKeywords: ['carpet clean', 'window clean', 'window wash', 'upholstery clean', 'house clean', 'move out clean', 'maid'],
    templates: [
      { name: 'First deep clean', headline: 'First Deep Clean $50 Off', body: 'Top to bottom, inside the oven and behind the fridge. New customers save $50 on their first deep clean.', badge: '$50 off', ctaLabel: 'Book a cleaning', days: 30 },
      { name: '2 maids, flat price', headline: '2 Maids for 2 Hours, $185', body: 'A trusted team, a flat price, and you get your weekend back. First cleaning for new customers.', badge: '$185', ctaLabel: 'Book a cleaning', days: 30 },
      { name: 'Move in / move out', headline: 'Move-Out Cleaning, Deposit-Ready', body: 'Empty home cleaned top to bottom so you get your deposit back. Book a date and we bring everything.', badge: 'Deposit-ready', ctaLabel: 'Book a date', days: 30 },
      { name: 'Holiday cleaning', headline: 'Ring in the Holidays, Leave the Cleaning to Us', body: 'Before the guests arrive and after they leave. Book both and save 15%.', badge: '15% off', ctaLabel: 'Book a cleaning', days: 30 },
    ],
  },
  {
    trade: 'Pest control',
    keywords: ['pest', 'termite', 'exterminat', 'rodent', 'scorpion'],
    templates: [
      { name: 'First treatment price', headline: 'First Pest Treatment $49', body: 'Inside and out, safe for kids and pets. Start quarterly service with a $49 first treatment.', badge: '$49', ctaLabel: 'Book now', days: 30 },
      { name: 'Free termite inspection', headline: 'Free Termite Inspection', body: 'Termites do damage before you see them. Free inspection and a written report for your home.', badge: 'FREE', ctaLabel: 'Book an inspection', days: 30 },
      { name: 'Scorpion seal', headline: 'Scorpion Sealing, $100 Off', body: 'We seal the gaps scorpions use to get in, then treat the yard. Sleep well again.', badge: '$100 off', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Concrete',
    keywords: ['concrete', 'driveway', 'stucco', 'decorative coating'],
    templates: [
      { name: 'Driveway repair', headline: 'Driveway Repair: 10% Off', body: 'Cracks, stains or sunken slabs: we repair and reseal driveways and walkways. Save 10% when you book this month.', badge: '10% off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Mention this ad', headline: 'Mention This Ad for 10% Off', body: 'Decorative coatings for patios, pool decks and driveways. Cool to the touch and built for the sun.', badge: '10% off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Recolor & reseal', headline: 'Recolor & Reseal Your Patio', body: 'Faded concrete looks new again in one day. Free color samples at your home.', badge: 'One day', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Remodeling',
    keywords: ['remodel', 'kitchen', 'bathroom', 'cabinet', 'countertop', 'general contractor', 'construction', 'shower', 'carpent', 'framer', 'framing', 'foundation', 'interior design'],
    templates: [
      { name: 'Free 3D design', headline: 'Free 3D Design With Your Remodel', body: 'See your new kitchen or bathroom before we build it. Book a remodel this month and the 3D design is on us.', badge: 'FREE design', ctaLabel: 'Book a consultation', days: 45 },
      { name: 'Free house cleaning', headline: 'No Mess Promise: Free House Cleaning', body: 'Every remodel ends with a professional house cleaning, free. We leave your home cleaner than we found it.', badge: 'FREE cleaning', ctaLabel: 'Book a consultation', days: 45 },
      { name: 'Tub-to-shower', headline: 'Tub-to-Shower Conversion, $1,000 Off', body: 'Walk-in shower with no grout lines to scrub. Custom benches and niches. Save $1,000 this month.', badge: '$1,000 off', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Cabinet refacing', headline: 'New Kitchen Look Without Tearing Out', body: 'Reface cabinets and add new counters for a fraction of a full remodel. Free in-home design.', badge: 'Save thousands', ctaLabel: 'Book a consultation', days: 45 },
    ],
  },
  {
    trade: 'Painting',
    keywords: ['paint', 'drywall', 'stain', 'cabinet painting'],
    templates: [
      { name: '% off labor', headline: 'Fresh Paint, 20% Off Labor', body: 'Book an interior or exterior paint job this month and save 20% on labor. Clean lines, covered floors, and we clean up every day.', badge: '20% off', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Free room', headline: 'Paint 3 Rooms, Get the 4th Free', body: 'Walls, trim and ceilings. The fourth room is free when you book three or more this month.', badge: '4th room FREE', ctaLabel: ESTIMATE, days: 30 },
      { name: 'Exterior + warranty', headline: 'Exterior Paint With a 5-Year Warranty', body: 'Power wash, stucco repair and premium paint made for the sun. Backed by a 5-year warranty.', badge: '5-year warranty', ctaLabel: ESTIMATE, days: 45 },
      { name: 'Cabinet painting', headline: 'Cabinet Painting, $300 Off', body: 'Make your kitchen feel new for a fraction of new cabinets. Sprayed finish, done in about a week.', badge: '$300 off', ctaLabel: ESTIMATE, days: 30 },
    ],
  },
  {
    trade: 'Handyman',
    keywords: ['handyman', 'repair', 'install', 'assembly', 'mount', 'upholster'],
    templates: [
      { name: '2nd hour half price', headline: 'Your To-Do List, Done in One Visit', body: 'Leaky faucet, loose door, TV to mount? Book a 2-hour visit and get the second hour 50% off.', badge: '2nd hour 50% off', ctaLabel: 'Book a visit', days: 30 },
      { name: 'Text a photo for a quote', headline: 'Text a Photo, Get a Free Estimate', body: 'Snap a picture of the job, send it to us and get a price back the same day.', badge: 'FREE estimate', ctaLabel: 'Send a photo', days: 30 },
      { name: 'Half-day package', headline: 'Half-Day Handyman, $249', body: 'Four hours, one pro, as many small jobs as fit. Bring your list, we bring the tools.', badge: '$249', ctaLabel: 'Book a visit', days: 30 },
    ],
  },
];

/** Offers any company can run, whatever the trade. */
const GENERAL: Array<Omit<PromoExample, 'trade'>> = [
  { name: 'Veterans & first responders', headline: '$150 Off for Veterans & First Responders', body: 'Thank you for your service. Veterans, police, firefighters and medical workers save $150 on any job over $2,500.', badge: '$150 off', ctaLabel: ESTIMATE, days: 60 },
  { name: 'New customer discount', headline: 'New Customers Save 10%', body: 'First time with us? Save 10% on your first job. See why our neighbors keep calling us back.', badge: '10% off', ctaLabel: ESTIMATE, days: 30 },
  { name: '$ off over a minimum', headline: '$500 Off Any Job Over $8,000', body: 'Bigger projects, bigger savings. Mention this offer when we give you your estimate.', badge: '$500 off', ctaLabel: ESTIMATE, days: 30 },
  { name: 'Financing', headline: 'No Interest for 12 Months', body: 'Do the project now and pay over time. No interest if paid in full in 12 months, on approved credit.', badge: '0% 12 months', ctaLabel: 'Check my options', days: 60 },
  { name: 'Referral reward', headline: 'Refer a Neighbor, Get $100', body: 'Love our work? Send a friend our way. When they book, you both get $100 off.', badge: '$100 each', ctaLabel: 'Refer a friend', days: 90 },
  { name: 'Holiday special', headline: 'Holiday Special: 15% Off', body: 'Get it done before the guests arrive. 15% off any job booked before the end of the month.', badge: '15% off', ctaLabel: 'Book now', days: 30 },
  { name: 'End of year sale', headline: 'End of Year Sale', body: 'Our best prices of the year on jobs booked before December 31. Limited spots left on the schedule.', badge: 'Best prices', ctaLabel: ESTIMATE, days: 30 },
  { name: 'New year, new home', headline: 'New Year, New Look: 10% Off', body: 'Start the year with the project you have been putting off. 10% off any job booked in January.', badge: '10% off', ctaLabel: ESTIMATE, days: 31 },
  { name: 'Off-season booking', headline: 'Book Now, Skip the Rush', body: 'Lock in this season’s prices and a spot on the schedule before the busy season starts.', badge: 'Lock the price', ctaLabel: 'Reserve a date', days: 45 },
  { name: 'Seniors discount', headline: 'Seniors Save 10%', body: 'Customers 65 and over save 10% on every job, every time. Just ask when you call.', badge: '10% off', ctaLabel: 'Call us', days: 90 },
  { name: 'Free estimate', headline: 'Free Estimate, Same Week', body: 'Licensed, insured and local. We come out this week, measure, and give you a clear written price.', badge: 'FREE', ctaLabel: ESTIMATE, days: 30 },
  { name: 'Price match', headline: 'We Match Any Written Quote', body: 'Got a quote from a licensed pro? Show us and we match it, with our warranty included.', badge: 'Price match', ctaLabel: 'Send your quote', days: 60 },
  { name: 'Bundle & save', headline: 'Bundle 2 Services, Save 15%', body: 'Book two of our services together and save 15% on both. One team, one schedule.', badge: '15% off', ctaLabel: ESTIMATE, days: 30 },
  { name: 'Warranty', headline: 'Lifetime Workmanship Warranty', body: 'We stand behind every job we do. If something we installed fails, we come back and fix it.', badge: 'Lifetime', ctaLabel: ESTIMATE, days: 90 },
];

const GENERAL_TRADE = 'Any trade';

const PAINTING = TRADES.find((entry) => entry.trade === 'Painting')!;

/**
 * Long words match as stems ("landscap" in "landscaping"); short ones only as whole words, plural
 * allowed ("spa" is not in "space", "tile" is in "tiles").
 */
function keywordPattern(word: string): RegExp {
  const escaped = word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${escaped}${word.length <= 4 ? 's?([^a-z]|$)' : ''}`);
}

/** The business's trade, or null when nothing it says matches one. */
function tradeMatch(hints: Array<string | null | undefined>): TradeTemplates | null {
  const text = ` ${hints.filter(Boolean).join(' | ').toLowerCase().replace(/[_-]/g, ' ')} `;
  if (!text.trim()) return null;
  // Phrases that beat the order below ("carpet cleaner" is cleaning, not flooring).
  const first = TRADES.find((entry) => entry.firstKeywords?.some((word) => keywordPattern(word).test(text)));
  return first ?? TRADES.find((entry) => entry.keywords.some((word) => keywordPattern(word).test(text))) ?? null;
}

function tradeFor(hints: Array<string | null | undefined>): TradeTemplates {
  return tradeMatch(hints) ?? PAINTING;
}

function withTrade(trade: string, template: Omit<PromoExample, 'trade'>): PromoExample {
  return { ...template, trade };
}

/** The default example for this business. `hints` are its trade, other trades, licenses, services and name. */
export function promoExampleFor(hints: Array<string | null | undefined>): PromoExample {
  const entry = tradeFor(hints);
  return withTrade(entry.trade, entry.templates[0]);
}

/**
 * Every template, for the picker: this business's trade first, then offers for any trade, then the
 * other trades (a pro who also does other work can search them).
 */
export function promoTemplatesFor(hints: Array<string | null | undefined>): PromoTemplate[] {
  const own = tradeMatch(hints);
  const slug = (trade: string) => trade.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  const list = (trade: string, templates: Array<Omit<PromoExample, 'trade'>>, forThisBusiness: boolean) =>
    templates.map((template, index) => ({
      ...withTrade(trade, template),
      id: `${slug(trade)}-${index}`,
      name: template.name ?? template.headline,
      forThisBusiness,
    }));
  // A trade with no templates of its own (movers, locksmith, inspector) starts with the any-trade offers.
  if (!own) {
    return [...list(GENERAL_TRADE, GENERAL, true), ...TRADES.flatMap((entry) => list(entry.trade, entry.templates, false))];
  }
  return [
    ...list(own.trade, own.templates, true),
    ...list(GENERAL_TRADE, GENERAL, false),
    ...TRADES.filter((entry) => entry !== own).flatMap((entry) => list(entry.trade, entry.templates, false)),
  ];
}

/** yyyy-mm-dd for a date input, `days` from `from`. */
export function dateInputValue(from: Date, days = 0): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Example for the price board style: a headline, a label, and 3 price cards. */
export interface PriceBoardExample {
  trade: string;
  headline: string;
  badge: string;
  ctaLabel: string;
  /** Short line under the headline (shows on bigger screens). */
  body?: string;
  tiers: Array<{ label: string; note: string; price: string }>;
}

const STARTS_AT = 'Starts at';

const PRICE_BOARDS: Record<string, Omit<PriceBoardExample, 'trade'>> = {
  'Turf & landscaping': {
    headline: 'Your Landscaper Near You',
    badge: 'Yard maintenance',
    body: 'Mowing, trimming, weeding and cleanup. Your yard looks great all year.',
    ctaLabel: 'Book a free visit',
    tiers: [
      { label: 'Small', note: STARTS_AT, price: '$60' },
      { label: 'Medium', note: STARTS_AT, price: '$120' },
      { label: 'Large', note: STARTS_AT, price: '$200' },
    ],
  },
  Pavers: {
    headline: 'Paver Cleaning & Sealing',
    badge: 'Price per job',
    ctaLabel: ESTIMATE,
    tiers: [
      { label: 'Walkway', note: STARTS_AT, price: '$250' },
      { label: 'Patio', note: STARTS_AT, price: '$450' },
      { label: 'Driveway', note: STARTS_AT, price: '$650' },
    ],
  },
  Pool: {
    headline: 'Weekly Pool Service',
    badge: 'Monthly plans',
    ctaLabel: 'Start service',
    tiers: [
      { label: 'Basic', note: 'Per month', price: '$99' },
      { label: 'Plus', note: 'Per month', price: '$149' },
      { label: 'Full care', note: 'Per month', price: '$199' },
    ],
  },
  Cleaning: {
    headline: 'House Cleaning Near You',
    badge: 'By home size',
    ctaLabel: 'Book a cleaning',
    tiers: [
      { label: '1-2 bed', note: STARTS_AT, price: '$120' },
      { label: '3 bed', note: STARTS_AT, price: '$160' },
      { label: '4+ bed', note: STARTS_AT, price: '$220' },
    ],
  },
  'Pest control': {
    headline: 'Pest Control Plans',
    badge: 'Every 3 months',
    ctaLabel: 'Book a visit',
    tiers: [
      { label: 'Outside', note: 'Per visit', price: '$79' },
      { label: 'In & out', note: 'Per visit', price: '$109' },
      { label: 'Full home', note: 'Per visit', price: '$149' },
    ],
  },
  Painting: {
    headline: 'Interior Painting Prices',
    badge: 'Labor and paint',
    ctaLabel: ESTIMATE,
    tiers: [
      { label: '1 room', note: STARTS_AT, price: '$350' },
      { label: '3 rooms', note: STARTS_AT, price: '$950' },
      { label: 'Full home', note: STARTS_AT, price: '$2,900' },
    ],
  },
  HVAC: {
    headline: 'A/C Tune-Up Prices',
    badge: 'Before the heat',
    ctaLabel: 'Book a tune-up',
    tiers: [
      { label: '1 unit', note: STARTS_AT, price: '$89' },
      { label: '2 units', note: STARTS_AT, price: '$159' },
      { label: 'Yearly plan', note: 'Per year', price: '$199' },
    ],
  },
  'Garage floors': {
    headline: 'Overhead Storage Racks',
    badge: 'Installed',
    ctaLabel: 'Book an install',
    tiers: [
      { label: "2' x 8'", note: STARTS_AT, price: '$275' },
      { label: "4' x 6'", note: STARTS_AT, price: '$355' },
      { label: "4' x 8'", note: STARTS_AT, price: '$375' },
    ],
  },
  'Garage doors': {
    headline: 'Garage Door Service Prices',
    badge: 'Upfront prices',
    ctaLabel: 'Book now',
    tiers: [
      { label: 'Tune-up', note: STARTS_AT, price: '$69' },
      { label: 'Spring repair', note: STARTS_AT, price: '$189' },
      { label: 'New opener', note: 'Installed', price: '$449' },
    ],
  },
  'Iron & gates': {
    headline: 'Security Doors Installed',
    badge: 'Tax included',
    ctaLabel: ESTIMATE,
    tiers: [
      { label: 'Standard', note: STARTS_AT, price: '$985' },
      { label: 'Custom design', note: STARTS_AT, price: '$1,450' },
      { label: 'Double door', note: STARTS_AT, price: '$2,200' },
    ],
  },
  Handyman: {
    headline: 'Handyman Prices',
    badge: 'One pro, your list',
    ctaLabel: 'Book a visit',
    tiers: [
      { label: '1 hour', note: 'Flat price', price: '$89' },
      { label: 'Half day', note: '4 hours', price: '$249' },
      { label: 'Full day', note: '8 hours', price: '$449' },
    ],
  },
};

const GENERIC_PRICE_BOARD: Omit<PriceBoardExample, 'trade'> = {
  headline: 'Clear Prices, No Surprises',
  badge: 'Price per job',
  ctaLabel: ESTIMATE,
  tiers: [
    { label: 'Small job', note: STARTS_AT, price: '$99' },
    { label: 'Medium job', note: STARTS_AT, price: '$249' },
    { label: 'Large job', note: STARTS_AT, price: '$499' },
  ],
};

/** Price board example for this business (same trade matching as promoExampleFor). */
export function priceBoardExampleFor(hints: Array<string | null | undefined>): PriceBoardExample {
  const trade = promoExampleFor(hints).trade;
  const board = PRICE_BOARDS[trade] ?? GENERIC_PRICE_BOARD;
  return { trade, ...board, tiers: board.tiers.map((tier) => ({ ...tier })) };
}
