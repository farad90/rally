/**
 * B8 (Roadmap V2) — curated static city list, no geocoding vendor (the
 * user-confirmed geo strategy: no lat/lng anywhere in this schema,
 * "nearby" means an exact city-string match, see CoachService/UsersService
 * doc comments). Onboarding's city step picks from this list so the string
 * stored on `User.city` is consistent across users — Explore's proximity
 * filter (`withinCity`) and the coach directory's `city` filter are both
 * plain equality checks, so consistent spelling/casing here is what makes
 * "same city" actually match in practice. Not exhaustive — a genuinely
 * global, curated set weighted toward this app's five locale regions
 * (en/fa/ar/tr/de) plus major world hubs. A user whose city isn't listed
 * can still type it freehand (see app/(onboarding)/city.tsx) — this list
 * only powers suggestions, it isn't an enforced enum.
 */
export const CITIES: string[] = [
  // English-speaking
  'London', 'Manchester', 'Birmingham', 'Edinburgh', 'Glasgow', 'Dublin',
  'New York', 'Los Angeles', 'Chicago', 'Houston', 'Miami', 'San Francisco',
  'Boston', 'Seattle', 'Austin', 'Denver', 'Toronto', 'Vancouver', 'Montreal',
  'Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Auckland', 'Wellington',
  'Cape Town', 'Johannesburg', 'Nairobi', 'Lagos', 'Singapore',
  // Persian-speaking (Iran)
  'Tehran', 'Mashhad', 'Isfahan', 'Karaj', 'Shiraz', 'Tabriz', 'Qom',
  'Ahvaz', 'Kermanshah', 'Urmia', 'Rasht', 'Zahedan', 'Hamadan', 'Kerman',
  'Yazd', 'Ardabil', 'Bandar Abbas', 'Arak', 'Qazvin', 'Sanandaj',
  // Arabic-speaking
  'Cairo', 'Alexandria', 'Giza', 'Dubai', 'Abu Dhabi', 'Sharjah',
  'Riyadh', 'Jeddah', 'Mecca', 'Medina', 'Doha', 'Manama', 'Kuwait City',
  'Muscat', 'Amman', 'Beirut', 'Baghdad', 'Basra', 'Damascus',
  'Casablanca', 'Rabat', 'Marrakesh', 'Tunis', 'Algiers', 'Tripoli', 'Khartoum',
  // Turkish-speaking
  'Istanbul', 'Ankara', 'Izmir', 'Bursa', 'Antalya', 'Adana', 'Gaziantep',
  'Konya', 'Mersin', 'Kayseri', 'Eskişehir', 'Trabzon',
  // German-speaking (DACH)
  'Berlin', 'Munich', 'Hamburg', 'Cologne', 'Frankfurt', 'Stuttgart',
  'Düsseldorf', 'Leipzig', 'Dortmund', 'Essen', 'Bremen', 'Dresden',
  'Vienna', 'Graz', 'Linz', 'Salzburg', 'Innsbruck',
  'Zurich', 'Geneva', 'Basel', 'Bern', 'Lausanne',
  // Rest of Europe
  'Paris', 'Marseille', 'Lyon', 'Nice', 'Toulouse',
  'Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao',
  'Rome', 'Milan', 'Naples', 'Turin', 'Florence', 'Venice',
  'Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Eindhoven', 'Delft',
  'Brussels', 'Antwerp', 'Ghent',
  'Lisbon', 'Porto',
  'Athens', 'Thessaloniki',
  'Warsaw', 'Krakow', 'Wrocław',
  'Prague', 'Brno',
  'Budapest',
  'Bucharest', 'Cluj-Napoca',
  'Sofia',
  'Belgrade',
  'Zagreb',
  'Ljubljana',
  'Stockholm', 'Gothenburg', 'Malmö',
  'Oslo', 'Bergen',
  'Copenhagen', 'Aarhus',
  'Helsinki', 'Tampere',
  'Reykjavik',
  'Kyiv', 'Kharkiv', 'Lviv', 'Odesa',
  'Moscow', 'Saint Petersburg',
  // Asia
  'Tokyo', 'Osaka', 'Yokohama', 'Nagoya', 'Sapporo',
  'Seoul', 'Busan',
  'Beijing', 'Shanghai', 'Guangzhou', 'Shenzhen', 'Chengdu', 'Hong Kong',
  'Taipei', 'Kaohsiung',
  'Bangkok', 'Chiang Mai',
  'Kuala Lumpur', 'Penang',
  'Jakarta', 'Surabaya', 'Bali',
  'Manila', 'Cebu',
  'Ho Chi Minh City', 'Hanoi',
  'Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune',
  'Karachi', 'Lahore', 'Islamabad',
  'Dhaka',
  'Colombo',
  'Kathmandu',
  'Tashkent', 'Baku', 'Yerevan', 'Tbilisi', 'Almaty',
  // Americas
  'Mexico City', 'Guadalajara', 'Monterrey',
  'São Paulo', 'Rio de Janeiro', 'Brasília', 'Curitiba', 'Belo Horizonte',
  'Buenos Aires', 'Córdoba',
  'Santiago',
  'Lima',
  'Bogotá', 'Medellín',
  'Caracas',
  'San José',
  'Panama City',
  // Africa (additional)
  'Addis Ababa', 'Accra', 'Dakar', 'Kampala', 'Dar es Salaam', 'Abidjan',
];
