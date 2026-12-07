// Groups the many ways boards write a location ("Bangalore Urban, Karnataka", "Bengaluru, India",
// "SF Bay Area", "Palo Alto, CA") into one city name, plus the country it belongs to.
// Used by the dashboard's Location filter. Add a line here to support another city.
window.JobzyPlaces = (() => {
  const CITIES = [
    // India
    ['bengaluru', 'Bengaluru', 'in', /bengaluru|bangalore|koramangala|whitefield/],
    ['mumbai', 'Mumbai', 'in', /mumbai|bombay|thane/],
    ['delhi', 'Delhi NCR', 'in', /delhi|gurgaon|gurugram|noida/],
    ['hyderabad', 'Hyderabad', 'in', /hyderabad/],
    ['pune', 'Pune', 'in', /\bpune\b/],
    ['chennai', 'Chennai', 'in', /chennai/],
    // United States
    ['sf', 'San Francisco Bay Area', 'us', /san francisco|\bsf\b|bay area|palo alto|mountain view|menlo park|san mateo|sunnyvale|oakland|redwood city|san jose|santa clara|berkeley|cupertino|foster city|burlingame|emeryville|san bruno/],
    ['nyc', 'New York City', 'us', /new york|\bnyc\b|brooklyn|manhattan/],
    ['seattle', 'Seattle', 'us', /seattle|redmond|bellevue|kirkland/],
    ['la', 'Los Angeles & Orange County', 'us', /los angeles|santa monica|culver city|el segundo|costa mesa|irvine|pasadena|hawthorne|long beach/],
    ['austin', 'Austin', 'us', /austin, (tx|texas)|^austin$/],
    ['boston', 'Boston', 'us', /boston|cambridge, ma|somerville/],
    ['chicago', 'Chicago', 'us', /chicago/],
    ['denver', 'Denver & Boulder', 'us', /denver|boulder/],
    ['dc', 'Washington, DC', 'us', /washington,? d\.?c|arlington, va/],
    ['atlanta', 'Atlanta', 'us', /atlanta/],
    ['miami', 'Miami', 'us', /miami/],
    ['slc', 'Salt Lake City', 'us', /salt lake|lehi|provo/],
    // Canada
    ['toronto', 'Toronto', 'ca', /toronto|waterloo/],
    ['vancouver', 'Vancouver', 'ca', /vancouver|british columbia/],
    ['montreal', 'Montreal', 'ca', /montr[eé]al/],
    // Europe
    ['london', 'London', 'uk', /london|harrow|old street/],
    ['manchester', 'Manchester', 'uk', /manchester/],
    ['edinburgh', 'Edinburgh', 'uk', /edinburgh/],
    ['dublin', 'Dublin', 'eu', /dublin/],
    ['paris', 'Paris', 'eu', /paris/],
    ['berlin', 'Berlin', 'eu', /berlin/],
    ['munich', 'Munich', 'eu', /munich|münchen/],
    ['amsterdam', 'Amsterdam', 'eu', /amsterdam/],
    ['stockholm', 'Stockholm', 'eu', /stockholm/],
    ['copenhagen', 'Copenhagen', 'eu', /copenhagen/],
    ['barcelona', 'Barcelona', 'eu', /barcelona/],
    ['madrid', 'Madrid', 'eu', /madrid/],
    ['lisbon', 'Lisbon', 'eu', /lisbon|lisboa/],
    ['warsaw', 'Warsaw', 'eu', /warsaw|warszawa/],
    ['prague', 'Prague', 'eu', /prague|praha/],
    ['budapest', 'Budapest', 'eu', /budapest/],
    ['zurich', 'Zurich', 'eu', /z[uü]rich/],
    ['helsinki', 'Helsinki & Espoo', 'eu', /helsinki|espoo/],
    // Elsewhere
    ['telaviv', 'Tel Aviv', 'il', /tel aviv/],
    ['singapore', 'Singapore', 'sg', /singapore|^sg\)?$/],
    ['sydney', 'Sydney', 'apac', /sydney/],
    ['tokyo', 'Tokyo', 'apac', /tokyo/],
    ['manila', 'Manila', 'apac', /manila|pasig|makati|taguig/],
    ['saopaulo', 'São Paulo', 'latam', /s[aã]o paulo/],
    ['mexicocity', 'Mexico City', 'latam', /mexico city|ciudad de m[eé]xico/],
    ['buenosaires', 'Buenos Aires', 'latam', /buenos aires/],
  ];
  const COUNTRIES = [
    ['in', 'India', /india|karnataka|maharashtra|telangana|haryana|tamil nadu/],
    ['us', 'United States', /united states|\busa?\b|\bu\.s\.|, (ca|ny|wa|tx|ma|il|co|ga|fl|ut|dc|or|nc|va|nj|pa|az|mn|mi|oh|md|ct)\b|california|texas|colorado|massachusetts|illinois|georgia, usa|florida|utah/],
    ['uk', 'United Kingdom', /united kingdom|\buk\b|england|scotland|wales|\bgb\b/],
    ['ca', 'Canada', /canada|ontario|quebec|alberta|\bqc\b/],
    ['eu', 'Europe (outside UK)', /spain|france|germany|poland|portugal|denmark|sweden|austria|belgium|ireland|estonia|hungary|czech|greece|italy|switzerland|finland|netherlands|norway|lithuania|latvia|cyprus|romania|croatia|bulgaria|serbia|ukraine|slovakia|slovenia|luxembourg|europe|emea/],
    ['il', 'Israel', /israel/],
    ['sg', 'Singapore', /singapore/],
    ['apac', 'Asia-Pacific', /australia|japan|philippines|taiwan|hong kong|new zealand|korea|indonesia|vietnam|malaysia|thailand|kazakhstan/],
    ['latam', 'Latin America', /brazil|argentina|mexico|colombia|chile|peru|uruguay|latam|latin america/],
  ];
  const cityById = Object.fromEntries(CITIES.map(([id, label, country]) => [id, { label, country }]));
  const countryLabel = Object.fromEntries(COUNTRIES.map(([id, label]) => [id, label]));

  // Every city and country a job's locations point to.
  function tag(locations) {
    const cities = new Set(), countries = new Set();
    for (const raw of locations || []) {
      const l = String(raw).toLowerCase();
      if (/(usd|eur|gbp|[$€£])\s*\d|salary|equity/.test(l)) continue;
      for (const [id, , country, re] of CITIES) if (re.test(l)) { cities.add(id); countries.add(country); }
      for (const [id, , re] of COUNTRIES) if (re.test(l)) countries.add(id);
    }
    return { cities, countries };
  }
  return { CITIES, COUNTRIES, cityById, countryLabel, tag };
})();
