#!/usr/bin/env python3
"""Downscale the deck in images/<deck> into refs/<deck> and write a manifest.

The browser app loads these small JPEGs instead of the full-size PNGs.
Run from anywhere:  python3 tools/build_refs.py [--deck waite-smith] [--width 400]
"""

import argparse
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

SUIT_ORDER = ["major", "wands", "cups", "swords", "pentacles", "back"]

MAJOR_NAMES = {
    "00": "The Fool", "01": "The Magician", "02": "The High Priestess",
    "03": "The Empress", "04": "The Emperor", "05": "The Hierophant",
    "06": "The Lovers", "07": "The Chariot", "08": "Strength",
    "09": "The Hermit", "10": "Wheel of Fortune", "11": "Justice",
    "12": "The Hanged Man", "13": "Death", "14": "Temperance",
    "15": "The Devil", "16": "The Tower", "17": "The Star",
    "18": "The Moon", "19": "The Sun", "20": "Judgement", "21": "The World",
}

RANKS = {
    "01": "Ace", "02": "Two", "03": "Three", "04": "Four", "05": "Five",
    "06": "Six", "07": "Seven", "08": "Eight", "09": "Nine", "10": "Ten",
    "11": "Page", "12": "Knight", "13": "Queen", "14": "King",
}


def display_name(suit: str, stem: str) -> str:
    number = stem.split("-")[0]
    if suit == "major":
        return MAJOR_NAMES.get(number, stem)
    if suit == "back":
        return "Card back" + (" (rare)" if "rare" in stem else "")
    return f"{RANKS.get(number, number)} of {suit.capitalize()}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--deck", default="waite-smith")
    parser.add_argument("--width", type=int, default=400)
    parser.add_argument("--quality", type=int, default=88)
    args = parser.parse_args()

    src_dir = ROOT / "images" / args.deck
    out_dir = ROOT / "refs" / args.deck
    cards = []

    for suit in SUIT_ORDER:
        for src in sorted((src_dir / suit).glob("*.png")):
            dest = out_dir / suit / (src.stem + ".jpg")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with Image.open(src) as im:
                im = im.convert("RGB")
                height = round(im.height * args.width / im.width)
                im.resize((args.width, height), Image.LANCZOS).save(
                    dest, quality=args.quality
                )
            cards.append({
                "id": f"{suit}/{src.stem}",
                "name": display_name(suit, src.stem),
                "suit": suit,
                "isBack": suit == "back",
                "src": dest.relative_to(ROOT).as_posix(),
                "original": src.relative_to(ROOT).as_posix(),
            })

    manifest = {"deck": args.deck, "cards": cards}
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"Wrote {len(cards)} references to {out_dir.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
