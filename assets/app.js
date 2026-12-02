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

// ---------- state
const S = { sales: null, arrivals: null, drops: null, news: null, rates: null, krw: store.get('sq_krw') === '1',
            g: store.get('sq_g') || 'all', c: 'all' };

// ---------- gender and category filter, shared by every product grid
const CATS = ['Tops', 'Knitwear', 'Outerwear', 'Dresses', 'Bottoms', 'Shoes', 'Bags', 'Accessories'];
const gc = items => items.filter(i =>
  (S.g === 'all' || (i.g || 'U') === S.g || (i.g || 'U') === 'U') && (S.c === 'all' || (i.c || 'Other') === S.c));
function renderCats() {
  document.querySelectorAll('.cats').forEach(el => {
    el.innerHTML = [['all', 'All categories'], ...CATS.map(c => [c, c])].map(([v, l]) =>
      `<button class="chip${v === S.c ? ' on' : ''}" data-c="${v}">${l}</button>`).join('');
  });
  document.querySelectorAll('#gsw button').forEach(b => b.classList.toggle('on', b.dataset.g === S.g));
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

// ---------- product card
function card(p) {
  let price = money(p.price, p.currency);
  if (p.old) price = `<s>${money(p.old, p.currency)}</s>${money(p.new, p.currency)}<span class="pct">-${p.pct}%</span>`;
  else if (p.compare && p.compare > p.price) {
    const pct = p.pct || Math.round((1 - p.price / p.compare) * 100);
    price = `<s>${money(p.compare, p.currency)}</s>${money(p.price, p.currency)}<span class="pct">-${pct}%</span>`;
  }
  const meta = p.detected_at ? `<div class="meta">Dropped ${when(p.detected_at)}</div>` : p.meta ? `<div class="meta">${esc(p.meta)}</div>` : '';
  return `<a class="card" href="${esc(p.url)}" target="_blank" rel="noopener">
    <div class="img">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ''}</div>
    <div class="body"><div class="brand no-tr">${esc(p.brand)}</div><div class="title no-tr">${esc(p.title)}</div>
    <div class="price">${price}</div>${meta}</div></a>`;
}
const grid = (items, empty) => items.length ? items.map(card).join('') : `<div class="empty">${empty}</div>`;

function chips(el, values, onPick, current = 'all') {
  el.innerHTML = values.map(([v, label]) =>
    `<button class="chip${v === current ? ' on' : ''}" data-f="${esc(v)}">${esc(label)}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    el.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
    onPick(b.dataset.f);
  };
}

// ---------- overview step: each tab opens on a summary of every brand, products come one click later
// tiles: [{name, href, imgs, lines}]
function brandTiles(tiles, empty) {
  if (!tiles.length) return `<div class="empty" style="margin-top:1.4rem">${empty}</div>`;
  return genderNote() + `<div class="bt-grid">${tiles.map(t => `<a class="bt" href="${esc(t.href)}">
    <div class="bt-imgs${t.imgs.length < 3 ? ' one' : ''}">${(t.imgs.length < 3 ? [0] : [0, 1, 2]).map(i => `<div>${t.imgs[i] ? `<img src="${esc(t.imgs[i])}" alt="" loading="lazy">` : ''}</div>`).join('')}</div>
    <div class="bt-name no-tr">${esc(t.name)}</div>${t.lines.filter(Boolean).map(l => `<div class="bt-line">${esc(l)}</div>`).join('')}</a>`).join('')}</div>`;
}
// the Women/Men switch is remembered across visits; say so wherever it hides products
function genderNote() {
  if (S.g === 'all') return '';
  return `<div class="g-note">${S.g === 'W' ? "Showing women's and unisex items only" : "Showing men's and unisex items only"} · <a href="#" onclick="S.g='all';store.set('sq_g','all');rerenderPrices();return false">Show everyone</a></div>`;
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
// every sale item, filtered by gender, discount band and (from the home page's style tiles) store style
function saleAll() {
  const out = [];
  (S.sales?.brands || []).forEach(b => {
    if (S.saleStyle && b.cat !== S.saleStyle) return;
    b.top.forEach(t => out.push({ ...t, brand: b.brand, currency: b.currency }));
  });
  return out.filter(i => (S.g === 'all' || (i.g || 'U') === S.g || (i.g || 'U') === 'U') && inBand(i.pct, S.saleBand || 'all'))
            .sort((a, b) => b.pct - a.pct);
}
function saleItems() {   // used by the home page and the empty Drops page
  const out = [];
  (S.sales?.brands || []).forEach(b => b.top.forEach(t => out.push({ ...t, brand: b.brand, currency: b.currency })));
  return gc(out).sort((a, b) => b.pct - a.pct);
}
function renderSale() {
  const v = S.saleB || 'summary';
  chips($('s-filter'), BANDS, f => { S.saleBand = f; renderSale(); }, S.saleBand || 'all');
  viewChips($('s-view'), 'sale', v, 'All discounted products', b => { S.saleB = b; renderSale(); });
  $('s-view').querySelectorAll('.chip').forEach(c => c.classList.remove('no-tr'));
  const styleName = Object.fromEntries(STYLES)[S.saleStyle];
  $('s-style').innerHTML = styleName ? `<button class="chip on" id="s-style-x">${esc(styleName)} stores only ✕</button>` : '';
  if (styleName) $('s-style-x').onclick = () => { S.saleStyle = ''; history.replaceState(null, '', '#sale'); renderSale(); };
  const items = saleAll();
  if (v === 'summary') {
    const groups = [...CATS, 'Other'].map(c => [c, items.filter(i => (i.c || 'Other') === c)]).filter(([, xs]) => xs.length);
    $('s-body').innerHTML = brandTiles(groups.map(([c, xs]) => ({
      name: c, href: `#sale?b=${c}`, imgs: imgsOf(xs),
      lines: [`${xs.length.toLocaleString()} items`, `Up to ${xs[0].pct}% off`],
    })), 'Nothing on sale in this filter.');
    $('s-body').querySelectorAll('.bt-name').forEach(n => n.classList.remove('no-tr'));
    return;
  }
  const list = v === 'all' ? items : items.filter(i => (i.c || 'Other') === v);
  $('s-body').innerHTML = `<div class="section"><div class="section-h"><h2>${esc(v === 'all' ? 'All discounted products' : v)}</h2>
    <span class="bt-line">${list.length.toLocaleString()} items</span></div>
    <div class="grid">${grid(list.slice(0, 240), 'Nothing on sale in this filter.')}</div></div>`;
}

