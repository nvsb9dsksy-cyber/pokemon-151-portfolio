#!/usr/bin/env python3
"""Resolve TCGplayer IDs and update daily GBP prices using TCGCSV."""
from __future__ import annotations
import concurrent.futures, datetime as dt, json, os, re, sys, time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CATEGORY_ID = 3
BASE = f"https://tcgcsv.com/tcgplayer/{CATEGORY_ID}"
USER_AGENT = "Pokemon151Portfolio/1.0 (+GitHub Actions)"
MAX_WORKERS = 12
TIMEOUT = 45

def get_json(url: str, attempts: int = 3):
    last = None
    for attempt in range(attempts):
        try:
            req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
            with urlopen(req, timeout=TIMEOUT) as response:
                return json.load(response)
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
            last = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last}")

def normal_name(value: str) -> str:
    value = (value or "").lower().replace("♀", " female ").replace("♂", " male ")
    return re.sub(r"[^a-z0-9]+", "", value)

def normal_number(value: str) -> str:
    return re.sub(r"\s+", "", str(value or "").upper()).lstrip("0")

def extended(product: dict, wanted: str) -> str:
    for item in product.get("extendedData") or []:
        if item.get("name") == wanted:
            return str(item.get("value") or "")
    return ""

def fetch_group_products(group: dict):
    gid = group["groupId"]
    payload = get_json(f"{BASE}/{gid}/products")
    return group, payload.get("results") or []

