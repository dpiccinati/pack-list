// Starter settings and item library. Everything here is editable in the app;
// this file is only used the first time (or when you tap "Load starter lists").

export const STARTER_SETTINGS = {
  people: [], // each new crew starts with just the person who created it
  categories: [
    'Before You Leave', 'Documents & Money', 'Clothing', 'Outerwear', 'Ski Gear',
    'Shelter & Sleep', 'Campsite', 'Backpacking Gear', 'Camp Kitchen', 'Food & Water',
    'Toiletries', 'Health & First Aid', 'Electronics', 'Kids', 'Pets', 'Car & Luggage', 'Beach Gear', 'Water Gear', 'Fun & Comfort',
  ],
  tripTypes: ['General Travel', 'Ski', 'Backpacking', 'Car Camping', 'Beach', 'Lake & Boating',
    'Day Hike', 'Theme Park', 'Beach Day', 'Flying', 'Cabin'],
};

// who: each = one per person, adults / kids = one per adult / kid,
//      pets / dogs / cats = one per pet / dog / cat, shared = one for the whole group
// types: G = General Travel, S = Ski, B = Backpacking (ultralight), C = Car Camping,
//        W = Beach, L = Lake & Boating. W also means L (towels, sunscreen…)
//        except for beach-only gear (umbrella, chairs).
//        H = Day Hike, P = Theme Park, D = Beach Day: one day out, so no overnight things.
//        F = Flying: only what a flight adds, to pick along with another type (Beach + Flying).
//        V = Cabin (or any vacation rental).
const T = { G: 'General Travel', S: 'Ski', B: 'Backpacking', C: 'Car Camping', W: 'Beach', L: 'Lake & Boating',
  H: 'Day Hike', P: 'Theme Park', D: 'Beach Day', F: 'Flying', V: 'Cabin' };
const BEACH_ONLY = ['Beach umbrella / sun shade', 'Beach chairs'];

