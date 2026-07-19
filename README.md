# Pokémon 151 Portfolio

A free, mobile-first portfolio tracker for Devon's selected 151 Pokémon cards.

## What it does

- Displays all 151 selected cards in Pokédex order.
- Resolves exact TCGplayer Product IDs using card name and collector number.
- Downloads daily TCGplayer-derived market prices from TCGCSV.
- Converts USD prices to GBP.
- Stores daily price history.
- Calculates a rolling seven-day average and percentage change.
- Deploys as a free GitHub Pages website.
- Lets you mark cards as owned on your own device.
- Provides one-tap eBay UK completed-listing searches.

## First-time setup

Follow `SETUP_GUIDE.md`. No coding knowledge is required.

## Important matching note

Automatic matching is based on exact card name and full collector number. Ambiguous matches are placed in `data/match-review.json`. Exact manual fixes can be added to `data/match-overrides.json`.

## Data sources

- TCGCSV: TCGplayer-derived product and market-price data.
- Frankfurter: USD to GBP exchange-rate data.

Prices are indicative and should not be treated as guaranteed sale values.
