// Run inside a real browser by playwright-cli (run-code): opens Abercrombie's own listing
// pages one at a time and returns the product cards on them. See fetch_abercrombie_local.py.
async page => {
  const BASE = 'https://www.abercrombie.com/shop/wd/';
  const PAGES = [   // [key, gender, path]; listing pages hold 90 products each
    ['new', 'M', 'mens-new-arrivals'],
    ['new', 'W', 'womens-new-arrivals'],
    ['sale', 'M', 'mens-clearance'],
    ['sale', 'M', 'mens-clearance?start=90'],
    ['sale', 'W', 'womens-clearance'],
    ['sale', 'W', 'womens-clearance?start=90'],
  ];
  const out = { new: [], sale: [], errors: [] };
  for (const [n, [key, g, path]] of PAGES.entries()) {
    if (n) await page.waitForTimeout(4000);   // an unhurried reader, not a crawler
    try {
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('li[data-aui="product-card"]', { timeout: 45000 });
      // pictures load only as their cards come into view: walk down the page first
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 700) {
          window.scrollTo(0, y);
          await new Promise(r => setTimeout(r, 120));
        }
      });
      await page.waitForTimeout(1000);
      const cards = await page.evaluate(() => [...document.querySelectorAll('li[data-aui="product-card"]')].map(c => {
        const a = c.querySelector('a[href*="/p/"]');
        const img = c.querySelector('img[data-aui="product-card-image"]');
        const name = c.querySelector('[data-aui="product-card-name"]');
        const txt = sel => (c.querySelector(sel) || {}).textContent || '';
        const was = txt('.product-price-text[data-variant="original"]');
        const now = txt('.product-price-text[data-variant="discount"]') || txt('.product-price-text') || txt('[data-testid="product-price"]');
        return { title: name ? name.textContent.trim() : '', href: a ? a.getAttribute('href') : '',
                 img: img ? img.getAttribute('src') : '', kic: c.getAttribute('data-intlkic') || '', was, now };
      }));
      for (const c of cards) out[key].push({ ...c, g });
    } catch (e) {
      out.errors.push(path + ': ' + String(e).slice(0, 200));
    }
  }
  return JSON.stringify(out);
}
