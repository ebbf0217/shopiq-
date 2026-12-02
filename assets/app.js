// SHOPIQ front end. All data comes from data/*.json, written by scripts/ in GitHub Actions.
'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = iso => {
  const d = new Date(iso);
  return d.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' }) + ' ' +
         d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
};
const day = iso => new Date(iso).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
// Shopify image URLs carry a width: ask for a smaller file where the picture is shown small
const thumb = (u, w = 200) => String(u || '').replace(/([?&]width=)\d+/, `$1${w}`);

// ---------- state
const S = { sales: null, arrivals: null, drops: null, news: null, rates: null, krw: store.get('sq_krw') === '1',
            g: store.get('sq_g') || 'all', c: 'all', newsF: 'all' };
// search, store, sort and the duty-free filter above the Sale and Price cuts lists
const PAGE_SIZE = 120;
const TOOL = {
  sale: { q: '', brand: '', sort: 'pct', under: false, show: PAGE_SIZE },
  drops: { q: '', brand: '', sort: 'new', under: false, show: PAGE_SIZE },
};

// ---------- gender and category filter, shared by every product grid
const CATS = ['Tops', 'Knitwear', 'Outerwear', 'Dresses', 'Bottoms', 'Swim', 'Shoes', 'Bags', 'Accessories'];
const byGender = (items, g = S.g) => items.filter(i => g === 'all' || (i.g || 'U') === g || (i.g || 'U') === 'U');
const gc = items => byGender(items).filter(i => S.c === 'all' || (i.c || 'Other') === S.c);
function renderCats() {
  document.querySelectorAll('.cats').forEach(el => {
    el.innerHTML = [['all', 'All categories'], ...CATS.map(c => [c, c])].map(([v, l]) =>
      `<button class="chip${v === S.c ? ' on' : ''}" data-c="${v}" aria-pressed="${v === S.c}">${l}</button>`).join('');
  });
  document.querySelectorAll('#gsw button').forEach(b => {
    b.classList.toggle('on', b.dataset.g === S.g); b.setAttribute('aria-pressed', b.dataset.g === S.g);
  });
}
// every filter that can hide products, cleared in one go from an empty result
function clearFilters() {
  S.g = 'all'; store.set('sq_g', 'all'); S.c = 'all'; S.saleStyle = ''; S.saleBand = 'all';
  Object.values(TOOL).forEach(t => { t.q = ''; t.brand = ''; t.under = false; t.show = PAGE_SIZE; });
  document.querySelectorAll('.tools').forEach(el => {
    el.querySelector('.t-q').value = ''; el.querySelector('.t-brand').value = '';
    el.querySelector('.t-under').classList.remove('on'); el.querySelector('.t-under').setAttribute('aria-pressed', 'false');
  });
  history.replaceState(null, '', location.hash.split('?')[0]);
  rerenderPrices();
}
function emptyBox(msg, extra = '') {
  const on = [S.g === 'W' && 'Women', S.g === 'M' && 'Men', S.c !== 'all' && S.c,
              S.saleStyle && Object.fromEntries(STYLES)[S.saleStyle],
              ...Object.values(TOOL).flatMap(t => [t.q && `“${t.q}”`, t.brand, t.under && 'Under the duty-free limit'])]
    .filter(Boolean);
  const list = [...new Set(on)].map(x => `<span class="f-on">${esc(x)}</span>`).join('');
  return `<div class="empty">${esc(msg)}${extra}${list ? `<div class="small"><span>Filters on:</span> ${list}
    <button class="linkbtn" data-clear>Clear filters</button></div>` : ''}</div>`;
}

// ---------- money: store currency, or KRW when the toggle is on
function money(v, cur) {
  if (v == null) return '';
  cur = cur || 'USD';
  if (S.krw && S.rates && S.rates[cur] && S.rates.KRW) {
    const krw = Math.round(v / S.rates[cur] * S.rates.KRW / 100) * 100;
    return '₩' + krw.toLocaleString('ko-KR');
  }
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v); }
  catch { return v + ' ' + cur; }
}
const usdOf = (v, cur) => (cur || 'USD') === 'USD' ? v : (S.rates && S.rates[cur] ? v / S.rates[cur] : null);
const krwOf = usd => '₩' + (Math.round(usd * ((S.rates && S.rates.KRW) || 1380) / 100) * 100).toLocaleString('ko-KR');
const nowPrice = p => p.old ? p.new : p.price;

// ---------- Korea: what one product costs delivered, from the store's own terms
const limitOf = st => st.ships_from === 'US' ? 200 : 150;
const curOf = st => st.cart_currency || st.free_currency || st.fee_currency || 'USD';
const rateOf = c => ['Bags', 'Accessories'].includes(c) ? .08 : .13;
function taxOf(goodsUSD, shipUSD, rate, lim) {
  if (goodsUSD <= lim) return { duty: 0, vat: 0 };   // the limit is judged on the goods alone
  const base = goodsUSD + shipUSD;                    // customs value includes international shipping
  const duty = base * rate;
  return { duty, vat: (base + duty) * 0.10 };
}
// one product bought on its own: shipping by the store's free-shipping rule, duty by Korea's limit
function landed(st, price, cur, c) {
  const g = usdOf(price, cur);
  if (g == null || !S.rates?.KRW) return null;
  const thr = st.free === false || st.free_threshold == null ? null : usdOf(st.free_threshold, st.free_currency || 'USD');
  const fee = st.fee == null ? null : usdOf(st.fee, st.fee_currency || 'USD');
  const ship = thr != null && (thr === 0 || g >= thr) ? 0 : fee;   // null: the store does not publish it
  const rate = rateOf(c), noTax = st.duties === 'store';
  const t = noTax ? { duty: 0, vat: 0 } : taxOf(g, ship || 0, rate, limitOf(st));
  const cc = curOf(st);
  return { total: g + (ship || 0) + t.duty + t.vat, ship, taxed: !!t.duty, noTax, rate,
           cart: Math.round(cc === 'USD' ? g : g * (S.rates[cc] || 0)) };
}
function krLine(p) {
  const st = S.shipBy && S.shipBy.get(p.brand);
  if (!st || !S.rates) return '';
  if (st.ships_to_kr === false) return '<div class="kr mu">No direct shipping to Korea</div>';
  const e = landed(st, nowPrice(p), p.currency, p.c);
  if (!e) return '';
  const tag = e.noTax ? 'store pays duty' : e.taxed ? 'duty incl.' : 'duty-free';
  const q = new URLSearchParams({ b: p.brand, cart: e.cart, cat: e.rate });
  return `<a class="kr" href="#korea?${q}" title="Open the duty calculator with this product"><b>Korea ≈ ${krwOf(e.total)}</b> <span>${e.ship == null ? `+ shipping, ${tag}` : tag}</span></a>`;
}

