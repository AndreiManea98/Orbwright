// Gets the newest build news, then starts the app. Without a connection it uses the last news it had.
import '@fontsource/alegreya-sc/500.css';
import '@fontsource/alegreya-sc/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import { watchUpdates } from './update-bar.js';

const KEPT = 'orbwright-news';
const usable = news => news && Array.isArray(news.changes) && news.changes.length > 0 && news.guides && news.checked ? news : null;

async function newest(bundled) {
  let kept = null;
  try { kept = usable(JSON.parse(localStorage.getItem(KEPT))); } catch { /* nothing kept yet */ }
  const known = kept && kept.checked > bundled.checked ? kept : bundled;
  if (!NEWS_URL) return known;
  try {
    const answer = await fetch(NEWS_URL, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    const fresh = answer.ok ? usable(await answer.json()) : null;
    if (!fresh || fresh.checked < known.checked) return known;
    localStorage.setItem(KEPT, JSON.stringify(fresh));
    return fresh;
  } catch { return known; }
}

watchUpdates(document.getElementById('update'));
const bundled = await (await fetch('news.json')).json();
window.ORBWRIGHT_NEWS = await newest(bundled);
await import('./app.js');