def resolve_missing(cards: list[dict]) -> bool:
    missing = [c for c in cards if not c.get("tcgplayerProductId")]
    if not missing:
        return False

    overrides = json.loads((DATA / "match-overrides.json").read_text(encoding="utf-8"))
    changed = False
    unresolved = []
    for card in missing:
        key = f'{card["name"]}|{card["number"]}'
        override = overrides.get(key)
        if isinstance(override, dict) and override.get("tcgplayerProductId"):
            card.update(override)
            card["matchStatus"] = "override"
            changed = True
        else:
            unresolved.append(card)
    if not unresolved:
        return changed

    targets = {}
    for card in unresolved:
        targets.setdefault((normal_name(card["name"]), normal_number(card["number"])), []).append(card)

    groups = get_json(f"{BASE}/groups").get("results") or []
    candidates = {key: [] for key in targets}
    print(f"Resolving {len(unresolved)} cards across {len(groups)} Pokémon sets…")

    with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [pool.submit(fetch_group_products, g) for g in groups]
        for future in concurrent.futures.as_completed(futures):
            try:
                group, products = future.result()
            except Exception as exc:
                print(f"Warning: product group failed: {exc}", file=sys.stderr)
                continue
            for product in products:
                number = normal_number(extended(product, "Number"))
                key = (normal_name(product.get("name", "")), number)
                if key in candidates:
                    candidates[key].append((group, product))

    report = []
    for key, target_cards in targets.items():
        matches = candidates.get(key, [])
        # Exact name/number typically produces one result. Prefer a non-sealed product with an image.
        matches.sort(key=lambda gp: (
            0 if gp[1].get("imageUrl") else 1,
            0 if not gp[0].get("isSupplemental") else 1,
            -int(gp[1].get("productId") or 0)
        ))
        for card in target_cards:
            if len(matches) == 1:
                group, product = matches[0]
                card["tcgplayerProductId"] = product.get("productId")
                card["tcgplayerGroupId"] = product.get("groupId")
                card["groupName"] = group.get("name", "")
                card["imageUrl"] = product.get("imageUrl", "")
                card["tcgplayerUrl"] = product.get("url", "")
                card["matchStatus"] = "automatic"
                changed = True
            elif len(matches) > 1:
                card["matchStatus"] = "needs-review"
                for group, product in matches:
                    report.append({
                        "card": card["name"], "number": card["number"],
                        "candidateProductId": product.get("productId"),
                        "candidateGroupId": product.get("groupId"),
                        "groupName": group.get("name", ""),
                        "productName": product.get("name", ""),
                        "imageUrl": product.get("imageUrl", "")
                    })
            else:
                card["matchStatus"] = "not-found"

    (DATA / "match-review.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return changed

def fetch_group_prices(group_id: int):
    payload = get_json(f"{BASE}/{group_id}/prices")
    return group_id, payload.get("results") or []

def get_fx() -> float:
    payload = get_json("https://api.frankfurter.dev/v1/latest?base=USD&symbols=GBP")
    return float(payload["rates"]["GBP"])

def choose_price(options: list[dict], preferred: str = ""):
    market = [p for p in options if p.get("marketPrice") is not None]
    if not market:
        return None
    if preferred:
        exact = next((p for p in market if str(p.get("subTypeName","")).lower() == preferred.lower()), None)
        if exact:
            return exact
    # The user prefers first-edition versions for vintage cards. For modern cards,
    # the available Normal/Holofoil entry is selected.
    priority = [
        "1st Edition Holofoil", "1st Edition Normal",
        "Holofoil", "Normal", "Reverse Holofoil",
        "Unlimited Holofoil", "Unlimited Normal"
    ]
    for kind in priority:
        found = next((p for p in market if str(p.get("subTypeName","")).lower() == kind.lower()), None)
        if found:
            return found
    return market[0]

def update_prices(cards: list[dict]) -> bool:
    groups = sorted({int(c["tcgplayerGroupId"]) for c in cards if c.get("tcgplayerGroupId")})
    if not groups:
        print("No resolved group IDs yet; price refresh skipped.")
        return False

    by_product = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [pool.submit(fetch_group_prices, gid) for gid in groups]
        for future in concurrent.futures.as_completed(futures):
            try:
                _, prices = future.result()
            except Exception as exc:
                print(f"Warning: price group failed: {exc}", file=sys.stderr)
                continue
            for price in prices:
                by_product.setdefault(str(price.get("productId")), []).append(price)

    fx = get_fx()
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    day = now.date().isoformat()
    history_path = DATA / "history.json"
    history = json.loads(history_path.read_text(encoding="utf-8"))
    changed = False

    for card in cards:
        pid = card.get("tcgplayerProductId")
        if not pid:
            continue
        selected = choose_price(by_product.get(str(pid), []), card.get("priceType",""))
        if not selected:
            continue
        usd = round(float(selected["marketPrice"]), 2)
        gbp = round(usd * fx, 2)
        kind = selected.get("subTypeName") or card.get("priceType") or "Market"
        key = str(pid)
        series = history.setdefault(key, [])
        existing = next((x for x in series if x.get("date") == day and x.get("priceType") == kind), None)
        point = {"date": day, "gbp": gbp, "usd": usd, "usdGbp": round(fx, 6), "priceType": kind}
        if existing:
            existing.update(point)
        else:
            series.append(point)
        series.sort(key=lambda x: x["date"])
        # Keep five years, enough for useful charts while remaining tiny.
        history[key] = series[-1826:]
        recent = [x["gbp"] for x in series if (now.date() - dt.date.fromisoformat(x["date"])).days <= 6 and x.get("priceType") == kind]
        avg7 = round(sum(recent) / len(recent), 2) if recent else gbp
        change = round(((gbp / avg7) - 1) * 100, 2) if avg7 else 0.0
        card.update({
            "priceType": kind, "currentPriceUsd": usd, "currentPriceGbp": gbp,
            "sevenDayAverageGbp": avg7, "sevenDayChangePct": change,
            "updatedAt": now.isoformat().replace("+00:00","Z")
        })
        changed = True

    history_path.write_text(json.dumps(history, ensure_ascii=False, separators=(",",":")), encoding="utf-8")
    return changed

def main():
    cards_path = DATA / "cards.json"
    cards = json.loads(cards_path.read_text(encoding="utf-8"))
    changed = resolve_missing(cards)
    changed = update_prices(cards) or changed
    cards_path.write_text(json.dumps(cards, ensure_ascii=False, indent=2), encoding="utf-8")
    resolved = sum(bool(c.get("tcgplayerProductId")) for c in cards)
    priced = sum(c.get("currentPriceGbp") is not None for c in cards)
    print(f"Finished: {resolved}/{len(cards)} IDs resolved; {priced}/{len(cards)} cards priced.")
    if not changed:
        print("No data changes were required.")

if __name__ == "__main__":
    main()