// ---------- product card: the store link, then the Korea total that opens the calculator
function card(p) {
  let price = money(nowPrice(p), p.currency);
  if (p.old) price = `<s>${money(p.old, p.currency)}</s>${money(p.new, p.currency)}<span class="pct">-${p.pct}%</span>`;
  else if (p.compare && p.compare > p.price) {
    const pct = p.pct || Math.round((1 - p.price / p.compare) * 100);
    price = `<s>${money(p.compare, p.currency)}</s>${money(p.price, p.currency)}<span class="pct">-${pct}%</span>`;
  }
  const meta = p.detected_at ? `<div class="meta">Price cut ${when(p.detected_at)}</div>` : p.meta ? `<div class="meta">${esc(p.meta)}</div>` : '';
  return `<div class="card"><a class="card-a" href="${esc(p.url)}" target="_blank" rel="noopener">
    <div class="img">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.brand + ' ' + p.title)}" loading="lazy">` : ''}</div>
    <div class="body"><div class="brand no-tr">${esc(p.brand)}</div><div class="title no-tr">${esc(p.title)}</div>
    <div class="price">${price}</div>${meta}</div></a>${krLine(p)}</div>`;
}
const grid = (items, empty) => items.length ? items.map(card).join('') : emptyBox(empty);
// a long list shows PAGE_SIZE at a time
function pagedGrid(list, page, empty) {
  const t = TOOL[page];
  if (!list.length) return emptyBox(empty);
  const more = list.length > t.show
    ? `<button class="more" data-more="${page}">Show more · ${t.show.toLocaleString()} of ${list.length.toLocaleString()}</button>` : '';
  return `<div class="grid">${list.slice(0, t.show).map(card).join('')}</div>${more}`;
}

function chips(el, values, onPick, current = 'all') {
  el.innerHTML = values.map(([v, label]) =>
    `<button class="chip${v === current ? ' on' : ''}" data-f="${esc(v)}" aria-pressed="${v === current}">${esc(label)}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    el.querySelectorAll('.chip').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    onPick(b.dataset.f);
  };
}

// ---------- search, store and sort tools (built once, so typing keeps focus)
function initTools(page, brands, rerender) {
  const el = $(page === 'sale' ? 's-tools' : 'd-tools'), t = TOOL[page];
  const sorts = page === 'sale' ? [['pct', 'Biggest discount'], ['low', 'Lowest price']]
                                : [['new', 'Newest'], ['pct', 'Biggest discount'], ['low', 'Lowest price']];
  el.innerHTML = `<input type="search" class="t-q" placeholder="Search products or brands" aria-label="Search products or brands">
    <select class="t-brand" aria-label="Store"><option value="">All stores</option>${brands.map(b => `<option class="no-tr" value="${esc(b)}">${esc(b)}</option>`).join('')}</select>
    <select class="t-sort" aria-label="Sort">${sorts.map(([v, l]) => `<option value="${v}"${v === t.sort ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <button class="chip t-under" aria-pressed="false" title="Goods price under Korea's duty-free limit for that store ($200 from the US, $150 from elsewhere)">Under the duty-free limit</button>`;
  const go = () => {
    t.show = PAGE_SIZE;
    // a search or a store goes straight to the products, not the overview tiles
    if (t.q || t.brand) { if (page === 'sale' && S.saleB === 'summary') S.saleB = 'all'; if (page === 'drops' && S.dropF === 'summary') S.dropF = 'all'; }
    rerender();
  };
  let timer;
  el.querySelector('.t-q').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => { t.q = e.target.value.trim(); go(); }, 200); });
  el.querySelector('.t-brand').addEventListener('change', e => { t.brand = e.target.value; go(); });
  el.querySelector('.t-sort').addEventListener('change', e => { t.sort = e.target.value; go(); });
  el.querySelector('.t-under').addEventListener('click', e => {
    t.under = !t.under; e.currentTarget.classList.toggle('on', t.under); e.currentTarget.setAttribute('aria-pressed', t.under); go();
  });
}
function applyTools(items, page) {
  const t = TOOL[page];
  let xs = items;
  if (t.q) { const q = t.q.toLowerCase(); xs = xs.filter(i => `${i.brand} ${i.title}`.toLowerCase().includes(q)); }
  if (t.brand) xs = xs.filter(i => i.brand === t.brand);
  if (t.under) xs = xs.filter(i => {
    const st = S.shipBy && S.shipBy.get(i.brand), g = usdOf(nowPrice(i), i.currency);
    return g != null && g <= (st ? limitOf(st) : 150);
  });
  const usd = i => usdOf(nowPrice(i), i.currency) ?? Infinity;
  if (t.sort === 'low') xs = [...xs].sort((a, b) => usd(a) - usd(b));
  else if (t.sort === 'pct') xs = [...xs].sort((a, b) => b.pct - a.pct);
  else if (t.sort === 'new') xs = [...xs].sort((a, b) => (b.detected_at || '').localeCompare(a.detected_at || '') || b.pct - a.pct);
  return xs;
}

// ---------- overview step: each tab opens on a summary of every brand, products come one click later
// tiles: [{name, href, imgs, lines, tr}]; tr: translate the name (categories), otherwise it is a brand
function brandTiles(tiles, empty) {
  if (!tiles.length) return genderNote() + `<div style="margin-top:1.4rem">${emptyBox(empty)}</div>`;
  return genderNote() + `<div class="bt-grid">${tiles.map(t => `<a class="bt" href="${esc(t.href)}">
    <div class="bt-imgs${t.imgs.length < 3 ? ' one' : ''}">${(t.imgs.length < 3 ? [0] : [0, 1, 2]).map(i => `<div>${t.imgs[i] ? `<img src="${esc(i ? thumb(t.imgs[i]) : t.imgs[i])}" alt="" loading="lazy">` : ''}</div>`).join('')}</div>
    <div class="bt-name${t.tr ? '' : ' no-tr'}">${esc(t.name)}</div>${t.lines.filter(Boolean).map(l => `<div class="bt-line">${esc(l)}</div>`).join('')}</a>`).join('')}</div>`;
}
// the Women/Men switch is remembered across visits; say so wherever it hides products
function genderNote() {
  if (S.g === 'all') return '';
  return `<div class="g-note">${S.g === 'W' ? "Showing women's and unisex items only" : "Showing men's and unisex items only"} · <button class="linkbtn" data-g-all>Show everyone</button></div>`;
}
// Overview / All / <brand> chips above a page; picking one also cleans the address bar
function viewChips(el, page, current, allLabel, onPick) {
  const vals = [['summary', 'Overview'], ['all', allLabel]];
  if (current !== 'summary' && current !== 'all') vals.push([current, current]);
  chips(el, vals, f => { history.replaceState(null, '', f === 'summary' ? `#${page}` : `#${page}?b=${encodeURIComponent(f)}`); onPick(f); }, current);
  el.querySelectorAll('.chip').forEach(b => { if (!['summary', 'all'].includes(b.dataset.f)) b.classList.add('no-tr'); });
}
const imgsOf = items => items.filter(i => i.img).slice(0, 3).map(i => i.img);

// ---------- sale: by discount band, grouped by kind of product (not by store)
const BANDS = [['all', 'All discounts'], ['20', '20–29% off'], ['30', '30–49% off'], ['50', '50% off or more']];
const inBand = (pct, band) => band === 'all' || (band === '20' ? pct < 30 : band === '30' ? pct >= 30 && pct < 50 : pct >= 50);
// every sale item we keep, before any filter
const allSale = () => (S.sales?.brands || []).flatMap(b => b.top.map(t => ({ ...t, brand: b.brand, currency: b.currency })));
// filtered by gender, discount band, (from the home page's style tiles) store style, and the tools
function saleAll() {
  const style = new Set((S.sales?.brands || []).filter(b => !S.saleStyle || b.cat === S.saleStyle).map(b => b.brand));
  return applyTools(byGender(allSale()).filter(i => style.has(i.brand) && inBand(i.pct, S.saleBand || 'all')), 'sale');
}
const saleItems = () => gc(allSale()).sort((a, b) => b.pct - a.pct);   // the empty Price cuts page
function renderSale() {
  const v = S.saleB || 'summary';
  chips($('s-filter'), BANDS, f => { S.saleBand = f; TOOL.sale.show = PAGE_SIZE; renderSale(); }, S.saleBand || 'all');
  viewChips($('s-view'), 'sale', v, 'All discounted products', b => { S.saleB = b; TOOL.sale.show = PAGE_SIZE; renderSale(); });
  $('s-view').querySelectorAll('.chip').forEach(c => c.classList.remove('no-tr'));
  const styleName = Object.fromEntries(STYLES)[S.saleStyle];
  $('s-style').innerHTML = styleName ? `<button class="chip on" id="s-style-x" aria-label="Remove the ${esc(styleName)} filter">${esc(styleName)} stores only ✕</button>` : '';
  if (styleName) $('s-style-x').onclick = () => { S.saleStyle = ''; history.replaceState(null, '', '#sale'); renderSale(); };
  const items = saleAll();
  if (v === 'summary') {
    const groups = [...CATS, 'Other'].map(c => [c, items.filter(i => (i.c || 'Other') === c)]).filter(([, xs]) => xs.length);
    $('s-body').innerHTML = brandTiles(groups.map(([c, xs]) => ({
      name: c, tr: true, href: `#sale?b=${c}`, imgs: imgsOf(xs),
      lines: [`${xs.length.toLocaleString()} items`, `Up to ${Math.max(...xs.map(x => x.pct))}% off`],
    })), 'Nothing on sale in this filter.');
    return;
  }
  const list = v === 'all' ? items : items.filter(i => (i.c || 'Other') === v);
  $('s-body').innerHTML = `<div class="section"><div class="section-h"><h2>${esc(v === 'all' ? 'All discounted products' : v)}</h2>
    <span class="bt-line">${list.length.toLocaleString()} items</span></div>
    ${pagedGrid(list, 'sale', 'Nothing on sale in this filter.')}</div>`;
}

// ---------- price cuts (main feature)
function renderDrops(f = S.dropF || 'summary') {
  const d = S.drops;
  S.dropF = f;
  viewChips($('d-filter'), 'drops', f, 'All price cuts', x => { TOOL.drops.show = PAGE_SIZE; renderDrops(x); });
  const all = applyTools(gc(d.items), 'drops');
  if (!d.items.length) {
    const meanwhile = saleItems().slice(0, 12);
    $('d-body').innerHTML = `
      <div class="empty">
        <b>No price cuts in the last 7 days yet.</b><br>
        ${d.products_tracked.toLocaleString()} products are compared every 3 hours. Price tracking started ${day(d.tracking_since)}, and the last check was ${when(d.fetched_at)}. A price cut appears here as soon as any of these products gets 5% cheaper.
        <div class="small">Price cuts cluster around big sale events such as Black Friday, end-of-season sales and holiday promotions.</div>
      </div>
      ${meanwhile.length ? `<div class="section"><div class="section-h"><h2>Already marked down</h2><a href="#sale">Sale</a></div>
        <div class="grid">${meanwhile.map(card).join('')}</div></div>` : ''}`;
    return;
  }
  if (f === 'summary') {
    const by = {};
    all.forEach(x => (by[x.brand] = by[x.brand] || []).push(x));
    const tiles = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([name, xs]) => ({
      name, href: `#drops?b=${encodeURIComponent(name)}`, imgs: imgsOf(xs),
      lines: [`${xs.length} price cut${xs.length > 1 ? 's' : ''}`, `Up to ${Math.max(...xs.map(x => x.pct))}% cheaper`],
    }));
    $('d-body').innerHTML = brandTiles(tiles, 'No price cuts in this filter.') + (tiles.length && tiles.length < 6
      ? `<div class="section"><div class="section-h"><h2>All price cuts</h2></div>${pagedGrid(all, 'drops', '')}</div>` : '');
    return;
  }
  const list = f === 'all' ? all : all.filter(x => x.brand === f);
  $('d-body').innerHTML = `<div style="margin-top:1.4rem">${pagedGrid(list, 'drops', 'No price cuts in this filter.')}</div>`;
}