// ---------- price drops (main feature)
function renderDrops(f = S.dropF || 'summary') {
  const d = S.drops;
  S.dropF = f;
  viewChips($('d-filter'), 'drops', f, 'All price drops', renderDrops);
  const all = gc(d.items);
  if (!d.items.length) {
    const meanwhile = saleItems().slice(0, 12);
    $('d-body').innerHTML = `
      <div class="empty">
        <b>No price drops in the last 7 days yet.</b><br>
        ${d.products_tracked.toLocaleString()} products are compared every 3 hours. Price tracking started ${day(d.tracking_since)}, and the last check was ${when(d.fetched_at)}. A drop appears here as soon as any of these products gets 5% cheaper.
        <div class="small">Drops cluster around big sale events such as Black Friday, end-of-season sales and holiday promotions.</div>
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
      lines: [`${xs.length} price drop${xs.length > 1 ? 's' : ''}`, `Up to ${Math.max(...xs.map(x => x.pct))}% cheaper`],
    }));
    $('d-body').innerHTML = brandTiles(tiles, 'No drops in this filter.') + (tiles.length && tiles.length < 6
      ? `<div class="section"><div class="section-h"><h2>All price drops</h2></div><div class="grid">${all.map(card).join('')}</div></div>` : '');
    return;
  }
  const list = f === 'all' ? all : all.filter(x => x.brand === f);
  $('d-body').innerHTML = list.length ? `<div class="grid" style="margin-top:1.4rem">${list.map(card).join('')}</div>` : '<div class="empty">No drops in this filter.</div>';
}

// ---------- new in
function renderNew(f = S.newF || 'summary') {
  S.newF = f;
  viewChips($('n-filter'), 'new', f, 'All products', renderNew);
  const withMeta = b => gc(b.items).map(i => ({ ...i, brand: b.brand, currency: b.currency }));
  const blocks = (S.arrivals.brands || []).filter(b => withMeta(b).length && (['summary', 'all'].includes(f) || b.brand === f));
  if (!blocks.length) { $('n-body').innerHTML = '<div class="empty" style="margin-top:1.4rem">Nothing new in this filter right now.</div>'; return; }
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
// a few items from every brand, alternating, so no single store fills the page
function newMix(n) {
  const rows = (S.arrivals?.brands || []).map(b => gc(b.items).filter(i => i.img).map(i => ({ ...i, brand: b.brand, currency: b.currency })));
  const out = [];
  for (let i = 0; out.length < n && rows.some(r => r[i]); i++) rows.forEach(r => r[i] && out.length < n && out.push(r[i]));
  return out;
}

// ---------- news
function newsRows(list) {
  return list.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener"${a.img ? ' class="has-img"' : ''}>
    <div class="when">${day(a.date)}<br>${esc(a.source)}</div>
    <div><div class="ttl">${esc(a.title)}</div>${a.brands.map(b => `<span class="tag">${esc(b)}</span>`).join('')}</div>
    ${a.img ? `<img class="th" src="${esc(a.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
    <div class="side">Read ↗</div></a>`).join('');
}
function renderNews(f = 'all') {
  const all = S.news.articles || [];
  const list = f === 'all' ? all : f === 'brands' ? all.filter(a => a.brands.length) : all.filter(a => a.topics.includes(f));
  $('w-list').innerHTML = newsRows(list) || '<div class="empty">No headlines in this filter right now.</div>';
}

// ---------- releases: Supreme / Palace droplists and luxury collab news
// community categories come as slugs ("tops-sweaters"): keep the last part, capitalized
const catLabel = c => { const t = String(c || '').split('-').pop().trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
const relCard = (b, i) => ({ ...i, brand: b.brand, currency: b.currency || 'USD',
  meta: [catLabel(i.category), i.votes ? `${i.votes.toLocaleString()} votes` : ''].filter(Boolean).join(' · ') });
const relDay = d => day(d.length > 10 ? d : d + 'T12:00:00');
// streetwear stores we track: their newest products, shaped like a one-week droplist
function streetLists() {
  const a = S.arrivals;
  if (!a) return [];
  return a.brands.filter(b => b.cat === 'street' && b.items.length).map(b => ({
    brand: b.brand, source: b.domain.replace('www.', ''), shop: 'https://' + b.domain, currency: b.currency, street: true,
    weeks: [{ date: a.fetched_at, season: 'Newest from the store', week: null, url: b.collection,
              items: b.items.map(i => ({ ...i, category: i.c && i.c !== 'Other' ? i.c : (i.type || '') })) }],
  }));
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
      return { name: b.brand, href: `#releases?b=${encodeURIComponent(b.brand)}`, imgs: imgsOf(w.items),
               lines: b.street ? [`${w.items.length} newest products`, b.source] : [`${w.season} week ${w.week} · ${relDay(w.date)}`, `${w.items.length} items`] };
    }), 'Supreme and Palace lists not available right now.');
    return;
  }
  const b = all.find(x => x.brand === S.relBrand) || all[0];
  const w = b.weeks[S.relWeek] || b.weeks[0];
  // the check time and source of the brand picked above, not of every list at once
  const checked = b.street ? S.arrivals?.fetched_at : (b.checked || S.releases?.fetched_at);
  $('r-sync').textContent = checked ? `${b.brand} checked ${when(checked)}` : '';
  $('r-src').textContent = b.street
    ? `Newest products from ${b.source} · checked every 3 hours`
    : `Droplist from ${b.source} · US retail prices · ranked by community votes`;
  $('r-body').innerHTML = `<div class="section-h"><h2>${esc(b.brand)} · ${esc(w.season)}${w.week ? ` week ${w.week}` : ''} · ${relDay(w.date)}</h2>
    <a href="${esc(w.url)}" target="_blank" rel="noopener">${b.street ? `Open on ${esc(b.source)}` : `Full droplist on ${esc(b.source)}`}</a></div>
    <div class="grid">${w.items.map(i => card(relCard(b, i))).join('')}</div>
    <p class="note" style="border:none">${b.street
      ? `Straight from the brand's own store, checked every 3 hours. See Korea Cost for shipping to Korea and duty.`
      : `Release on ${esc(b.shop.replace('https://', ''))}. Items and prices come from the community list before the drop and can change on the day.`}</p>`;
}
function renderLux(f = 'all') {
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
  $('r-brand').querySelectorAll('.chip').forEach(c => { if (c.dataset.f !== 'summary') c.classList.add('no-tr'); });
  $('r-items').textContent = (r?.brands || []).reduce((n, b) => n + (b.weeks[0]?.items.length || 0), 0);
  $('r-street').textContent = S.relAll.filter(b => b.street).length;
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
const byGender = (items, g) => items.filter(i => g === 'all' || (i.g || 'U') === g || (i.g || 'U') === 'U');
const oneEach = (items, key = 'brand') => {   // first item of each brand, then the rest
  const seen = new Set(), a = [], b = [];
  items.forEach(i => (seen.has(i[key]) ? b : (seen.add(i[key]), a)).push(i));
  return [...a, ...b];
};
function renderHome() {
  const s = S.sales, d = S.drops, a = S.arrivals;
  if (s) {
    $('t-sale').textContent = s.brands.reduce((n, b) => n + b.on_sale, 0).toLocaleString();
    $('home-sync').textContent = `Checked ${when(s.fetched_at)} · ${s.brands.reduce((n, b) => n + b.checked, 0).toLocaleString()} products in ${s.brands.length} stores`;
    // sale by style: one tile per store group, pictured with its deepest markdown
    $('home-styles').innerHTML = STYLES.map(([k, label]) => {
      const bs = s.brands.filter(b => b.cat === k);
      if (!bs.length) return '';
      const top = bs.flatMap(b => b.top).filter(t => t.img).sort((x, y) => y.pct - x.pct)[0];
      const n = bs.reduce((m, b) => m + b.on_sale, 0);
      return `<a class="h-style" href="#sale?f=${k}"><div class="h-style-img">${top ? `<img src="${esc(top.img)}" alt="" loading="lazy">` : ''}</div>
        <div class="h-style-txt"><b>${label}</b><span>${n ? `${n.toLocaleString()} on sale · up to ${Math.max(...bs.map(b => b.max_pct))}% off` : 'No markdowns right now'}</span>
        <span class="h-style-brands">${bs.map(b => esc(b.brand)).join(', ')}</span></div></a>`;
    }).join('');
    // brands A to Z
    const names = [...new Set(s.brands.map(b => b.brand))].sort((x, y) => x.localeCompare(y, 'en', { sensitivity: 'base' }));
    const groups = {};
    names.forEach(n => { const k = /[a-z]/i.test(n[0]) ? n[0].toUpperCase() : '#'; (groups[k] = groups[k] || []).push(n); });
    $('home-az').innerHTML = Object.keys(groups).sort().map(k => `<div class="h-az-g"><b>${k}</b>${groups[k].map(n =>
      `<a href="#new?b=${encodeURIComponent(n)}">${esc(n)}</a>`).join('')}</div>`).join('');
  }
  if (d) {
    $('t-drops').textContent = (d.total ?? d.items.length).toLocaleString();
    const list = oneEach(gc(d.items)).slice(0, 4);
    $('home-drops').innerHTML = d.items.length
      ? `<div class="grid h-four">${list.map(card).join('') || '<div class="empty">No drops in this filter.</div>'}</div>`
      : `<div class="empty"><b>No price drops yet.</b> ${d.products_tracked.toLocaleString()} products are compared every 3 hours; drops show up here first.</div>`;
  }
  if (a) {
    const items = allNew();
    $('t-new').textContent = items.length.toLocaleString();
    // gender panels: two pictures each, from different stores
    for (const g of ['W', 'M']) {
      const pics = oneEach(items.filter(i => i.g === g && i.img)).slice(0, 2);
      $(g === 'W' ? 'h-w' : 'h-m').innerHTML = pics.map(p => `<img src="${esc(p.img)}" alt="">`).join('');
    }
    // categories: picture from a new arrival in that category, counts new + on sale
    const sale = S.sales ? saleItems() : [];
    $('home-cats').innerHTML = CATS.map(c => {
      const inCat = byGender(items, S.g).filter(i => i.c === c);
      const p = oneEach(inCat.filter(i => i.img))[0];
      const onSale = byGender(sale, S.g).filter(i => i.c === c).length;
      return `<a class="h-cat" href="#new?c=${c}"><div class="h-cat-img">${p ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : ''}</div>
        <b>${c}</b><span>${inCat.length} new${onSale ? ` · ${onSale} on sale` : ''}</span></a>`;
    }).join('');
  }
  if (S.news) $('home-lux').innerHTML = newsRows(luxNews().slice(0, 4)) || '<div class="empty">No luxury collab headlines right now.</div>';
  if (S.releases) {   // the two most-voted items of each brand's latest list
    const out = S.releases.brands.flatMap(b => (b.weeks[0]?.items || []).slice(0, 2).map(i => relCard(b, i)));
    $('home-rel').innerHTML = out.map(card).join('') || '<div class="empty">No droplists loaded.</div>';
  }
  const iss = S.wkIdx?.issues?.[0];
  $('home-mag').innerHTML = iss ? `<div class="h-mag-cover">${iss.cover ? `<img src="${esc(iss.cover)}" alt="" loading="lazy">` : ''}
      <div class="h-mag-mast">SHOPIQ <em>Weekly</em></div><span class="h-mag-no">No. ${iss.number || 1}</span></div>
    <div class="h-mag-txt"><span class="m-kicker">The magazine · ${day(iss.date + 'T00:00:00')}</span><b>${esc(iss.headline)}</b><span class="h-mag-cta">Read the issue →</span></div>`
    : `<div class="h-mag-txt"><span class="m-kicker">The magazine</span><b>SHOPIQ Weekly comes out every Monday.</b></div>`;
}

// ---------- weekly: one issue laid out like a magazine
const srcLinks = s => s.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.source)} ↗</a>`).join(' · ');
const pic = (src, cls = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
async function showIssue(date) {
  S.issue = date;
  let w;
  try { w = await getJSON(`data/weekly/${date}.json`); } catch { $('wk-sync').textContent = 'Could not load this issue.'; return; }
  // issues written before stories carried a picture: borrow it from the news data by link
  const imgByUrl = new Map((S.news?.articles || []).filter(a => a.img).map(a => [a.url, a.img]));
  const storyImg = s => s.img || s.links.map(l => imgByUrl.get(l.url)).find(Boolean) || '';
  const [lead, ...rest] = w.stories;

  // cover: the lead story's picture, or the week's biggest price drop (credited as such)
  $('wk-no').textContent = `No. ${w.number || 1}`;
  $('wk-eyebrow').textContent = `${day(w.from)} – ${day(w.to)}`;
  $('wk-headline').textContent = w.headline;
  $('wk-lines').innerHTML = w.stories.slice(0, 5).map(s =>
    `<li><span>${esc(s.section || 'News')}</span>${esc(s.cover_line || s.title)}</li>`).join('');
  const coverProduct = (w.drops || []).find(p => p.img) || (w.best || []).find(p => p.img);
  const coverImg = (lead && storyImg(lead)) || coverProduct?.img || '';
  $('wk-cover').innerHTML = coverImg ? pic(coverImg) + `<figcaption>${lead && storyImg(lead)
    ? `Cover story: ${esc(lead.title)}`
    : `On the cover: ${esc(coverProduct.brand)} ${esc(coverProduct.title)}, ${coverProduct.pct}% cheaper this week`}</figcaption>` : '';

  $('wk-sync').textContent = `Published ${when(w.generated_at)}`;
  $('wk-model').textContent = w.model ? `Stories picked and summarized by Claude (${w.model}) from headlines only` : 'Headlines only (no AI summary this week)';
  $('wk-intro').textContent = w.intro || 'The most relevant headlines of the week, with price drops and sales from the stores SHOPIQ follows.';
  $('wk-toc').innerHTML = w.stories.map((s, i) => `<li><b>${String(i + 1).padStart(2, '0')}</b><span>${esc(s.section || 'News')}</span>${esc(s.title)}</li>`).join('');

  // lead story: big picture, drop cap, the "why" as a pull quote
  $('wk-lead').innerHTML = lead ? `
    ${storyImg(lead) ? `<figure class="m-lead-img">${pic(storyImg(lead))}</figure>` : ''}
    <div class="m-lead-text${storyImg(lead) ? '' : ' wide'}">
      <div class="m-kicker">01 · ${esc(lead.section || 'Cover story')}</div>
      <h2>${esc(lead.title)}</h2>
      ${lead.summary ? `<p class="m-drop">${esc(lead.summary)}</p>` : ''}
      ${lead.why ? `<blockquote>${esc(lead.why)}</blockquote>` : ''}
      <div class="m-src">${srcLinks(lead)}</div>
    </div>` : '';
  $('wk-stories').innerHTML = rest.map((s, i) => `<article class="m-story">
    ${pic(storyImg(s), 'm-story-img')}
    <div class="m-kicker">${String(i + 2).padStart(2, '0')} · ${esc(s.section || 'News')}</div>
    <h3>${esc(s.title)}</h3>${s.summary ? `<p>${esc(s.summary)}</p>` : ''}
    ${s.why ? `<p class="m-why">${esc(s.why)}</p>` : ''}
    <div class="m-src">${srcLinks(s)}</div></article>`).join('');

  // one product per brand first, so a single store's markdown does not fill the page
  const seen = new Set(), firsts = [], others = [];
  (w.drops || []).forEach(p => (seen.has(p.brand) ? others : (seen.add(p.brand), firsts)).push(p));
  $('wk-drop-grid').innerHTML = grid([...firsts, ...others], 'No price drops this week.');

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
    <div class="when">${esc(m.brand)}</div>
    <div class="ttl">${m.change > 0 ? `Sale grew: <b class="up">+${m.change}</b> items` : `Sale shrank: <b class="down">${m.change}</b> items`} <span style="color:var(--mu)">(${m.was} → ${m.now} items 20%+ off)</span></div>
    <div class="side">Sale →</div></a>`).join('') : '<div class="empty">No big changes in sale size this week.</div>';
  $('wk-best').innerHTML = grid(w.best, 'No sale data.');
  document.querySelectorAll('#wk-issues .m-back-item').forEach(a => a.classList.toggle('on', a.dataset.date === date));
}
function initIssues(idx) {
  $('wk-issues').innerHTML = idx.issues.map(i => `<a class="m-back-item" href="#weekly" data-date="${esc(i.date)}">
    <div class="m-back-cover">${pic(i.cover)}<span>No. ${i.number || ''}</span></div>
    <div class="m-back-date">${day(i.date + 'T00:00:00')}</div><div class="m-back-hl">${esc(i.headline)}</div></a>`).join('');
  $('wk-issues').onclick = e => { const a = e.target.closest('.m-back-item'); if (!a) return; showIssue(a.dataset.date); window.scrollTo(0, 0); };
  showIssue(idx.issues[0].date);
}

// ---------- korea cost calculator
function calc() {
  const price = +$('c-price').value || 0;
  const box = $('c-result');
  if (!price) { box.hidden = true; return; }
  const disc = Math.min(+$('c-disc').value || 0, 90);
  const rate = +$('c-cat').value, threshold = +$('c-from').value;
  const [base, perLb] = $('c-fwd').value.split(',').map(Number);
  const wt = +$('c-wt').value || 0.5;
  const sale = price * (1 - disc / 100);
  const duty = sale > threshold ? sale * rate : 0;
  const vat = duty ? (sale + duty) * 0.10 : 0;
  const ship = base || perLb ? base + perLb * wt : 0;
  const total = sale + duty + vat + ship;
  const krw = (S.rates?.KRW) || 1380;
  const row = (k, v, cls = '') => `<div class="${cls}"><span>${k}</span><span>${v}</span></div>`;
  box.hidden = false;
  box.innerHTML =
    (disc ? row('Sale price', `$${sale.toFixed(2)} <s style="color:var(--mu)">$${price.toFixed(2)}</s>`) : row('Price', `$${price.toFixed(2)}`)) +
    row(`Customs duty (${Math.round(rate * 100)}%)`, duty ? `$${duty.toFixed(2)}` : `<span class="free">$0 · under $${threshold}</span>`) +
    (vat ? row('VAT (10%)', `$${vat.toFixed(2)}`) : '') +
    (ship ? row('Forwarding', `$${ship.toFixed(2)}`) : '') +
    row('Total', `₩${Math.round(total * krw).toLocaleString('ko-KR')}`, 'total') +
    `<div style="border:none;color:var(--mu);font-size:11px"><span>$${total.toFixed(2)} at ₩${Math.round(krw).toLocaleString('ko-KR')}/USD</span></div>`;
}

// ---------- duty calculator by store (direct shipping to Korea)
const usdOf = (v, cur) => (cur || 'USD') === 'USD' ? v : (S.rates && S.rates[cur] ? v / S.rates[cur] : null);
const krwOf = usd => '₩' + (Math.round(usd * ((S.rates && S.rates.KRW) || 1380) / 100) * 100).toLocaleString('ko-KR');
const limitOf = st => st.ships_from === 'US' ? 200 : 150;
const curOf = st => st.cart_currency || st.free_currency || st.fee_currency || 'USD';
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

function renderDutyTable() {
  const o = { bad: 0, good: 1, mu: 2 };
  const rows = [...S.ship.stores].sort((a, b) => o[dutyStatus(a)[0]] - o[dutyStatus(b)[0]] || a.brand.localeCompare(b.brand));
  $('t-table').innerHTML = `<div class="trap-row h"><span>Store</span><span>Ships from</span><span>Free shipping to Korea</span><span>Duty-free limit</span><span>Note</span></div>` +
    rows.map(st => {
      const [cls, txt] = dutyStatus(st);
      const tc = st.free_currency || 'USD';
      const conv = tc !== 'USD' && st.free_threshold && usdOf(st.free_threshold, tc) ? ` <span class="m">≈ $${Math.round(usdOf(st.free_threshold, tc))}</span>` : '';
      const thr = st.free === false ? 'None' : st.free_threshold == null ? '–' : st.free_threshold === 0 ? 'Always' : `from ${fmtCur(st.free_threshold, tc)}${conv}`;
      const fee = st.fee ? `<div class="m">${st.free_threshold ? 'otherwise ' : ''}${fmtCur(st.fee, st.fee_currency || 'USD')}${st.fee_estimate ? ' (checkout quote)' : ''}</div>` : '';
      const src = st.source ? `<a class="m" href="${esc(st.source)}" target="_blank" rel="noopener">source ↗</a>` : '';
      return `<div class="trap-row"><span class="b">${esc(st.brand)}<div class="m">checked ${esc(st.checked || S.ship.checked)}${st.duties === 'ddp' ? ' · duty paid at checkout' : st.duties === 'store' ? ' · store pays duty' : st.duties === 'ddu' ? ' · duty paid on delivery' : ''}</div></span>
        <span>${esc(st.ships_from_label || st.ships_from || '–')}</span><span>${thr}${fee}</span><span>$${limitOf(st)}</span>
        <span><span class="badge ${cls}">${esc(txt)}</span> ${src}</span></div>`;
    }).join('');
}

function taxOf(goodsUSD, shipUSD, rate, lim) {
  if (goodsUSD <= lim) return { duty: 0, vat: 0 };
  const base = goodsUSD + shipUSD;              // customs value includes international shipping
  const duty = base * rate;
  return { duty, vat: (base + duty) * 0.10 };
}

function dutyCalc() {
  const box = $('t-result');
  const st = S.ship && S.ship.stores.find(x => x.brand === $('t-brand').value);
  if (!st) { box.hidden = true; return; }
  const cur = curOf(st);
  $('t-cart-l').textContent = `Your cart (${cur})`;
  const cart = +$('t-cart').value || 0;
  if (!cart) { box.hidden = true; return; }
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
  box.hidden = false;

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

function initDuty() {
  if (!S.ship) return;
  const list = S.ship.stores.filter(x => x.ships_to_kr !== false).map(x => x.brand).sort();
  $('t-brand').innerHTML = list.map(b => `<option>${esc(b)}</option>`).join('');
  ['t-brand', 't-cart', 't-cat'].forEach(id => $(id).addEventListener('input', dutyCalc));
  renderDutyTable();
}

// ---------- routing
const PAGES = ['home', 'drops', 'new', 'sale', 'releases', 'news', 'weekly', 'korea', 'about'];
function route() {
  const [hash, query] = location.hash.slice(1).split('?');
  const id = PAGES.includes(hash) ? hash : 'home';
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'pg-' + id));
  document.querySelectorAll('[data-page]').forEach(a => a.classList.toggle('on', a.dataset.page === id));
  window.scrollTo(0, 0);
  if (query) applyParams(id, new URLSearchParams(query));
  else if (S.sales || S.arrivals) {   // a plain tab link opens that tab's overview
    if (id === 'new') S.newF = 'summary';
    if (id === 'drops') S.dropF = 'summary';
    if (id === 'sale') S.saleB = 'summary';
    if (id === 'releases' && S.relAll) { S.relBrand = 'summary'; renderReleases(); }
    if (['new', 'drops', 'sale'].includes(id)) rerenderPrices();
  }
}
// links like #new?c=Knitwear, #new?g=W, #new?b=Kith, #sale?f=street set the filters on arrival
function applyParams(id, q) {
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

// ---------- load
const getJSON = path => fetch(path, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(r.status));

async function init() {
  route();
  window.addEventListener('hashchange', route);

  // theme and currency toggles
  const setTheme = dark => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('theme-btn').textContent = dark ? '☀' : '☾'; };
  setTheme(store.get('sq_dark') === '1');
  $('theme-btn').onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark'; store.set('sq_dark', dark ? '1' : '0'); setTheme(dark); };
  const setCur = () => { $('cur-btn').textContent = S.krw ? '₩' : '$'; };
  setCur();
  $('cur-btn').onclick = () => { S.krw = !S.krw; store.set('sq_krw', S.krw ? '1' : '0'); setCur(); rerenderPrices(); };

  ['c-price', 'c-disc', 'c-cat', 'c-from', 'c-fwd', 'c-wt'].forEach(id => $(id).addEventListener('input', calc));

  renderCats();
  $('gsw').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    S.g = S.g === b.dataset.g ? 'all' : b.dataset.g;   // click again to show everyone
    store.set('sq_g', S.g);
    rerenderPrices();
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('.cats .chip'); if (!b) return;
    S.c = b.dataset.c;
    rerenderPrices();
  });

  const [sales, arrivals, drops, news, fx, releases] = await Promise.allSettled([
    getJSON('data/sales.json'), getJSON('data/arrivals.json'), getJSON('data/price_drops.json'),
    getJSON('data/news.json'), getJSON('https://open.er-api.com/v6/latest/USD'), getJSON('data/releases.json'),
  ]);
  try { S.ship = await getJSON('data/shipping_kr.json'); } catch { $('duty').hidden = true; }

  if (fx.status === 'fulfilled' && fx.value.rates) {
    S.rates = fx.value.rates;
    const r = '₩' + Math.round(S.rates.KRW).toLocaleString('ko-KR');
    $('k-rate').textContent = r; $('home-rate').textContent = '1 USD = ' + r;
  }

  if (sales.status === 'fulfilled') {
    S.sales = sales.value;
    $('s-stores').textContent = S.sales.brands.length;
    $('s-items').textContent = S.sales.brands.reduce((n, b) => n + b.on_sale, 0).toLocaleString();
    $('s-sync').textContent = `Last checked ${when(S.sales.fetched_at)}` + (S.sales.failed.length ? ` · ${S.sales.failed.length} store(s) did not answer` : '');
    renderSale();
  }

  if (drops.status === 'fulfilled') {
    S.drops = drops.value;
    S.drops.products_tracked = S.drops.products_tracked || 0;
    $('d-count').textContent = (S.drops.total ?? S.drops.items.length).toLocaleString();
    $('d-tracked').textContent = S.drops.products_tracked.toLocaleString();
    $('d-sync').textContent = `Last compared ${when(S.drops.fetched_at)}`;
    $('d-since').textContent = `Tracking since ${day(S.drops.tracking_since)}`;
    const brands = [...new Set(S.drops.items.map(x => x.brand))].sort();
    renderDrops();
  }

  if (arrivals.status === 'fulfilled') {
    S.arrivals = arrivals.value;
    const brands = S.arrivals.brands.filter(b => b.items.length);
    $('n-brands').textContent = brands.length;
    $('n-sync').textContent = `Last checked ${when(S.arrivals.fetched_at)} · up to ${S.arrivals.per_brand} items per brand`;
    renderNew();
  }

  if (news.status === 'fulfilled') {
    S.news = news.value;
    $('w-count').textContent = S.news.articles.length;
    $('w-sync').textContent = `Collected ${when(S.news.fetched_at)}`;
    $('w-filter').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; $('w-filter').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); renderNews(b.dataset.f); };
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

  try {
    const idx = await getJSON('data/weekly/index.json');
    S.wkIdx = idx;
    if (idx.issues.length) {
      initIssues(idx);
    }
  } catch { $('wk-sync').textContent = 'The first issue comes out on Monday.'; }

  renderHome();
}

init();
