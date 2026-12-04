# Tarot Card Reader

A browser app that identifies three tarot cards laid side by side, using your camera or a photo. Matching runs entirely in the browser with OpenCV.js.

[Watch a demo](https://drive.google.com/file/d/1JZCc7OOavyyHtVBdUkZUh_6mwSk61UXD/view?usp=sharing).

## Requirements

- Python 3 (only the standard library is needed to serve the app)
- A recent browser (Brave, Chrome, Firefox, etc.)
- A camera, optional: you can upload a photo instead

## Launch the app

From the project folder, start the local server:

```bash
cd ~/store/projects/personal/tarot && python3 tools/serve.py
```

Then open **http://localhost:8080** in your browser and allow camera access when asked.

To use another port, pass `--port`, for example `python3 tools/serve.py --port 9000`, and open `http://localhost:9000`. Stop the server with Ctrl+C.

## Use it

1. Lay three cards side by side on a dark surface and fill the camera frame with them.
2. Press **Identify cards** (or the space bar), or choose **Use a photo** to analyze an image file.
3. Each card is shown with its best match from the deck, and marked if it's reversed.

## Troubleshooting

- **Stuck on "Loading OpenCV…"**: the page was opened directly from disk (`file://`). Browsers block the app's scripts there, so start the server and use http://localhost:8080.
- **"Camera access needs a secure page"**: browsers only allow the camera on `localhost` or HTTPS. Use `http://localhost:8080`, not `http://0.0.0.0:8080` or the computer's network IP.
- **Old behavior after an update**: do a hard reload (Ctrl+Shift+R) to drop files the browser cached earlier.
- **Using a phone or another device**: `tools/serve.py` only accepts connections from this computer. Even with another plain HTTP server, a network address like `http://192.168.x.x:8080` is not a secure page, so the camera would be blocked; other devices need the app served over HTTPS.

## Card images

The full-size card images in `images/waite-smith/` are public-domain scans of the 1909 Rider–Waite–Smith deck, downloaded from https://github.com/mixvlad/TarotCards/tree/main/tarot/rider-waite/full-png. The files there have different names (for example `00_Fool.png`), so rename them to this project's layout, such as `major/00-fool.png` or `cups/11-page.png`, before rebuilding the reference cards.

## Rebuilding the reference cards

The app matches against downscaled JPEGs in `refs/`, built from the full-size images in `images/`. If you change the deck images, rebuild them (requires [Pillow](https://pypi.org/project/pillow/)):

```bash
python3 tools/build_refs.py
```