// ---------- new in
function renderNew(f = S.newF || 'summary') {
  S.newF = f;
  viewChips($('n-filter'), 'new', f, 'All products', renderNew);
  const withMeta = b => gc(b.items).map(i => ({ ...i, brand: b.brand, currency: b.currency }));
  const blocks = (S.arrivals.brands || []).filter(b => withMeta(b).length && (['summary', 'all'].includes(f) || b.brand === f));
  if (!blocks.length) { $('n-body').innerHTML = genderNote() + `<div style="margin-top:1.4rem">${emptyBox('Nothing new in this filter right now.')}</div>`; return; }
  if (f === 'summary') {
    const style = Object.fromEntries(STYLES);
    $('n-body').innerHTML = brandTiles(blocks.map(b => ({
      name: b.brand, href: `#new?b=${encodeURIComponent(b.brand)}`, imgs: imgsOf(withMeta(b)),
      lines: [`${withMeta(b).length} new`, style[b.cat] || ''],
    })), 'Nothing new in this filter right now.');
    return;
  }
  if (f !== 'all') {
    const b = blocks[0];
    $('n-body').innerHTML = `<div class="section"><div class="section-h"><h2 class="no-tr">${esc(b.brand)}</h2>
      <a href="${esc(b.collection)}" target="_blank" rel="noopener">Open on ${esc(b.domain.replace('www.', ''))}</a></div>
      <div class="grid">${withMeta(b).map(card).join('')}</div></div>`;
    return;
  }
  $('n-body').innerHTML = blocks.map(b => `
    <div class="brand-row"><div class="section-h"><h2 class="no-tr">${esc(b.brand)}</h2>
      <a href="#new?b=${encodeURIComponent(b.brand)}">View all</a></div>
      <div class="row">${withMeta(b).map(card).join('')}</div></div>`).join('');
}

// ---------- news
function newsRows(list) {
  return list.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener"${a.img ? ' class="has-img"' : ''}>
    <div class="when">${day(a.date)}<br>${esc(a.source)}</div>
    <div><div class="ttl">${esc(a.title)}</div>${a.brands.map(b => `<span class="tag">${esc(b)}</span>`).join('')}</div>
    ${a.img ? `<img class="th" src="${esc(a.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
    <div class="side">Read ↗</div></a>`).join('');
}
function renderNews(f = S.newsF) {
  S.newsF = f;
  const all = S.news.articles || [];
  const list = f === 'all' ? all : f === 'brands' ? all.filter(a => a.brands.length) : all.filter(a => a.topics.includes(f));
  $('w-list').innerHTML = newsRows(list) || '<div class="empty">No headlines in this filter right now.</div>';
}

