'use strict';

const $ = (sel, root = document) => root.querySelector(sel);

const fmt = (n, maxDigits = 2) =>
  new Intl.NumberFormat('tr-TR', { maximumFractionDigits: maxDigits }).format(n);

function parseNum(input) {
  const v = parseFloat(input.value.trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

function toDate(value) {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const longDate = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric', month: 'long', year: 'numeric', weekday: 'long'
});

function dayCount(a, b) {
  const utc = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((utc(b) - utc(a)) / 86400000);
}

function diffYmd(a, b) {
  let y = b.getFullYear() - a.getFullYear();
  let m = b.getMonth() - a.getMonth();
  let d = b.getDate() - a.getDate();
  if (d < 0) {
    m -= 1;
    d += new Date(b.getFullYear(), b.getMonth(), 0).getDate();
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  if (d < 0) d = 0;
  return { y, m, d };
}

function bindTabs(root) {
  root.querySelectorAll('.seg[role="tablist"] .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelectorAll('.seg[role="tablist"] .seg-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      root.querySelectorAll('.panel').forEach((p) => {
        p.hidden = p.id !== btn.dataset.panel;
      });
    });
  });
}

const KUR_CACHE_KEY = 'widiple.alsat';

const currencyNames = typeof Intl.DisplayNames === 'function'
  ? new Intl.DisplayNames('tr', { type: 'currency' })
  : null;

const GOLD_TYPES = [
  { code: 'ONS', name: 'Ons Altın' },
  { code: 'GRA', name: 'Gram Altın' },
  { code: 'HAS', name: 'Gram Has Altın' },
  { code: 'CEYREKALTIN', name: 'Çeyrek Altın' },
  { code: 'YARIMALTIN', name: 'Yarım Altın' },
  { code: 'TAMALTIN', name: 'Tam Altın' },
  { code: 'CUMHURIYETALTINI', name: 'Cumhuriyet Altını' },
  { code: 'ATAALTIN', name: 'Ata Altın' },
  { code: '14AYARALTIN', name: '14 Ayar Bilezik' },
  { code: '18AYARALTIN', name: '18 Ayar Bilezik' },
  { code: 'YIA', name: '22 Ayar Bilezik' },
  { code: 'IKIBUCUKALTIN', name: 'İkibuçuk Altın' },
  { code: 'BESLIALTIN', name: 'Beşli Altın' },
  { code: 'GREMSEALTIN', name: 'Gremse Altın' },
  { code: 'RESATALTIN', name: 'Reşat Altın' },
  { code: 'HAMITALTIN', name: 'Hamit Altın' },
  { code: 'GUMUS', name: 'Gram Gümüş' },
  { code: 'GPL', name: 'Gram Platin' },
  { code: 'PAL', name: 'Gram Paladyum' }
];

const GOLD_NAMES = Object.fromEntries(GOLD_TYPES.map((t) => [t.code, t.name]));

function fetchKurlar() {
  return fetch('https://finance.truncgil.com/api/today.json', { cache: 'no-store' })
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then((data) => {
      const rates = {};
      const gold = {};
      const assetTypes = ['Gold', 'Platinum', 'Palladium'];
      Object.entries((data && data.Rates) || {}).forEach(([code, item]) => {
        const buy = Number(item.Buying);
        const sell = Number(item.Selling);
        if (!Number.isFinite(buy) || !Number.isFinite(sell) || buy <= 0 || sell <= 0) return;

        if (assetTypes.includes(item.Type) && GOLD_NAMES[code]) {
          gold[code] = { buy, sell, name: GOLD_NAMES[code] };
          return;
        }
        if (item.Type !== 'Currency' || code === 'TRY') return;

        let name = code;
        if (currencyNames) {
          try { name = currencyNames.of(code) || code; } catch { /* isim yok */ }
        }
        rates[code] = { buy, sell, name };
      });
      if (!gold.ONS && gold.GRA) {
        gold.ONS = {
          buy: gold.GRA.buy * 31.1034768,
          sell: gold.GRA.sell * 31.1034768,
          name: GOLD_NAMES.ONS
        };
      }
      if (!Object.keys(rates).length) throw new Error('Boş kur verisi');

      let updatedAt = new Date().toISOString();
      const raw = data && data.Meta_Data && data.Meta_Data.Update_Date;
      const m = String(raw || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
      if (m) updatedAt = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).toISOString();

      return { rates, gold, updatedAt };
    });
}

function readKurCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(KUR_CACHE_KEY) || 'null');
    if (cached && cached.rates && cached.updatedAt) return cached;
  } catch { /* önbellek yok */ }
  return null;
}

function saveKurCache(data) {
  try {
    localStorage.setItem(KUR_CACHE_KEY, JSON.stringify({
      rates: data.rates,
      gold: data.gold,
      updatedAt: data.updatedAt
    }));
  } catch { /* depolama kapalı */ }
}

const fmtDateTime = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'güncel';
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(d);
};

const fold = (s) => s
  .toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i')
  .replace(/ş/g, 's')
  .replace(/ğ/g, 'g')
  .replace(/ü/g, 'u')
  .replace(/ö/g, 'o')
  .replace(/ç/g, 'c')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

// qrcode-generator varsayılan olarak karakterleri 8-bit'e kırpıyor (Türkçe bozuluyor).
// Byte modunu UTF-8'e çevir.
if (typeof qrcode !== 'undefined' && typeof qrcode.stringToBytes === 'function') {
  qrcode.stringToBytes = function (s) {
    return Array.from(new TextEncoder().encode(s));
  };
}

function animMain() {
  const main = document.querySelector('.main');
  if (!main) return;
  main.classList.remove('main-anim');
  void main.offsetWidth;
  main.classList.add('main-anim');
}

const icon = (paths, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor"
  stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const icons = {
  home: icon('<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  chevron: icon('<path d="m6 9 6 6 6-6"/>', 14),
  percent: icon('<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m15 9-6 6"/><path d="M9 9h.01"/><path d="M15 15h.01"/>'),
  cake: icon('<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3"/><path d="M12 8v3"/><path d="M17 8v3"/><path d="M7 4h.01"/><path d="M12 4h.01"/><path d="M17 4h.01"/>'),
  swap: icon('<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>'),
  car: icon('<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>'),
  water: icon('<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>'),
  banknote: icon('<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01"/><path d="M18 12h.01"/>'),
  coins: icon('<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>'),
  qr: icon('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3z"/><path d="M21 21h-3v-3"/><path d="M14 21h3"/><path d="M21 14v3"/>'),
  cadastre: icon('<path d="M21.3 8.7 8.7 21.3a2.4 2.4 0 0 1-3.4 0L2 18 14.7 5.3a2.4 2.4 0 0 1 3.4 0l3.2 3.4z"/><path d="m7.5 10.5 2 2"/><path d="m10.5 7.5 2 2"/><path d="m13.5 4.5 2 2"/>')
};

// Nav kategorileri
const categories = [
  { id: 'hesaplama', name: 'Hesaplama' },
  { id: 'finans', name: 'Finans' },
  { id: 'olusturucu', name: 'Oluşturucu' },
  { id: 'kadastro', name: 'Kadastro' }
];

const collapsedCats = new Set();

// Araçlar buraya eklenir: { id, name, desc, category: 'hesaplama', icon: 'ikon-adi', mount(root) }
const tools = [
  {
    id: 'yuzde',
    name: 'Yüzde & KDV',
    desc: 'Yüzde, indirim ve KDV hesaplarını anında yap.',
    keywords: 'yüzde indirim kdv fatura zam oran',
    category: 'hesaplama',
    icon: 'percent',
    mount: mountYuzde
  },
  {
    id: 'yas-tarih',
    name: 'Yaş & Tarih',
    desc: 'Yaşını, tarih farkını ve tarihe gün eklemeyi hesapla.',
    keywords: 'yaş doğum günü tarih farkı gün takvim',
    category: 'hesaplama',
    icon: 'cake',
    mount: mountYasTarih
  },
  {
    id: 'birim',
    name: 'Birim Çevirici',
    desc: 'Uzunluk, ağırlık, sıcaklık, hacim ve veri birimlerini çevir.',
    keywords: 'uzunluk ağırlık sıcaklık hacim veri çevirici',
    category: 'hesaplama',
    icon: 'swap',
    mount: mountBirim
  },
  {
    id: 'yakit',
    name: 'Yakıt Maliyeti',
    desc: 'Yol için yakıt tüketimini ve maliyetini hesapla.',
    keywords: 'yakıt benzin motorin litre km yol maliyet',
    category: 'hesaplama',
    icon: 'car',
    mount: mountYakit
  },
  {
    id: 'vki',
    name: 'VKİ & Su',
    desc: 'Vücut kitle indeksini ve günlük su ihtiyacını gör.',
    keywords: 'vki bmi boy kilo su sağlık kalori',
    category: 'hesaplama',
    icon: 'water',
    mount: mountVki
  },
  {
    id: 'doviz',
    name: 'Döviz',
    desc: 'Güncel kurlar, alış/satış ve çok satırlı hesaplama.',
    keywords: 'dolar euro sterlin kur döviz alış satış çevirici',
    category: 'finans',
    icon: 'banknote',
    mount: mountDoviz
  },
  {
    id: 'altin',
    name: 'Altın',
    desc: 'Altın, gümüş, platin ve paladyum fiyatları; çok satırlı TL hesaplaması.',
    keywords: 'altın gram çeyrek ons gümüş platin paladyum bilezik',
    category: 'finans',
    icon: 'coins',
    mount: mountAltin
  },
  {
    id: 'qr',
    name: 'QR Kod',
    desc: 'Bağlantı veya metni QR koda çevir; PNG indir.',
    keywords: 'qr karekod kod barkod link bağlantı',
    category: 'olusturucu',
    icon: 'qr',
    mount: mountQr
  },
  {
    id: 'oteleme',
    name: 'Öteleme & Dik Ayak',
    desc: 'Poligon koordinatlarından öteleme ve dik ayak/dik boy ile koordinat hesapla.',
    keywords: 'kadastro öteleme dik ayak dik boy poligon prizmatik koordinat',
    category: 'kadastro',
    icon: 'cadastre',
    mount: mountOteleme
  }
];

function renderNav(activeId) {
  $('#tool-nav').innerHTML = `
    <a class="nav-item" href="#/" data-id="home">${icons.home}<span>Ana Sayfa</span></a>
    ${categories.map((c) => {
      const expanded = !collapsedCats.has(c.id);
      return `
        <div class="nav-group">
          <button type="button" class="nav-cat" data-cat="${c.id}" aria-expanded="${expanded}" aria-controls="cat-${c.id}">
            <span>${c.name}</span>${icons.chevron}
          </button>
          <div class="nav-tools" id="cat-${c.id}"${expanded ? '' : ' hidden'}>
            ${tools.filter((t) => t.category === c.id).map((t) => `
              <a class="nav-item" href="#${t.id}" data-id="${t.id}">${icons[t.icon] || ''}<span>${t.name}</span></a>`).join('')}
          </div>
        </div>`;
    }).join('')}`;

  document.querySelectorAll('.nav-cat').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      $(`#cat-${btn.dataset.cat}`).hidden = open;
      if (open) collapsedCats.add(btn.dataset.cat);
      else collapsedCats.delete(btn.dataset.cat);
    });
  });

  document.querySelectorAll('.nav-item').forEach((a) => {
    const active = a.dataset.id === activeId;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function renderHome() {
  $('.page-head').hidden = true;
  document.title = 'widiple · küçük araçlar';
  $('#view').innerHTML = `
    <section class="home">
      <header class="home-head">
        <p class="home-kicker">Tarayıcıda çalışan araçlar</p>
        <h1>Küçük araçlar,<br><span>tek yerde.</span></h1>
        <p class="home-desc">Günlük işlerini hızlandıran pratik araçlar. Hepsi tarayıcında çalışır.</p>
        <div class="search-box home-search">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
            stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"></circle>
            <path d="m21 21-4.3-4.3"></path>
          </svg>
          <input id="home-search" class="input" type="search" placeholder="Araç veya hizmet ara..." aria-label="Araç ara" autocomplete="off">
        </div>
      </header>

      <div class="home-groups" id="home-groups"></div>

      <p class="home-trust">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
          stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="11" width="18" height="11" rx="2"></rect>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>
        Verilerin cihazından çıkmaz.
      </p>
    </section>`;

  const search = $('#home-search');
  const groups = $('#home-groups');
  const card = (t) => `
    <a class="home-tool" href="#${t.id}">
      <span class="home-tool-icon">${icons[t.icon] || ''}</span>
      <span class="home-tool-body">
        <span class="home-tool-name">${t.name}</span>
        <span class="home-tool-desc">${t.desc}</span>
      </span>
    </a>`;

  const renderTools = (query) => {
    const q = fold(query.trim());
    let total = 0;
    const html = categories.map((c) => {
      const matches = tools.filter((t) => t.category === c.id).filter((t) => !q
        || fold(`${t.name} ${t.desc} ${t.keywords || ''} ${c.name}`).includes(q));
      if (!matches.length) return '';
      total += matches.length;
      return `
        <section class="home-group">
          <div class="home-group-head">
            <h2>${c.name}</h2>
            <span>${matches.length} araç</span>
          </div>
          <div class="home-tools-grid">${matches.map(card).join('')}</div>
        </section>`;
    }).join('');
    groups.innerHTML = total
      ? html
      : '<p class="hint home-empty">Araç bulunamadı.</p>';
  };

  search.addEventListener('input', () => renderTools(search.value));
  renderTools('');
}

/* ---------- Yüzde & KDV ---------- */

function mountYuzde(root) {
  root.innerHTML = `
    <div class="card">
      <div class="seg" role="tablist" aria-label="Hesap türü">
        <button type="button" class="seg-btn active" role="tab" aria-selected="true" data-panel="panel-yuzde">Yüzde</button>
        <button type="button" class="seg-btn" role="tab" aria-selected="false" data-panel="panel-indirim">İndirim</button>
        <button type="button" class="seg-btn" role="tab" aria-selected="false" data-panel="panel-kdv">KDV</button>
      </div>

      <div class="panel" id="panel-yuzde">
        <div class="form-grid">
          <div>
            <label class="field-label" for="yz-amount">Tutar</label>
            <input id="yz-amount" class="input" inputmode="decimal" placeholder="1000" autocomplete="off">
          </div>
          <div>
            <label class="field-label" for="yz-rate">Yüzde (%)</label>
            <input id="yz-rate" class="input" inputmode="decimal" placeholder="20" autocomplete="off">
          </div>
        </div>
        <div class="results">
          <div class="result-row"><span class="result-label">Yüzde tutarı</span><span class="result-value" id="yz-part">—</span></div>
          <div class="result-row"><span class="result-label">Artırılmış tutar</span><span class="result-value" id="yz-plus">—</span></div>
          <div class="result-row"><span class="result-label">Azaltılmış tutar</span><span class="result-value" id="yz-minus">—</span></div>
        </div>
      </div>

      <div class="panel" id="panel-indirim" hidden>
        <div class="form-grid">
          <div>
            <label class="field-label" for="disc-price">Fiyat</label>
            <input id="disc-price" class="input" inputmode="decimal" placeholder="1000" autocomplete="off">
          </div>
          <div>
            <label class="field-label" for="disc-rate">İndirim (%)</label>
            <input id="disc-rate" class="input" inputmode="decimal" placeholder="25" autocomplete="off">
          </div>
        </div>
        <div class="results">
          <div class="result-row"><span class="result-label">İndirimli fiyat</span><span class="result-value primary" id="disc-final">—</span></div>
          <div class="result-row"><span class="result-label">İndirim tutarı</span><span class="result-value" id="disc-off">—</span></div>
        </div>
      </div>

      <div class="panel" id="panel-kdv" hidden>
        <label class="field-label" for="kdv-amount">Tutar</label>
        <input id="kdv-amount" class="input input-short" inputmode="decimal" placeholder="1000" autocomplete="off">
        <p class="field-label unit-label">KDV oranı</p>
        <div class="rate-options">
          <div class="chips" role="group" aria-label="KDV oranı">
            <button type="button" class="chip active" data-rate="20" aria-pressed="true">%20</button>
            <button type="button" class="chip" data-rate="10" aria-pressed="false">%10</button>
            <button type="button" class="chip" data-rate="1" aria-pressed="false">%1</button>
          </div>
          <input id="kdv-custom" class="input input-rate" inputmode="decimal" placeholder="Özel %" aria-label="Özel KDV oranı" autocomplete="off">
        </div>
        <div class="seg seg-dir" role="group" aria-label="Hesaplama yönü">
          <button type="button" class="seg-btn active" data-dir="add" aria-pressed="true">Hariçten dahile</button>
          <button type="button" class="seg-btn" data-dir="sub" aria-pressed="false">Dahilden hariçe</button>
        </div>
        <div class="results">
          <div class="result-row"><span class="result-label">KDV tutarı</span><span class="result-value" id="kdv-tax">—</span></div>
          <div class="result-row"><span class="result-label" id="kdv-total-label">KDV dahil toplam</span><span class="result-value primary" id="kdv-total">—</span></div>
        </div>
      </div>
    </div>`;

  const num = (id) => parseNum($('#' + id, root));
  const set = (id, value) => { $('#' + id, root).textContent = value; };

  bindTabs(root);

  const calcYuzde = () => {
    const amount = num('yz-amount');
    const rate = num('yz-rate');
    if (amount === null || rate === null) {
      set('yz-part', '—'); set('yz-plus', '—'); set('yz-minus', '—');
      return;
    }
    const part = amount * rate / 100;
    set('yz-part', fmt(part));
    set('yz-plus', fmt(amount + part));
    set('yz-minus', fmt(amount - part));
  };

  const calcIndirim = () => {
    const price = num('disc-price');
    const rate = num('disc-rate');
    if (price === null || rate === null) {
      set('disc-final', '—'); set('disc-off', '—');
      return;
    }
    const off = price * rate / 100;
    set('disc-final', fmt(price - off));
    set('disc-off', fmt(off));
  };

  let kdvDir = 'add';
  let kdvRate = 20;
  const calcKdv = () => {
    const amount = num('kdv-amount');
    if (amount === null || kdvRate === null) {
      set('kdv-tax', '—'); set('kdv-total', '—');
      return;
    }
    const rate = kdvRate;
    if (kdvDir === 'add') {
      const tax = amount * rate / 100;
      $('#kdv-total-label', root).textContent = 'KDV dahil toplam';
      set('kdv-tax', fmt(tax));
      set('kdv-total', fmt(amount + tax));
    } else {
      const net = amount / (1 + rate / 100);
      $('#kdv-total-label', root).textContent = 'KDV hariç toplam';
      set('kdv-tax', fmt(amount - net));
      set('kdv-total', fmt(net));
    }
  };

  ['yz-amount', 'yz-rate'].forEach((id) => $('#' + id, root).addEventListener('input', calcYuzde));
  ['disc-price', 'disc-rate'].forEach((id) => $('#' + id, root).addEventListener('input', calcIndirim));
  $('#kdv-amount', root).addEventListener('input', calcKdv);

  const customRate = $('#kdv-custom', root);
  root.querySelectorAll('.rate-options .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      kdvRate = Number(btn.dataset.rate);
      customRate.value = '';
      root.querySelectorAll('.rate-options .chip').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      calcKdv();
    });
  });
  customRate.addEventListener('input', () => {
    kdvRate = parseNum(customRate);
    root.querySelectorAll('.rate-options .chip').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    calcKdv();
  });

  root.querySelectorAll('.seg-dir .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      kdvDir = btn.dataset.dir;
      root.querySelectorAll('.seg-dir .seg-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      calcKdv();
    });
  });
}

