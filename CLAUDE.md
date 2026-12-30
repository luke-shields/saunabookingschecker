# Adding a sauna

Sites are added by asking Claude in a session, not with `npm run generate:scraper` (no Anthropic API key).

1. Open the booking page and identify the platform. For Squarespace pages, the Acuity owner and calendar are in the `data-user-id` / `data-calendar-id` attributes.
2. Add one row to `csvs/sauna_info.csv` per bookable pool of seats: one per location, and one per sauna where saunas at a site are booked separately. Saunas sold as one shared pool are one row.
   If a business has more than one row, add each to `csvs/sauna_groups.csv` so the website can combine them.
3. Reuse an adapter in `SITE_ADAPTERS` (`playwrite_scripts/open_urls.js`) where possible:
   - `acuity`, `acuityWeekly`: a single Acuity appointment type.
   - `acuityTimes`: several Acuity appointment types sharing seats. URL is `.../schedule/<owner>?slot=<type>:<calendar>&slot=...`.
4. Otherwise write a new adapter. `scrapePeriod(page, sauna)` returns `{ periodLabel, sessions: [{ date: 'YYYY-MM-DD', time: 'HH:MM', spotsLeft, spotsText }] }` and covers `DAYS_AHEAD` days.
5. Count communal seated sessions. Leave out private hire, and ask about events, family or seasonal sessions.
6. Test with `npm run scrape:booking-data -- --sauna="<name>"` and check seat counts against the live page.
