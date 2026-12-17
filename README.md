# Larder – meal planner

An original meal-planning web app, built to match the feature set of the "mise – meal planner" Android app.
It makes personal weekly meal plans and shopping lists based on your diet, calorie goal, supermarket,
budget and what's already in your kitchen.

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # planner + shopping-list unit tests
npm run build   # static site in dist/
```

## Features

| mise feature | Larder |
|---|---|
| Personalised weekly meal plans | 1–7 days × breakfast/lunch/dinner, generated in ~40 ms on-device |
| Dietary requirements & preferences | Vegetarian / vegan / pescatarian, 5 allergy filters, disliked ingredients |
| Calorie goals | Daily goal or a built-in calculator (Mifflin–St Jeor); portions scale to hit it |
| Favourite UK supermarkets | 10 shops with price levels; per-item "find at {shop}" links |
| Budget | Weekly budget; plans are optimised against it, with a clear over/under readout |
| Build meals around what you have | Pantry with quantities; "Plan my week around these"; "cook with what you have" ideas |
| Automatic shopping lists | Grouped by aisle, rounded to real pack sizes, minus pantry stock, tick-off, share/copy |
| Reduce food waste | Estimates leftover fresh food; "Zero waste" goal reuses part-used packs across the week |
| Discover recipes | Search, meal-type and diet filters, under-20-min filter, saved favourites, add to any day |
| Also | Swap any meal (ranked by fit with the rest of the week), lock meals across regenerations |

## How the planner works

`src/lib/planner.ts` scores a whole week at once (calorie fit, cost against budget, perishable waste,
variety and your goal), then runs coordinate descent: it revisits each unlocked slot and keeps whichever
allowed recipe lowers the week's score. Because cost is calculated on whole packs, it naturally learns to
use up the rest of a bag of spinach later in the week.

## Notes

- Prices are estimates (typical pack prices × a per-supermarket price index), not live prices.
- Everything is stored in `localStorage`; there's no account or backend.
- No subscription/paywall is included.

## Photos

- 76 of the 87 dishes show a photo from [Wikimedia Commons](https://commons.wikimedia.org). Each photo's author and licence appear under it on the recipe page, linked to the original. The list is in `src/data/photos.ts`.
- Dishes without a good match show their emoji.
- Anyone can tap **📷 Add your photo** on a recipe to use their own picture instead. It's shrunk to under about 150 KB and saved in that browser only, so it stays on that device.

## Public test link

Live at **https://larder-seven-rosy.vercel.app** (Vercel project `larder`). To publish your latest changes there:

```bash
vercel deploy --prod
```

## Your own foods and recipes

- **Discover → + Add recipe** adds a recipe of your own: name, emoji, meal, cuisine, time, how many it serves, rough calories and protein, ingredients and method. After saving, you can add a real photo from the recipe page.
- **New foods:** if an ingredient isn't listed, type its name and choose **+ Add "…" as a new food**. You set where it's found in the shop, how it's measured, its pack size and price, and what it contains (meat, fish, dairy, egg, gluten, nuts). This works in the recipe form and in the Pantry.
- **How they behave:** your recipes work like the built-in ones. The planner can pick them, diet and allergy filters apply, and their ingredients are priced on the shopping list. They appear under **✏️ My recipes** in Discover and can be edited or deleted from the recipe page.
- **If you delete a recipe that's in your plan,** only that meal is replaced.
- **Storage:** everything is saved in that browser only (`larder:custom`). Like photos, it stays on that device.

## Shopping lists

- **Shop tab:** choose the shop at the top, one at a time. Tick what you need from **Usual at <shop>** (the things you always buy there) and from this week's plan, then press **Create <shop> list**.
- **Usual items:** search our food list (these get a price) or type anything, like toilet roll. They stay saved for that shop.
- **In a list:** tick items off as you shop, add or remove items, or delete the list.
  - **🛒 Shop online:** only for shops that deliver (Tesco, Asda, Sainsbury's, Morrisons, Ocado, Waitrose). It opens each item's search on the shop's website one by one; tap "Added" to go to the next.
  - **Why not straight into your basket?** No UK supermarket lets other apps add to your basket.
- **🔗 Send tickable link:** the list travels inside the link (after the `#`), so nothing is uploaded. The person who opens it ticks items off on their phone, then taps **Tell them I got everything** (or **Send update**) to send you a message.
  - Their ticks are saved on their phone and don't sync back to yours.
- **💬 Send as text:** a plain ☐/✓ list for WhatsApp or SMS.

## Install as an app

`public/manifest.webmanifest` lets phones install Larder, with icons in `public/icons/`.

- **Offline:** `public/sw.js` keeps the app working without signal. It's registered only in production builds.
- **Android sharing:** once installed, Larder appears in the share menu. Sharing a TikTok or Instagram post to it opens the importer with that link.
- **How to install:** Settings shows the right steps for the phone (on iPhone, Share → Add to Home Screen).

## Cooking mode

Tap **Cook this** on any recipe for a full-screen, step-by-step view.

- Times in the steps become one-tap timers with a beep, vibration and a notification.
- The screen stays on while you cook.
- Tapping **Done** takes what was used out of the pantry and marks the planned meal "✓ cooked".

## Pantry that updates itself

- Ticking a food item off a shopping list adds it to the pantry; un-ticking takes it back out.
- Finishing a recipe in cooking mode uses its ingredients up.
- Cupboard staples (salt, oil, spices) aren't tracked.

## Big pots (batch cooking)

- **On a planned meal:** open it and choose **Cook a big pot → For 2/3 days**. The following days become "🥡 leftovers", with no cooking and no prep reminders.
- **Shopping:** the list still buys enough for every day.
- **Cooking amounts:** cooking mode scales up to the whole pot.
- **Setting:** **Settings → Big-pot dinners** makes new plans do this automatically. Locked meals are left alone.

## Prep reminders

The **⏰ Prep ahead** card on the Plan lists what to do today and tomorrow:
- thaw frozen food or meat the evening before (20:30)
- jobs that need the night
- when to start long cooks, counted back from breakfast at 08:00, lunch at 13:00 and dinner at 19:00

**📅 Add this week's reminders to my calendar** downloads a calendar file. The phone's own calendar then gives the alerts, even with Larder closed.

## Import recipes from links

**Discover → + Add recipe → Import from a link** sends the link or pasted caption to `api/import.ts`, which reads the source:

- **TikTok:** its public embed gives the caption.
- **YouTube:** the video description.
- **Recipe websites:** their structured recipe data, or the page text.
- **Instagram and Facebook:** these usually hide posts from servers, so the app asks you to paste the caption instead.

**Claude Haiku** (via Vercel AI Gateway) then turns the text into a recipe matched to our food list:
- amounts are converted to our units
- foods we don't stock become new foods with estimated prices
- you check it in the recipe form before saving
- the post's picture is kept as the recipe photo

## Family sync

**Settings → Family sync → Start a family household** creates a private 20-character code and an invite link (`/#join=…`).

- **What syncs** (via `api/sync.ts`, Upstash Redis): plan, settings, pantry, shopping lists, usual items, your own recipes and foods, favourites and prep ticks.
- **When:** each phone sends its changes straight away and fetches others every 10 seconds, plus when the app is reopened. Changes made offline are sent later.
- **Conflicts:** each of those is one unit, and the latest change wins.
- **Not synced:** photos stay on the phone that took them.
- **Requires:** the `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) environment variables.