// [category, name, who, types, qty, notes]
const RAW = [
  ['Before You Leave', 'Check weather & road conditions', 'shared', 'GSBCWHPDV'],
  ['Before You Leave', 'Hold mail / packages', 'shared', 'GSCWV'],
  ['Before You Leave', 'Arrange pet care', 'shared', 'GSBCWV'],
  ['Before You Leave', 'Charge all devices', 'shared', 'GSBCWHPDFV'],
  ['Before You Leave', 'Lock doors & windows', 'shared', 'GSBCWV'],
  ['Before You Leave', 'Share itinerary with someone at home', 'shared', 'BCH'],
  ['Before You Leave', 'Book lift tickets, lessons & rentals', 'shared', 'S', '', 'Popular weeks sell out'],
  ['Before You Leave', 'Check fire restrictions & water sources', 'shared', 'BC'],

  ['Documents & Money', "Driver's license / ID", 'adults', 'GSBCWHPDFV'],
  ['Documents & Money', 'Credit cards & some cash', 'adults', 'GSBCWHPDFV'],
  ['Documents & Money', 'Health insurance cards', 'adults', 'GSBCWFV'],
  ['Documents & Money', 'Passports', 'each', 'GWF', '', 'International trips only'],
  ['Documents & Money', 'Reservations & permits', 'shared', 'GSBCWHV', '', 'Lodging, rentals, tickets or permits'],
  ['Documents & Money', 'Parks pass', 'shared', 'BCH'],
  ['Documents & Money', 'Lift tickets / season passes', 'each', 'S', '', 'Load on phone or card'],

  ['Clothing', 'Underwear', 'each', 'GSCWV', '1 per day'],
  ['Clothing', 'Socks', 'each', 'GCWV', '1 per day'],
  ['Clothing', 'T-shirts', 'each', 'GCWV'],
  ['Clothing', 'Pants / shorts', 'each', 'GCWV'],
  ['Clothing', 'Pajamas', 'each', 'GSCWV'],
  ['Clothing', 'Swimsuit', 'each', 'GSWDV', '', 'Pool, hot tub or beach'],
  ['Clothing', 'Walking shoes', 'each', 'GCWPV'],
  ['Clothing', 'Sandals / flip-flops', 'each', 'GCWDV', '', 'Also for showers and the pool'],
  ['Clothing', 'Sun hat / cap', 'each', 'GBCWHPDV'],
  ['Clothing', 'Hiking outfit (worn)', 'each', 'BH', '', 'Trail runners, sun shirt, shorts or pants'],
  ['Clothing', 'Hiking socks', 'each', 'B', '2 pairs', 'Wool'],

  ['Outerwear', 'Rain jacket', 'each', 'GBCWHV'],
  ['Outerwear', 'Fleece / warm mid-layer', 'each', 'GSCHFV'],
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
  ['Campsite', 'Headlamp', 'each', 'BCH'],
  ['Campsite', 'Lighter & fire starters', 'shared', 'CV'],
  ['Campsite', 'Firewood', 'shared', 'C', '', 'Buy near the campsite'],
  ['Campsite', 'Knife / multitool', 'shared', 'CH'],

  ['Backpacking Gear', 'Backpack', 'each', 'B'],
  ['Backpacking Gear', 'Pack liner (trash compactor bag)', 'each', 'B', '', 'Lighter than a rain cover'],
  ['Backpacking Gear', 'Trekking poles', 'each', 'BH', '', 'Can double as shelter poles'],
  ['Backpacking Gear', 'Water filter & backup tablets', 'shared', 'B'],
  ['Backpacking Gear', 'Water bottles (1 L)', 'each', 'B', '2'],
  ['Backpacking Gear', 'Stove, fuel, pot & lighter', 'shared', 'B', '', 'Or go no-cook'],
  ['Backpacking Gear', 'Long-handled spoon', 'each', 'B'],
  ['Backpacking Gear', 'Bear canister / food bag', 'shared', 'B', '', 'Check what the area requires'],
  ['Backpacking Gear', 'Trowel & toilet paper', 'shared', 'BH'],
  ['Backpacking Gear', 'Satellite messenger / PLB', 'shared', 'B'],

  ['Camp Kitchen', 'Camp stove & fuel', 'shared', 'C'],
  ['Camp Kitchen', 'Cooler & ice', 'shared', 'CWDV'],
  ['Camp Kitchen', 'Pots & pans', 'shared', 'C'],
  ['Camp Kitchen', 'Plates, cups & utensils', 'shared', 'C', '', 'Plus can opener, spatula, cutting board, sharp knife'],
  ['Camp Kitchen', 'Dish tub, soap & sponge', 'shared', 'C'],
  ['Camp Kitchen', 'Trash bags & paper towels', 'shared', 'CDV'],
  ['Camp Kitchen', 'Water jug', 'shared', 'C'],

  ['Food & Water', 'Water bottle', 'each', 'GSCWHPDFV'],
  ['Food & Water', 'Snacks for the drive / flight', 'shared', 'GSCWFV'],
  ['Food & Water', 'Groceries for meal plan', 'shared', 'SCWV'],
  ['Food & Water', 'Dinners (dehydrated or no-cook)', 'shared', 'B', '1 per night'],
  ['Food & Water', 'Breakfasts & trail snacks', 'each', 'B', '', 'Calorie-dense, repackaged in zip bags'],

  ['Toiletries', 'Toothbrush', 'each', 'GSBCWV'],
  ['Toiletries', 'Toothpaste', 'shared', 'GSBCWV', '', 'Travel size'],
  ['Toiletries', 'Deodorant', 'adults', 'GSCWV'],
  ['Toiletries', 'Shampoo & body wash', 'shared', 'GSCWV'],
  ['Toiletries', 'Sunscreen', 'shared', 'GSBCWHPDV', '', 'SPF 30+, even on snow'],
  ['Toiletries', 'Lip balm with SPF', 'each', 'GSBCWHPDV'],
  ['Toiletries', 'Sunglasses', 'each', 'GSBCWHPDV'],
  ['Toiletries', 'Bath towel', 'each', 'C'],
  ['Toiletries', 'Hand sanitizer', 'shared', 'GSBCWHPDFV'],
  ['Toiletries', 'Bug spray', 'shared', 'BCWHDV'],

  ['Health & First Aid', 'First aid kit', 'shared', 'GSCWDV'],
  ['Health & First Aid', 'Mini first aid & blister kit', 'shared', 'BHP', '', 'Pills repackaged, tape, a few bandages'],
  ['Health & First Aid', 'Prescription medications', 'each', 'GSBCWHPDFV', '', 'Keep with you, not in checked bags'],
  ['Health & First Aid', 'Pain / fever reducer (adult & kids)', 'shared', 'GSCWPFV'],
  ['Health & First Aid', 'Allergy & motion sickness medicine', 'shared', 'GSCWPFV'],

  ['Electronics', 'Phone & charger', 'adults', 'GSBCWHPDFV'],
  ['Electronics', 'Portable battery pack', 'shared', 'GSBCWHPDFV', '', 'When flying, keep it in your carry-on'],
  ['Electronics', 'Car charger & cables', 'shared', 'GSCWV'],
  ['Electronics', 'Plug adapter', 'shared', 'GWF', '', 'International trips only'],
  ['Electronics', 'Tablets & chargers', 'kids', 'GSCWFV'],

  ['Kids', 'Comfort item / stuffed animal', 'kids', 'GSCWFV'],
  ['Kids', 'Books, games & activities', 'kids', 'GSCWFV'],
  ['Kids', 'Sand toys', 'shared', 'WD'],
  ['Kids', 'Life jackets', 'kids', 'L', '', 'Lakes & boats'],

  ['Pets', 'Pet food & treats', 'pets', 'GSBCWV', '', 'Meals for every day + 1 extra'],
  ['Pets', 'Food & water bowls', 'pets', 'GSBCWHDV', '', 'Collapsible ones travel best'],
  ['Pets', 'Medications & flea / tick prevention', 'pets', 'GSBCWV'],
  ['Pets', 'Bed or blanket', 'pets', 'GSCWV'],
  ['Pets', 'Crate / carrier', 'pets', 'GSCWFV'],
  ['Pets', 'Leash, collar & ID tags', 'dogs', 'GSBCWHDV'],
  ['Pets', 'Poop bags', 'dogs', 'GSBCWHDV'],
  ['Pets', 'Litter box, litter & scoop', 'cats', 'GSCWV'],
  ['Pets', 'Harness & leash', 'cats', 'GSCWV'],

  ['Car & Luggage', 'Suitcase / duffel', 'each', 'GSCWFV'],
  ['Car & Luggage', 'Daypack', 'each', 'GSCWHPFV'],
  ['Car & Luggage', 'Laundry bag', 'shared', 'GSCWV', '', 'Also for wet swimsuits'],
  ['Car & Luggage', 'Car seats / boosters', 'kids', 'GSCWFV'],
  ['Car & Luggage', 'Ski rack / roof box', 'shared', 'S'],
  ['Car & Luggage', 'Snow chains & ice scraper', 'shared', 'S'],

  ['Beach Gear', 'Beach towels', 'each', 'WD', '', 'If staying over, check if the rental provides them'],
  ['Beach Gear', 'Beach umbrella / sun shade', 'shared', 'WD'],
  ['Beach Gear', 'Beach chairs', 'adults', 'WD'],
  ['Beach Gear', 'Snorkel gear', 'each', 'WD'],

  ['Water Gear', 'Dry bag', 'shared', 'L'],
  ['Water Gear', 'Water shoes', 'each', 'L'],
  ['Before You Leave', 'Reserve boat / kayak rental', 'shared', 'L'],

  ['Fun & Comfort', 'Cards / board game', 'shared', 'GSCWV'],
  ['Fun & Comfort', 'Book / e-reader', 'adults', 'GSCWDFV'],
  ['Fun & Comfort', 'Frisbee / ball', 'shared', 'CWDV'],

  // Day Hike
  ['Before You Leave', 'Check trail conditions & closures', 'shared', 'H'],
  ['Before You Leave', 'Download an offline trail map', 'shared', 'H'],
  ['Clothing', 'Spare shoes & socks for the car', 'each', 'H'],
  ['Food & Water', 'Trail lunch & snacks', 'each', 'H'],
  ['Health & First Aid', 'Whistle & emergency blanket', 'shared', 'H'],

  // Theme Park and Beach Day
  ['Before You Leave', 'Buy park tickets & parking', 'shared', 'P', '', 'Some parks also need a reservation'],
  ['Before You Leave', 'Check park hours & bag rules', 'shared', 'P'],
  ['Documents & Money', 'Park tickets & passes', 'each', 'P', '', 'Load on phone or card'],
  ['Outerwear', 'Rain poncho', 'each', 'P', '', 'Also for water rides'],
  ['Clothing', 'Dry change of clothes', 'each', 'PD'],
  ['Food & Water', 'Lunch, snacks & drinks', 'shared', 'PD'],
  ['Toiletries', 'Wet wipes', 'shared', 'PD'],
  ['Fun & Comfort', 'Cooling towels', 'each', 'P'],
  ['Kids', 'Bracelet with your phone number', 'kids', 'PD', '', 'In case you get separated'],
  ['Kids', 'Stroller', 'kids', 'PF', '', 'If you have a little one'],
  ['Kids', 'Diapers', 'kids', 'PDFV', '', 'If you have a little one; swim diapers if there is water'],
  ['Before You Leave', 'Check tides & swim conditions', 'shared', 'D'],
  ['Clothing', 'Rash guard / swim shirt', 'each', 'D'],
  ['Beach Gear', 'Beach bag', 'shared', 'D'],
  ['Beach Gear', 'Wet bag', 'shared', 'D', '', 'For wet swimsuits & towels'],
  ['Beach Gear', 'Swim goggles', 'each', 'D'],

  // Flying
  ['Before You Leave', 'Confirm passports & entry rules', 'shared', 'F', '', 'International trips only; many countries want 6 months left'],
  ['Before You Leave', 'Arrange a bank travel notice', 'shared', 'F', '', 'If your bank asks for one'],
  ['Before You Leave', 'Check in & save boarding passes', 'shared', 'F'],
  ['Before You Leave', 'Confirm bag size & weight limits', 'shared', 'F'],
  ['Before You Leave', 'Arrange a vet health certificate', 'pets', 'F', '', 'Some airlines and countries require one'],
  ['Documents & Money', 'Copies of passports & bookings', 'shared', 'F', '', 'Keep apart from the originals'],
  ['Clothing', 'Change of clothes in the carry-on', 'each', 'F', '', 'In case a checked bag is late'],
  ['Toiletries', 'Clear bag for liquids', 'each', 'F', '', 'Many airports limit liquids to 3.4 oz (100 ml)'],
  ['Electronics', 'Headphones', 'each', 'F'],
  ['Car & Luggage', 'Luggage tags / trackers', 'each', 'F'],
  ['Fun & Comfort', 'Neck pillow', 'each', 'F'],
  ['Fun & Comfort', 'Eye mask & earplugs', 'adults', 'F'],
  ['Pets', 'Vet health certificate', 'pets', 'F', '', 'If your airline or destination requires it'],

  // Cabin
  ['Before You Leave', 'Find out what the cabin provides', 'shared', 'V', '', 'Linens, towels, soap, coffee maker'],
  ['Before You Leave', 'Save the door code & check-in details', 'shared', 'V'],
  ['Clothing', 'Slippers', 'each', 'V'],
  ['Shelter & Sleep', 'Sheets & towels', 'shared', 'V', '', 'If the cabin does not provide them'],
  ['Food & Water', 'Coffee, tea & filters', 'shared', 'V'],
  ['Food & Water', 'Spices, oil & condiments', 'shared', 'V'],
  ['Camp Kitchen', 'Sharp kitchen knife', 'shared', 'V'],
  ['Camp Kitchen', 'Dish soap, sponge & dishwasher pods', 'shared', 'V'],
  ['Camp Kitchen', 'Foil, zip bags & food containers', 'shared', 'V'],
  ['Toiletries', 'Toilet paper', 'shared', 'V', '', 'Many rentals leave only a roll or two'],
  ['Toiletries', 'Laundry detergent', 'shared', 'V'],
  ['Electronics', 'Portable speaker', 'shared', 'V'],
  ['Kids', 'Night light', 'kids', 'V'],
];

export const STARTER_ITEMS = RAW.map(([category, name, who, types, qty = '', notes = '']) => ({
  name, category, who, qty, notes,
  tripTypes: [...new Set([...(types.includes('W') && !BEACH_ONLY.includes(name) ? types + 'L' : types)].map((c) => T[c]))],
}));