/* ---------- Yaş & Tarih ---------- */

function mountYasTarih(root) {
  root.innerHTML = `
    <div class="card">
      <div class="seg" role="tablist" aria-label="Hesap türü">
        <button type="button" class="seg-btn active" role="tab" aria-selected="true" data-panel="panel-yas">Yaş</button>
        <button type="button" class="seg-btn" role="tab" aria-selected="false" data-panel="panel-fark">Tarih farkı</button>
        <button type="button" class="seg-btn" role="tab" aria-selected="false" data-panel="panel-ekle">Gün ekle</button>
      </div>

      <div class="panel" id="panel-yas">
        <div class="form-grid">
          <div>
            <label class="field-label" for="yas-date">Doğum tarihi</label>
            <input type="date" id="yas-date" class="input">
          </div>
        </div>
        <div class="results">
          <div class="result-row"><span class="result-label">Yaş</span><span class="result-value primary" id="yas-age">—</span></div>
          <div class="result-row"><span class="result-label">Toplam gün</span><span class="result-value" id="yas-days">—</span></div>
        </div>
      </div>

      <div class="panel" id="panel-fark" hidden>
        <div class="form-grid">
          <div>
            <label class="field-label" for="fark-start">Başlangıç</label>
            <input type="date" id="fark-start" class="input">
          </div>
          <div>
            <label class="field-label" for="fark-end">Bitiş</label>
            <input type="date" id="fark-end" class="input">
          </div>
        </div>
        <div class="results">
          <div class="result-row"><span class="result-label">Toplam gün</span><span class="result-value primary" id="fark-days">—</span></div>
          <div class="result-row"><span class="result-label">Yıl, ay, gün</span><span class="result-value" id="fark-ymd">—</span></div>
        </div>
      </div>

      <div class="panel" id="panel-ekle" hidden>
        <div class="form-grid">
          <div>
            <label class="field-label" for="ekle-date">Tarih</label>
            <input type="date" id="ekle-date" class="input">
          </div>
          <div>
            <label class="field-label" for="ekle-days">Gün sayısı</label>
            <input id="ekle-days" class="input" inputmode="numeric" placeholder="30" autocomplete="off">
          </div>
        </div>
        <div class="results">
          <div class="result-row"><span class="result-label">Yeni tarih</span><span class="result-value primary" id="ekle-result">—</span></div>
        </div>
      </div>
    </div>`;

  bindTabs(root);

  const calcYas = () => {
    const birth = toDate($('#yas-date', root).value);
    const today = new Date();
    if (!birth || birth > today) {
      $('#yas-age', root).textContent = '—';
      $('#yas-days', root).textContent = '—';
      return;
    }
    const { y, m, d } = diffYmd(birth, today);
    $('#yas-age', root).textContent = `${y} yıl ${m} ay ${d} gün`;
    $('#yas-days', root).textContent = fmt(dayCount(birth, today), 0);
  };

  const calcFark = () => {
    const a = toDate($('#fark-start', root).value);
    const b = toDate($('#fark-end', root).value);
    if (!a || !b) {
      $('#fark-days', root).textContent = '—';
      $('#fark-ymd', root).textContent = '—';
      return;
    }
    const [from, to] = a <= b ? [a, b] : [b, a];
    const { y, m, d } = diffYmd(from, to);
    $('#fark-days', root).textContent = fmt(dayCount(from, to), 0);
    $('#fark-ymd', root).textContent = `${y} yıl ${m} ay ${d} gün`;
  };

  const calcEkle = () => {
    const base = toDate($('#ekle-date', root).value);
    const days = parseNum($('#ekle-days', root));
    if (!base || days === null) {
      $('#ekle-result', root).textContent = '—';
      return;
    }
    const result = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Math.trunc(days));
    $('#ekle-result', root).textContent = longDate.format(result);
  };

  $('#yas-date', root).addEventListener('input', calcYas);
  ['fark-start', 'fark-end'].forEach((id) => $('#' + id, root).addEventListener('input', calcFark));
  ['ekle-date', 'ekle-days'].forEach((id) => $('#' + id, root).addEventListener('input', calcEkle));
}

/* ---------- Birim Çevirici ---------- */

function mountBirim(root) {
  const groups = {
    uzunluk: {
      name: 'Uzunluk',
      defaults: ['m', 'cm'],
      units: { mm: 0.001, cm: 0.01, m: 1, km: 1000, 'inç': 0.0254, ft: 0.3048, mil: 1609.344 }
    },
    agirlik: {
      name: 'Ağırlık',
      defaults: ['kg', 'g'],
      units: { mg: 0.000001, g: 0.001, kg: 1, ton: 1000, lb: 0.45359237, oz: 0.028349523125 }
    },
    hacim: {
      name: 'Hacim',
      defaults: ['L', 'ml'],
      units: {
        ml: 0.001, cl: 0.01, L: 1, 'm³': 1000,
        'su bardağı': 0.2, 'çay bardağı': 0.1, 'yemek kaşığı': 0.015, galon: 3.785411784
      }
    },
    veri: {
      name: 'Veri',
      defaults: ['GB', 'MB'],
      units: { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 }
    }
  };

  const tempUnits = ['°C', '°F', 'K'];
  const tempConvert = (value, from, to) => {
    const c = from === '°C' ? value : from === '°F' ? (value - 32) * 5 / 9 : value - 273.15;
    if (to === '°C') return c;
    if (to === '°F') return c * 9 / 5 + 32;
    return c + 273.15;
  };

  root.innerHTML = `
    <div class="card">
      <div class="seg" role="tablist" aria-label="Birim türü">
        ${Object.entries(groups).map(([id, g], i) => `
          <button type="button" class="seg-btn${i === 0 ? ' active' : ''}" role="tab" aria-selected="${i === 0}" data-panel="panel-${id}">${g.name}</button>`).join('')}
        <button type="button" class="seg-btn" role="tab" aria-selected="false" data-panel="panel-sicaklik">Sıcaklık</button>
      </div>

      ${Object.entries(groups).map(([id, g], i) => {
        const keys = Object.keys(g.units);
        return `
        <div class="panel" id="panel-${id}"${i === 0 ? '' : ' hidden'}>
          <label class="field-label" for="unit-${id}-value">Değer</label>
          <input id="unit-${id}-value" class="input input-short" inputmode="decimal" value="1" autocomplete="off">
          <p class="field-label unit-label">Birim</p>
          <div class="chips" role="group" aria-label="Birim seçimi">
            ${keys.map((u) => `<button type="button" class="chip${u === g.defaults[0] ? ' active' : ''}" data-unit="${u}" aria-pressed="${u === g.defaults[0]}">${u}</button>`).join('')}
          </div>
          <div class="results" id="unit-${id}-out"></div>
        </div>`;
      }).join('')}

      <div class="panel" id="panel-sicaklik" hidden>
        <label class="field-label" for="unit-temp-value">Değer</label>
        <input id="unit-temp-value" class="input input-short" inputmode="decimal" value="1" autocomplete="off">
        <p class="field-label unit-label">Birim</p>
        <div class="chips" role="group" aria-label="Birim seçimi">
          ${tempUnits.map((u) => `<button type="button" class="chip${u === '°C' ? ' active' : ''}" data-unit="${u}" aria-pressed="${u === '°C'}">${u}</button>`).join('')}
        </div>
        <div class="results" id="unit-temp-out"></div>
      </div>
    </div>`;

  bindTabs(root);

  const fillRows = (container, units, source) => {
    container.innerHTML = units.filter((u) => u !== source).map((u) => `
      <div class="result-row"><span class="result-label">${u}</span><span class="result-value" data-unit="${u}">—</span></div>`).join('');
  };

  Object.entries(groups).forEach(([id, group]) => {
    const units = Object.keys(group.units);
    const value = $('#unit-' + id + '-value', root);
    const container = $('#unit-' + id + '-out', root);
    const panel = container.parentElement;
    let source = group.defaults[0];

    const calc = () => {
      const v = parseNum(value);
      units.filter((u) => u !== source).forEach((u) => {
        container.querySelector('[data-unit="' + u + '"]').textContent =
          v === null ? '—' : fmt(v * group.units[source] / group.units[u], 4);
      });
    };

    const select = (btn) => {
      source = btn.dataset.unit;
      panel.querySelectorAll('.chip').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      fillRows(container, units, source);
      calc();
    };

    panel.querySelectorAll('.chip').forEach((btn) => btn.addEventListener('click', () => select(btn)));
    value.addEventListener('input', calc);
    fillRows(container, units, source);
    calc();
  });

  const tempValue = $('#unit-temp-value', root);
  const tempContainer = $('#unit-temp-out', root);
  const tempPanel = tempContainer.parentElement;
  let tempSource = '°C';

  const calcTemp = () => {
    const v = parseNum(tempValue);
    tempUnits.filter((u) => u !== tempSource).forEach((u) => {
      tempContainer.querySelector('[data-unit="' + u + '"]').textContent =
        v === null ? '—' : fmt(tempConvert(v, tempSource, u), 2);
    });
  };

  const selectTemp = (btn) => {
    tempSource = btn.dataset.unit;
    tempPanel.querySelectorAll('.chip').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    fillRows(tempContainer, tempUnits, tempSource);
    calcTemp();
  };

  tempPanel.querySelectorAll('.chip').forEach((btn) => btn.addEventListener('click', () => selectTemp(btn)));
  tempValue.addEventListener('input', calcTemp);
  fillRows(tempContainer, tempUnits, tempSource);
  calcTemp();
}

/* ---------- Yakıt Maliyeti ---------- */

function mountYakit(root) {
  root.innerHTML = `
    <div class="card">
      <div class="form-grid three">
        <div>
          <label class="field-label" for="fuel-distance">Mesafe (km)</label>
          <input id="fuel-distance" class="input" inputmode="decimal" placeholder="300" autocomplete="off">
        </div>
        <div>
          <label class="field-label" for="fuel-cons">Tüketim (L/100 km)</label>
          <input id="fuel-cons" class="input" inputmode="decimal" placeholder="7" autocomplete="off">
        </div>
        <div>
          <label class="field-label" for="fuel-price">Yakıt fiyatı (TL/L)</label>
          <input id="fuel-price" class="input" inputmode="decimal" placeholder="45" autocomplete="off">
        </div>
      </div>
      <div class="results">
        <div class="result-row"><span class="result-label">Toplam yakıt</span><span class="result-value" id="fuel-liters">—</span></div>
        <div class="result-row"><span class="result-label">Km başına</span><span class="result-value" id="fuel-perkm">—</span></div>
        <div class="result-row"><span class="result-label">Toplam maliyet</span><span class="result-value primary" id="fuel-cost">—</span></div>
      </div>
    </div>`;

  const calc = () => {
    const distance = parseNum($('#fuel-distance', root));
    const cons = parseNum($('#fuel-cons', root));
    const price = parseNum($('#fuel-price', root));
    if (distance === null || cons === null || price === null) {
      $('#fuel-liters', root).textContent = '—';
      $('#fuel-perkm', root).textContent = '—';
      $('#fuel-cost', root).textContent = '—';
      return;
    }
    const liters = distance * cons / 100;
    const cost = liters * price;
    $('#fuel-liters', root).textContent = fmt(liters) + ' L';
    $('#fuel-perkm', root).textContent = distance > 0 ? fmt(cost / distance) + ' TL' : '—';
    $('#fuel-cost', root).textContent = fmt(cost) + ' TL';
  };

  ['fuel-distance', 'fuel-cons', 'fuel-price'].forEach((id) => $('#' + id, root).addEventListener('input', calc));
}

/* ---------- VKİ & Su ---------- */

function mountVki(root) {
  root.innerHTML = `
    <div class="card">
      <div class="form-grid">
        <div>
          <label class="field-label" for="vki-height">Boy (cm)</label>
          <input id="vki-height" class="input" inputmode="decimal" placeholder="175" autocomplete="off">
        </div>
        <div>
          <label class="field-label" for="vki-weight">Kilo (kg)</label>
          <input id="vki-weight" class="input" inputmode="decimal" placeholder="70" autocomplete="off">
        </div>
      </div>
      <div class="results">
        <div class="result-row"><span class="result-label">VKİ</span><span class="result-value primary" id="vki-value">—</span></div>
        <div class="result-row"><span class="result-label">Kategori</span><span class="result-value" id="vki-cat">—</span></div>
        <div class="result-row"><span class="result-label">İdeal kilo aralığı</span><span class="result-value" id="vki-ideal">—</span></div>
        <div class="result-row"><span class="result-label">Günlük su</span><span class="result-value" id="vki-water">—</span></div>
      </div>
      <p class="hint">Tahmini değerlerdir; sağlık durumuna göre farklılık gösterebilir.</p>
    </div>`;

  const calc = () => {
    const height = parseNum($('#vki-height', root));
    const weight = parseNum($('#vki-weight', root));
    if (!height || !weight || height <= 0 || weight <= 0) {
      ['vki-value', 'vki-cat', 'vki-ideal', 'vki-water'].forEach((id) => { $('#' + id, root).textContent = '—'; });
      return;
    }
    const m = height / 100;
    const bmi = weight / (m * m);
    let cat = 'Normal';
    if (bmi < 18.5) cat = 'Zayıf';
    else if (bmi < 25) cat = 'Normal';
    else if (bmi < 30) cat = 'Fazla kilolu';
    else cat = 'Obez';

    $('#vki-value', root).textContent = fmt(bmi, 1);
    $('#vki-cat', root).textContent = cat;
    $('#vki-ideal', root).textContent = `${fmt(18.5 * m * m, 1)} – ${fmt(24.9 * m * m, 1)} kg`;
    $('#vki-water', root).textContent = `${fmt(weight * 0.035, 1)} L`;
  };

  ['vki-height', 'vki-weight'].forEach((id) => $('#' + id, root).addEventListener('input', calc));
}

/* ---------- Alış / Satış ---------- */

/* ---------- Döviz ---------- */

function mountDoviz(root) {
  const fallback = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'SAR', 'RUB', 'AED', 'CNY', 'DKK', 'SEK', 'NOK', 'KWD', 'QAR', 'RON', 'KRW'];
  const priority = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'SAR', 'RUB', 'AED', 'CNY', 'DKK', 'SEK', 'NOK', 'KWD', 'QAR', 'RON', 'KRW'];

  root.innerHTML = `
    <div class="card">
      <div class="rate-head">
        <div>
          <span class="section-title">Güncel Kurlar</span>
          <p class="hint" id="kur-status">Kurlar yükleniyor…</p>
        </div>
        <button type="button" class="chip" id="kur-refresh">Yenile</button>
      </div>
      <div class="quote-scroll">
        <div class="quote-grid" id="kur-price-rows"></div>
      </div>
    </div>

    <div class="card">
      <div class="calc-head">
        <span class="section-title">Hesaplama</span>
        <div class="seg" role="group" aria-label="İşlem yönü">
          <button type="button" class="seg-btn" data-side="buy" aria-pressed="false">Alış</button>
          <button type="button" class="seg-btn active" data-side="sell" aria-pressed="true">Satış</button>
        </div>
      </div>
      <div class="fx-rows" id="kur-rows"></div>
      <button type="button" class="fx-add" id="kur-add">+ Döviz ekle</button>
      <div class="total-box">
        <span class="total-label" id="kur-total-label">Toplam (Satış)</span>
        <span class="total-value" id="kur-total">—</span>
        <div class="equiv-row">
          <label class="field-label" for="kur-target">Karşılığı</label>
          <select id="kur-target" class="input input-rate" aria-label="Karşılık para birimi"></select>
          <span class="equiv-value" id="kur-equiv">—</span>
        </div>
      </div>
    </div>`;

  const priceRows = $('#kur-price-rows', root);
  const rowsBox = $('#kur-rows', root);
  const addBtn = $('#kur-add', root);
  const targetSelect = $('#kur-target', root);
  const totalOut = $('#kur-total', root);
  const totalLabel = $('#kur-total-label', root);
  const equivOut = $('#kur-equiv', root);
  const status = $('#kur-status', root);
  const refreshBtn = $('#kur-refresh', root);
  let rates = null;
  let side = 'sell';

  const setStatus = (text, isError) => {
    status.textContent = text;
    status.classList.toggle('error', Boolean(isError));
  };

  const codes = () => (rates ? Object.keys(rates) : fallback).slice().sort((a, b) => {
    const ia = priority.indexOf(a);
    const ib = priority.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });

  const rateOf = (cur) => {
    const item = rates ? rates[cur] : null;
    return item ? item[side === 'buy' ? 'buy' : 'sell'] : null;
  };

  const renderPrices = () => {
    if (!rates) return;
    priceRows.innerHTML = codes().map((c) => `
      <div class="quote-card">
        <div class="quote-head">
          <span class="quote-badge">${c}</span>
          <span class="quote-name">${rates[c].name}</span>
        </div>
        <div class="quote-prices">
          <div class="quote-price"><span>Alış</span><strong>${fmt(rates[c].buy, 4)}</strong></div>
          <div class="quote-price"><span>Satış</span><strong class="sell">${fmt(rates[c].sell, 4)}</strong></div>
        </div>
      </div>`).join('');
  };

  const optionsHtml = (selected) => codes().map((c) => {
    const name = rates && rates[c] ? rates[c].name : '';
    return `<option value="${c}"${c === selected ? ' selected' : ''}>${name ? c + ' · ' + name : c}</option>`;
  }).join('');

  const refreshOptions = () => {
    const list = codes();
    rowsBox.querySelectorAll('.fx-currency').forEach((sel) => {
      const cur = sel.value;
      sel.innerHTML = optionsHtml(cur);
      sel.value = list.includes(cur) ? cur : (list.includes('USD') ? 'USD' : list[0]);
    });
    const target = targetSelect.value;
    targetSelect.innerHTML = optionsHtml(target);
    targetSelect.value = list.includes(target) ? target : (list.includes('USD') ? 'USD' : list[0]);
  };

  const syncRemove = () => {
    const rows = rowsBox.querySelectorAll('.fx-row');
    rows.forEach((row) => { row.querySelector('.fx-remove').disabled = rows.length === 1; });
  };

  const recalc = () => {
    let sum = 0;
    rowsBox.querySelectorAll('.fx-row').forEach((row) => {
      const amount = parseNum(row.querySelector('.fx-amount'));
      const cur = row.querySelector('.fx-currency').value;
      const rate = rateOf(cur);
      const out = row.querySelector('.fx-row-total');
      if (amount === null || rate === null) {
        out.textContent = '—';
        return;
      }
      const tl = amount * rate;
      sum += tl;
      out.textContent = fmt(tl, 2) + ' TL';
    });
    totalOut.textContent = rates ? fmt(sum, 2) + ' TL' : '—';
    const targetRate = rateOf(targetSelect.value);
    equivOut.textContent = rates && targetRate ? `${fmt(sum / targetRate, 2)} ${targetSelect.value}` : '—';
  };

  const addRow = (focus = false) => {
    const row = document.createElement('div');
    row.className = 'fx-row';
    row.innerHTML = `
      <div class="fx-pair">
        <input class="fx-amount" inputmode="decimal" aria-label="Miktar" placeholder="Miktar" autocomplete="off">
        <select class="fx-currency" aria-label="Döviz">${optionsHtml('USD')}</select>
      </div>
      <span class="fx-row-total">—</span>
      <button type="button" class="icon-btn fx-remove" aria-label="Satırı kaldır" title="Satırı kaldır">×</button>`;
    rowsBox.appendChild(row);
    row.querySelector('.fx-amount').addEventListener('input', recalc);
    row.querySelector('.fx-currency').addEventListener('change', recalc);
    row.querySelector('.fx-remove').addEventListener('click', () => {
      if (rowsBox.children.length <= 1) return;
      row.remove();
      syncRemove();
      recalc();
    });
    syncRemove();
    recalc();
    if (focus) row.querySelector('.fx-amount').focus();
  };

  const applyRates = (data) => {
    rates = data.rates;
    setStatus('Serbest piyasa · ' + fmtDateTime(data.updatedAt));
    saveKurCache(data);
    renderPrices();
    refreshOptions();
    recalc();
  };

  const loadRates = () => {
    refreshBtn.disabled = true;
    setStatus(rates ? 'Kurlar yenileniyor…' : 'Kurlar yükleniyor…');
    fetchKurlar()
      .then(applyRates)
      .catch((e) => {
        console.error('Alış/satış kurları alınamadı', e);
        if (!rates) setStatus('Kurlar alınamadı. İnternet bağlantını kontrol et.', true);
        else setStatus(status.textContent + ' · güncellenemedi');
      })
      .finally(() => {
        refreshBtn.disabled = false;
      });
  };

  const cached = readKurCache();
  if (cached) {
    rates = cached.rates;
    setStatus('Serbest piyasa · ' + fmtDateTime(cached.updatedAt) + ' (kayıtlı)');
    renderPrices();
  }

  refreshOptions();
  addRow();
  targetSelect.addEventListener('change', recalc);
  addBtn.addEventListener('click', () => addRow(true));
  refreshBtn.addEventListener('click', loadRates);
  root.querySelectorAll('.calc-head .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      side = btn.dataset.side;
      root.querySelectorAll('.calc-head .seg-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      totalLabel.textContent = 'Toplam (' + (side === 'buy' ? 'Alış' : 'Satış') + ')';
      recalc();
    });
  });
  recalc();
  loadRates();
}

