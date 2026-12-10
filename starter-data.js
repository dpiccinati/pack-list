// Starter settings and item library. Everything here is editable in the app;
// this file is only used the first time (or when you tap "Load starter lists").

export const STARTER_SETTINGS = {
  people: [], // each new crew starts with just the person who created it
  categories: [
    'Before You Leave', 'Documents & Money', 'Clothing', 'Outerwear', 'Ski Gear',
    'Shelter & Sleep', 'Campsite', 'Backpacking Gear', 'Camp Kitchen', 'Food & Water',
    'Toiletries', 'Health & First Aid', 'Electronics', 'Kids', 'Pets', 'Car & Luggage', 'Beach Gear', 'Water Gear', 'Fun & Comfort',
  ],
  tripTypes: ['General Travel', 'Ski', 'Backpacking', 'Car Camping', 'Beach', 'Lake & Boating'],
};

// who: each = one per person, adults / kids = one per adult / kid,
//      pets / dogs / cats = one per pet / dog / cat, shared = one for the whole group
// types: G = General Travel, S = Ski, B = Backpacking (ultralight), C = Car Camping,
//        W = Beach, L = Lake & Boating. W also means L (towels, sunscreen…)
//        except for beach-only gear (umbrella, chairs).
const T = { G: 'General Travel', S: 'Ski', B: 'Backpacking', C: 'Car Camping', W: 'Beach', L: 'Lake & Boating' };
const BEACH_ONLY = ['Beach umbrella / sun shade', 'Beach chairs'];

