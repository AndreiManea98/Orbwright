# Build checker

Checks every hour for Path of Exile 2 patch changes and writes them to `public/news.json`, which the app reads. It runs on GitHub, so there is no machine to rent or keep on.

## Set it up

1. The workflow is in `.github/workflows/check.yml` at the top of this repository. Make the repository public so that the app can read the news. Your key stays secret either way.
2. Create an API key at https://platform.claude.com. This account is billed separately from a Claude subscription. Set a monthly spend limit there.
3. In the repository, open Settings, then Secrets and variables, then Actions. Add a secret named `ANTHROPIC_API_KEY` with the key as its value. Never put the key in a file.
4. Open the Actions tab, choose "Check for build changes" and press "Run workflow". The first run reads all the notes since 1.0, so it takes longest.

The app then reads `https://raw.githubusercontent.com/<you>/<repository>/main/server/public/news.json`.

## What it does

- It reads the pages in `config.json`, only where the site's robots.txt allows it.
- It sends only new lines to Claude (`claude-opus-5-6`). When nothing changed, it doesn't use the AI, so that check has no AI cost.
- It drops every change whose quote, skill name, number, patch or date is not on the page. The log says what was left out and why.
- If a page or the AI fails, the old news stays and the next run tries again. GitHub emails you when no page could be read.
- It reads guide dates once a day.

## Good to know

- The pages in `config.json` are fan sites that summarise the official notes. Check their terms, or ask them, before the app is released. The official site needs a browser, and Steam's news feed did not carry the small patches on December 21, 2026.
- Mobalytics and Maxroll are left out on purpose. Mobalytics' terms don't allow automatic reading without written consent, and Maxroll refuses it.
- GitHub can start scheduled runs late.
- Claude Opus 5.6 needs 30-day data retention, so it doesn't work in an account set to zero retention.

## Test it

`npm ci`, then `npm test`. The tests use stand-ins for the websites and the AI, so they cost nothing.
