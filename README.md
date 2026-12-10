# TwoStrangers Country Filter

A Chrome/Edge extension for [TwoStrangers](https://twostrangers.pages.dev) that automatically skips strangers based on their country.

- **Only talk to these:** skip everyone who isn't from the countries you pick.
- **Skip these:** skip strangers from the countries you pick.
- Optionally skip strangers whose country is unknown.
- A small badge on the page shows the active filter and how many strangers were skipped.

Skipped strangers never appear on screen: the extension reads the country the site already sends when a match is made, and sends the same "next" command as the Skip button, with a short pause between skips.

## Install

1. Download this repo (Code → Download ZIP) and unzip it, or `git clone` it.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder.
4. Open or reload twostrangers.pages.dev, then click the extension icon to choose countries.

## Files

| File | What it does |
| --- | --- |
| `manifest.json` | Extension manifest (Manifest V3) |
| `inject.js` | Runs in the page; wraps the site's WebSocket and does the filtering |
| `bridge.js` | Passes your settings from extension storage to the page |
| `popup.html`, `popup.js` | The settings panel |

## Notes

- If the site changes how it sends match data, the filter may stop working until it is updated.
- Not affiliated with TwoStrangers.

## License

MIT