// [category, name, who, types, qty, notes]
const RAW = [
  ['Before You Leave', 'Check weather & road conditions', 'shared', 'GSBCW'],
  ['Before You Leave', 'Hold mail / packages', 'shared', 'GSCW'],
  ['Before You Leave', 'Arrange pet care', 'shared', 'GSBCW'],
  ['Before You Leave', 'Charge all devices', 'shared', 'GSBCW'],
  ['Before You Leave', 'Lock doors & windows', 'shared', 'GSBCW'],
  ['Before You Leave', 'Share itinerary with someone at home', 'shared', 'BC'],
  ['Before You Leave', 'Book lift tickets, lessons & rentals', 'shared', 'S', '', 'Popular weeks sell out'],
  ['Before You Leave', 'Check fire restrictions & water sources', 'shared', 'BC'],

  ['Documents & Money', "Driver's license / ID", 'adults', 'GSBCW'],
  ['Documents & Money', 'Credit cards & some cash', 'adults', 'GSBCW'],
  ['Documents & Money', 'Health insurance cards', 'adults', 'GSBCW'],
  ['Documents & Money', 'Passports', 'each', 'GW', '', 'International trips only'],
  ['Documents & Money', 'Reservations & permits', 'shared', 'GSBCW', '', 'Lodging, rentals, tickets or permits'],
  ['Documents & Money', 'Parks pass', 'shared', 'BC'],
  ['Documents & Money', 'Lift tickets / season passes', 'each', 'S', '', 'Load on phone or card'],

  ['Clothing', 'Underwear', 'each', 'GSCW', '1 per day'],
  ['Clothing', 'Socks', 'each', 'GCW', '1 per day'],
  ['Clothing', 'T-shirts', 'each', 'GCW'],
  ['Clothing', 'Pants / shorts', 'each', 'GCW'],
  ['Clothing', 'Pajamas', 'each', 'GSCW'],
  ['Clothing', 'Swimsuit', 'each', 'GSW', '', 'Pool, hot tub or beach'],
  ['Clothing', 'Walking shoes', 'each', 'GCW'],
  ['Clothing', 'Sandals / flip-flops', 'each', 'GCW', '', 'Also for showers and the pool'],
  ['Clothing', 'Sun hat / cap', 'each', 'GBCW'],
  ['Clothing', 'Hiking outfit (worn)', 'each', 'B', '', 'Trail runners, sun shirt, shorts or pants'],
  ['Clothing', 'Hiking socks', 'each', 'B', '2 pairs', 'Wool'],

  ['Outerwear', 'Rain jacket', 'each', 'GBCW'],
  ['Outerwear', 'Fleece / warm mid-layer', 'each', 'GSC'],
  ['Outerwear', 'Puffy insulated jacket', 'each', 'SBC'],
  ['Outerwear', 'Warm hat / beanie', 'each', 'SBC'],
  ['Outerwear', 'Gloves', 'each', 'SBC', '', 'Light liners for backpacking'],

  ['Ski Gear', 'Skis or snowboard', 'each', 'S'],
  ['Ski Gear', 'Ski / snowboard boots', 'each', 'S'],
  ['Ski Gear', 'Poles', 'each', 'S'],
  ['Ski Gear', 'Helmet', 'each', 'S'],
  ['Ski Gear', 'Goggles', 'each', 'S'],
  ['Ski Gear', 'Ski gloves or mittens', 'each', 'S'],
  ['Ski Gear', 'Neck gaiter / balaclava', 'each', 'S'],
  ['Ski Gear', 'Ski jacket', 'each', 'S'],
  ['Ski Gear', 'Ski pants / bibs', 'each', 'S'],
  ['Ski Gear', 'Base layers (top & bottom)', 'each', 'S'],
  ['Ski Gear', 'Ski socks', 'each', 'S', '1 pair per day'],
  ['Ski Gear', 'Hand & toe warmers', 'shared', 'S'],

  ['Shelter & Sleep', 'Tent & footprint', 'shared', 'C', '', 'Body, fly, poles, stakes'],
  ['Shelter & Sleep', 'Ultralight shelter & stakes', 'shared', 'B', '', 'Trekking-pole tent or tarp'],
  ['Shelter & Sleep', 'Sleeping bag / quilt', 'each', 'BC', '', 'Rated to the expected low'],
  ['Shelter & Sleep', 'Sleeping pad', 'each', 'BC'],
  ['Shelter & Sleep', 'Pillow', 'each', 'C'],

  ['Campsite', 'Camp chairs', 'each', 'C'],
  ['Campsite', 'Camp table', 'shared', 'C'],
  ['Campsite', 'Lantern', 'shared', 'C'],
  ['Campsite', 'Headlamp', 'each', 'BC'],
  ['Campsite', 'Lighter & fire starters', 'shared', 'C'],
  ['Campsite', 'Firewood', 'shared', 'C', '', 'Buy near the campsite'],
  ['Campsite', 'Knife / multitool', 'shared', 'C'],

  ['Backpacking Gear', 'Backpack', 'each', 'B'],
  ['Backpacking Gear', 'Pack liner (trash compactor bag)', 'each', 'B', '', 'Lighter than a rain cover'],
  ['Backpacking Gear', 'Trekking poles', 'each', 'B', '', 'Double as shelter poles'],
  ['Backpacking Gear', 'Water filter & backup tablets', 'shared', 'B'],
  ['Backpacking Gear', 'Water bottles (1 L)', 'each', 'B', '2'],
  ['Backpacking Gear', 'Stove, fuel, pot & lighter', 'shared', 'B', '', 'Or go no-cook'],
  ['Backpacking Gear', 'Long-handled spoon', 'each', 'B'],
  ['Backpacking Gear', 'Bear canister / food bag', 'shared', 'B', '', 'Check what the area requires'],
  ['Backpacking Gear', 'Trowel & toilet paper', 'shared', 'B'],
  ['Backpacking Gear', 'Satellite messenger / PLB', 'shared', 'B'],

  ['Camp Kitchen', 'Camp stove & fuel', 'shared', 'C'],
  ['Camp Kitchen', 'Cooler & ice', 'shared', 'CW'],
  ['Camp Kitchen', 'Pots & pans', 'shared', 'C'],
  ['Camp Kitchen', 'Plates, cups & utensils', 'shared', 'C', '', 'Plus can opener, spatula, cutting board, sharp knife'],
  ['Camp Kitchen', 'Dish tub, soap & sponge', 'shared', 'C'],
  ['Camp Kitchen', 'Trash bags & paper towels', 'shared', 'C'],
  ['Camp Kitchen', 'Water jug', 'shared', 'C'],

  ['Food & Water', 'Water bottle', 'each', 'GSCW'],
  ['Food & Water', 'Snacks for the drive / flight', 'shared', 'GSCW'],
  ['Food & Water', 'Groceries for meal plan', 'shared', 'SCW'],
  ['Food & Water', 'Dinners (dehydrated or no-cook)', 'shared', 'B', '1 per night'],
  ['Food & Water', 'Breakfasts & trail snacks', 'each', 'B', '', 'Calorie-dense, repackaged in zip bags'],

  ['Toiletries', 'Toothbrush', 'each', 'GSBCW'],
  ['Toiletries', 'Toothpaste', 'shared', 'GSBCW', '', 'Travel size'],
  ['Toiletries', 'Deodorant', 'adults', 'GSCW'],
  ['Toiletries', 'Shampoo & body wash', 'shared', 'GSCW'],
  ['Toiletries', 'Sunscreen', 'shared', 'GSBCW', '', 'SPF 30+, even on snow'],
  ['Toiletries', 'Lip balm with SPF', 'each', 'GSBCW'],
  ['Toiletries', 'Sunglasses', 'each', 'GSBCW'],
  ['Toiletries', 'Bath towel', 'each', 'C'],
  ['Toiletries', 'Hand sanitizer', 'shared', 'GSBCW'],
  ['Toiletries', 'Bug spray', 'shared', 'BCW'],

  ['Health & First Aid', 'First aid kit', 'shared', 'GSCW'],
  ['Health & First Aid', 'Mini first aid & blister kit', 'shared', 'B', '', 'Pills repackaged, tape, a few bandages'],
  ['Health & First Aid', 'Prescription medications', 'each', 'GSBCW', '', 'Keep with you, not in checked bags'],
  ['Health & First Aid', 'Pain / fever reducer (adult & kids)', 'shared', 'GSCW'],
  ['Health & First Aid', 'Allergy & motion sickness medicine', 'shared', 'GSCW'],

  ['Electronics', 'Phone & charger', 'adults', 'GSBCW'],
  ['Electronics', 'Portable battery pack', 'shared', 'GSBCW'],
  ['Electronics', 'Car charger & cables', 'shared', 'GSCW'],
  ['Electronics', 'Plug adapter', 'shared', 'GW', '', 'International trips only'],
  ['Electronics', 'Tablets & chargers', 'kids', 'GSCW'],

  ['Kids', 'Comfort item / stuffed animal', 'kids', 'GSCW'],
  ['Kids', 'Books, games & activities', 'kids', 'GSCW'],
  ['Kids', 'Sand toys', 'shared', 'W'],
  ['Kids', 'Life jackets', 'kids', 'L', '', 'Lakes & boats'],

  ['Pets', 'Pet food & treats', 'pets', 'GSBCW', '', 'Meals for every day + 1 extra'],
  ['Pets', 'Food & water bowls', 'pets', 'GSBCW', '', 'Collapsible ones travel best'],
  ['Pets', 'Medications & flea / tick prevention', 'pets', 'GSBCW'],
  ['Pets', 'Bed or blanket', 'pets', 'GSCW'],
  ['Pets', 'Crate / carrier', 'pets', 'GSCW'],
  ['Pets', 'Leash, collar & ID tags', 'dogs', 'GSBCW'],
  ['Pets', 'Poop bags', 'dogs', 'GSBCW'],
  ['Pets', 'Litter box, litter & scoop', 'cats', 'GSCW'],
  ['Pets', 'Harness & leash', 'cats', 'GSCW'],

  ['Car & Luggage', 'Suitcase / duffel', 'each', 'GSCW'],
  ['Car & Luggage', 'Daypack', 'each', 'GSCW'],
  ['Car & Luggage', 'Laundry bag', 'shared', 'GSCW', '', 'Also for wet swimsuits'],
  ['Car & Luggage', 'Car seats / boosters', 'kids', 'GSCW'],
  ['Car & Luggage', 'Ski rack / roof box', 'shared', 'S'],
  ['Car & Luggage', 'Snow chains & ice scraper', 'shared', 'S'],

  ['Beach Gear', 'Beach towels', 'each', 'W', '', 'Check if the rental provides them'],
  ['Beach Gear', 'Beach umbrella / sun shade', 'shared', 'W'],
  ['Beach Gear', 'Beach chairs', 'adults', 'W'],
  ['Beach Gear', 'Snorkel gear', 'each', 'W'],

  ['Water Gear', 'Dry bag', 'shared', 'L'],
  ['Water Gear', 'Water shoes', 'each', 'L'],
  ['Before You Leave', 'Reserve boat / kayak rental', 'shared', 'L'],

  ['Fun & Comfort', 'Cards / board game', 'shared', 'GSCW'],
  ['Fun & Comfort', 'Book / e-reader', 'adults', 'GSCW'],
  ['Fun & Comfort', 'Frisbee / ball', 'shared', 'CW'],
];

export const STARTER_ITEMS = RAW.map(([category, name, who, types, qty = '', notes = '']) => ({
  name, category, who, qty, notes,
  tripTypes: [...new Set([...(types.includes('W') && !BEACH_ONLY.includes(name) ? types + 'L' : types)].map((c) => T[c]))],
}));
