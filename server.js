// RideAlong server. Keys stay here, in .env, and are never sent to the browser.
require('dotenv').config();
const express = require('express');
const path = require('path');
const { GEOAPIFY_KEY, TRANSITLAND_KEY, OLA_PARTNER_TOKEN, OLA_ESTIMATE_URL, PORT = 3000 } = process.env;

const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));

const num = (v) => (v !== undefined && v !== '' && Number.isFinite(+v) ? +v : null);
async function getJson(url, headers) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// Tells the page which connections are set up (true/false only, never the keys).
app.get('/api/status', (req, res) =>
  res.json({ places: !!GEOAPIFY_KEY, transit: !!TRANSITLAND_KEY, ola: !!(OLA_PARTNER_TOKEN && OLA_ESTIMATE_URL) }));

// Place suggestions while the user types (Geoapify, India only).
app.get('/api/places', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q.length < 3) return res.json({ status: 'ok', places: [] });
  if (!GEOAPIFY_KEY) return res.json({ status: 'not_configured', message: 'Place suggestions are off. Add GEOAPIFY_KEY to .env.' });
  try {
    const j = await getJson(`https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(q)}&filter=countrycode:in&limit=5&apiKey=${GEOAPIFY_KEY}`);
    res.json({ status: 'ok', places: (j.features || []).map((f) => ({ name: f.properties.formatted, lat: f.properties.lat, lon: f.properties.lon })) });
  } catch (e) { res.json({ status: 'error', message: 'Place search failed. Check your GEOAPIFY_KEY.' }); }
});

// Turns GPS coordinates into a readable place name.
app.get('/api/reverse', async (req, res) => {
  const lat = num(req.query.lat), lon = num(req.query.lon);
  if (lat === null || lon === null || !GEOAPIFY_KEY) return res.json({ status: 'unavailable' });
  try {
    const j = await getJson(`https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lon}&apiKey=${GEOAPIFY_KEY}`);
    const p = j.features && j.features[0] && j.features[0].properties;
    res.json(p ? { status: 'ok', name: p.formatted } : { status: 'unavailable' });
  } catch (e) { res.json({ status: 'unavailable' }); }
});

// Bus stops and departures near a point (Transitland). "live" only if the feed gives an estimated time.
app.get('/api/transit', async (req, res) => {
  const lat = num(req.query.lat), lon = num(req.query.lon);
  if (lat === null || lon === null) return res.status(400).json({ status: 'error', message: 'Pick a pickup place first.' });
  if (!TRANSITLAND_KEY) return res.json({ status: 'not_configured', message: 'Bus times are off. Add TRANSITLAND_KEY to .env.' });
  const h = { apikey: TRANSITLAND_KEY };
  try {
    const s = await getJson(`https://transit.land/api/v2/rest/stops?lat=${lat}&lon=${lon}&radius=600&limit=3`, h);
    const stops = s.stops || [];
    if (!stops.length) return res.json({ status: 'no_data', message: 'No bus stops with open data found near this place. Many Indian cities do not publish open transit data yet.' });
    const out = [];
    for (const st of stops) {
      const d = await getJson(`https://transit.land/api/v2/rest/stops/${encodeURIComponent(st.onestop_id)}/departures?limit=5`, h);
      const deps = ((d.stops && d.stops[0] && d.stops[0].departures) || []).map((x) => {
        const t = x.arrival || x.departure || {};
        const route = x.trip && x.trip.route;
        return { route: (route && (route.route_short_name || route.route_long_name)) || 'Route', headsign: (x.trip && x.trip.trip_headsign) || '',
          time: t.estimated || t.scheduled || null, type: t.estimated ? 'live' : 'scheduled' };
      });
      out.push({ stop: st.stop_name, departures: deps });
    }
    res.json({ status: 'ok', stops: out });
  } catch (e) { res.json({ status: 'error', message: 'Could not load bus data. Check TRANSITLAND_KEY.' }); }
});

// Cab prices. Only approved integrations. Nothing is ever made up here.
async function ola(p) {
  if (!OLA_PARTNER_TOKEN || !OLA_ESTIMATE_URL)
    return { provider: 'Ola', status: 'not_configured', message: 'Not set up. Ola has a partner API (developers.olacabs.com). After you get access, add OLA_PARTNER_TOKEN and OLA_ESTIMATE_URL to .env.' };
  try {
    const u = new URL(OLA_ESTIMATE_URL);
    u.search = new URLSearchParams({ pickup_lat: p.plat, pickup_lng: p.plon, drop_lat: p.dlat, drop_lng: p.dlon });
    const j = await getJson(u, { 'X-APP-TOKEN': OLA_PARTNER_TOKEN });
    const estimates = (Array.isArray(j.ride_estimate) ? j.ride_estimate : [])
      .map((r) => ({ category: String(r.category || 'ride'), min: Number(r.amount_min), max: Number(r.amount_max) }))
      .filter((e) => Number.isFinite(e.min));
    if (!estimates.length) return { provider: 'Ola', status: 'no_data', message: 'Ola returned no price for this trip.' };
    return { provider: 'Ola', status: 'ok', estimates };
  } catch (e) { return { provider: 'Ola', status: 'error', message: 'Could not get Ola prices. Check your token and the Ola docs.' }; }
}

app.get('/api/fares', async (req, res) => {
  const p = { plat: num(req.query.lat), plon: num(req.query.lon), dlat: num(req.query.dlat), dlon: num(req.query.dlon) };
  if (Object.values(p).some((v) => v === null)) return res.status(400).json({ status: 'error', message: 'Pick a pickup and a destination first.' });
  res.json({ providers: [
    await ola(p),
    { provider: 'Uber', status: 'not_available', message: 'No live price. Uber price estimates need approval from Uber, and its API terms do not allow comparing prices with other services.' },
    { provider: 'Rapido', status: 'not_available', message: 'No live price. Rapido has no public developer API. Ask Rapido for partner access.' } ] });
});

app.listen(PORT, () => console.log(`RideAlong is running at http://localhost:${PORT}`));