/* ---------- Altın ---------- */

function mountAltin(root) {
  root.innerHTML = `
    <div class="card">
      <div class="rate-head">
        <div>
          <span class="section-title">Güncel Fiyatlar</span>
          <p class="hint" id="gold-status">Kurlar yükleniyor…</p>
        </div>
        <button type="button" class="chip" id="gold-refresh">Yenile</button>
      </div>
      <div class="quote-scroll">
        <div class="quote-grid" id="gold-price-rows"></div>
      </div>
    </div>

    <div class="card">
      <div class="calc-head">
        <span class="section-title">Hesaplama</span>
        <div class="seg" role="group" aria-label="İşlem yönü">
          <button type="button" class="seg-btn" data-side="buy" aria-pressed="false">Alış</button>
          <button type="button" class="seg-btn active" data-side="sell" aria-pressed="true">Satış</button>
        </div>
      </div>
      <div class="fx-rows" id="gold-rows"></div>
      <button type="button" class="fx-add" id="gold-add">+ Ürün ekle</button>
      <div class="total-box">
        <span class="total-label" id="gold-total-label">Toplam (Satış)</span>
        <span class="total-value" id="gold-total">—</span>
      </div>
    </div>`;

  const priceRows = $('#gold-price-rows', root);
  const rowsBox = $('#gold-rows', root);
  const addBtn = $('#gold-add', root);
  const status = $('#gold-status', root);
  const refreshBtn = $('#gold-refresh', root);
  const totalOut = $('#gold-total', root);
  const totalLabel = $('#gold-total-label', root);
  let gold = null;
  let side = 'sell';

  const setStatus = (text, isError) => {
    status.textContent = text;
    status.classList.toggle('error', Boolean(isError));
  };

  const available = () => (gold ? GOLD_TYPES.filter((t) => gold[t.code]) : GOLD_TYPES);

  const optionsHtml = (selected) => available().map((t) => (
    `<option value="${t.code}"${t.code === selected ? ' selected' : ''}>${t.name}</option>`
  )).join('');

  const rateOf = (code) => {
    const item = gold ? gold[code] : null;
    return item ? item[side === 'buy' ? 'buy' : 'sell'] : null;
  };

  const renderPrices = () => {
    priceRows.innerHTML = available().map((t) => {
      const item = gold[t.code];
      return `
        <div class="quote-card">
          <div class="quote-head">
            <span class="quote-icon">${icons.coins}</span>
            <span class="quote-name">${t.name}</span>
          </div>
          <div class="quote-prices">
            <div class="quote-price"><span>Alış</span><strong>${fmt(item.buy, 2)}</strong></div>
            <div class="quote-price"><span>Satış</span><strong class="sell">${fmt(item.sell, 2)}</strong></div>
          </div>
        </div>`;
    }).join('');
  };

  const syncRemove = () => {
    const rows = rowsBox.querySelectorAll('.gold-calc-row');
    rows.forEach((row) => { row.querySelector('.gold-remove').disabled = rows.length === 1; });
  };

  const recalc = () => {
    let sum = 0;
    rowsBox.querySelectorAll('.gold-calc-row').forEach((row) => {
      const amount = parseNum(row.querySelector('.gold-amount'));
      const code = row.querySelector('.gold-type').value;
      const rate = rateOf(code);
      const out = row.querySelector('.gold-row-total');
      if (amount === null || rate === null) {
        out.textContent = '—';
        return;
      }
      const tl = amount * rate;
      sum += tl;
      out.textContent = fmt(tl, 2) + ' TL';
    });
    totalOut.textContent = gold ? fmt(sum, 2) + ' TL' : '—';
  };

  const addRow = (focus = false) => {
    const row = document.createElement('div');
    row.className = 'fx-row gold-calc-row';
    row.innerHTML = `
      <div class="fx-pair">
        <input class="fx-amount gold-amount" inputmode="decimal" aria-label="Miktar" placeholder="Miktar" autocomplete="off">
        <select class="fx-currency gold-type" aria-label="Ürün türü">${optionsHtml('GRA')}</select>
      </div>
      <span class="fx-row-total gold-row-total">—</span>
      <button type="button" class="icon-btn gold-remove" aria-label="Satırı kaldır" title="Satırı kaldır">×</button>`;
    rowsBox.appendChild(row);
    row.querySelector('.gold-amount').addEventListener('input', recalc);
    row.querySelector('.gold-type').addEventListener('change', recalc);
    row.querySelector('.gold-remove').addEventListener('click', () => {
      if (rowsBox.children.length <= 1) return;
      row.remove();
      syncRemove();
      recalc();
    });
    syncRemove();
    recalc();
    if (focus) row.querySelector('.gold-amount').focus();
  };

  const refreshOptions = () => {
    const list = available();
    rowsBox.querySelectorAll('.gold-type').forEach((sel) => {
      const current = sel.value;
      sel.innerHTML = optionsHtml(current);
      sel.value = list.some((t) => t.code === current) ? current : 'GRA';
    });
  };

  const applyRates = (data) => {
    if (!data.gold || !Object.keys(data.gold).length) throw new Error('Altın verisi yok');
    gold = data.gold;
    setStatus('Serbest piyasa · ' + fmtDateTime(data.updatedAt));
    saveKurCache(data);
    renderPrices();
    refreshOptions();
    recalc();
  };

  const loadRates = () => {
    refreshBtn.disabled = true;
    setStatus(gold ? 'Kurlar yenileniyor…' : 'Kurlar yükleniyor…');
    fetchKurlar()
      .then(applyRates)
      .catch((e) => {
        console.error('Altın kurları alınamadı', e);
        if (!gold) setStatus('Altın fiyatları alınamadı. İnternet bağlantını kontrol et.', true);
        else setStatus(status.textContent + ' · güncellenemedi');
      })
      .finally(() => {
        refreshBtn.disabled = false;
      });
  };

  const cached = readKurCache();
  if (cached && cached.gold) {
    gold = cached.gold;
    setStatus('Serbest piyasa · ' + fmtDateTime(cached.updatedAt) + ' (kayıtlı)');
    renderPrices();
  }

  addRow();
  addBtn.addEventListener('click', () => addRow(true));
  refreshBtn.addEventListener('click', loadRates);
  root.querySelectorAll('.seg[role="group"] .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      side = btn.dataset.side;
      root.querySelectorAll('.seg[role="group"] .seg-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      totalLabel.textContent = 'Toplam (' + (side === 'buy' ? 'Alış' : 'Satış') + ')';
      recalc();
    });
  });
  recalc();
  loadRates();
}

/* ---------- QR Kod ---------- */

