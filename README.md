# Jobzy scraper

Every morning (8:17 AM India time) GitHub opens these VC job boards in a headless browser, searches for **Product Designer**, **Interaction Designer** and **Design Engineer**, and saves every matching job to [`data/jobs.json`](data/jobs.json).

| Investor | Board |
|---|---|
| Y Combinator | ycombinator.com/jobs/role/design (public pages) |
| a16z | jobs.a16z.com |
| Sequoia, Lightspeed, Kleiner Perkins, Bessemer | Consider-powered boards |
| General Catalyst, Accel | Getro-powered boards |

## Using the data

The latest file is always at:

```
https://raw.githubusercontent.com/romeet9/jobzy-scraper/main/data/jobs.json
```

Your Jobzy website can read that URL directly.



## What's in jobs.json

```json
{
  "updated_at": "2026-12-07T02:47:00.000Z",
  "total": 312,
  "new_today": 14,
  "by_role":   { "Product Designer": 250, "Design Engineer": 50, "Interaction Designer": 12 },
  "by_source": { "Sequoia Capital": 80, "...": 0 },
  "sources":   [{ "investor": "Sequoia Capital", "ok": true, "new_jobs": 80 }],
  "jobs": [
    {
      "id": "stripe|product-designer-design-systems",
      "title": "Product Designer, Design Systems",
      "role": "Product Designer",
      "company": "Stripe",
      "investors": ["Andreessen Horowitz (a16z)", "Sequoia Capital"],
      "sources": ["Andreessen Horowitz (a16z)"],
      "locations": ["Spain"],
      "remote": false,
      "salary": "USD 140K–197K / year",
      "posted_at": "2026-09-23T07:09:25.000Z",
      "apply_url": "https://stripe.com/jobs/search?gh_jid=7983076",
      "company_stage": "Series I",
      "first_seen": "2026-12-07T02:47:00.000Z",
      "last_seen": "2026-12-07T02:47:00.000Z"
    }
  ]
}
```

- `exp` is the years of experience the job asks for: `{ min, max, text }`, read from the description ("5+ years of product design experience"), from YC's own field, or estimated from the title when nothing is stated (`estimated: true`). It is `null` when unknown.
- `jd` names the file in `data/jd/` that holds the job's full description (shown in the dashboard's pop-up). Descriptions come from the Greenhouse, Lever and Ashby public job APIs, or from the job page itself, and are fetched once per job.
- `first_seen` is the first day the scraper found the job, so you can show a "New" badge.
- Jobs that disappear from the boards drop out of the file the next day.
- YC jobs show `posted` (for example "2 months ago") instead of `posted_at`, plus `yc_batch`, `experience` and `visa`.

## Changing things

Everything you'd want to change is in [`config.js`](config.js): the search terms, which job titles count, the list of boards, and how deep to dig.

## Running it by hand

On GitHub: **Actions → Daily design jobs scan → Run workflow**.