// ---------- drops: Supreme / Palace droplists, US streetwear and luxury collab news
// community categories come as slugs ("tops-sweaters"): keep the last part, capitalized
const catLabel = c => { const t = String(c || '').split('-').pop().trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
const relCard = (b, i) => ({ ...i, brand: i.brand || b.brand, currency: i.currency || b.currency || 'USD',
  meta: [catLabel(i.category), i.votes ? `${i.votes.toLocaleString()} votes` : ''].filter(Boolean).join(' · ') });
const relDay = d => day(d.length > 10 ? d : d + 'T12:00:00');
// the US streetwear stores we track, as one list: their newest products, taken in turn from each store
function streetLists() {
  const a = S.arrivals;
  if (!a) return [];
  const bs = a.brands.filter(b => b.cat === 'street' && b.items.length);
  if (!bs.length) return [];
  const rows = bs.map(b => b.items.map(i => ({ ...i, brand: b.brand, currency: b.currency, category: i.c && i.c !== 'Other' ? i.c : (i.type || '') })));
  const items = [];
  for (let k = 0; rows.some(r => r[k]); k++) rows.forEach(r => r[k] && items.push(r[k]));
  return [{ brand: 'US streetwear', stores: bs.length, street: true,
            weeks: [{ date: a.fetched_at, season: 'Newest from the stores', week: null, url: '#new', items }] }];
}
const luxNews = () => (S.news?.articles || []).filter(a => a.topics.includes('luxury'));
function renderReleases() {
  const all = S.relAll || [];
  if (!all.length) return;
  relWeekChips();
  if (S.relBrand === 'summary') {
    $('r-sync').textContent = S.releases ? `Supreme and Palace lists checked ${when(S.releases.brands.map(b => b.checked || S.releases.fetched_at).sort()[0])}` : '';
    $('r-src').textContent = '';
    $('r-body').innerHTML = brandTiles(all.map(b => {
      const w = b.weeks[0];
      return { name: b.brand, tr: b.street, href: `#releases?b=${encodeURIComponent(b.brand)}`, imgs: imgsOf(w.items),
               lines: b.street ? [`${w.items.length} newest products`, `${b.stores} stores`] : [`${w.season} week ${w.week} · ${relDay(w.date)}`, `${w.items.length} items`] };
    }), 'Supreme and Palace lists not available right now.');
    return;
  }
  const b = all.find(x => x.brand === S.relBrand) || all[0];
  const w = b.weeks[S.relWeek] || b.weeks[0];
  // the check time and source of the list picked above, not of every list at once
  const checked = b.street ? S.arrivals?.fetched_at : (b.checked || S.releases?.fetched_at);
  $('r-sync').textContent = checked ? `${b.brand} checked ${when(checked)}` : '';
  $('r-src').textContent = b.street
    ? `Newest products from ${b.stores} US streetwear stores · checked every 3 hours`
    : `Droplist from ${b.source} · US retail prices · ranked by community votes`;
  $('r-body').innerHTML = b.street
    ? `<div class="section-h"><h2>US streetwear · Newest from the stores</h2><a href="#new">All new in</a></div>
       <div class="grid">${w.items.slice(0, 96).map(i => card(relCard(b, i))).join('')}</div>
       <p class="note" style="border:none">Straight from the brands' own stores, checked every 3 hours. Each card shows the Korea total where the store ships to Korea.</p>`
    : `<div class="section-h"><h2>${esc(b.brand)} · ${esc(w.season)}${w.week ? ` week ${w.week}` : ''} · ${relDay(w.date)}</h2>
       <a href="${esc(w.url)}" target="_blank" rel="noopener">Full droplist on ${esc(b.source)}</a></div>
       <div class="grid">${w.items.map(i => card(relCard(b, i))).join('')}</div>
       <p class="note" style="border:none">Release on ${esc(b.shop.replace('https://', ''))}. Items and prices come from the community list before the drop and can change on the day.</p>`;
}
function renderLux(f = S.luxF || 'all') {
  S.luxF = f;
  const list = luxNews().filter(a => f === 'all' || a.brands.includes(f));
  $('r-lux-list').innerHTML = newsRows(list) || '<div class="empty">No luxury collab headlines in the last two weeks.</div>';
}
function initReleases() {
  const r = S.releases;
  S.relAll = [...(r?.brands || []), ...streetLists()];
  if (!S.relAll.length) return;
  S.relBrand = S.relBrand || 'summary'; S.relWeek = 0;
  chips($('r-brand'), [['summary', 'Overview'], ...S.relAll.map(b => [b.brand, b.brand])], f => {
    history.replaceState(null, '', f === 'summary' ? '#releases' : `#releases?b=${encodeURIComponent(f)}`);
    S.relBrand = f; S.relWeek = 0; renderReleases();
  }, S.relBrand);
  $('r-brand').querySelectorAll('.chip').forEach(c => { if (!['summary', 'US streetwear'].includes(c.dataset.f)) c.classList.add('no-tr'); });
  $('r-items').textContent = (r?.brands || []).reduce((n, b) => n + (b.weeks[0]?.items.length || 0), 0);
  $('r-street').textContent = S.relAll.filter(b => b.street).reduce((n, b) => n + b.stores, 0);
  renderReleases();
}

function relWeekChips() {
  const b = (S.relAll || []).find(x => x.brand === S.relBrand);
  document.querySelectorAll('#r-brand .chip').forEach(x => x.classList.toggle('on', x.dataset.f === S.relBrand));
  if (!b || b.weeks.length < 2) { $('r-week').innerHTML = ''; return; }
  chips($('r-week'), b.weeks.map((w, k) => [String(k), `${k === 0 ? 'Latest' : 'Previous'} · ${relDay(w.date)}`]),
    f => { S.relWeek = +f; renderReleases(); }, String(S.relWeek || 0));
}

// ---------- home: a store front with ways in by gender, category, style and brand
const STYLES = [['designer', 'Designer'], ['street', 'Street'], ['american', 'American'], ['scandi', 'Scandi'],
                ['french', 'French'], ['active', 'Active'], ['multi', 'Multi-brand']];
const allNew = () => (S.arrivals?.brands || []).flatMap(b => b.items.map(i => ({ ...i, brand: b.brand, currency: b.currency })));
const oneEach = (items, key = 'brand') => {   // first item of each brand, then the rest
  const seen = new Set(), a = [], b = [];
  items.forEach(i => (seen.has(i[key]) ? b : (seen.add(i[key]), a)).push(i));
  return [...a, ...b];
};
// the home page follows the Women/Men switch but never the category picked on another page
function renderHome() {
  const s = S.sales, d = S.drops, a = S.arrivals;
  if (s) {
    $('t-sale').textContent = s.brands.reduce((n, b) => n + b.on_sale, 0).toLocaleString();
    $('home-sync').textContent = `Checked ${when(s.fetched_at)} · ${s.brands.reduce((n, b) => n + b.checked, 0).toLocaleString()} products in ${s.brands.length} stores`;
    // sale by style: one tile per store group, pictured with its deepest markdown; a group with nothing on sale is not a link
    $('home-styles').innerHTML = STYLES.map(([k, label]) => {
      const bs = s.brands.filter(b => b.cat === k);
      if (!bs.length) return '';
      const top = bs.flatMap(b => b.top).filter(t => t.img).sort((x, y) => y.pct - x.pct)[0];
      const n = bs.reduce((m, b) => m + b.on_sale, 0);
      const inner = `<div class="h-style-img">${top ? `<img src="${esc(thumb(top.img))}" alt="" loading="lazy">` : ''}</div>
        <div class="h-style-txt"><b>${label}</b><span>${n ? `${n.toLocaleString()} on sale · up to ${Math.max(...bs.map(b => b.max_pct))}% off` : 'No markdowns right now'}</span>
        <span class="h-style-brands no-tr">${bs.map(b => esc(b.brand)).join(', ')}</span></div>`;
      return n ? `<a class="h-style" href="#sale?f=${k}">${inner}</a>` : `<div class="h-style off">${inner}</div>`;
    }).join('');
    // brands A to Z
    const names = [...new Set(s.brands.map(b => b.brand))].sort((x, y) => x.localeCompare(y, 'en', { sensitivity: 'base' }));
    const groups = {};
    names.forEach(n => { const k = /[a-z]/i.test(n[0]) ? n[0].toUpperCase() : '#'; (groups[k] = groups[k] || []).push(n); });
    $('home-az').innerHTML = Object.keys(groups).sort().map(k => `<div class="h-az-g"><b>${k}</b>${groups[k].map(n =>
      `<a class="no-tr" href="#new?b=${encodeURIComponent(n)}">${esc(n)}</a>`).join('')}</div>`).join('');
  }
  if (d) {
    $('t-drops').textContent = (d.total ?? d.items.length).toLocaleString();
    const list = oneEach(byGender(d.items)).slice(0, 4);
    $('home-drops').innerHTML = d.items.length
      ? (list.length ? `<div class="grid h-four">${list.map(card).join('')}</div>` : emptyBox('No price cuts in this filter.'))
      : `<div class="empty"><b>No price cuts yet.</b> ${d.products_tracked.toLocaleString()} products are compared every 3 hours; price cuts show up here first.</div>`;
  }
  if (a) {
    const items = allNew();
    $('t-new').textContent = items.length.toLocaleString();
    // gender panels: two pictures each, from different stores
    for (const g of ['W', 'M']) {
      const pics = oneEach(items.filter(i => i.g === g && i.img)).slice(0, 2);
      $(g === 'W' ? 'h-w' : 'h-m').innerHTML = pics.map(p => `<img src="${esc(p.img)}" alt="${esc(p.brand + ' ' + p.title)}">`).join('');
    }
    // categories: picture from a new arrival in that category, counts new + on sale
    const sale = byGender(allSale());
    $('home-cats').innerHTML = CATS.map(c => {
      const inCat = byGender(items).filter(i => i.c === c);
      const p = oneEach(inCat.filter(i => i.img))[0];
      const onSale = sale.filter(i => i.c === c).length;
      if (!inCat.length && !onSale) return '';
      return `<a class="h-cat" href="#new?c=${c}"><div class="h-cat-img">${p ? `<img src="${esc(p.img)}" alt="${esc(c)}" loading="lazy">` : ''}</div>
        <b>${c}</b><span>${inCat.length} new${onSale ? ` · ${onSale} on sale` : ''}</span></a>`;
    }).join('');
  }
  if (S.news) $('home-lux').innerHTML = newsRows(luxNews().slice(0, 4)) || '<div class="empty">No luxury collab headlines right now.</div>';
  if (S.releases) {   // the two most-voted items of each brand's latest list
    const out = S.releases.brands.flatMap(b => (b.weeks[0]?.items || []).slice(0, 2).map(i => relCard(b, i)));
    $('home-rel').innerHTML = out.map(card).join('') || '<div class="empty">No droplists loaded.</div>';
  }
  const iss = S.wkIdx?.issues?.[0];
  $('home-mag').innerHTML = iss ? `<div class="h-mag-cover">${iss.cover ? `<img src="${esc(iss.cover)}" alt="SHOPIQ Weekly cover" loading="lazy">` : ''}
      <div class="h-mag-mast no-tr">SHOPIQ <em>Weekly</em></div><span class="h-mag-no">No. ${iss.number || 1}</span></div>
    <div class="h-mag-txt"><span class="m-kicker">The magazine · ${day(iss.date + 'T00:00:00')}</span><b>${esc(iss.headline)}</b><span class="h-mag-cta">Read the issue →</span></div>`
    : `<div class="h-mag-txt"><span class="m-kicker">The magazine</span><b>SHOPIQ Weekly comes out every Monday.</b></div>`;
}

// ---------- weekly: one issue laid out like a magazine
const srcLinks = s => s.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.source)} ↗</a>`).join(' · ');
const pic = (src, cls = '', alt = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
// a product and its other colours count as one ("Sweatpants in Blue", "Sweatpants in Black")
const baseTitle = t => String(t).toLowerCase().split(/\s[-|–]\s|\sin\s/)[0].trim();
async function showIssue(date) {
  S.issue = date;
  let w;
  try { w = await getJSON(`data/weekly/${date}.json`); } catch { $('wk-sync').textContent = 'Could not load this issue.'; return; }
  // issues written before stories carried a picture: borrow it from the news data by link
  const imgByUrl = new Map((S.news?.articles || []).filter(a => a.img).map(a => [a.url, a.img]));
  const storyImg = s => s.img || s.links.map(l => imgByUrl.get(l.url)).find(Boolean) || '';
  const [lead, ...rest] = w.stories;

  // cover: a story picture (the lead's first), or the week's biggest price cut (credited as such)
  $('wk-no').textContent = `No. ${w.number || 1}`;
  $('wk-eyebrow').textContent = `${day(w.from)} – ${day(w.to)}`;
  $('wk-headline').textContent = w.headline;
  $('wk-lines').innerHTML = w.stories.slice(0, 5).map(s =>
    `<li><span>${esc(s.section || 'News')}</span>${esc(s.cover_line || s.title)}</li>`).join('');
  const coverStory = w.stories.find(s => storyImg(s));
  const coverProduct = (w.drops || []).find(p => p.img) || (w.best || []).find(p => p.img);
  const coverImg = coverStory ? storyImg(coverStory) : coverProduct?.img || '';
  $('wk-cover').innerHTML = coverImg ? pic(coverImg, '', 'Cover') + `<figcaption>${coverStory
    ? `Cover story: ${esc(coverStory.title)}`
    : `On the cover: ${esc(coverProduct.brand)} ${esc(coverProduct.title)}, ${coverProduct.pct}% cheaper this week`}</figcaption>` : '';

  $('wk-sync').textContent = `Published ${when(w.generated_at)}`;
  $('wk-model').textContent = w.model ? `Stories picked and summarized by Claude (${w.model}) from headlines only` : 'Headlines only (no AI summary this week)';
  $('wk-intro').textContent = w.intro || 'The most relevant headlines of the week, with price cuts and sales from the stores SHOPIQ follows.';
  $('wk-toc').innerHTML = w.stories.map((s, i) => `<li><b>${String(i + 1).padStart(2, '0')}</b><span>${esc(s.section || 'News')}</span>${esc(s.title)}</li>`).join('');

  // lead story: big picture, drop cap, the "why" as a pull quote
  $('wk-lead').innerHTML = lead ? `
    ${storyImg(lead) ? `<figure class="m-lead-img">${pic(storyImg(lead), '', lead.title)}</figure>` : ''}
    <div class="m-lead-text${storyImg(lead) ? '' : ' wide'}">
      <div class="m-kicker">01 · ${esc(lead.section || 'Cover story')}</div>
      <h2>${esc(lead.title)}</h2>
      ${lead.summary ? `<p class="m-drop">${esc(lead.summary)}</p>` : ''}
      ${lead.why ? `<blockquote>${esc(lead.why)}</blockquote>` : ''}
      <div class="m-src">${srcLinks(lead)}</div>
    </div>` : '';
  $('wk-stories').innerHTML = rest.map((s, i) => `<article class="m-story">
    ${pic(storyImg(s), 'm-story-img', s.title)}
    <div class="m-kicker">${String(i + 2).padStart(2, '0')} · ${esc(s.section || 'News')}</div>
    <h3>${esc(s.title)}</h3>${s.summary ? `<p>${esc(s.summary)}</p>` : ''}
    ${s.why ? `<p class="m-why">${esc(s.why)}</p>` : ''}
    <div class="m-src">${srcLinks(s)}</div></article>`).join('');

  // The Edit: one product per brand, and never the cover product or another colour of it
  const seen = new Set(), seenT = new Set(coverStory || !coverProduct ? [] : [baseTitle(coverProduct.title)]), edit = [], others = [];
  (w.drops || []).forEach(p => {
    const t = baseTitle(p.title);
    if (seenT.has(t)) return;
    seenT.add(t);
    (seen.has(p.brand) ? others : (seen.add(p.brand), edit)).push(p);
  });
  $('wk-drop-grid').innerHTML = grid([...edit, ...others], 'No price cuts this week.');

  // drops page: frozen into the issue, so older issues have none
  const rel = w.releases || [], lux = w.luxury || [];
  $('wk-drops-sec').hidden = !rel.length && !lux.length;
  $('wk-rel').innerHTML = rel.map(r => `<div class="m-kicker">${esc(r.brand)} · ${relDay(r.date)} <a href="${esc(r.url)}" target="_blank" rel="noopener">list ↗</a></div>
    <div class="m-rel">${r.items.map(i => card({ ...i, brand: r.brand, currency: 'USD', meta: i.votes ? `${i.votes} votes` : '' })).join('')}</div>`).join('');
  $('wk-lux').innerHTML = newsRows(lux.map(a => ({ ...a, brands: a.brands || [] }))) || '<div class="empty">No luxury collab headlines that week.</div>';

  $('wk-heads').textContent = w.counts.headlines.toLocaleString();
  $('wk-drops').textContent = w.counts.drops.toLocaleString();
  $('wk-moves-n').textContent = w.sale_moves.length;
  $('wk-moves').innerHTML = w.sale_moves.length ? w.sale_moves.map(m => `<a href="#sale">
    <div class="when no-tr">${esc(m.brand)}</div>
    <div class="ttl">${m.change > 0 ? `Sale grew: <b class="up">+${m.change}</b> items` : `Sale shrank: <b class="down">${m.change}</b> items`} <span style="color:var(--mu)">(${m.was} → ${m.now} items 20%+ off)</span></div>
    <div class="side">Sale →</div></a>`).join('') : '<div class="empty">No big changes in sale size this week.</div>';
  // deepest discounts: one per product, not every colour of it
  const bestSeen = new Set();
  $('wk-best').innerHTML = grid((w.best || []).filter(p => { const t = p.brand + baseTitle(p.title); return !bestSeen.has(t) && bestSeen.add(t); }), 'No sale data.');
  document.querySelectorAll('#wk-issues .m-back-item').forEach(a => a.classList.toggle('on', a.dataset.date === date));
}
function initIssues(idx) {
  $('wk-issues').innerHTML = idx.issues.map(i => `<a class="m-back-item" href="#weekly" data-date="${esc(i.date)}">
    <div class="m-back-cover">${pic(i.cover, '', 'Cover')}<span>No. ${i.number || ''}</span></div>
    <div class="m-back-date">${day(i.date + 'T00:00:00')}</div><div class="m-back-hl">${esc(i.headline)}</div></a>`).join('');
  $('wk-issues').onclick = e => { const a = e.target.closest('.m-back-item'); if (!a) return; showIssue(a.dataset.date); window.scrollTo(0, 0); };
  showIssue(idx.issues[0].date);
}

// ---------- korea cost: any store through a forwarder
const errBox = msg => `<div class="err" role="alert">${msg}</div>`;
function calc() {
  const box = $('c-result');
  const raw = $('c-price').value;
  if (raw === '') { box.hidden = true; return; }
  box.hidden = false;
  const price = +raw, disc = $('c-disc').value === '' ? 0 : +$('c-disc').value;
  const wt = $('c-wt').value === '' ? 0.5 : +$('c-wt').value;
  if (!(price > 0)) { box.innerHTML = errBox('Enter a price above 0.'); return; }
  if (!(disc >= 0 && disc <= 90)) { box.innerHTML = errBox('Enter a discount from 0 to 90%.'); return; }
  if (!(wt > 0)) { box.innerHTML = errBox('Enter a weight above 0.'); return; }
  const cur = $('c-cur').value;
  const priceUSD = usdOf(price, cur);
  if (priceUSD == null) { box.innerHTML = errBox('Exchange rate unavailable'); return; }
  const rate = +$('c-cat').value, threshold = +$('c-from').value;
  const [base, perLb] = $('c-fwd').value.split(',').map(Number);
  const sale = priceUSD * (1 - disc / 100);
  const ship = base || perLb ? base + perLb * wt : 0;
  const { duty, vat } = taxOf(sale, ship, rate, threshold);   // same rule as the store calculator above
  const total = sale + duty + vat + ship;
  const krw = (S.rates?.KRW) || 1380;
  const row = (k, v, cls = '') => `<div class="${cls}"><span>${k}</span><span>${v}</span></div>`;
  box.innerHTML =
    (disc ? row('Sale price', `$${sale.toFixed(2)} <s style="color:var(--mu)">$${priceUSD.toFixed(2)}</s>`) : row('Price', `$${priceUSD.toFixed(2)}`)) +
    (ship ? row('Forwarding', `$${ship.toFixed(2)}`) : '') +
    row(`Customs duty (${Math.round(rate * 100)}%)`, duty ? `$${duty.toFixed(2)}` : `<span class="free">$0 · under $${threshold}</span>`) +
    (vat ? row('VAT (10%)', `$${vat.toFixed(2)}`) : '') +
    row('Total', `₩${Math.round(total * krw).toLocaleString('ko-KR')}`, 'total') +
    `<div class="fx"><span>$${total.toFixed(2)} at ₩${Math.round(krw).toLocaleString('ko-KR')}/USD</span></div>`;
}

// ---------- duty calculator by store (direct shipping to Korea)
function fmtCur(v, cur) {
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v); }
  catch { return v + ' ' + cur; }
}

function dutyStatus(st) {
  if (st.ships_to_kr === false) return ['mu', 'Does not ship to Korea'];
  if (st.duties === 'store') return ['good', 'Free shipping, store pays Korean duty'];
  if (st.free === false) return ['mu', 'No free shipping to Korea'];
  if (st.free_threshold == null) return ['mu', 'No free shipping amount published'];
  if (st.free_threshold === 0) return ['good', 'Always free shipping'];
  const thr = usdOf(st.free_threshold, curOf(st));
  if (thr == null) return ['mu', 'Exchange rate unavailable'];
  const lim = limitOf(st);
  return thr > lim
    ? ['bad', `Free shipping only above the duty-free limit (+$${Math.round(thr - lim)})`]
    : ['good', 'Free shipping within the duty-free limit'];
}

// stores with a rule worth knowing first; the rest folded away
function renderDutyTable() {
  const o = { bad: 0, good: 1, mu: 2 };
  const rows = [...S.ship.stores].sort((a, b) => o[dutyStatus(a)[0]] - o[dutyStatus(b)[0]] || a.brand.localeCompare(b.brand));
  const row = st => {
    const [cls, txt] = dutyStatus(st);
    const tc = st.free_currency || 'USD';
    const conv = tc !== 'USD' && st.free_threshold && usdOf(st.free_threshold, tc) ? ` <span class="m">≈ $${Math.round(usdOf(st.free_threshold, tc))}</span>` : '';
    const thr = st.free === false ? 'None' : st.free_threshold == null ? '–' : st.free_threshold === 0 ? 'Always' : `from ${fmtCur(st.free_threshold, tc)}${conv}`;
    const fee = st.fee ? `<div class="m">${st.free_threshold ? 'otherwise ' : ''}${fmtCur(st.fee, st.fee_currency || 'USD')}${st.fee_estimate ? ' (checkout quote)' : ''}</div>` : '';
    const src = st.source ? `<a class="m" href="${esc(st.source)}" target="_blank" rel="noopener">source ↗</a>` : '';
    return `<div class="trap-row"><span class="b"><span class="no-tr">${esc(st.brand)}</span><div class="m">checked ${esc(st.checked || S.ship.checked)}${st.duties === 'ddp' ? ' · duty paid at checkout' : st.duties === 'store' ? ' · store pays duty' : st.duties === 'ddu' ? ' · duty paid on delivery' : ''}</div></span>
      <span>${esc(st.ships_from_label || st.ships_from || '–')}</span><span>${thr}${fee}</span><span>$${limitOf(st)}</span>
      <span><span class="badge ${cls}">${esc(txt)}</span> ${src}${st.note ? `<div class="m">${esc(st.note)}</div>` : ''}</span></div>`;
  };
  const head = `<div class="trap-row h"><span>Store</span><span>Ships from</span><span>Free shipping to Korea</span><span>Duty-free limit</span><span>Note</span></div>`;
  const key = rows.filter(st => dutyStatus(st)[0] !== 'mu'), rest = rows.filter(st => dutyStatus(st)[0] === 'mu');
  $('t-table').innerHTML = head + key.map(row).join('') + (rest.length
    ? `<details class="trap-more"><summary>${rest.length} more stores: no free-shipping amount, or no shipping to Korea</summary>${rest.map(row).join('')}</details>` : '');
}

function dutyCalc() {
  const box = $('t-result');
  const st = S.ship && S.ship.stores.find(x => x.brand === $('t-brand').value);
  if (!st) { box.hidden = true; return; }
  const cur = curOf(st);
  $('t-cart-l').textContent = `Your cart (${cur})`;
  const raw = $('t-cart').value, cart = +raw;
  if (raw === '') { box.hidden = true; return; }
  box.hidden = false;
  if (!(cart > 0)) { box.innerHTML = errBox('Enter a cart amount above 0.'); return; }
  const rate = +$('t-cat').value, lim = limitOf(st);
  const thrUSD = st.free === false || st.free_threshold == null ? null : usdOf(st.free_threshold, st.free_currency || 'USD');
  const thr = thrUSD == null ? null : (cur === 'USD' ? thrUSD : thrUSD * S.rates[cur]);
  const feeUSD = st.fee == null ? null : usdOf(st.fee, st.fee_currency || 'USD');
  const noTax = st.duties === 'store';
  const opt = (goods, ship) => {
    const g = usdOf(goods, cur), s = ship || 0, t = noTax ? { duty: 0, vat: 0 } : taxOf(g, s, rate, lim);
    return { g, s, ...t, total: g + s + t.duty + t.vat };
  };
  const rows = (o, shipLabel) =>
    `<div><span>Goods</span><span>${krwOf(o.g)}</span></div>` +
    `<div><span>Shipping</span><span>${shipLabel}</span></div>` +
    `<div><span>Duty (${Math.round(rate * 100)}%)</span><span>${o.duty ? krwOf(o.duty) : '<span class="free">₩0 · under $' + lim + '</span>'}</span></div>` +
    (o.vat ? `<div><span>VAT (10%)</span><span>${krwOf(o.vat)}</span></div>` : '') +
    `<div class="tot"><span>Total</span><span>${krwOf(o.total)}</span></div>`;
  const ddp = (st.duties === 'ddp' ? ' This store charges duty and VAT at checkout, so they appear in the checkout total.' : '') +
    (st.fee_estimate ? ' The shipping fee is the rate the store quoted for Seoul on ' + esc(S.ship.checked) + '.' : '') +
    (st.ships_from ? '' : ' Shipping origin is not stated, so the stricter $150 limit is used.');
  const freeNow = thr != null && (thr === 0 || cart >= thr);

  // no top-up option to compare: just the duty calculation
  if (freeNow || thr == null || feeUSD == null) {
    const a = opt(cart, freeNow ? 0 : (feeUSD || 0));
    const shipLabel = freeNow ? 'Free' : feeUSD != null ? krwOf(feeUSD) : 'not published';
    box.innerHTML = `<div class="opt win" style="grid-column:1/-1"><h4>Your order</h4>${rows(a, shipLabel)}</div>
      <div class="verdict">${noTax ? 'This store ships free and pays Korean duty and VAT itself.' : a.duty ? `Over the $${lim} duty-free limit, so duty and VAT apply to the whole order.` : `Under the $${lim} duty-free limit: no duty or VAT.`}${ddp}</div>`;
    return;
  }

  const a = opt(cart, feeUSD), b = opt(thr, 0);
  const extraGoods = b.g - a.g, extraTax = (b.duty + b.vat) - (a.duty + a.vat);
  let verdict, winA;
  if (!a.duty && b.duty) {
    winA = extraTax > feeUSD;
    verdict = winA
      ? `<b>Paying the shipping costs less.</b> Topping up to ${fmtCur(thr, cur)} passes the $${lim} limit: ${krwOf(extraTax)} of duty and VAT to save ${krwOf(feeUSD)} of shipping, plus ${krwOf(extraGoods)} of extra goods.`
      : `Topping up passes the $${lim} limit, but the duty and VAT (${krwOf(extraTax)}) are less than the ${krwOf(feeUSD)} shipping fee.`;
  } else if (!b.duty) {
    winA = false;
    verdict = `${fmtCur(thr, cur)} is still under the $${lim} limit, so topping up only saves shipping (${krwOf(feeUSD)}) if you want ${krwOf(extraGoods)} more anyway.`;
  } else {
    winA = extraTax > feeUSD;
    verdict = `The cart is already over the $${lim} limit, so duty applies either way. Topping up saves ${krwOf(feeUSD)} of shipping and adds ${krwOf(extraTax)} of duty and VAT on the extra goods.`;
  }
  box.innerHTML = `<div class="opt${winA ? ' win' : ''}"><h4>Your cart + shipping</h4>${rows(a, krwOf(feeUSD))}</div>
    <div class="opt${winA ? '' : ' win'}"><h4>Topped up to ${fmtCur(thr, cur)} (free shipping)</h4>${rows(b, 'Free')}</div>
    <div class="verdict">${verdict}${ddp}</div>`;
}

// a card's Korea line opens this calculator filled in: #korea?b=Madhappy&cart=180&cat=0.13
function applyKoreaPrefill() {
  const p = S.korPre;
  if (!p || !S.ship || !$('t-brand').options.length) return;
  S.korPre = null;
  if ([...$('t-brand').options].some(o => o.value === p.b)) $('t-brand').value = p.b;
  if (p.cart) $('t-cart').value = p.cart;
  const opt = [...$('t-cat').options].find(o => +o.value === +p.cat);
  if (opt) $('t-cat').value = opt.value;
  dutyCalc();
  requestAnimationFrame(() => $('duty').scrollIntoView({ block: 'start' }));
}

function initDuty() {
  if (!S.ship) return;
  const list = S.ship.stores.filter(x => x.ships_to_kr !== false).map(x => x.brand).sort();
  $('t-brand').innerHTML = list.map(b => `<option class="no-tr">${esc(b)}</option>`).join('');
  ['t-brand', 't-cart', 't-cat'].forEach(id => $(id).addEventListener('input', dutyCalc));
  renderDutyTable();
  applyKoreaPrefill();
}

// ---------- routing
const PAGES = ['home', 'drops', 'new', 'sale', 'releases', 'news', 'weekly', 'korea', 'about'];
const MORE_PAGES = ['drops', 'releases', 'news', 'korea', 'about'];   // behind "More" on phones
function route() {
  const [hash, query] = location.hash.slice(1).split('?');
  const id = PAGES.includes(hash) ? hash : 'home';
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'pg-' + id));
  document.querySelectorAll('[data-page]').forEach(a => {
    const on = a.dataset.page === id;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('more-btn').classList.toggle('on', MORE_PAGES.includes(id));
  closeMore();
  window.scrollTo(0, 0);
  if (query) applyParams(id, new URLSearchParams(query));
  else if (S.sales || S.arrivals) {   // a plain tab link opens that tab's overview, without filters from another page
    if (id === 'new') S.newF = 'summary';
    if (id === 'drops') S.dropF = 'summary';
    if (id === 'sale') { S.saleB = 'summary'; S.saleStyle = ''; }
    if (id === 'releases' && S.relAll) { S.relBrand = 'summary'; renderReleases(); }
    if (['new', 'drops', 'sale'].includes(id)) rerenderPrices();
  }
}
// links like #new?c=Knitwear, #new?g=W, #new?b=Kith, #sale?f=street, #korea?b=Kith&cart=120 set the filters on arrival
function applyParams(id, q) {
  if (id === 'korea' && q.has('b')) { S.korPre = { b: q.get('b'), cart: q.get('cart'), cat: q.get('cat') }; applyKoreaPrefill(); return; }
  if (q.has('g') && ['W', 'M', 'all'].includes(q.get('g'))) { S.g = q.get('g'); store.set('sq_g', S.g); }
  if (q.has('c')) S.c = CATS.includes(q.get('c')) ? q.get('c') : 'all';
  const b = q.get('b');
  if (b && id === 'new') S.newF = b;
  if (b && id === 'drops') S.dropF = b;
  if (b && id === 'sale') S.saleB = b;
  if (b && id === 'releases') { S.relBrand = b; S.relWeek = 0; }
  if (q.has('f') && id === 'sale') { S.saleStyle = q.get('f'); S.saleB = 'summary'; }
  if (!S.sales && !S.arrivals) return;   // data not loaded yet: init() renders with these settings
  if (id === 'releases' && S.relAll) renderReleases();
  rerenderPrices();
}

function rerenderPrices() {
  renderCats();
  if (S.sales) renderSale();
  if (S.drops) renderDrops();
  if (S.arrivals) renderNew();
  if (S.issue) showIssue(S.issue);
  if (S.relAll) renderReleases();
  renderHome();
}

// ---------- phone menu: the pages that do not fit in the tab bar
function closeMore() { $('more-sheet').hidden = true; $('more-btn').setAttribute('aria-expanded', 'false'); }

// ---------- labels that carry a date: written again when the language changes
function setLabels() {
  if (S.rates) { const r = '₩' + Math.round(S.rates.KRW).toLocaleString('ko-KR'); $('k-rate').textContent = r; $('home-rate').textContent = '1 USD = ' + r; }
  if (S.sales) {
    $('s-stores').textContent = S.sales.brands.length;
    const total = S.sales.brands.reduce((n, b) => n + b.on_sale, 0);
    $('s-items').textContent = total.toLocaleString();
    $('s-sync').textContent = `Last checked ${when(S.sales.fetched_at)}` + (S.sales.failed.length ? ` · ${S.sales.failed.length} store(s) did not answer` : '');
    $('s-shown').textContent = `${allSale().length.toLocaleString()} of ${total.toLocaleString()} shown: the deepest discounts in each store`;
  }
  if (S.drops) {
    $('d-count').textContent = (S.drops.total ?? S.drops.items.length).toLocaleString();
    $('d-tracked').textContent = S.drops.products_tracked.toLocaleString();
    $('d-sync').textContent = `Last compared ${when(S.drops.fetched_at)}`;
    $('d-since').textContent = `Tracking since ${day(S.drops.tracking_since)}`;
  }
  if (S.arrivals) {
    $('n-brands').textContent = S.arrivals.brands.filter(b => b.items.length).length;
    $('n-sync').textContent = `Last checked ${when(S.arrivals.fetched_at)} · up to ${S.arrivals.per_brand} items per brand`;
  }
  if (S.news) { $('w-count').textContent = S.news.articles.length; $('w-sync').textContent = `Collected ${when(S.news.fetched_at)}`; }
}

// ---------- load
const getJSON = path => fetch(path, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(r.status));

async function init() {
  route();
  window.addEventListener('hashchange', route);

  // theme and currency toggles
  const setTheme = dark => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme-btn').setAttribute('aria-pressed', dark);
    $('theme-btn').title = dark ? 'Light mode' : 'Dark mode';
  };
  setTheme(store.get('sq_dark') === '1');
  $('theme-btn').onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark'; store.set('sq_dark', dark ? '1' : '0'); setTheme(dark); };
  const setCur = () => document.querySelectorAll('#cur-sw button').forEach(b => {
    const on = (b.dataset.cur === 'KRW') === S.krw; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  });
  setCur();
  $('cur-sw').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    S.krw = b.dataset.cur === 'KRW'; store.set('sq_krw', S.krw ? '1' : '0'); setCur(); rerenderPrices();
  };

  ['c-price', 'c-disc', 'c-cat', 'c-from', 'c-fwd', 'c-wt', 'c-cur'].forEach(id => $(id).addEventListener('input', calc));

  renderCats();
  $('gsw').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    S.g = S.g === b.dataset.g ? 'all' : b.dataset.g;   // the active one again shows everyone (phones hide "All")
    store.set('sq_g', S.g);
    rerenderPrices();
  };
  document.addEventListener('click', e => {
    const c = e.target.closest('.cats .chip');
    if (c) { S.c = c.dataset.c; TOOL.sale.show = TOOL.drops.show = PAGE_SIZE; rerenderPrices(); return; }
    if (e.target.closest('[data-clear]')) { clearFilters(); return; }
    if (e.target.closest('[data-g-all]')) { S.g = 'all'; store.set('sq_g', 'all'); rerenderPrices(); return; }
    const m = e.target.closest('[data-more]');
    if (m) { TOOL[m.dataset.more].show += PAGE_SIZE; m.dataset.more === 'sale' ? renderSale() : renderDrops(); return; }
    if (e.target.closest('#more-btn')) {
      const open = $('more-sheet').hidden;
      $('more-sheet').hidden = !open; $('more-btn').setAttribute('aria-expanded', open);
      return;
    }
    if (!e.target.closest('#more-sheet')) closeMore();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMore(); });

  const [sales, arrivals, drops, news, fx, releases, ship] = await Promise.allSettled([
    getJSON('data/sales.json'), getJSON('data/arrivals.json'), getJSON('data/price_drops.json'),
    getJSON('data/news.json'), getJSON('https://open.er-api.com/v6/latest/USD'), getJSON('data/releases.json'),
    getJSON('data/shipping_kr.json'),
  ]);
  if (ship.status === 'fulfilled') { S.ship = ship.value; S.shipBy = new Map(S.ship.stores.map(st => [st.brand, st])); }
  else $('duty').hidden = true;
  if (fx.status === 'fulfilled' && fx.value.rates) S.rates = fx.value.rates;

  if (sales.status === 'fulfilled') {
    S.sales = sales.value;
    initTools('sale', [...new Set(S.sales.brands.filter(b => b.top.length).map(b => b.brand))].sort((x, y) => x.localeCompare(y)), renderSale);
    renderSale();
  }

  if (drops.status === 'fulfilled') {
    S.drops = drops.value;
    S.drops.products_tracked = S.drops.products_tracked || 0;
    initTools('drops', [...new Set(S.drops.items.map(x => x.brand))].sort((x, y) => x.localeCompare(y)), () => renderDrops());
    renderDrops();
  }

  if (arrivals.status === 'fulfilled') {
    S.arrivals = arrivals.value;
    renderNew();
  }

  if (news.status === 'fulfilled') {
    S.news = news.value;
    $('w-filter').onclick = e => {
      const b = e.target.closest('.chip'); if (!b) return;
      $('w-filter').querySelectorAll('.chip').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      renderNews(b.dataset.f);
    };
    renderNews();
    const lux = luxNews();
    $('r-lux').textContent = lux.length;
    const houses = [...new Set(lux.flatMap(a => a.brands))].filter(b => lux.filter(a => a.brands.includes(b)).length > 1).sort();
    chips($('r-lux-filter'), [['all', 'All houses'], ...houses.map(b => [b, b])], renderLux);
    renderLux();
  }

  if (releases.status === 'fulfilled' && releases.value.brands?.length) S.releases = releases.value;
  else $('r-sync').textContent = 'Supreme and Palace lists not available right now.';
  initReleases();

  initDuty();
  setLabels();

  try {
    const idx = await getJSON('data/weekly/index.json');
    S.wkIdx = idx;
    if (idx.issues.length) initIssues(idx);
  } catch { $('wk-sync').textContent = 'The first issue comes out on Monday.'; }

  renderHome();
}

// the language switch (assets/i18n.js) calls this so dates and numbers are written in the new language
window.onLangChange = () => {
  setLabels();
  rerenderPrices();
  if (S.news) { renderNews(); renderLux(); }
  calc();
  dutyCalc();
  if (S.ship) renderDutyTable();
};

init();