function mountQr(root) {
  root.innerHTML = `
    <div class="qr-layout">
      <div class="qr-side">
        <div class="card">
          <span class="section-title">İçerik</span>
          <div class="qr-types" id="qr-types" role="tablist" aria-label="QR türü">
            <button type="button" class="qr-type is-active" data-type="text" role="tab" aria-selected="true">Metin/URL</button>
            <button type="button" class="qr-type" data-type="wifi" role="tab" aria-selected="false">Wi-Fi</button>
            <button type="button" class="qr-type" data-type="geo" role="tab" aria-selected="false">Konum</button>
            <button type="button" class="qr-type" data-type="vcard" role="tab" aria-selected="false">Kişi</button>
            <button type="button" class="qr-type" data-type="email" role="tab" aria-selected="false">E-posta</button>
            <button type="button" class="qr-type" data-type="tel" role="tab" aria-selected="false">Telefon</button>
            <button type="button" class="qr-type" data-type="sms" role="tab" aria-selected="false">SMS</button>
            <button type="button" class="qr-type" data-type="event" role="tab" aria-selected="false">Etkinlik</button>
            <button type="button" class="qr-type" data-type="wa" role="tab" aria-selected="false">WhatsApp</button>
          </div>
          <div class="qr-fields" id="qr-fields"></div>
        </div>

        <div class="card">
          <span class="section-title">Özelleştirme</span>
          <div class="qr-options">
            <div>
              <label class="field-label" for="qr-level">Hata düzeltme</label>
              <select id="qr-level" class="input input-short">
                <option value="L">Düşük (L)</option>
                <option value="M" selected>Orta (M)</option>
                <option value="Q">Yüksek (Q)</option>
                <option value="H">En yüksek (H)</option>
              </select>
            </div>
            <div class="qr-color-field">
              <span class="field-label">QR rengi</span>
              <div class="color-row" id="qr-color-row">
                <button type="button" class="swatch is-active" data-color="#111111" style="--c:#111111" aria-label="Siyah" aria-pressed="true"></button>
                <button type="button" class="swatch" data-color="#0f6b3e" style="--c:#0f6b3e" aria-label="Yeşil" aria-pressed="false"></button>
                <button type="button" class="swatch" data-color="#1d4ed8" style="--c:#1d4ed8" aria-label="Mavi" aria-pressed="false"></button>
                <button type="button" class="swatch" data-color="#b91c1c" style="--c:#b91c1c" aria-label="Kırmızı" aria-pressed="false"></button>
                <button type="button" class="swatch" data-color="#7e22ce" style="--c:#7e22ce" aria-label="Mor" aria-pressed="false"></button>
                <button type="button" class="swatch swatch-custom" id="qr-color-toggle" title="Özel renk" aria-label="Özel renk" aria-expanded="false">
                  <span class="swatch-dot" id="qr-color-dot" style="background:#111111"></span>
                </button>
              </div>
              <div class="color-picker" id="qr-color-pop" hidden>
                <div class="cp-area" id="cp-area">
                  <span class="cp-thumb" id="cp-thumb"></span>
                </div>
                <div class="cp-hue" id="cp-hue">
                  <span class="cp-hue-thumb" id="cp-hue-thumb"></span>
                </div>
                <div class="cp-foot">
                  <span class="cp-preview" id="cp-preview"></span>
                  <input type="text" id="qr-color" class="cp-hex" value="#111111" maxlength="7" spellcheck="false" aria-label="Renk kodu">
                </div>
              </div>
            </div>
            <div class="qr-shape-field">
              <span class="field-label">Modül şekli</span>
              <div class="shape-grid" id="qr-shape" role="group" aria-label="Modül şekli"></div>
            </div>
            <div class="qr-shape-field">
              <span class="field-label">İç göz şekli</span>
              <div class="shape-grid" id="qr-eye-inner" role="group" aria-label="İç göz şekli"></div>
            </div>
            <div class="qr-shape-field">
              <span class="field-label">Dış göz şekli</span>
              <div class="shape-grid" id="qr-eye-outer" role="group" aria-label="Dış göz şekli"></div>
            </div>
            <div class="qr-logo-field">
              <span class="field-label">Logo</span>
              <div class="qr-logo-row">
                <label class="qr-logo-drop" for="qr-logo">
                  <span class="qr-logo-icon" id="qr-logo-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/></svg>
                  </span>
                  <img class="qr-logo-thumb" id="qr-logo-thumb" alt="" hidden>
                  <span class="qr-logo-main">
                    <span id="qr-logo-label">Logo seç</span>
                    <span class="qr-logo-sub" id="qr-logo-sub">PNG veya JPG</span>
                  </span>
                </label>
                <input type="file" id="qr-logo" accept="image/*" hidden>
                <button type="button" class="chip" id="qr-logo-clear" hidden>Kaldır</button>
              </div>
              <label class="switch-row qr-logo-pad-row" id="qr-logo-pad-row" hidden>
                <input type="checkbox" id="qr-logo-pad" checked>
                <span class="switch"></span>
                <span>Logo çevresinde beyaz boşluk</span>
              </label>
            </div>
            <div>
              <label class="field-label" for="qr-center">Ortadaki metin (logosuz)</label>
              <textarea id="qr-center" class="input qr-center-text" rows="2" maxlength="32" placeholder="örn. WIDIPLE" autocomplete="off"></textarea>
              <span class="qr-center-hint">Alt satıra geçmek için Enter</span>
            </div>
            <div>
              <label class="field-label" for="qr-font">Yazı tipi</label>
              <select id="qr-font" class="input">
                <option value="sans">Sans-serif</option>
                <option value="serif">Serif</option>
                <option value="mono">Monospace</option>
                <option value="hand">El yazısı</option>
              </select>
            </div>
          </div>
          <p class="hint">Logo veya ortadaki metin eklenince hata düzeltme H’ye kilitlenir.</p>
        </div>

        <div class="card">
          <span class="section-title">Çerçeve</span>
          <label class="switch-row">
            <input type="checkbox" id="qr-frame">
            <span class="switch"></span>
            <span>Alt yazılı çerçeve</span>
          </label>
          <div class="qr-frame-fields" id="qr-frame-fields" hidden>
            <label class="field-label" for="qr-frame-text">Alt yazı</label>
            <input id="qr-frame-text" class="input" type="text" maxlength="28" value="Bizi tara" autocomplete="off">
          </div>
          <p class="hint">Çerçeve PNG ve SVG çıktısına eklenir.</p>
        </div>
      </div>

      <div class="card qr-preview-card">
        <span class="section-title">Önizleme</span>
        <div class="qr-preview" id="qr-preview">QR oluşturmak için metin gir.</div>
        <div class="qr-actions">
          <button type="button" class="qr-action qr-action-primary" id="qr-download" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/></svg>
            <span>PNG indir</span>
          </button>
          <button type="button" class="qr-action" id="qr-svg" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/></svg>
            <span>SVG indir</span>
          </button>
          <button type="button" class="qr-action qr-action-wide" id="qr-copy" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>
            <span id="qr-copy-label" aria-live="polite">Panoya kopyala</span>
          </button>
        </div>
      </div>
    </div>`;

  const typeButtons = $('#qr-types', root);
  const fieldsWrap = $('#qr-fields', root);
  let qrType = 'text';
  const qrVals = {};
  const level = $('#qr-level', root);
  const colorInput = $('#qr-color', root);
  const shapeGrid = $('#qr-shape', root);
  const eyeInnerGrid = $('#qr-eye-inner', root);
  const eyeOuterGrid = $('#qr-eye-outer', root);
  const logoInput = $('#qr-logo', root);
  const logoClear = $('#qr-logo-clear', root);
  const logoPad = $('#qr-logo-pad', root);
  const logoPadRow = $('#qr-logo-pad-row', root);
  const logoThumb = $('#qr-logo-thumb', root);
  const logoIcon = $('#qr-logo-icon', root);
  const logoLabel = $('#qr-logo-label', root);
  const logoSub = $('#qr-logo-sub', root);
  const centerInput = $('#qr-center', root);
  const fontSelect = $('#qr-font', root);
  const preview = $('#qr-preview', root);
  const download = $('#qr-download', root);
  const svgBtn = $('#qr-svg', root);
  const copyBtn = $('#qr-copy', root);
  const copyLabel = $('#qr-copy-label', root);
  const frameToggle = $('#qr-frame', root);
  const frameFields = $('#qr-frame-fields', root);
  const frameInput = $('#qr-frame-text', root);
  let dataUrl = null;
  let svgData = null;
  let logoImage = null;
  let centerText = '';
  let fontKey = 'sans';
  let savedLevel = level.value;
  let levelLocked = false;
  let shape = 'kare';
  let eyeInner = 'kare';
  let eyeOuter = 'kare';

  const colorSwatches = [...root.querySelectorAll('.swatch[data-color]')];
  const customSwatch = root.querySelector('.swatch-custom');
  const customDot = root.querySelector('.swatch-dot');
  const picker = root.querySelector('#qr-color-pop');
  const pickerToggle = root.querySelector('#qr-color-toggle');
  const cpArea = root.querySelector('#cp-area');
  const cpThumb = root.querySelector('#cp-thumb');
  const cpHue = root.querySelector('#cp-hue');
  const cpHueThumb = root.querySelector('#cp-hue-thumb');
  const cpPreview = root.querySelector('#cp-preview');

  const hexToHsv = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max ? (d / max) * 100 : 0, v: max * 100 };
  };

  const hsvToHex = (h, s, v) => {
    const sat = s / 100;
    const val = v / 100;
    const c = val * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = val - c;
    const rgb =
      h < 60 ? [c, x, 0] :
      h < 120 ? [x, c, 0] :
      h < 180 ? [0, c, x] :
      h < 240 ? [0, x, c] :
      h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + rgb.map((n) => Math.round((n + m) * 255).toString(16).padStart(2, '0')).join('');
  };

  let cp = hexToHsv('#111111');

  const paintPicker = () => {
    cpArea.style.background =
      'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(' + cp.h + ', 100%, 50%))';
    cpThumb.style.left = cp.s + '%';
    cpThumb.style.top = 100 - cp.v + '%';
    cpThumb.style.background = hsvToHex(cp.h, cp.s, cp.v);
    cpHueThumb.style.left = (cp.h / 360) * 100 + '%';
    const hex = hsvToHex(cp.h, cp.s, cp.v);
    cpPreview.style.background = hex;
    return hex;
  };

  const readHex = (value) => {
    let v = value.trim().toLowerCase();
    if (v && v[0] !== '#') v = '#' + v;
    return /^#[0-9a-f]{6}$/.test(v) ? v : null;
  };

  const syncColorUI = () => {
    const value = colorInput.value.toLowerCase();
    let matched = false;
    colorSwatches.forEach((s) => {
      const on = s.dataset.color === value;
      matched = matched || on;
      s.classList.toggle('is-active', on);
      s.setAttribute('aria-pressed', String(on));
    });
    customSwatch.classList.toggle('is-active', !matched);
    customDot.style.background = value;
  };

  const commitColor = () => {
    colorInput.value = paintPicker();
    syncColorUI();
    render();
  };

  const loadColor = (hex) => {
    cp = hexToHsv(hex);
    colorInput.value = hex;
    paintPicker();
    syncColorUI();
  };

  const areaPoint = (e) => {
    const rect = cpArea.getBoundingClientRect();
    cp.s = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    cp.v = Math.min(100, Math.max(0, (1 - (e.clientY - rect.top) / rect.height) * 100));
    commitColor();
  };

  let draggingArea = false;
  cpArea.addEventListener('pointerdown', (e) => {
    draggingArea = true;
    try { cpArea.setPointerCapture(e.pointerId); } catch (_) {}
    areaPoint(e);
  });
  cpArea.addEventListener('pointermove', (e) => {
    if (draggingArea) areaPoint(e);
  });
  cpArea.addEventListener('pointerup', () => { draggingArea = false; });
  cpArea.addEventListener('pointercancel', () => { draggingArea = false; });

  const huePoint = (e) => {
    const rect = cpHue.getBoundingClientRect();
    cp.h = Math.min(359.9, Math.max(0, ((e.clientX - rect.left) / rect.width) * 360));
    commitColor();
  };

  let draggingHue = false;
  cpHue.addEventListener('pointerdown', (e) => {
    draggingHue = true;
    try { cpHue.setPointerCapture(e.pointerId); } catch (_) {}
    huePoint(e);
  });
  cpHue.addEventListener('pointermove', (e) => {
    if (draggingHue) huePoint(e);
  });
  cpHue.addEventListener('pointerup', () => { draggingHue = false; });
  cpHue.addEventListener('pointercancel', () => { draggingHue = false; });

  colorInput.addEventListener('input', () => {
    const hex = readHex(colorInput.value);
    if (!hex) return;
    cp = hexToHsv(hex);
    colorInput.value = hex;
    paintPicker();
    syncColorUI();
    render();
  });

  colorInput.addEventListener('blur', () => {
    colorInput.value = hsvToHex(cp.h, cp.s, cp.v);
  });

  const onOutside = (e) => {
    if (!picker.contains(e.target) && !pickerToggle.contains(e.target)) openPicker(false);
  };
  const onEsc = (e) => {
    if (e.key === 'Escape') openPicker(false);
  };

  const openPicker = (open) => {
    picker.hidden = !open;
    pickerToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      loadColor(readHex(colorInput.value) || hsvToHex(cp.h, cp.s, cp.v));
      document.addEventListener('pointerdown', onOutside);
      document.addEventListener('keydown', onEsc);
    } else {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onEsc);
      colorInput.value = hsvToHex(cp.h, cp.s, cp.v);
    }
  };

  pickerToggle.addEventListener('click', () => openPicker(picker.hidden));

  colorSwatches.forEach((s) => {
    s.addEventListener('click', () => {
      loadColor(s.dataset.color);
      openPicker(false);
      render();
    });
  });

  const inFinder = (r, c, count) =>
    (r < 7 && (c < 7 || c >= count - 7)) || (r >= count - 7 && c < 7);

  const drawModule = (ctx, x, y, cell, kind) => {
    const cx = x + cell / 2;
    const cy = y + cell / 2;
    const radius = cell / 2;
    switch (kind) {
      case 'yuvarlak': {
        const rad = cell * 0.3;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, cell, cell, rad);
        else ctx.rect(x, y, cell, cell);
        ctx.fill();
        break;
      }
      case 'daire':
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.99, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'nokta':
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.74, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'baklava':
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(x + cell, cy);
        ctx.lineTo(cx, y + cell);
        ctx.lineTo(x, cy);
        ctx.closePath();
        ctx.fill();
        break;
      case 'arti': {
        const t = cell * 0.42;
        ctx.fillRect(cx - t / 2, y, t, cell);
        ctx.fillRect(x, cy - t / 2, cell, t);
        break;
      }
      case 'yildiz': {
        const outer = radius * 1.14;
        const inner = outer * 0.52;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const rad = i % 2 ? inner : outer;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          if (i) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'kalp': {
        const w = cell * 1.14;
        const h = cell * 1.14;
        const x0 = cx - w / 2;
        const y0 = cy - h / 2;
        ctx.beginPath();
        ctx.moveTo(cx, y0 + h * 0.92);
        ctx.bezierCurveTo(x0 - w * 0.06, y0 + h * 0.6, x0 + w * 0.1, y0, cx, y0 + h * 0.24);
        ctx.bezierCurveTo(x0 + w * 0.9, y0, x0 + w * 1.06, y0 + h * 0.6, cx, y0 + h * 0.92);
        ctx.closePath();
        ctx.fill();
        break;
      }
      default:
        ctx.fillRect(x, y, cell, cell);
    }
  };

  const drawEyeInner = (ctx, x, y, size, kind) => {
    const cell = size / 3;
    const cx = x + size / 2;
    const cy = y + size / 2;
    switch (kind) {
      case 'yuvarlak': {
        const r = cell * 0.55;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, size, size, r);
        else ctx.rect(x, y, size, size);
        ctx.fill();
        break;
      }
      case 'daire':
        ctx.beginPath();
        ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'sekizgen': {
        const cut = size * 0.29;
        ctx.beginPath();
        ctx.moveTo(x + cut, y);
        ctx.lineTo(x + size - cut, y);
        ctx.lineTo(x + size, y + cut);
        ctx.lineTo(x + size, y + size - cut);
        ctx.lineTo(x + size - cut, y + size);
        ctx.lineTo(x + cut, y + size);
        ctx.lineTo(x, y + size - cut);
        ctx.lineTo(x, y + cut);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'arti': {
        const t = cell * 1.2;
        ctx.fillRect(cx - t / 2, y, t, size);
        ctx.fillRect(x, cy - t / 2, size, t);
        break;
      }
      case 'nokta': {
        const r = cell * 0.52;
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            ctx.beginPath();
            ctx.arc(x + (i + 0.5) * cell, y + (j + 0.5) * cell, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
      case 'yatay': {
        const h = cell * 0.84;
        ctx.fillRect(cx - cell * 0.25, y, cell * 0.5, size);
        for (let i = 0; i < 3; i++) {
          const barY = y + i * cell + (cell - h) / 2;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') ctx.roundRect(x, barY, size, h, h / 2);
          else ctx.rect(x, barY, size, h);
          ctx.fill();
        }
        break;
      }
      case 'dikey': {
        const w = cell * 0.84;
        ctx.fillRect(x, cy - cell * 0.25, size, cell * 0.5);
        for (let i = 0; i < 3; i++) {
          const barX = x + i * cell + (cell - w) / 2;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') ctx.roundRect(barX, y, w, size, w / 2);
          else ctx.rect(barX, y, w, size);
          ctx.fill();
        }
        break;
      }
      default:
        ctx.fillRect(x, y, size, size);
    }
  };

  const drawEyeOuter = (ctx, x, y, size, kind) => {
    const cell = size / 7;
    if (kind === 'nokta') {
      const r = cell * 0.56;
      const dot = (gx, gy) => {
        ctx.beginPath();
        ctx.arc(x + (gx + 0.5) * cell, y + (gy + 0.5) * cell, r, 0, Math.PI * 2);
        ctx.fill();
      };
      for (let i = 0; i < 7; i++) {
        dot(i, 0);
        dot(i, 6);
        if (i > 0 && i < 6) {
          dot(0, i);
          dot(6, i);
        }
      }
      return;
    }
    const inset = cell / 2;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = cell;
    ctx.lineJoin = kind === 'yuvarlak' ? 'round' : 'miter';
    ctx.beginPath();
    if (kind === 'daire') {
      ctx.arc(x + size / 2, y + size / 2, (size - cell) / 2, 0, Math.PI * 2);
    } else if (kind === 'yuvarlak') {
      const r = cell * 1.1;
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x + inset, y + inset, size - cell, size - cell, r);
      else ctx.rect(x + inset, y + inset, size - cell, size - cell);
    } else {
      ctx.rect(x + inset, y + inset, size - cell, size - cell);
    }
    ctx.stroke();
  };

  const shapes = [
    ['kare', 'Kare'],
    ['yuvarlak', 'Yuvarlak'],
    ['daire', 'Daire'],
    ['nokta', 'Nokta'],
    ['yildiz', 'Yıldız'],
    ['arti', 'Artı'],
    ['baklava', 'Baklava'],
    ['kalp', 'Kalp'],
  ];

  const eyeInners = [
    ['kare', 'Kare'],
    ['yuvarlak', 'Yuvarlak'],
    ['daire', 'Daire'],
    ['sekizgen', 'Sekizgen'],
    ['arti', 'Artı'],
    ['nokta', 'Noktalı'],
    ['yatay', 'Yatay çizgiler'],
    ['dikey', 'Dikey çizgiler'],
  ];

  const eyeOuters = [
    ['kare', 'Kare'],
    ['yuvarlak', 'Yuvarlak'],
    ['daire', 'Daire'],
    ['nokta', 'Noktalı'],
  ];

  const setupGrid = (grid, items, drawIcon, activeValue, onPick) => {
    grid.innerHTML = items
      .map(
        ([value, label]) => `
        <button type="button" class="shape-btn${value === activeValue ? ' is-active' : ''}" data-value="${value}" title="${label}" aria-label="${label}" aria-pressed="${value === activeValue}">
          <canvas width="44" height="44"></canvas>
        </button>`
      )
      .join('');
    grid.querySelectorAll('.shape-btn').forEach((btn) => {
      const ctx = btn.querySelector('canvas').getContext('2d');
      ctx.fillStyle = '#1f2a23';
      drawIcon(ctx, btn.dataset.value);
    });
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.shape-btn');
      if (!btn) return;
      grid.querySelectorAll('.shape-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      onPick(btn.dataset.value);
      render();
    });
  };

  setupGrid(shapeGrid, shapes, (ctx, kind) => drawModule(ctx, 6, 6, 32, kind), shape, (v) => { shape = v; });
  setupGrid(eyeInnerGrid, eyeInners, (ctx, kind) => drawEyeInner(ctx, 6, 6, 32, kind), eyeInner, (v) => { eyeInner = v; });
  setupGrid(eyeOuterGrid, eyeOuters, (ctx, kind) => drawEyeOuter(ctx, 5, 5, 34, kind), eyeOuter, (v) => { eyeOuter = v; });

  const fieldTemplates = {
    text: `
      <label class="field-label" for="qr-text">Metin veya bağlantı</label>
      <textarea id="qr-text" class="textarea" rows="5" placeholder="https://..."></textarea>`,
    wifi: `
      <div><label class="field-label" for="w-ssid">Ağ adı (SSID)</label>
        <input id="w-ssid" class="input" type="text" placeholder="Ev Wi-Fi"></div>
      <div><label class="field-label" for="w-pass">Şifre</label>
        <input id="w-pass" class="input" type="text" placeholder="••••••••" autocomplete="off"></div>
      <div class="qr-pair">
        <div><label class="field-label" for="w-enc">Şifreleme</label>
          <select id="w-enc" class="input">
            <option value="WPA">WPA/WPA2</option>
            <option value="WEP">WEP</option>
            <option value="nopass">Şifresiz</option>
          </select></div>
        <label class="switch-row qr-type-switch">
          <input type="checkbox" id="w-hidden">
          <span class="switch"></span>
          <span>Gizli ağ</span>
        </label>
      </div>`,
    geo: `
      <div class="qr-pair">
        <div><label class="field-label" for="g-lat">Enlem</label>
          <input id="g-lat" class="input" type="text" inputmode="decimal" placeholder="41.0082"></div>
        <div><label class="field-label" for="g-lng">Boylam</label>
          <input id="g-lng" class="input" type="text" inputmode="decimal" placeholder="28.9784"></div>
      </div>
      <button type="button" class="chip" id="g-locate">Konumumu kullan</button>`,
    vcard: `
      <div><label class="field-label" for="v-name">Ad Soyad</label>
        <input id="v-name" class="input" type="text" placeholder="Ad Soyad"></div>
      <div><label class="field-label" for="v-org">Kurum (opsiyonel)</label>
        <input id="v-org" class="input" type="text" placeholder="Şirket"></div>
      <div class="qr-pair">
        <div><label class="field-label" for="v-tel">Telefon</label>
          <input id="v-tel" class="input" type="tel" placeholder="+90 5.."></div>
        <div><label class="field-label" for="v-email">E-posta</label>
          <input id="v-email" class="input" type="email" placeholder="ornek@mail.com"></div>
      </div>
      <div><label class="field-label" for="v-url">Web sitesi (opsiyonel)</label>
        <input id="v-url" class="input" type="url" placeholder="https://..."></div>`,
    email: `
      <div><label class="field-label" for="e-to">Alıcı</label>
        <input id="e-to" class="input" type="email" placeholder="ornek@mail.com"></div>
      <div><label class="field-label" for="e-sub">Konu</label>
        <input id="e-sub" class="input" type="text" placeholder="Konu"></div>
      <div><label class="field-label" for="e-body">Mesaj</label>
        <textarea id="e-body" class="textarea" rows="4" placeholder="Mesaj"></textarea></div>`,
    tel: `
      <div><label class="field-label" for="t-num">Telefon numarası</label>
        <input id="t-num" class="input" type="tel" placeholder="+90 5.."></div>`,
    sms: `
      <div><label class="field-label" for="s-num">Telefon numarası</label>
        <input id="s-num" class="input" type="tel" placeholder="+90 5.."></div>
      <div><label class="field-label" for="s-msg">Mesaj</label>
        <textarea id="s-msg" class="textarea" rows="4" placeholder="Mesaj"></textarea></div>`,
    event: `
      <div><label class="field-label" for="ev-title">Etkinlik adı</label>
        <input id="ev-title" class="input" type="text" placeholder="Toplantı"></div>
      <div><label class="field-label" for="ev-start">Başlangıç</label>
        <input id="ev-start" class="input" type="datetime-local"></div>
      <div><label class="field-label" for="ev-end">Bitiş (opsiyonel)</label>
        <input id="ev-end" class="input" type="datetime-local"></div>
      <div><label class="field-label" for="ev-loc">Yer (opsiyonel)</label>
        <input id="ev-loc" class="input" type="text" placeholder="İstanbul"></div>
      <div><label class="field-label" for="ev-desc">Açıklama (opsiyonel)</label>
        <textarea id="ev-desc" class="textarea" rows="3" placeholder="..."></textarea></div>`,
    wa: `
      <div><label class="field-label" for="wa-num">Telefon (ülke koduyla)</label>
        <input id="wa-num" class="input" type="tel" placeholder="90 555 111 22 33"></div>
      <div><label class="field-label" for="wa-msg">Mesaj (opsiyonel)</label>
        <textarea id="wa-msg" class="textarea" rows="3" placeholder="Merhaba"></textarea></div>`,
  };

  const renderFields = () => {
    fieldsWrap.innerHTML = fieldTemplates[qrType];
    fieldsWrap.querySelectorAll('input,textarea,select').forEach((el) => {
      if (!el.id || !(el.id in qrVals)) return;
      if (el.type === 'checkbox') el.checked = !!qrVals[el.id];
      else el.value = qrVals[el.id];
    });
  };

  const val = (id) => {
    const el = fieldsWrap.querySelector('#' + id);
    return el ? el.value.trim() : '';
  };
  const isOn = (id) => {
    const el = fieldsWrap.querySelector('#' + id);
    return el ? el.checked : false;
  };
  const digits = (s) => s.replace(/[^\d+]/g, '');
  const escWifi = (s) => s.replace(/([\\;,":])/g, '\\$1');

  const buildPayload = () => {
    switch (qrType) {
      case 'text':
        return val('qr-text');
      case 'wifi': {
        const ssid = val('w-ssid');
        if (!ssid) return '';
        const enc = val('w-enc') || 'WPA';
        const pass = val('w-pass');
        let out = `WIFI:T:${enc};S:${escWifi(ssid)};`;
        if (enc !== 'nopass' && pass) out += `P:${escWifi(pass)};`;
        if (isOn('w-hidden')) out += 'H:true;';
        return out + ';';
      }
      case 'geo': {
        const lat = val('g-lat');
        const lng = val('g-lng');
        if (!lat || !lng) return '';
        return `geo:${lat},${lng}`;
      }
      case 'vcard': {
        const name = val('v-name');
        if (!name) return '';
        const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, `N:${name};;;;`];
        if (val('v-org')) lines.push(`ORG:${val('v-org')}`);
        if (val('v-tel')) lines.push(`TEL;TYPE=CELL:${digits(val('v-tel'))}`);
        if (val('v-email')) lines.push(`EMAIL:${val('v-email')}`);
        if (val('v-url')) lines.push(`URL:${val('v-url')}`);
        lines.push('END:VCARD');
        return lines.join('\n');
      }
      case 'email': {
        const to = val('e-to');
        if (!to) return '';
        const p = [];
        if (val('e-sub')) p.push('subject=' + encodeURIComponent(val('e-sub')));
        if (val('e-body')) p.push('body=' + encodeURIComponent(val('e-body')));
        return 'mailto:' + to + (p.length ? '?' + p.join('&') : '');
      }
      case 'tel': {
        const n = digits(val('t-num'));
        return n ? 'tel:' + n : '';
      }
      case 'sms': {
        const n = digits(val('s-num'));
        if (!n) return '';
        return 'SMSTO:' + n + ':' + val('s-msg');
      }
      case 'event': {
        const title = val('ev-title');
        const start = val('ev-start');
        if (!title || !start) return '';
        const icsText = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
        const icsDate = (v) => {
          const d = v instanceof Date ? v : new Date(v);
          if (isNaN(d.getTime())) return '';
          const p = (n) => String(n).padStart(2, '0');
          return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
        };
        const dt = icsDate(start);
        if (!dt) return '';
        const lines = [
          'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//widiple//QR//TR',
          'BEGIN:VEVENT', `UID:${Date.now()}@widiple`, `DTSTAMP:${icsDate(new Date())}`,
          `SUMMARY:${icsText(title)}`, `DTSTART:${dt}`,
        ];
        const end = icsDate(val('ev-end'));
        if (end) lines.push(`DTEND:${end}`);
        if (val('ev-loc')) lines.push(`LOCATION:${icsText(val('ev-loc'))}`);
        if (val('ev-desc')) lines.push(`DESCRIPTION:${icsText(val('ev-desc'))}`);
        lines.push('END:VEVENT', 'END:VCALENDAR');
        return lines.join('\r\n');
      }
      case 'wa': {
        const num = val('wa-num').replace(/\D/g, '');
        if (!num) return '';
        const msg = val('wa-msg');
        return 'https://wa.me/' + num + (msg ? '?text=' + encodeURIComponent(msg) : '');
      }
    }
    return '';
  };

  const FONT_FAMILIES = {
    sans: "'Segoe UI', system-ui, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    mono: "'Cascadia Mono', Consolas, monospace",
    hand: "'Comic Sans MS', 'Segoe Print', cursive",
  };

  const syncCenterLock = () => {
    const active = !!logoImage || centerText.length > 0;
    if (active && !levelLocked) {
      savedLevel = level.value;
      level.value = 'H';
      level.disabled = true;
      levelLocked = true;
    } else if (!active && levelLocked) {
      level.disabled = false;
      level.value = savedLevel;
      levelLocked = false;
    }
  };

  const svgNum = (v) => Math.round(v * 100) / 100;
  const escXml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const svgRect = (x, y, w, h, rx) =>
    `<rect x="${svgNum(x)}" y="${svgNum(y)}" width="${svgNum(w)}" height="${svgNum(h)}"${rx ? ` rx="${svgNum(rx)}"` : ''}/>`;

  const svgModule = (x, y, cell, kind) => {
    const cx = x + cell / 2;
    const cy = y + cell / 2;
    const r = cell / 2;
    switch (kind) {
      case 'yuvarlak': return svgRect(x, y, cell, cell, cell * 0.3);
      case 'daire': return `<circle cx="${svgNum(cx)}" cy="${svgNum(cy)}" r="${svgNum(r * 0.99)}"/>`;
      case 'nokta': return `<circle cx="${svgNum(cx)}" cy="${svgNum(cy)}" r="${svgNum(r * 0.74)}"/>`;
      case 'baklava': return `<path d="M${svgNum(cx)} ${svgNum(y)}L${svgNum(x + cell)} ${svgNum(cy)}L${svgNum(cx)} ${svgNum(y + cell)}L${svgNum(x)} ${svgNum(cy)}Z"/>`;
      case 'arti': { const t = cell * 0.42; return svgRect(cx - t / 2, y, t, cell) + svgRect(x, cy - t / 2, cell, t); }
      case 'yildiz': {
        const outer = r * 1.14;
        const inner = outer * 0.52;
        const pts = [];
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const rad = i % 2 ? inner : outer;
          pts.push(`${svgNum(cx + Math.cos(ang) * rad)} ${svgNum(cy + Math.sin(ang) * rad)}`);
        }
        return `<polygon points="${pts.join(' ')}"/>`;
      }
      case 'kalp': {
        const w = cell * 1.14;
        const h = cell * 1.14;
        const x0 = cx - w / 2;
        const y0 = cy - h / 2;
        return `<path d="M${svgNum(cx)} ${svgNum(y0 + h * 0.92)}C${svgNum(x0 - w * 0.06)} ${svgNum(y0 + h * 0.6)} ${svgNum(x0 + w * 0.1)} ${svgNum(y0)} ${svgNum(cx)} ${svgNum(y0 + h * 0.24)}C${svgNum(x0 + w * 0.9)} ${svgNum(y0)} ${svgNum(x0 + w * 1.06)} ${svgNum(y0 + h * 0.6)} ${svgNum(cx)} ${svgNum(y0 + h * 0.92)}Z"/>`;
      }
      default: return svgRect(x, y, cell, cell);
    }
  };

  const svgEyeInner = (x, y, size, kind) => {
    const cell = size / 3;
    const cx = x + size / 2;
    const cy = y + size / 2;
    switch (kind) {
      case 'yuvarlak': return svgRect(x, y, size, size, cell * 0.55);
      case 'daire': return `<circle cx="${svgNum(cx)}" cy="${svgNum(cy)}" r="${svgNum(size / 2)}"/>`;
      case 'sekizgen': {
        const cut = size * 0.29;
        const pts = [
          [x + cut, y], [x + size - cut, y], [x + size, y + cut], [x + size, y + size - cut],
          [x + size - cut, y + size], [x + cut, y + size], [x, y + size - cut], [x, y + cut],
        ].map(([px, py]) => `${svgNum(px)} ${svgNum(py)}`).join(' ');
        return `<polygon points="${pts}"/>`;
      }
      case 'arti': { const t = cell * 1.2; return svgRect(cx - t / 2, y, t, size) + svgRect(x, cy - t / 2, size, t); }
      case 'nokta': {
        let s = '';
        const r = cell * 0.52;
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            s += `<circle cx="${svgNum(x + (i + 0.5) * cell)}" cy="${svgNum(y + (j + 0.5) * cell)}" r="${svgNum(r)}"/>`;
          }
        }
        return s;
      }
      case 'yatay': {
        const h = cell * 0.84;
        let s = svgRect(cx - cell * 0.25, y, cell * 0.5, size);
        for (let i = 0; i < 3; i++) {
          s += svgRect(x, y + i * cell + (cell - h) / 2, size, h, h / 2);
        }
        return s;
      }
      case 'dikey': {
        const w = cell * 0.84;
        let s = svgRect(x, cy - cell * 0.25, size, cell * 0.5);
        for (let i = 0; i < 3; i++) {
          s += svgRect(x + i * cell + (cell - w) / 2, y, w, size, w / 2);
        }
        return s;
      }
      default: return svgRect(x, y, size, size);
    }
  };

  const svgEyeOuter = (x, y, size, kind, color) => {
    const cell = size / 7;
    if (kind === 'nokta') {
      let s = '';
      const r = cell * 0.56;
      const dot = (gx, gy) => {
        s += `<circle cx="${svgNum(x + (gx + 0.5) * cell)}" cy="${svgNum(y + (gy + 0.5) * cell)}" r="${svgNum(r)}"/>`;
      };
      for (let i = 0; i < 7; i++) {
        dot(i, 0);
        dot(i, 6);
        if (i > 0 && i < 6) { dot(0, i); dot(6, i); }
      }
      return s;
    }
    const inset = cell / 2;
    if (kind === 'daire') {
      return `<circle cx="${svgNum(x + size / 2)}" cy="${svgNum(y + size / 2)}" r="${svgNum((size - cell) / 2)}" fill="none" stroke="${color}" stroke-width="${svgNum(cell)}"/>`;
    }
    if (kind === 'yuvarlak') {
      return `<rect x="${svgNum(x + inset)}" y="${svgNum(y + inset)}" width="${svgNum(size - cell)}" height="${svgNum(size - cell)}" rx="${svgNum(cell * 1.1)}" fill="none" stroke="${color}" stroke-width="${svgNum(cell)}" stroke-linejoin="round"/>`;
    }
    return `<rect x="${svgNum(x + inset)}" y="${svgNum(y + inset)}" width="${svgNum(size - cell)}" height="${svgNum(size - cell)}" fill="none" stroke="${color}" stroke-width="${svgNum(cell)}"/>`;
  };

  const frameLayout = (size, caption) => {
    const pad = Math.round(size * 0.08);
    const gap = Math.round(size * 0.05);
    const bandH = caption ? Math.round(size * 0.16) : 0;
    const capPx = Math.round(size * 0.075);
    const r = Math.round(size * 0.055);
    const W = size + pad * 2;
    const H = caption ? pad + size + gap + bandH : size + pad * 2;
    return { pad, gap, bandH, capPx, r, W, H, caption };
  };

  const frameRoundRect = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  };

  const composeFrame = (qrCanvas, caption) => {
    const S = qrCanvas.width;
    const L = frameLayout(S, caption);
    const c = document.createElement('canvas');
    c.width = L.W;
    c.height = L.H;
    const g = c.getContext('2d');
    frameRoundRect(g, 0, 0, L.W, L.H, L.r);
    g.fillStyle = '#ffffff';
    g.fill();
    g.save();
    frameRoundRect(g, 0, 0, L.W, L.H, L.r);
    g.clip();
    g.drawImage(qrCanvas, L.pad, L.pad);
    if (L.bandH) {
      g.fillStyle = colorInput.value;
      g.fillRect(0, L.H - L.bandH, L.W, L.bandH);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let capFont = L.capPx;
      g.font = '700 ' + capFont + 'px ' + FONT_FAMILIES.sans;
      const maxW = L.W * 0.82;
      const tw = g.measureText(caption).width;
      if (tw > maxW) {
        capFont *= maxW / tw;
        g.font = '700 ' + capFont + 'px ' + FONT_FAMILIES.sans;
      }
      g.fillText(caption, L.W / 2, L.H - L.bandH / 2);
    }
    g.restore();
    frameRoundRect(g, 0.75, 0.75, L.W - 1.5, L.H - 1.5, L.r);
    g.strokeStyle = '#e6e3db';
    g.lineWidth = 1.5;
    g.stroke();
    return c;
  };

  const buildSvg = (qr, count, size, cell, margin, caption) => {
    const color = colorInput.value;
    const out = [
      `<rect width="${size}" height="${size}" fill="#ffffff"/>`,
      `<g fill="${color}">`,
    ];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!qr.isDark(r, c) || inFinder(r, c, count)) continue;
        out.push(svgModule((c + margin) * cell, (r + margin) * cell, cell, shape));
      }
    }
    out.push('</g>');
    [[0, 0], [0, count - 7], [count - 7, 0]].forEach(([r, c]) => {
      const x = (c + margin) * cell;
      const y = (r + margin) * cell;
      out.push(`<g fill="${color}">`);
      out.push(svgEyeOuter(x, y, cell * 7, eyeOuter, color));
      out.push(svgEyeInner(x + cell * 2, y + cell * 2, cell * 3, eyeInner));
      out.push('</g>');
    });
    if (logoImage) {
      const box = size * 0.2;
      if (logoPad.checked) {
        let plateCells = Math.round((size * 0.25) / cell);
        if (plateCells % 2 !== count % 2) plateCells += 1;
        const plate = plateCells * cell;
        const px = (margin + (count - plateCells) / 2) * cell;
        out.push(`<rect x="${svgNum(px)}" y="${svgNum(px)}" width="${svgNum(plate)}" height="${svgNum(plate)}" fill="#ffffff"/>`);
      }
      out.push(`<image href="${logoImage.src}" x="${svgNum((size - box) / 2)}" y="${svgNum((size - box) / 2)}" width="${svgNum(box)}" height="${svgNum(box)}" preserveAspectRatio="xMidYMid meet"/>`);
    } else if (centerText) {
      const lines = centerText.split('\n').map((s) => s.trim()).filter(Boolean);
      let plateCells = Math.round((size * 0.3) / cell);
      plateCells = Math.min(plateCells, count - 14);
      if (plateCells % 2 !== count % 2) plateCells += 1;
      const plate = plateCells * cell;
      const px = (margin + (count - plateCells) / 2) * cell;
      out.push(`<rect x="${svgNum(px)}" y="${svgNum(px)}" width="${svgNum(plate)}" height="${svgNum(plate)}" fill="#ffffff"/>`);
      const family = FONT_FAMILIES[fontKey] || FONT_FAMILIES.sans;
      const meas = document.createElement('canvas').getContext('2d');
      let fontPx = plate * 0.5;
      meas.font = 'bold ' + fontPx + 'px ' + family;
      let maxW = 0;
      lines.forEach((line) => { maxW = Math.max(maxW, meas.measureText(line).width); });
      const availW = plate * 0.82;
      const availH = plate * 0.82;
      if (maxW > availW) fontPx *= availW / maxW;
      if (lines.length * fontPx * 1.15 > availH) fontPx *= availH / (lines.length * fontPx * 1.15);
      const step = fontPx * 1.15;
      const startY = size / 2 - ((lines.length - 1) * step) / 2;
      out.push(`<text fill="${color}" font-family="${escXml(family)}" font-weight="700" font-size="${svgNum(fontPx)}" text-anchor="middle" dominant-baseline="middle">`);
      lines.forEach((line, i) => {
        out.push(`<tspan x="${svgNum(size / 2)}" y="${svgNum(startY + i * step)}">${escXml(line)}</tspan>`);
      });
      out.push('</text>');
    }
    const inner = out.join('');
    if (caption === null) {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${inner}</svg>`;
    }
    const L = frameLayout(size, caption);
    const meas = document.createElement('canvas').getContext('2d');
    let capFont = L.capPx;
    meas.font = '700 ' + capFont + 'px ' + FONT_FAMILIES.sans;
    const maxW = L.W * 0.82;
    const tw = meas.measureText(caption).width;
    if (tw > maxW) capFont *= maxW / tw;
    let framed = `<svg xmlns="http://www.w3.org/2000/svg" width="${L.W}" height="${L.H}" viewBox="0 0 ${L.W} ${L.H}">`;
    framed += `<defs><clipPath id="wqrf"><rect width="${L.W}" height="${L.H}" rx="${L.r}"/></clipPath></defs>`;
    framed += `<rect width="${L.W}" height="${L.H}" fill="#ffffff"/>`;
    framed += `<g clip-path="url(#wqrf)"><g transform="translate(${L.pad},${L.pad})">${inner}</g>`;
    if (L.bandH) {
      framed += `<rect x="0" y="${L.H - L.bandH}" width="${L.W}" height="${L.bandH}" fill="${color}"/>`;
      framed += `<text x="${svgNum(L.W / 2)}" y="${svgNum(L.H - L.bandH / 2)}" fill="#ffffff" font-family="${escXml(FONT_FAMILIES.sans)}" font-weight="700" font-size="${svgNum(capFont)}" text-anchor="middle" dominant-baseline="middle">${escXml(caption)}</text>`;
    }
    framed += `</g>`;
    framed += `<rect x="0.75" y="0.75" width="${L.W - 1.5}" height="${L.H - 1.5}" rx="${L.r}" fill="none" stroke="#e6e3db" stroke-width="1.5"/>`;
    framed += `</svg>`;
    return framed;
  };

  const render = () => {
    const text = buildPayload();
    if (typeof qrcode === 'undefined') {
      preview.innerHTML = 'QR kütüphanesi yüklenemedi.';
      download.disabled = true;
      svgBtn.disabled = true;
      copyBtn.disabled = true;
      return;
    }
    if (!text) {
      preview.innerHTML = qrType === 'text' ? 'QR oluşturmak için metin gir.' : 'QR oluşturmak için alanları doldur.';
      download.disabled = true;
      svgBtn.disabled = true;
      copyBtn.disabled = true;
      dataUrl = null;
      svgData = null;
      return;
    }
    try {
      let qr = qrcode(0, level.value);
      qr.addData(text);
      qr.make();
      if (centerText && !logoImage && qr.getModuleCount() < 29) {
        qr = qrcode(3, level.value);
        qr.addData(text);
        qr.make();
      }

      const count = qr.getModuleCount();
      const cell = 16;
      const margin = 4;
      const size = (count + margin * 2) * cell;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = colorInput.value;
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (!qr.isDark(r, c) || inFinder(r, c, count)) continue;
          const x = (c + margin) * cell;
          const y = (r + margin) * cell;
          if (shape === 'kare') {
            ctx.fillRect(x, y, cell, cell);
          } else {
            drawModule(ctx, x, y, cell, shape);
          }
        }
      }
      [[0, 0], [0, count - 7], [count - 7, 0]].forEach(([r, c]) => {
        const x = (c + margin) * cell;
        const y = (r + margin) * cell;
        drawEyeOuter(ctx, x, y, cell * 7, eyeOuter);
        drawEyeInner(ctx, x + cell * 2, y + cell * 2, cell * 3, eyeInner);
      });
      if (logoImage) {
        const box = size * 0.2;
        if (logoPad.checked) {
          let plateCells = Math.round((size * 0.25) / cell);
          if (plateCells % 2 !== count % 2) plateCells += 1;
          const plate = plateCells * cell;
          const px = (margin + (count - plateCells) / 2) * cell;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px, px, plate, plate);
        }
        const ratio = Math.min(box / logoImage.width, box / logoImage.height);
        const w = logoImage.width * ratio;
        const h = logoImage.height * ratio;
        ctx.drawImage(logoImage, (size - w) / 2, (size - h) / 2, w, h);
      } else if (centerText) {
        const lines = centerText.split('\n').map((s) => s.trim()).filter(Boolean);
        let plateCells = Math.round((size * 0.3) / cell);
        plateCells = Math.min(plateCells, count - 14);
        if (plateCells % 2 !== count % 2) plateCells += 1;
        const plate = plateCells * cell;
        const px = (margin + (count - plateCells) / 2) * cell;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, px, plate, plate);
        const family = FONT_FAMILIES[fontKey] || FONT_FAMILIES.sans;
        let fontPx = plate * 0.5;
        ctx.font = 'bold ' + fontPx + 'px ' + family;
        let maxW = 0;
        lines.forEach((line) => { maxW = Math.max(maxW, ctx.measureText(line).width); });
        const availW = plate * 0.82;
        const availH = plate * 0.82;
        if (maxW > availW) fontPx *= availW / maxW;
        if (lines.length * fontPx * 1.15 > availH) fontPx *= availH / (lines.length * fontPx * 1.15);
        ctx.font = 'bold ' + fontPx + 'px ' + family;
        ctx.fillStyle = colorInput.value;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const step = fontPx * 1.15;
        const startY = size / 2 - ((lines.length - 1) * step) / 2;
        lines.forEach((line, i) => ctx.fillText(line, size / 2, startY + i * step));
      }
      const framed = frameToggle.checked;
      const frameCaption = frameInput.value.trim();
      const finalCanvas = framed ? composeFrame(canvas, frameCaption) : canvas;
      dataUrl = finalCanvas.toDataURL('image/png');
      svgData = buildSvg(qr, count, size, cell, margin, framed ? frameCaption : null);
      preview.innerHTML = '';
      preview.appendChild(finalCanvas);
      download.disabled = false;
      svgBtn.disabled = false;
      copyBtn.disabled = false;
    } catch (e) {
      preview.innerHTML = 'Bu metin QR için çok uzun.';
      download.disabled = true;
      svgBtn.disabled = true;
      copyBtn.disabled = true;
      dataUrl = null;
      svgData = null;
    }
  };

  download.addEventListener('click', () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'qrcode.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  svgBtn.addEventListener('click', () => {
    if (!svgData) return;
    const blob = new Blob([svgData], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qrcode.svg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  copyBtn.addEventListener('click', async () => {
    const canvas = preview.querySelector('canvas');
    if (!canvas || !navigator.clipboard || !window.ClipboardItem) return;
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copyLabel.textContent = 'Kopyalandı';
    } catch (e) {
      copyLabel.textContent = 'Kopyalanamadı';
    }
    setTimeout(() => { copyLabel.textContent = 'Panoya kopyala'; }, 1300);
  });

  typeButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('.qr-type');
    if (!btn) return;
    qrType = btn.dataset.type;
    typeButtons.querySelectorAll('.qr-type').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    renderFields();
    render();
  });

  fieldsWrap.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id) qrVals[t.id] = t.type === 'checkbox' ? t.checked : t.value;
    render();
  });

  fieldsWrap.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id) qrVals[t.id] = t.type === 'checkbox' ? t.checked : t.value;
    render();
  });

  fieldsWrap.addEventListener('click', (e) => {
    if (e.target.id !== 'g-locate' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = fieldsWrap.querySelector('#g-lat');
      const lng = fieldsWrap.querySelector('#g-lng');
      if (lat) { lat.value = pos.coords.latitude.toFixed(6); qrVals['g-lat'] = lat.value; }
      if (lng) { lng.value = pos.coords.longitude.toFixed(6); qrVals['g-lng'] = lng.value; }
      render();
    });
  });

  level.addEventListener('change', render);
  logoPad.addEventListener('change', render);

  centerInput.addEventListener('input', () => {
    centerText = centerInput.value.trim();
    syncCenterLock();
    render();
  });

  fontSelect.addEventListener('change', () => {
    fontKey = fontSelect.value;
    render();
  });

  frameToggle.addEventListener('change', () => {
    frameFields.hidden = !frameToggle.checked;
    render();
  });

  frameInput.addEventListener('input', render);

  logoInput.addEventListener('change', () => {
    const file = logoInput.files && logoInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        logoImage = img;
        logoClear.hidden = false;
        logoThumb.src = img.src;
        logoThumb.hidden = false;
        logoIcon.hidden = true;
        logoLabel.textContent = 'Logoyu değiştir';
        logoSub.textContent = file.name;
        logoPadRow.hidden = false;
        centerInput.disabled = true;
        fontSelect.disabled = true;
        syncCenterLock();
        render();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  logoClear.addEventListener('click', () => {
    logoImage = null;
    logoInput.value = '';
    logoClear.hidden = true;
    logoThumb.hidden = true;
    logoThumb.removeAttribute('src');
    logoIcon.hidden = false;
    logoLabel.textContent = 'Logo seç';
    logoSub.textContent = 'PNG veya JPG';
    logoPadRow.hidden = true;
    centerInput.disabled = false;
    fontSelect.disabled = false;
    syncCenterLock();
    render();
  });

  syncColorUI();
  renderFields();
  render();
}

/* ---------- Kadastro: görselden tablo bulma (abim/detect.ts portu) ---------- */

const kadToGray = (rgba, w, h) => {
  const out = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = (rgba[p] * 299 + rgba[p + 1] * 587 + rgba[p + 2] * 114) / 1000;
  }
  return { w, h, data: out };
};

const kadInk = (g) => {
  const { w, h, data } = g;
  const win = Math.max(8, Math.round(Math.min(w, h) / 12));
  const stride = w + 1;
  const sum = new Float64Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      rowSum += data[y * w + x];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + rowSum;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - win);
    const y1 = Math.min(h - 1, y + win);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - win);
      const x1 = Math.min(w - 1, x + win);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const total = sum[(y1 + 1) * stride + x1 + 1] - sum[y0 * stride + x1 + 1] - sum[(y1 + 1) * stride + x0] + sum[y0 * stride + x0];
      out[y * w + x] = data[y * w + x] < (total / area) * 0.82 ? 1 : 0;
    }
  }
  return out;
};

const kadOrientation = (g) => {
  const m = kadInk(g);
  let hx = 0;
  let vy = 0;
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const i = y * g.w + x;
      if (!m[i]) continue;
      if (!m[i - 1] || !m[i + 1]) hx++;
      if (!m[i - g.w] || !m[i + g.w]) vy++;
    }
  }
  return vy > hx * 1.35 ? 'v' : 'h';
};

const kadEstimateSkew = (g, maxDeg = 10) => {
  const bins = Math.round((maxDeg * 2) / 0.5) + 1;
  const hist = new Float64Array(bins);
  const { w, h, data } = g;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = data[i + 1] - data[i - 1];
      const gy = data[i + w] - data[i - w];
      if (Math.abs(gy) < Math.abs(gx) * 2) continue;
      const ang = (Math.atan2(gx, gy) * 180) / Math.PI;
      if (Math.abs(ang) > maxDeg) continue;
      const b = Math.round((ang + maxDeg) / 0.5);
      if (b >= 0 && b < bins) hist[b]++;
    }
  }
  let best = 0;
  let bestScore = -1;
  for (let b = 1; b < bins - 1; b++) {
    const score = hist[b - 1] + hist[b] * 2 + hist[b + 1];
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best * 0.5 - maxDeg;
};

const kadGroups = (hits, maxGap) => {
  const out = [];
  let current = [];
  for (const v of hits) {
    if (current.length === 0 || v - current[current.length - 1] <= maxGap) current.push(v);
    else {
      out.push(current);
      current = [v];
    }
  }
  if (current.length) out.push(current);
  return out;
};

const kadDilate = (m, w, h, rx, ry) => {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!m[y * w + x]) continue;
      for (let dx = -rx; dx <= rx; dx++) {
        const nx = x + dx;
        if (nx >= 0 && nx < w) tmp[y * w + nx] = 1;
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!tmp[y * w + x]) continue;
      for (let dy = -ry; dy <= ry; dy++) {
        const ny = y + dy;
        if (ny >= 0 && ny < h) out[ny * w + x] = 1;
      }
    }
  }
  return out;
};

const kadThinLines = (hits, maxRun = 6) => {
  const out = [];
  let i = 0;
  while (i < hits.length) {
    let j = i;
    while (j + 1 < hits.length && hits[j + 1] - hits[j] === 1) j++;
    if (j - i + 1 <= maxRun) out.push(...hits.slice(i, j + 1));
    i = j + 1;
  }
  return out;
};

const kadTableBox = (g) => {
  const m = kadInk(g);
  const rowsMask = kadDilate(m, g.w, g.h, 1, 2);
  const colsMask = kadDilate(m, g.w, g.h, 2, 1);

  const rowInk = new Float64Array(g.h);
  for (let y = 0; y < g.h; y++) {
    const row = y * g.w;
    for (let x = 0; x < g.w; x++) rowInk[y] += rowsMask[row + x];
  }

  const rowHits = kadThinLines(
    Array.from({ length: g.h }, (_, y) => y).filter((y) => rowInk[y] / g.w > 0.55)
  );
  if (rowHits.length < 3) return null;

  const rowGroup = kadGroups(rowHits, Math.max(4, Math.round(g.h * 0.3)))
    .filter((gr) => gr.length >= 3)
    .sort((a, b) => b.length - a.length)[0];
  if (!rowGroup) return null;
  const top = rowGroup[0];
  const bottom = rowGroup[rowGroup.length - 1];

  const colInk = new Float64Array(g.w);
  const bandHeight = bottom - top + 1;
  for (let y = top; y <= bottom; y++) {
    const row = y * g.w;
    for (let x = 0; x < g.w; x++) colInk[x] += colsMask[row + x];
  }
  const colHits = [];
  for (let x = 0; x < g.w; x++) if (colInk[x] / bandHeight > 0.85) colHits.push(x);
  if (colHits.length < 2) return null;

  const left = colHits[0];
  const right = colHits[colHits.length - 1];
  const box = { x: left / g.w, y: top / g.h, w: (right - left) / g.w, h: (bottom - top) / g.h };
  if (box.w < 0.1 || box.h < 0.03 || box.w > 0.99 || box.h > 0.95) return null;
  return box;
};

/** Izgara çizgileri zayıfsa yoğun metin bloğunu bulur (fotoğraf tabloları için yedek). */
const kadTextBlockBox = (g) => {
  const m = kadInk(g);
  const row = new Float64Array(g.h);
  for (let y = 0; y < g.h; y++) {
    let s = 0;
    for (let x = 0; x < g.w; x++) s += m[y * g.w + x];
    row[y] = s / g.w;
  }
  const thr = 0.2;
  const gap = Math.max(12, Math.round(g.h * 0.04));
  const hits = [];
  for (let y = 0; y < g.h; y++) if (row[y] > thr) hits.push(y);
  const groups = [];
  let cur = [];
  for (const y of hits) {
    if (!cur.length || y - cur[cur.length - 1] <= gap) cur.push(y);
    else {
      groups.push(cur);
      cur = [y];
    }
  }
  if (cur.length) groups.push(cur);
  if (!groups.length) return null;

  let best = null;
  for (const gr of groups) {
    const span = gr[gr.length - 1] - gr[0] + 1;
    if (span < g.h * 0.03) continue;
    if (!best || span > best.span) best = { gr, span };
  }
  if (!best) return null;

  const top = best.gr[0];
  const bottom = best.gr[best.gr.length - 1];
  const col = new Float64Array(g.w);
  for (let y = top; y <= bottom; y++) {
    const r = y * g.w;
    for (let x = 0; x < g.w; x++) col[x] += m[r + x];
  }
  const xs = [];
  for (let x = 0; x < g.w; x++) if (col[x] / (bottom - top + 1) > 0.03) xs.push(x);
  if (xs.length < 2) return null;

  const left = xs[0];
  const right = xs[xs.length - 1];
  const box = { x: left / g.w, y: top / g.h, w: (right - left) / g.w, h: (bottom - top) / g.h };
  if (box.w < 0.1 || box.h < 0.03 || box.w > 0.99 || box.h > 0.95) return null;
  return box;
};

/* ---------- Kadastro: Öteleme ---------- */

function mountOteleme(root) {
  root.innerHTML = `
    <div class="card">
      <span class="section-title">Sabit değerler</span>
      <div class="form-grid">
        <div>
          <label class="field-label" for="ot-x0">Sabit X</label>
          <input id="ot-x0" class="input" inputmode="decimal" placeholder="500000.000" autocomplete="off">
        </div>
        <div>
          <label class="field-label" for="ot-y0">Sabit Y</label>
          <input id="ot-y0" class="input" inputmode="decimal" placeholder="4500000.000" autocomplete="off">
        </div>
        <div>
          <label class="field-label" for="ot-scale">Ölçek (1:...)</label>
          <input id="ot-scale" class="input" inputmode="numeric" value="1000" autocomplete="off">
        </div>
        <div>
          <label class="field-label" for="ot-unit">Sonuç birimi</label>
          <select id="ot-unit" class="input">
            <option value="cm" selected>santimetre (cm)</option>
            <option value="mm">milimetre (mm)</option>
            <option value="m">metre (m)</option>
          </select>
        </div>
      </div>
      <p class="hint" id="ot-formula">Noktalar metre kabul edilir. Öteleme = (X − Sabit X) × 100 ÷ ölçek.</p>
    </div>

    <div class="card">
      <span class="section-title">Poligonlar</span>
      <div class="ot-ocr">
        <label class="chip" for="ot-image">Görselden oku</label>
        <input type="file" id="ot-image" accept="image/*" hidden>
        <span class="ot-ocr-info" id="ot-ocr-info">Tabloyu fotoğraf veya ekran görüntüsü olarak seç; yazıya çevirir.</span>
      </div>
      <div class="ot-compare" id="ot-compare" hidden>
        <button type="button" class="ot-thumb" id="ot-thumb-btn" title="Orijinal görseli büyüt">
          <img id="ot-thumb" alt="Okunan tablo görseli">
        </button>
        <span class="ot-ocr-info">Karşılaştırmak için görsele tıkla.</span>
      </div>
      <div class="ot-edit-head">
        <span class="field-label">Poligon No / X / Y</span>
        <button type="button" class="chip" id="ot-order" title="Görseldeki sütun sırası">Görsel: Y–X</button>
        <button type="button" class="chip" id="ot-add">Satır ekle</button>
      </div>
      <div class="ot-edit-wrap" id="ot-edit-wrap"></div>
      <details class="ot-bulk">
        <summary>Toplu metin / yapıştır</summary>
        <label class="field-label" for="ot-points" id="ot-bulk-label">Her satıra bir nokta: Nokta No Y X</label>
        <textarea id="ot-points" class="textarea" rows="5" placeholder="P1  4500020.000  500010.000&#10;P2  4500035.250  500025.500" autocomplete="off"></textarea>
      </details>
      <div class="ot-actions">
        <button type="button" class="chip" id="ot-copy" disabled>Excel'e kopyala</button>
        <span class="ot-info" id="ot-info">Nokta bekleniyor.</span>
      </div>
      <div class="ot-table-wrap" id="ot-table-wrap"></div>
    </div>

    <div class="card">
      <span class="section-title">Dik Ayak & Dik Boy</span>
      <div class="dk-base">
        <div>
          <label class="field-label" for="dk-a">Baz A (poligon)</label>
          <select id="dk-a" class="input"></select>
        </div>
        <div>
          <label class="field-label" for="dk-b">Baz B (poligon)</label>
          <select id="dk-b" class="input"></select>
        </div>
      </div>
      <p class="hint" id="dk-meta">Poligon listesinden iki nokta seç.</p>
      <div class="ot-edit-head">
        <span class="field-label">Detay noktaları (metre)</span>
        <button type="button" class="chip" id="dk-add">Satır ekle</button>
      </div>
      <div class="ot-edit-wrap" id="dk-wrap"></div>
      <div class="ot-actions">
        <button type="button" class="chip" id="dk-copy" disabled>Excel'e kopyala</button>
        <span class="ot-info" id="dk-info">Detay noktası bekleniyor.</span>
      </div>
      <p class="hint">Dik ayak, seçilen poligondan diğerine doğru; taraf A→B yönüne göre.</p>
    </div>

    <div class="ot-crop" id="ot-crop" hidden>
      <div class="ot-crop-backdrop"></div>
      <div class="ot-crop-card" role="dialog" aria-modal="true" aria-label="Görselden tablo oku">
        <div class="ot-crop-head">
          <strong>Tabloyu seç</strong>
          <span class="ot-crop-hint">Nokta No + Y + X sütunlarını kapsayacak şekilde sürükle. Seçmezsen tüm görsel okunur.</span>
        </div>
        <div class="ot-crop-stage" id="ot-crop-stage">
          <canvas id="ot-crop-canvas"></canvas>
          <div class="ot-crop-sel" id="ot-crop-sel" hidden></div>
        </div>
        <div class="ot-crop-actions">
          <button type="button" class="chip" id="ot-crop-rotate">Döndür</button>
          <button type="button" class="chip" id="ot-crop-clear">Seçimi temizle</button>
          <span class="ot-crop-gap"></span>
          <button type="button" class="chip" id="ot-crop-cancel">Vazgeç</button>
          <button type="button" class="btn" id="ot-crop-ok">Bu kısmı oku</button>
        </div>
      </div>
    </div>

    <div class="ot-view" id="ot-view" hidden>
      <div class="ot-view-backdrop"></div>
      <div class="ot-view-card">
        <img id="ot-view-img" alt="Orijinal tablo">
        <button type="button" class="chip" id="ot-view-close">Kapat</button>
      </div>
    </div>`;

  const x0El = $('#ot-x0', root);
  const y0El = $('#ot-y0', root);
  const scaleEl = $('#ot-scale', root);
  const unitEl = $('#ot-unit', root);
  const pointsEl = $('#ot-points', root);
  const copyBtn = $('#ot-copy', root);
  const infoEl = $('#ot-info', root);
  const formulaEl = $('#ot-formula', root);
  const tableWrap = $('#ot-table-wrap', root);
  const editWrap = $('#ot-edit-wrap', root);
  const addBtn = $('#ot-add', root);
  const orderBtn = $('#ot-order', root);
  const bulkLabel = $('#ot-bulk-label', root);
  const imageInput = $('#ot-image', root);
  const ocrInfo = $('#ot-ocr-info', root);
  const compareBox = $('#ot-compare', root);
  const thumbBtn = $('#ot-thumb-btn', root);
  const thumbImg = $('#ot-thumb', root);
  const viewModal = $('#ot-view', root);
  const viewImg = $('#ot-view-img', root);
  const viewClose = $('#ot-view-close', root);
  let lastRows = [];
  let inputRows = [];
  let columnOrder = 'yx';
  try {
    if (localStorage.getItem('widiple.kadastro.order') === 'xy') columnOrder = 'xy';
  } catch (e) {}
  const setOrderUI = () => {
    orderBtn.textContent = `Görsel: ${columnOrder === 'yx' ? 'Y–X' : 'X–Y'}`;
    orderBtn.title = `Görseldeki sütun sırası: ${columnOrder === 'yx' ? 'Y, X' : 'X, Y'}`;
    bulkLabel.textContent = `Her satıra bir nokta: Nokta No ${columnOrder === 'yx' ? 'Y X' : 'X Y'}`;
    pointsEl.placeholder = columnOrder === 'yx'
      ? 'P1  4500020.000  500010.000\nP2  4500035.250  500025.500'
      : 'P1  500010.000  4500020.000\nP2  500025.500  4500035.250';
  };
  setOrderUI();
  const baseAEl = $('#dk-a', root);
  const baseBEl = $('#dk-b', root);
  const dkMeta = $('#dk-meta', root);
  const dkWrap = $('#dk-wrap', root);
  const dkAdd = $('#dk-add', root);
  const dkCopy = $('#dk-copy', root);
  const dkInfo = $('#dk-info', root);
  let baseA = '';
  let baseB = '';
  let detailRows = [{ no: '', ref: 'A', ayak: '', boy: '', side: 'sol' }];
  let lastDetailRows = [];
  const makeId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const parseNum = (s) => {
    let t = String(s).trim();
    if (!t) return null;
    if (t.includes('.') && t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (t.includes(',')) t = t.replace(',', '.');
    const v = Number(t);
    return Number.isFinite(v) ? v : null;
  };

  const parseScale = (s) => {
    const digits = String(s).replace(/[^\d]/g, '');
    const v = Number(digits);
    return Number.isFinite(v) && v > 0 ? v : null;
  };

  const parsePoints = (text, order = columnOrder) => {
    const rows = [];
    text.split(/\r?\n/).forEach((line) => {
      const raw = line.trim();
      if (!raw) return;
      let parts = raw.split(/\t|;/).map((s) => s.trim()).filter(Boolean);
      if (parts.length < 2) parts = raw.split(/\s+/).filter(Boolean);
      let name = '';
      let first;
      let second;
      if (parts.length >= 3) { name = parts[0]; first = parts[1]; second = parts[2]; }
      else if (parts.length === 2) { first = parts[0]; second = parts[1]; }
      else return;
      const x = parseNum(order === 'yx' ? second : first);
      const y = parseNum(order === 'yx' ? first : second);
      if (x === null || y === null) return;
      const nameAuto = !name;
      const nameSuspect = nameAuto || !/^[Pp]?\.?\d{1,6}$/.test(name) || name === '0';
      rows.push({ name: name || String(rows.length + 1), x, y, nameAuto, nameSuspect });
    });
    const seen = {};
    rows.forEach((r) => {
      if (seen[r.name]) {
        r.nameSuspect = true;
        seen[r.name].nameSuspect = true;
      } else {
        seen[r.name] = r;
      }
    });
    return rows;
  };

  const fmt = (v, d) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

  const setOcr = (t) => { ocrInfo.textContent = t; };

  let tessPromise = null;
  const loadTesseract = () => {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!tessPromise) {
      tessPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.async = true;
        s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('missing')));
        s.onerror = () => { tessPromise = null; reject(new Error('load')); };
        document.head.appendChild(s);
      });
    }
    return tessPromise;
  };

  const loadImageFile = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });

  const prepareForOcr = (canvas) => {
    const scale = Math.min(3, Math.max(1, 1800 / canvas.width));
    if (scale <= 1) return canvas;
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * scale);
    c.height = Math.round(canvas.height * scale);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
    return c;
  };

  const repairOcr = (text) => text.split(/\r?\n/).map((line) => {
    let out = line.replace(/(\d)\.(?=\s|$)/g, '$1');
    out = out.replace(/(?<![\d.])\d{6,}(?![\d.])/g, (m) => m.slice(0, -2) + '.' + m.slice(-2));
    return out;
  }).join('\n');

  const cropLineImage = (canvas, bbox) => {
    const padY = Math.max(2, Math.round((bbox.y1 - bbox.y0) * 0.18));
    const y0 = Math.max(0, bbox.y0 - padY);
    const y1 = Math.min(canvas.height, bbox.y1 + padY);
    const h = y1 - y0;
    if (h < 4) return null;
    const w = canvas.width;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(canvas, 0, y0, w, h, 0, 0, w, h);
    const maxW = 1200;
    if (w > maxW) {
      const s = maxW / w;
      const d = document.createElement('canvas');
      d.width = maxW;
      d.height = Math.max(1, Math.round(h * s));
      const dctx = d.getContext('2d');
      dctx.imageSmoothingQuality = 'high';
      dctx.drawImage(c, 0, 0, d.width, d.height);
      return d.toDataURL('image/png');
    }
    return c.toDataURL('image/png');
  };

  const buildRowImages = (prepared, data, text, order) => {
    const fullPts = parsePoints(text, order);
    if (!fullPts.length || !data || !Array.isArray(data.lines)) return [];
    const linePts = data.lines.map((ln) => {
      const lineText = repairOcr((ln.text || '').trim());
      const pts = parsePoints(lineText, order);
      return { bbox: ln.bbox, pt: pts.length ? pts[0] : null };
    }).filter((l) => l.pt && l.bbox);
    return fullPts.map((p, idx) => {
      let line = linePts.find((l) => Math.abs(l.pt.x - p.x) < 0.01 && Math.abs(l.pt.y - p.y) < 0.01);
      if (!line) line = linePts[idx];
      return line ? cropLineImage(prepared, line.bbox) : null;
    });
  };

  const readRowName = async (worker, imgUrl) => {
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = imgUrl;
      });
      const w = Math.max(1, Math.round(img.width * 0.19));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0, w, img.height, 0, 0, w, img.height);
      await worker.setParameters({ tessedit_pageseg_mode: '7' });
      const res = await worker.recognize(c);
      const txt = String((res.data && res.data.text) || '').replace(/\s+/g, '');
      const m = txt.match(/[Pp]?\.?\d{1,6}/);
      return m ? m[0] : '';
    } catch (e) {
      return '';
    }
  };

  const refineRows = async (worker) => {
    const parsed = inputRows.map((r) => ({ x: parseNum(r.x), y: parseNum(r.y) }));
    const valid = parsed.filter((r) => r.x !== null && r.y !== null);
    if (!valid.length) return 0;
    const modeX = modeDigits(valid.map((r) => r.x));
    const modeY = modeDigits(valid.map((r) => r.y));
    const targets = inputRows.map((r, i) => ({ r, i })).filter(({ r }) => r.img).slice(0, 10);
    let fixed = 0;
    for (const { r } of targets) {
      try {
        let changed = false;
        const curName = String(r.name).trim();
        let bestName = '';
        let newX = null;
        let newY = null;
        for (const psm of ['7', '11']) {
          await worker.setParameters({ tessedit_pageseg_mode: psm });
          const res = await worker.recognize(r.img);
          const text = repairOcr(((res && res.data && res.data.text) || '').trim());
          const pts = parsePoints(text, columnOrder);
          pts.forEach((p) => {
            if (!p.nameAuto && (!bestName || String(p.name) === curName)) bestName = String(p.name);
            if (newX === null && intDigits(p.x) === modeX) newX = p.x;
            if (newY === null && intDigits(p.y) === modeY) newY = p.y;
          });
          if (newX !== null && newY !== null) break;
        }
        const curX = parseNum(r.x);
        const curY = parseNum(r.y);
        if (newX !== null && newX !== curX) {
          r.x = String(newX);
          changed = true;
        }
        if (newY !== null && newY !== curY) {
          r.y = String(newY);
          changed = true;
        }
        if (r.suspectName) {
          const name = bestName || (await readRowName(worker, r.img));
          if (name && name !== '0') {
            r.name = name;
            r.suspectName = false;
            changed = true;
          }
        }
        if (changed) fixed++;
      } catch (e) {}
    }
    if (fixed) {
      pointsEl.value = inputRows.map((r) => `${r.name} ${r.x} ${r.y}`).join('\n');
      renderEdit();
      compute();
    }
    return fixed;
  };

  const runOcr = async (canvas) => {
    setOcr('OCR hazırlanıyor…');
    try {
      const T = await loadTesseract();
      const prepared = prepareForOcr(canvas);
      const worker = await T.createWorker('eng', 1, {
        logger: (m) => {
          if (m && m.status === 'recognizing text') setOcr('Okunuyor… %' + Math.round((m.progress || 0) * 100));
        }
      });
      try {
        await worker.setParameters({ tessedit_char_whitelist: '0123456789.-P ' });
        const run = async (psm) => {
          await worker.setParameters({ tessedit_pageseg_mode: String(psm) });
          const res = await worker.recognize(prepared);
          return {
            text: repairOcr(((res && res.data && res.data.text) || '').trim()),
            data: res && res.data
          };
        };
        let best = await run(6);
        let points = parsePoints(best.text, columnOrder);
        if (points.length < 3) {
          const alt = await run(11);
          const altPoints = parsePoints(alt.text, columnOrder);
          if (altPoints.length > points.length) {
            best = alt;
            points = altPoints;
          }
        }
        pointsEl.value = best.text;
        pointsEl.dispatchEvent(new Event('input', { bubbles: true }));
        const images = buildRowImages(prepared, best.data, best.text, columnOrder);
        let fixed = 0;
        if (images.some(Boolean)) {
          inputRows = inputRows.map((r, i) => ({ ...r, img: images[i] || null }));
          renderEdit();
          compute();
          fixed = await refineRows(worker);
        }
        const weak = points.length > 2 && points.filter((p) => Math.abs(p.x) < 1000 && Math.abs(p.y) < 1000).length > points.length / 2;
        setOcr(points.length
          ? `${points.length} nokta bulundu.${fixed ? ` ${fixed} satır satır görselinden düzeltildi.` : ''}${weak ? ' Görsel net değil; değerler kısa görünüyor, mutlaka kontrol et.' : ''} Rakamları ve satır görsellerini karşılaştırıp düzelt.`
          : 'Nokta bulunamadı. Tabloyu daha dar kırpıp tekrar dene.');
      } finally {
        await worker.terminate();
      }
    } catch (e) {
      setOcr('Görsel okunamadı. İnternet bağlantısını kontrol edip tekrar dene.');
    }
  };

  const cropModal = $('#ot-crop', root);
  const cropCanvas = $('#ot-crop-canvas', root);
  const cropStage = $('#ot-crop-stage', root);
  const cropSel = $('#ot-crop-sel', root);
  const cropHint = cropModal.querySelector('.ot-crop-hint');
  const cropOk = $('#ot-crop-ok', root);
  let cropImg = null;
  let cropRotation = 0;
  let cropSkew = 0;
  let cropRect = null;
  let cropStart = null;
  let cropBusy = false;

  const cropDefaultHint = () => `Nokta No + ${columnOrder === 'yx' ? 'Y + X' : 'X + Y'} sütunlarını kapsayacak şekilde sürükle. Seçmezsen tüm görsel okunur.`;

  const showSel = () => {
    if (!cropRect) {
      cropSel.hidden = true;
      return;
    }
    cropSel.hidden = false;
    cropSel.style.left = cropRect.x + 'px';
    cropSel.style.top = cropRect.y + 'px';
    cropSel.style.width = cropRect.w + 'px';
    cropSel.style.height = cropRect.h + 'px';
  };

  const clearSel = () => {
    cropRect = null;
    cropSel.hidden = true;
  };

  const renderCrop = (rotation, skew) => {
    if (!cropImg) return;
    const swap = rotation % 180 !== 0;
    const bw = swap ? cropImg.naturalHeight : cropImg.naturalWidth;
    const bh = swap ? cropImg.naturalWidth : cropImg.naturalHeight;
    const ang = ((rotation + skew) * Math.PI) / 180;
    const w = Math.round(Math.abs(bw * Math.cos(ang)) + Math.abs(bh * Math.sin(ang)));
    const h = Math.round(Math.abs(bw * Math.sin(ang)) + Math.abs(bh * Math.cos(ang)));
    cropCanvas.width = w;
    cropCanvas.height = h;
    const ctx = cropCanvas.getContext('2d');
    ctx.translate(w / 2, h / 2);
    ctx.rotate(ang);
    ctx.drawImage(cropImg, -cropImg.naturalWidth / 2, -cropImg.naturalHeight / 2);
  };

  const applyBox = (box, tries = 0) => {
    requestAnimationFrame(() => {
      if (!cropCanvas || cropCanvas.clientWidth === 0) {
        if (tries < 20) applyBox(box, tries + 1);
        return;
      }
      const w = cropStage.clientWidth;
      const h = cropStage.clientHeight;
      const pad = 0.01;
      cropRect = {
        x: Math.max(0, box.x - pad) * w,
        y: Math.max(0, box.y - pad) * h,
        w: Math.min(1, box.w + pad * 2) * w,
        h: Math.min(1, box.h + pad * 2) * h
      };
      showSel();
      cropHint.textContent = 'Tablo otomatik seçildi. Gerekirse düzelt, sonra "Bu kısmı oku".';
    });
  };

  const autoDetect = (rot, stage, tries = 0) => {
    if (!cropCanvas || cropCanvas.width === 0 || !cropCanvas.clientWidth) {
      if (tries < 20) requestAnimationFrame(() => autoDetect(rot, stage, tries + 1));
      return;
    }
    const scale = Math.min(1, 640 / Math.max(cropCanvas.width, cropCanvas.height));
    const sw = Math.max(1, Math.round(cropCanvas.width * scale));
    const sh = Math.max(1, Math.round(cropCanvas.height * scale));
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    const ctx = small.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(cropCanvas, 0, 0, sw, sh);
    const gray = kadToGray(ctx.getImageData(0, 0, sw, sh).data, sw, sh);

    if (stage === 0 && kadOrientation(gray) === 'v') {
      const next = (rot + 90) % 360;
      cropRotation = next;
      renderCrop(next, 0);
      clearSel();
      setTimeout(() => autoDetect(next, 1), 30);
      return;
    }

    if (stage <= 1) {
      const skew = kadEstimateSkew(gray);
      if (Math.abs(skew) >= 1) {
        cropSkew = skew;
        renderCrop(rot, skew);
        clearSel();
        setTimeout(() => autoDetect(rot, 2), 30);
        return;
      }
    }

    const table = kadTableBox(gray);
    const text = kadTextBlockBox(gray);
    const boxes = [];
    if (table) boxes.push(table);
    // Metin bloğu yedeği yalnızca görselin büyük kısmını kaplıyorsa güvenilir.
    if (text && text.h >= 0.55 && text.w >= 0.45) boxes.push(text);
    if (boxes.length) {
      const left = Math.min(...boxes.map((b) => b.x));
      const top = Math.min(...boxes.map((b) => b.y));
      const right = Math.max(...boxes.map((b) => b.x + b.w));
      const bottom = Math.max(...boxes.map((b) => b.y + b.h));
      applyBox({ x: left, y: top, w: right - left, h: bottom - top });
    }
  };

  const openCrop = async (file) => {
    try {
      cropImg = await loadImageFile(file);
      cropRotation = 0;
      cropSkew = 0;
      compareBox.hidden = true;
      clearSel();
      cropHint.textContent = cropDefaultHint();
      cropModal.hidden = false;
      renderCrop(0, 0);
      cropOk.focus();
      setTimeout(() => autoDetect(0, 0), 30);
    } catch (e) {
      setOcr('Görsel açılamadı.');
    }
  };

  const closeCrop = () => {
    cropModal.hidden = true;
    cropImg = null;
    cropSkew = 0;
    clearSel();
  };

  const cropPoint = (e) => {
    const b = cropStage.getBoundingClientRect();
    return {
      x: Math.min(Math.max(e.clientX - b.left, 0), b.width),
      y: Math.min(Math.max(e.clientY - b.top, 0), b.height)
    };
  };

  cropStage.addEventListener('pointerdown', (e) => {
    if (!cropImg) return;
    const p = cropPoint(e);
    cropStart = p;
    cropRect = { x: p.x, y: p.y, w: 0, h: 0 };
    try { cropStage.setPointerCapture(e.pointerId); } catch (err) {}
    cropHint.textContent = 'Seçim yapılıyor…';
    showSel();
  });

  cropStage.addEventListener('pointermove', (e) => {
    if (!cropStart) return;
    const p = cropPoint(e);
    cropRect = {
      x: Math.min(cropStart.x, p.x),
      y: Math.min(cropStart.y, p.y),
      w: Math.abs(p.x - cropStart.x),
      h: Math.abs(p.y - cropStart.y)
    };
    showSel();
  });

  cropStage.addEventListener('pointerup', () => {
    if (cropRect && (cropRect.w < 12 || cropRect.h < 12)) {
      cropRect = null;
      cropSel.hidden = true;
    }
    if (cropRect) cropHint.textContent = 'Seçim hazır. "Bu kısmı oku"ya bas.';
    cropStart = null;
  });

  cropStage.addEventListener('pointercancel', () => { cropStart = null; });

  $('#ot-crop-rotate', root).addEventListener('click', () => {
    cropRotation = (cropRotation + 90) % 360;
    clearSel();
    renderCrop(cropRotation, cropSkew);
    cropHint.textContent = 'Tabloyu seçip "Bu kısmı oku"ya bas.';
  });

  $('#ot-crop-clear', root).addEventListener('click', () => {
    clearSel();
    cropHint.textContent = cropDefaultHint();
  });

  $('#ot-crop-cancel', root).addEventListener('click', closeCrop);

  cropOk.addEventListener('click', async () => {
    if (!cropImg || cropBusy) return;
    const scale = cropCanvas.width / cropStage.clientWidth;
    const r = cropRect || { x: 0, y: 0, w: cropStage.clientWidth, h: cropStage.clientHeight };
    const sx = Math.round(r.x * scale);
    const sy = Math.round(r.y * scale);
    const sw = Math.max(1, Math.round(r.w * scale));
    const sh = Math.max(1, Math.round(r.h * scale));
    const pad = Math.round(Math.min(sw, sh) * 0.03);
    const px = Math.max(0, sx - pad);
    const py = Math.max(0, sy - pad);
    const pw = Math.min(cropCanvas.width - px, sw + pad * 2);
    const ph = Math.min(cropCanvas.height - py, sh + pad * 2);
    const out = document.createElement('canvas');
    out.width = pw;
    out.height = ph;
    out.getContext('2d').drawImage(cropCanvas, px, py, pw, ph, 0, 0, pw, ph);
    const cropUrl = out.toDataURL('image/png');
    thumbImg.src = cropUrl;
    viewImg.src = cropUrl;
    compareBox.hidden = false;
    cropBusy = true;
    closeCrop();
    await runOcr(out);
    cropBusy = false;
  });

  thumbBtn.addEventListener('click', () => {
    if (!thumbImg.src) return;
    viewModal.hidden = false;
    viewClose.focus();
  });

  viewClose.addEventListener('click', () => {
    viewModal.hidden = true;
  });

  viewModal.querySelector('.ot-view-backdrop').addEventListener('click', () => {
    viewModal.hidden = true;
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !viewModal.hidden) viewModal.hidden = true;
  });

  imageInput.addEventListener('change', () => {
    const file = imageInput.files && imageInput.files[0];
    if (file) openCrop(file);
    imageInput.value = '';
  });

  const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const intDigits = (v) => String(Math.trunc(Math.abs(v))).length;
  const modeDigits = (vals) => {
    const counts = {};
    vals.forEach((v) => {
      const n = intDigits(v);
      counts[n] = (counts[n] || 0) + 1;
    });
    let best = 0;
    let bestCount = 0;
    Object.keys(counts).forEach((key) => {
      if (counts[key] > bestCount) {
        bestCount = counts[key];
        best = Number(key);
      }
    });
    return best;
  };

  const refreshEditMarks = () => {
    const rows = [...editWrap.querySelectorAll('tbody tr')];
    if (!rows.length) return;
    const xs = [];
    const ys = [];
    inputRows.forEach((r) => {
      const x = parseNum(r.x);
      const y = parseNum(r.y);
      if (x !== null && y !== null) {
        xs.push(x);
        ys.push(y);
      }
    });
    const modeX = xs.length ? modeDigits(xs) : 0;
    const modeY = ys.length ? modeDigits(ys) : 0;
    rows.forEach((tr) => {
      const i = Number(tr.dataset.i);
      const r = inputRows[i];
      if (!r) return;
      const x = parseNum(r.x);
      const y = parseNum(r.y);
      const valid = x !== null && y !== null;
      const xSus = valid && intDigits(x) !== modeX;
      const ySus = valid && intDigits(y) !== modeY;
      const nameSus = !!r.suspectName;
      tr.classList.toggle('ot-suspect', nameSus || xSus || ySus);
      const tds = tr.children;
      if (tds[0]) tds[0].classList.toggle('ot-cell-suspect', nameSus);
      if (tds[1]) tds[1].classList.toggle('ot-cell-suspect', xSus);
      if (tds[2]) tds[2].classList.toggle('ot-cell-suspect', ySus);
    });
  };

  const renderEdit = () => {
    if (!inputRows.length) {
      editWrap.innerHTML = '<p class="ot-empty">Henüz nokta yok. "Satır ekle" veya "Toplu metin" ile ekle.</p>';
      return;
    }
    const body = inputRows.map((r, i) => `
      <tr data-i="${i}"${r.img ? ' class="has-img"' : ''}>
        <td><input data-k="name" value="${escAttr(r.name)}" aria-label="${i + 1}. satır nokta no" autocomplete="off"></td>
        <td><input data-k="x" value="${escAttr(r.x)}" inputmode="decimal" aria-label="${i + 1}. satır X" autocomplete="off"></td>
        <td><input data-k="y" value="${escAttr(r.y)}" inputmode="decimal" aria-label="${i + 1}. satır Y" autocomplete="off"></td>
        <td><button type="button" class="ot-del" data-i="${i}" aria-label="${i + 1}. satırı sil">Sil</button></td>
      </tr>
      ${r.img ? `<tr class="ot-edit-img">
        <td colspan="4">
          <button type="button" class="ot-row-thumb" data-i="${i}" title="Satır görselini büyüt">
            <img src="${r.img}" alt="${i + 1}. satır görseli">
          </button>
        </td>
      </tr>` : ''}`).join('');
    editWrap.innerHTML = `
      <table class="ot-edit">
        <thead>
          <tr><th>Nokta No</th><th>X</th><th>Y</th><th aria-label="İşlem"></th></tr>
        </thead>
        <tbody>${body}</tbody>
      </table>`;
    refreshEditMarks();
    renderBase();
  };

  const compute = () => {
    const x0 = parseNum(x0El.value) ?? 0;
    const y0 = parseNum(y0El.value) ?? 0;
    const scale = parseScale(scaleEl.value);
    const unit = unitEl.value;
    const mult = unit === 'cm' ? 100 : unit === 'mm' ? 1000 : 1;
    formulaEl.textContent = `Noktalar metre kabul edilir. Öteleme = (X − Sabit X) × ${mult} ÷ ölçek.`;
    const parsed = inputRows.map((r, i) => ({
      i,
      name: r.name.trim() || String(i + 1),
      x: parseNum(r.x),
      y: parseNum(r.y),
      nameSuspect: !!r.suspectName
    }));
    const valid = parsed.filter((r) => r.x !== null && r.y !== null);
    lastRows = [];
    if (!valid.length) {
      tableWrap.innerHTML = '<p class="ot-empty">Nokta eklemek için satır ekle veya "Toplu metin"e yapıştır.</p>';
      copyBtn.disabled = true;
      infoEl.textContent = 'Nokta bekleniyor.';
      refreshEditMarks();
      return;
    }
    if (!scale) {
      tableWrap.innerHTML = '<p class="ot-empty">Geçerli bir ölçek gir (ör. 1000).</p>';
      copyBtn.disabled = true;
      infoEl.textContent = 'Ölçek geçersiz.';
      refreshEditMarks();
      return;
    }
    const k = mult / scale;
    const modeX = modeDigits(valid.map((r) => r.x));
    const modeY = modeDigits(valid.map((r) => r.y));
    lastRows = valid.map((r) => {
      const xSus = intDigits(r.x) !== modeX;
      const ySus = intDigits(r.y) !== modeY;
      const nameSus = r.nameSuspect;
      const suspect = nameSus || xSus || ySus;
      const dx = r.x - x0;
      const dy = r.y - y0;
      return { name: r.name, x: r.x, y: r.y, dx, dy, ox: dx * k, oy: dy * k, nameSus, xSus, ySus, suspect };
    });
    refreshEditMarks();
    const suspectCount = lastRows.filter((r) => r.suspect).length;
    const body = lastRows.map((r) => `
      <tr${r.suspect ? ' class="ot-suspect" title="Şüpheli: nokta no veya koordinat; görselle karşılaştır."' : ''}>
        <td${r.nameSus ? ' class="ot-cell-suspect"' : ''}>${escHtml(r.name)}</td>
        <td class="ot-primary">${fmt(r.ox, 2)}</td>
        <td class="ot-primary">${fmt(r.oy, 2)}</td>
      </tr>`).join('');
    tableWrap.innerHTML = `
      <table class="ot-table">
        <thead>
          <tr>
            <th>Nokta</th>
            <th>Öteleme X (${unit})</th><th>Öteleme Y (${unit})</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>`;
    copyBtn.disabled = false;
    infoEl.textContent = `${lastRows.length} nokta · ölçek 1:${scale} · sonuç ${unit}${suspectCount ? ` · ${suspectCount} şüpheli` : ''}`;
  };

  editWrap.addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-k]');
    if (!inp) return;
    const tr = inp.closest('tr');
    const i = Number(tr.dataset.i);
    if (!inputRows[i]) return;
    inputRows[i][inp.dataset.k] = inp.value;
    if (inp.dataset.k === 'name') inputRows[i].suspectName = false;
    compute();
    renderBase();
  });

  editWrap.addEventListener('click', (e) => {
    const thumb = e.target.closest('.ot-row-thumb');
    if (thumb) {
      const r = inputRows[Number(thumb.dataset.i)];
      if (r && r.img) {
        viewImg.src = r.img;
        viewModal.hidden = false;
        viewClose.focus();
      }
      return;
    }
    const del = e.target.closest('.ot-del');
    if (!del) return;
    const i = Number(del.dataset.i);
    inputRows.splice(i, 1);
    renderEdit();
    compute();
  });

  addBtn.addEventListener('click', () => {
    inputRows.push({ id: makeId(), name: String(inputRows.length + 1), x: '', y: '', suspectName: false });
    renderEdit();
    compute();
    const inputs = editWrap.querySelectorAll('tbody tr:last-child input');
    if (inputs[1]) inputs[1].focus();
  });

  pointsEl.addEventListener('input', () => {
    const pts = parsePoints(pointsEl.value, columnOrder);
    if (!pts.length && !pointsEl.value.trim()) inputRows = [];
    else if (pts.length) {
      inputRows = pts.map((p) => ({ id: makeId(), name: String(p.name), x: String(p.x), y: String(p.y), suspectName: !!p.nameSuspect }));
    }
    renderEdit();
    compute();
  });

  orderBtn.addEventListener('click', () => {
    columnOrder = columnOrder === 'yx' ? 'xy' : 'yx';
    try { localStorage.setItem('widiple.kadastro.order', columnOrder); } catch (e) {}
    setOrderUI();
    cropHint.textContent = cropDefaultHint();
    if (!inputRows.length) return;
    inputRows = inputRows.map((r) => ({ ...r, x: r.y, y: r.x }));
    pointsEl.value = inputRows.map((r) => columnOrder === 'yx' ? `${r.name} ${r.y} ${r.x}` : `${r.name} ${r.x} ${r.y}`).join('\n');
    renderEdit();
    compute();
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastRows.length) return;
    const unit = unitEl.value;
    const lines = [['Nokta', 'X', 'Y', 'dX', 'dY', `Oteleme X (${unit})`, `Oteleme Y (${unit})`].join('\t')];
    lastRows.forEach((r) => {
      lines.push([r.name, r.x, r.y, r.dx, r.dy, r.ox.toFixed(3), r.oy.toFixed(3)].join('\t'));
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      copyBtn.textContent = 'Kopyalandı';
    } catch (e) {
      copyBtn.textContent = 'Kopyalanamadı';
    }
    setTimeout(() => { copyBtn.textContent = "Excel'e kopyala"; }, 1300);
  });

  const findPoligon = (id) => {
    const r = inputRows.find((item) => item.id === id);
    if (!r) return null;
    const x = parseNum(r.x);
    const y = parseNum(r.y);
    return x !== null && y !== null ? { id: r.id, name: r.name, x, y } : null;
  };

  const renderBase = () => {
    const valid = inputRows.filter((r) => parseNum(r.x) !== null && parseNum(r.y) !== null);
    const options = valid.map((r) => `<option value="${r.id}">${escHtml(r.name || 'Nokta')}</option>`).join('');
    baseAEl.innerHTML = options;
    baseBEl.innerHTML = options;
    if (!valid.some((r) => r.id === baseA)) baseA = valid[0] ? valid[0].id : '';
    if (!valid.some((r) => r.id === baseB)) {
      const alt = valid.find((r) => r.id !== baseA);
      baseB = alt ? alt.id : '';
    }
    baseAEl.value = baseA;
    baseBEl.value = baseB;
    renderDetail();
  };

  const renderDetail = () => {
    if (!detailRows.length) {
      dkWrap.innerHTML = '<p class="ot-empty">Detay noktası yok. "Satır ekle" ile ekle.</p>';
      lastDetailRows = [];
      dkCopy.disabled = true;
      dkInfo.textContent = 'Detay noktası bekleniyor.';
      return;
    }
    const a = findPoligon(baseA);
    const b = findPoligon(baseB);
    const refs = (sel) => `
      <option value="A"${sel === 'A' ? ' selected' : ''}>A — ${escHtml(a ? a.name : 'A')}</option>
      <option value="B"${sel === 'B' ? ' selected' : ''}>B — ${escHtml(b ? b.name : 'B')}</option>`;
    const body = detailRows.map((r, i) => `
      <tr data-i="${i}">
        <td><input data-k="no" value="${escAttr(r.no)}" aria-label="${i + 1}. satır nokta no" autocomplete="off"></td>
        <td><select data-k="ref" class="dk-select" aria-label="${i + 1}. satır referans">${refs(r.ref)}</select></td>
        <td><input data-k="ayak" value="${escAttr(r.ayak)}" inputmode="decimal" aria-label="${i + 1}. satır dik ayak (m)" autocomplete="off"></td>
        <td><input data-k="boy" value="${escAttr(r.boy)}" inputmode="decimal" aria-label="${i + 1}. satır dik boy (m)" autocomplete="off"></td>
        <td>
          <select data-k="side" class="dk-select" aria-label="${i + 1}. satır taraf">
            <option value="sol"${r.side === 'sol' ? ' selected' : ''}>Sol</option>
            <option value="sag"${r.side === 'sag' ? ' selected' : ''}>Sağ</option>
          </select>
        </td>
        <td class="dk-out" data-out="x" data-i="${i}">—</td>
        <td class="dk-out" data-out="y" data-i="${i}">—</td>
        <td><button type="button" class="ot-del" data-i="${i}" aria-label="${i + 1}. satırı sil">Sil</button></td>
      </tr>`).join('');
    dkWrap.innerHTML = `
      <table class="ot-edit dk-table">
        <thead>
          <tr>
            <th>No</th><th>Ref</th><th>Dik ayak (m)</th><th>Dik boy (m)</th><th>Taraf</th><th>X</th><th>Y</th><th aria-label="İşlem"></th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>`;
    computeDetail();
  };

  const computeDetail = () => {
    const a = findPoligon(baseA);
    const b = findPoligon(baseB);
    const dx = a && b ? b.x - a.x : 0;
    const dy = a && b ? b.y - a.y : 0;
    const L = a && b ? Math.hypot(dx, dy) : 0;
    const baseOk = !!a && !!b && a.id !== b.id && L > 1e-9;
    dkMeta.textContent = baseOk ? `|AB| = ${fmt(L, 2)} m · A→B yönü` : 'İki farklı poligon seç.';
    const ux = baseOk ? dx / L : 0;
    const uy = baseOk ? dy / L : 0;
    lastDetailRows = [];
    dkWrap.querySelectorAll('tbody tr').forEach((tr) => {
      const i = Number(tr.dataset.i);
      const r = detailRows[i];
      if (!r) return;
      const xCell = tr.querySelector('[data-out="x"]');
      const yCell = tr.querySelector('[data-out="y"]');
      const ayak = parseNum(r.ayak);
      const boy = parseNum(r.boy);
      if (!baseOk || ayak === null || boy === null) {
        if (xCell) xCell.textContent = '—';
        if (yCell) yCell.textContent = '—';
        return;
      }
      const ref = r.ref === 'B' ? b : a;
      const sign = r.ref === 'B' ? -1 : 1;
      const fx = ref.x + sign * ux * ayak;
      const fy = ref.y + sign * uy * ayak;
      const nx = r.side === 'sag' ? uy : -uy;
      const ny = r.side === 'sag' ? -ux : ux;
      const px = fx + nx * boy;
      const py = fy + ny * boy;
      if (xCell) xCell.textContent = fmt(px, 3);
      if (yCell) yCell.textContent = fmt(py, 3);
      lastDetailRows.push({ no: r.no.trim() || String(i + 1), ref: r.ref, ayak, boy, side: r.side, x: px, y: py });
    });
    dkCopy.disabled = lastDetailRows.length === 0;
    dkInfo.textContent = baseOk ? `${lastDetailRows.length} detay · |AB| = ${fmt(L, 2)} m` : 'Baz poligonlarını seç.';
  };

  [baseAEl, baseBEl].forEach((el) => el.addEventListener('change', () => {
    baseA = baseAEl.value;
    baseB = baseBEl.value;
    renderDetail();
  }));

  dkWrap.addEventListener('input', (e) => {
    const field = e.target.closest('[data-k]');
    if (!field) return;
    const tr = field.closest('tr');
    const i = Number(tr.dataset.i);
    if (!detailRows[i]) return;
    detailRows[i][field.dataset.k] = field.value;
    computeDetail();
  });

  dkWrap.addEventListener('change', (e) => {
    const field = e.target.closest('[data-k]');
    if (!field) return;
    const tr = field.closest('tr');
    const i = Number(tr.dataset.i);
    if (!detailRows[i]) return;
    detailRows[i][field.dataset.k] = field.value;
    computeDetail();
  });

  dkWrap.addEventListener('click', (e) => {
    const del = e.target.closest('.ot-del');
    if (!del) return;
    detailRows.splice(Number(del.dataset.i), 1);
    renderDetail();
  });

  dkAdd.addEventListener('click', () => {
    detailRows.push({ no: String(detailRows.length + 1), ref: 'A', ayak: '', boy: '', side: 'sol' });
    renderDetail();
    const inputs = dkWrap.querySelectorAll('tbody tr:last-child input');
    if (inputs[1]) inputs[1].focus();
  });

  dkCopy.addEventListener('click', async () => {
    if (!lastDetailRows.length) return;
    const lines = [['Nokta', 'Ref', 'Dik ayak', 'Dik boy', 'Taraf', 'X', 'Y'].join('\t')];
    lastDetailRows.forEach((r) => {
      lines.push([r.no, r.ref, r.ayak, r.boy, r.side === 'sol' ? 'Sol' : 'Sağ', r.x.toFixed(3), r.y.toFixed(3)].join('\t'));
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      dkCopy.textContent = 'Kopyalandı';
    } catch (e) {
      dkCopy.textContent = 'Kopyalanamadı';
    }
    setTimeout(() => { dkCopy.textContent = "Excel'e kopyala"; }, 1300);
  });

  [x0El, y0El, scaleEl].forEach((el) => el.addEventListener('input', compute));
  unitEl.addEventListener('change', compute);
  renderEdit();
  compute();
}

function route() {
  const tool = tools.find((t) => t.id === location.hash.slice(1));
  const view = $('#view');
  renderNav(tool ? tool.id : 'home');

  if (!tool) {
    renderHome();
    animMain();
    return;
  }

  $('.page-head').hidden = false;
  const category = categories.find((c) => c.id === tool.category);
  $('#tool-cat').textContent = category ? category.name : '';
  document.title = tool.name + ' · widiple';
  $('#tool-title').textContent = tool.name;
  $('#tool-desc').textContent = tool.desc;
  view.innerHTML = '';
  tool.mount(view);
  animMain();
}

route();
window.addEventListener('hashchange', route);

(function initMobileNav() {
  const menu = document.getElementById('mobile-menu');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (!menu || !sidebar || !backdrop) return;

  const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
  const setNav = (open) => {
    sidebar.classList.toggle('open', open);
    backdrop.hidden = !open;
    document.body.classList.toggle('nav-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
  };

  menu.addEventListener('click', () => setNav(!sidebar.classList.contains('open')));
  backdrop.addEventListener('click', () => setNav(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('open')) setNav(false);
  });
  document.addEventListener('click', (e) => {
    if (isMobile() && e.target.closest('.sidebar a')) setNav(false);
  });
  window.addEventListener('resize', () => {
    if (!isMobile()) setNav(false);
  });
})();
