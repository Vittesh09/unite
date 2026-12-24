# Cloud forecasts

A small Cloudflare Worker between the app and MET Norway, whose [terms](https://docs.api.met.no/doc/TermsOfService) ask phone apps not to call them directly. It takes a place rounded to about 10 km, passes on the cloud cover, and keeps each answer until MET Norway has a newer one. It stores nothing about who asked.

`npm test` checks it against a stand-in. To try the real service: `npx wrangler dev --config forecast/wrangler.jsonc`, then open `http://localhost:8787/clouds?lat=19.1&lon=72.9`.

## Put it live

1. `npx wrangler login`, then `npx wrangler deploy --config forecast/wrangler.jsonc`. It goes to `forecast.vittesh.com`.
2. Open `https://forecast.vittesh.com/clouds?lat=19.1&lon=72.9` and check that it shows hours and cover.
3. Build the app with `VITE_FORECAST=https://forecast.vittesh.com`. The app then names MET Norway in Settings and in the credits.
4. Change Open-Meteo to MET Norway on the website's privacy page and in Play Console's data safety answers.

Without `VITE_FORECAST` the app still uses Open-Meteo, whose free service isn't for apps that sell something.
