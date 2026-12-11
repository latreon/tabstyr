// Fills an empty demo database with two weeks of sample browsing, then starts the real dashboard.
import { getDB } from '@/lib/db/db';

const SITES = [
  { domain: 'github.com', seconds: 5400, audioSeconds: 0, hour: 10 },
  { domain: 'mail.google.com', seconds: 2700, audioSeconds: 0, hour: 9 },
  { domain: 'www.reddit.com', seconds: 1500, audioSeconds: 0, hour: 21 },
  { domain: 'youtube.com', seconds: 1800, audioSeconds: 1500, hour: 20 },
  { domain: 'amazon.com', seconds: 600, audioSeconds: 0, hour: 13 },
];
const DAY_FACTORS = [1, 0.85, 0.95, 1.1, 0.7, 0.5, 1, 0.9, 0.8, 1.05, 0.75, 0.6, 1, 0.9];

const db = await getDB();
if ((await db.count('dailyDomainStats')) === 0) {
  const tx = db.transaction(['dailyDomainStats', 'sessions'], 'readwrite');
  let tabId = 100;
  DAY_FACTORS.forEach((factor, daysAgo) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - daysAgo);
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    for (const site of SITES) {
      const seconds = Math.round(site.seconds * factor);
      void tx.objectStore('dailyDomainStats').put({ date, domain: site.domain, seconds, audioSeconds: Math.round(site.audioSeconds * factor) });
      const start = day.getTime() + site.hour * 3_600_000;
      void tx.objectStore('sessions').put({
        tabId: tabId++, tabKey: `demo-${site.domain}-${daysAgo}`, url: `https://${site.domain}/`,
        domain: site.domain, start, end: start + Math.min(seconds, 1800) * 1000, audio: false,
      });
    }
  });
  await tx.done;
}

await import('@/entrypoints/dashboard/main');

// The numbers above are made up, so say so on the page.
const banner = document.createElement('div');
banner.setAttribute('role', 'note');
banner.textContent = 'Sample data for demonstration. Nothing here is real browsing.';
banner.style.cssText =
  'position:sticky;top:0;z-index:60;padding:6px 12px;text-align:center;font:600 12px system-ui,sans-serif;background:#1e1b4b;color:#e0e7ff';
document.body.prepend(banner);
