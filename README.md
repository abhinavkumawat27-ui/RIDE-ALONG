# RideAlong (live data version)

This project has a small server and a website. The server keeps your API keys secret.
The website never sees a key. It does NOT book rides. It only shows information.

## What you need
- Node.js 18 or newer (download the LTS version from nodejs.org)
- A free Geoapify account (place suggestions): geoapify.com
- A free Transitland account (bus data): transit.land
- Optional: Ola partner access (cab prices): developers.olacabs.com

## Setup, step by step
1. Open the `ridealong-live` folder in a terminal.
2. Run: `npm install`
3. Copy `.env.example` to a new file named `.env` (same folder).
4. Sign up at Geoapify, create a project, copy the API key, and paste it after `GEOAPIFY_KEY=` in `.env`.
5. Sign up at Transitland, create an API key, and paste it after `TRANSITLAND_KEY=`.
6. Run: `npm start`
7. Open http://localhost:3000 in your browser.

The "Live transit and cab prices" section shows which connections are still missing.

## What works and what does not
- **Place suggestions:** work after you add GEOAPIFY_KEY.
- **Current location:** the browser asks permission. If the user says no, nothing happens and they can type a place.
  Location only works on localhost or on an HTTPS website.
- **Bus times:** work only if Transitland has open data for your city. Many Indian cities have none.
  Each time shows "Scheduled" (from the timetable) or "Live estimate" (only when the feed gives an estimated time).
- **Cab prices:** shown only from approved integrations.
  - Ola: needs partner access. Put the estimate URL from the Ola docs in OLA_ESTIMATE_URL.
    Check the docs for the exact URL, method, sign-in steps and fields. Edit the `ola()` function in `server.js` if they differ.
  - Uber: no live price. Its price API needs Uber's approval and its terms do not allow price comparison.
  - Rapido: no public API. Ask Rapido for partner access.
- The yellow "Demo" sections use made-up sample prices and are labelled as demo data.

## Important notes
- I could not test the Geoapify, Transitland and Ola calls from here. If one shows an error, compare the code in `server.js` with that service's docs.
- Never put keys in `public/index.html`. Never upload `.env` to GitHub (`.gitignore` already blocks it).
- To put the site online later, use a host that supports Node.js and set the same values as environment variables.
