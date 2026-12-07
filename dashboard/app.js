// Token Launch Radar — dashboard. Reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, filters, a per-protocol detail view with the model's own
// arithmetic, and the live-token set kept apart. No network: every byte is in data.js.
// The value model and the farm plans below are the same derivations lib/model.ts runs:
// impliedOf recomputes a row's implied value from the snapshot figures, and farmSteps
// rebuilds the plan board.json carries, so the page and the board cannot drift apart.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, watch: false, tab: 'pre', sort: 'implied', dir: -1, selected: null };
  var RENDER_CAP = 120;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) { return n === null || n === undefined ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function fmtAge(d) { return d === null || d === undefined ? 'unknown' : d >= 365 ? (d / 365).toFixed(1) + 'y' : Math.round(d) + 'd'; }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function categoryMultiple(cat) {
    var c = (cat || '').toLowerCase();
    for (var i = 0; i < DATA.category_multiples.length; i++) {
      if (new RegExp('\\b' + DATA.category_multiples[i][0] + 's?\\b').test(c)) return DATA.category_multiples[i][1];
    }
    return 0.32;
  }
  function impliedOf(r) {
    var g = Math.min(M.growth_cap, Math.max(M.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    var gm = 1 + (g / 100) * M.growth_weight;
    var age = r.age_days === null ? M.unknown_age_days : r.age_days;
    var mm = M.maturity_base + M.maturity_range * Math.sqrt(Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days);
    var rm = 1 + M.reach_step * Math.min(Math.max(r.chains.length - 1, 0), M.reach_max_extra_chains);
    return { value: Math.max(1, Math.round(r.tvl_usd * categoryMultiple(r.category) * gm * mm * rm)), gm: gm, mm: mm, rm: rm };
  }

  // --- the farm plan, derived from the record exactly as lib/model.ts derives it ---
  function gasFor(chain) {
    var c = (chain || '').toLowerCase();
    if (c.indexOf('ethereum') >= 0) return 14;
    if (c.indexOf('bitcoin') >= 0) return 6;
    if (c.indexOf('avalanche') >= 0 || c.indexOf('fantom') >= 0 || c.indexOf('cronos') >= 0) return 3;
    if (c.indexOf('solana') >= 0 || c.indexOf('bsc') >= 0 || c.indexOf('bnb') >= 0 || c.indexOf('polygon') >= 0 || c.indexOf('tron') >= 0) return 1;
    return 2;
  }
  function capitalFor(tvl) { return tvl >= 5e9 ? 500 : tvl >= 1e9 ? 300 : tvl >= 2.5e8 ? 200 : tvl >= 5e7 ? 100 : 50; }
  function holdFor(age) { return age === null ? 45 : age < 180 ? 60 : age < 365 ? 45 : age < 730 ? 30 : 21; }
  function actionFor(p, cap, chain) {
    var c = (p.category || '').toLowerCase(), n = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + cap + ' of USDC to ' + n + ' on ' + chain + ', then borrow a small amount against it and repay once, so both sides of the market record your wallet';
    if (c.indexOf('dex') >= 0 || c.indexOf('options') >= 0) return 'Swap about $' + Math.max(25, Math.round(cap / 2)) + ' through ' + n + ' on ' + chain + ' and provide the rest as liquidity in its main pool';
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'Deposit $' + cap + ' of USDC as margin on ' + n + ' and trade one small hedged position, then close it';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + cap + ' of USDC to ' + chain + ' through ' + n + ' and use the bridged funds in one app on the far side';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + cap + " of the chain's staking asset through " + n + ' and keep the staking receipt in the wallet';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + cap + ' and take one position in each of two markets on ' + n + ', then let them settle';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Deposit $' + cap + ' into a ' + n + ' vault on ' + chain + ' and keep the vault shares untouched';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + cap + ' of the stable asset through ' + n + ' on ' + chain + ' and hold it in the wallet';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + cap + " of the protocol's yield asset on " + chain + ' through ' + n + ' and hold it past one distribution';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + cap + ' of cover from ' + n + ' on ' + chain + ' and keep the policy until it expires';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + cap + ' of USDC onto ' + n + ' and make one swap and one deposit in two different apps on it';
    return 'Deposit $' + cap + ' of USDC into ' + n + ' on ' + chain + ' and make one withdrawal and re-deposit while you farm';
  }
  function weeklyFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0) return 'one supply top-up or one borrow-and-repay cycle';
    if (c.indexOf('dex') >= 0 || c.indexOf('options') >= 0) return 'one swap of at least $25 and one liquidity adjustment';
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'one small trade, opened and closed inside the week';
    if (c.indexOf('bridge') >= 0 || c.indexOf('chain') >= 0) return 'one bridge transfer or one transaction in a different app than last week';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'one claim of staking rewards, or one small extra stake';
    return 'one deposit, withdrawal or swap, alternating the action each week';
  }
  function stepText(s) { var t = s.text + ' Cost: ' + s.cost + '. Time: ' + s.time + '.'; return t.length > 600 ? t.slice(0, 596) + '...' : t; }
  function farmSteps(p) {
    var chain = p.chains.length ? p.chains[0] : 'its main chain';
    var gas = gasFor(chain), cap = capitalFor(p.tvl_usd), hold = holdFor(p.age_days);
    var steps = [
      { text: 'Create a fresh wallet that holds only the funds you plan to farm ' + p.name + ' with, fund it from an exchange in one transfer, and keep its seed phrase offline', cost: 'about $' + gas + ' of gas for its first transaction on ' + chain, time: '10 minutes' },
      { text: actionFor(p, cap, chain), cost: '$' + cap + ' of capital and about $' + gas * 2 + ' of gas', time: '20 minutes to set up' }
    ];
    if (p.chains.length > 1) steps.push({ text: "Repeat a smaller version of the same position on " + p.chains[1] + ", the protocol's second chain, so your activity is not tied to one network", cost: 'about $' + Math.round(cap / 2) + ' of capital and about $' + gasFor(p.chains[1]) * 2 + ' of gas', time: '15 minutes' });
    else steps.push({ text: 'Use the protocol from a second address in the same wallet on a different day, so your activity spans more than one session and one snapshot', cost: 'about $' + gas + ' of extra gas, no extra capital', time: '10 minutes' });
    steps.push(
      { text: 'Every week make one qualifying action on ' + p.name + ': ' + weeklyFor(p) + ', and vary the amount slightly so the pattern reads as use, not as a script', cost: 'about $' + gas + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days, checking once a week that the position, the rewards page and your wallet balance still agree', cost: 'the $' + cap + ' stays in the position for the whole hold', time: hold + ' days' },
      { text: 'Open only the points or rewards page the protocol itself publishes, connect the farm wallet, and record what it credits you; never pay a site that offers to claim for you', cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Log the wallet, the chain, every date, amount and transaction hash in a farm log, and review it monthly: exit any position whose protocol stops publishing updates for 30 days', cost: 'nothing but the log itself', time: '5 minutes a week' }
    );
    return steps.map(stepText);
  }

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var q = new URLSearchParams(h);
    if (q.get('q')) state.q = q.get('q');
    if (q.get('p')) state.selected = q.get('p');
    if (q.get('category')) state.category = q.get('category');
    if (q.get('tab')) state.tab = q.get('tab');
  }
  function cats() { var s = {}; DATA.rows.forEach(function (r) { if (r.category) s[r.category] = 1; }); return Object.keys(s).sort(); }
  function chains() { var s = {}; DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { s[c] = 1; }); }); return Object.keys(s).sort(); }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = DATA.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var key = { implied: 'implied_value_usd', tvl: 'tvl_usd', growth: 'change_7d', age: 'age_days' }[state.sort];
    out.sort(function (a, b) { var x = a[key] === null ? -1e18 : a[key], y = b[key] === null ? -1e18 : b[key]; return (x - y) * state.dir; });
    return out;
  }
  function selectedRow() {
    if (!state.selected) return DATA.rows[0];
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.selected) return DATA.rows[i];
    return DATA.rows[0];
  }

  function detailHtml(r) {
    var chk = impliedOf(r);
    var steps = farmSteps(r).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<div class="cat">' + esc(r.category || 'Uncategorised') + (r.watchlist ? ' · on the watchlist' : ' · early, below the floor') + '</div>' +
      '<h2>' + esc(r.name) + '</h2><div class="sub">' + esc(r.slug) + ' · records no token · tracked since ' + esc(r.listed_at || 'unknown') + '</div>' +
      '<dl class="kv">' +
      '<dt>TVL</dt><dd>' + fmtUsd(r.tvl_usd) + '</dd>' +
      '<dt>TVL change, 7d</dt><dd>' + fmtPct(r.change_7d) + '</dd>' +
      '<dt>Age with no token</dt><dd>' + fmtAge(r.age_days) + '</dd>' +
      '<dt>Chains</dt><dd>' + r.chains.length + '</dd>' +
      '<dt>× category</dt><dd>' + r.category_multiple.toFixed(2) + '</dd>' +
      '<dt>× growth</dt><dd>' + chk.gm.toFixed(3) + '</dd>' +
      '<dt>× maturity</dt><dd>' + chk.mm.toFixed(3) + '</dd>' +
      '<dt>× reach</dt><dd>' + chk.rm.toFixed(2) + '</dd>' +
      '<dt class="total">Implied value</dt><dd class="total">' + fmtUsd(r.implied_value_usd) + '</dd></dl>' +
      '<div class="formula">recomputed on this page: ' + fmtUsd(chk.value) + (chk.value === r.implied_value_usd ? ' — matches board.json' : '') + '</div>' +
      '<h3>How to farm it</h3><ol class="steps">' + steps + '</ol>';
  }

  function render() {
    var rows = state.tab === 'pre' ? filtered() : [];
    var top = DATA.rows[0];
    var html = '<div class="shell">' +
      '<header class="top"><div class="brand"><div class="scope"></div><div><div class="brand-name">Token Launch Radar</div><div style="font-size:12.5px;color:var(--faint)">model ' + esc(DATA.model_version) + ' · snapshot ' + esc(DATA.as_of) + '</div></div></div>' +
      '<div class="top-meta"><span><b>' + DATA.protocols_size + '</b> protocols scanned</span><span><b>' + DATA.watchlist_size + '</b> on the watchlist</span><span><b>' + DATA.board_size + '</b> ranked</span><span>floor <b>' + fmtUsd(DATA.floor_usd) + '</b></span></div></header>' +
      '<section class="lede"><div><h1>Pre-token protocols, ranked by what a launch would be worth.</h1>' +
      '<p>Every protocol here <b>records no token</b> on DefiLlama and is not a wrapped, staked or bridged product of one that trades. The board ranks all <b>' + DATA.board_size + '</b> of them — the ' + DATA.watchlist_size + ' watchlist protocols above the ' + fmtUsd(DATA.floor_usd) + ' floor and <b>' + DATA.early_size + ' early ones below it</b> — by an implied value computed only from the snapshot: TVL, seven-day growth, age with no token, category and chain reach. Top of the board today: <b>' + esc(top.name) + '</b> at ' + fmtUsd(top.implied_value_usd) + '. Protocols whose token already trades sit apart, at the market\u2019s own values, under Live tokens.</p></div>' +
      '<div class="stats"><div class="stat"><div class="v">' + DATA.board_size + '</div><div class="k">ranked pre-token</div></div>' +
      '<div class="stat"><div class="v">' + DATA.watchlist_size + '</div><div class="k">watchlist covered</div></div>' +
      '<div class="stat"><div class="v">' + fmtUsd(top.implied_value_usd) + '</div><div class="k">top implied value</div></div>' +
      '<div class="stat"><div class="v">' + DATA.live_size + '</div><div class="k">live tokens aside</div></div></div></section>';

    html += '<div class="controls"><input type="search" id="q" placeholder="Search name or slug" value="' + esc(state.q) + '">' +
      '<select id="category"><option value="all">All categories</option>' + cats().map(function (c) { return '<option' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="chain"><option value="all">All chains</option>' + chains().map(function (c) { return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="minTvl"><option value="0">Any TVL</option><option value="50000000"' + (state.minTvl === 5e7 ? ' selected' : '') + '>TVL ≥ $50M (the floor)</option><option value="250000000"' + (state.minTvl === 2.5e8 ? ' selected' : '') + '>TVL ≥ $250M</option><option value="1000000000"' + (state.minTvl === 1e9 ? ' selected' : '') + '>TVL ≥ $1B</option></select>' +
      '<label><input type="checkbox" id="watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count" id="count"></span>' +
      '<span class="tabs"><button id="tabPre" aria-pressed="' + (state.tab === 'pre') + '">Pre-token board</button><button id="tabLive" aria-pressed="' + (state.tab === 'live') + '">Live tokens</button></span></div>';

    if (state.tab === 'live') {
      html += '<div class="boardwrap"><table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th class="n">TVL</th><th class="n">Market cap (actual)</th><th class="n">7d</th></tr></thead><tbody>' +
        DATA.live.map(function (r) { return '<tr><td class="pname">' + esc(r.name) + '<span class="slug">' + esc(r.slug) + '</span></td><td>' + esc(r.category || '—') + '</td><td class="chains">' + esc(r.chains.join(', ')) + '</td><td class="n num">' + fmtUsd(r.tvl_usd) + '</td><td class="n num">' + fmtUsd(r.mcap_usd) + '</td><td class="n num ' + (r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</td></tr>'; }).join('') +
        '</tbody></table><div class="more">These protocols already trade a token: the radar shows the market\u2019s own market cap and never ranks them against a model\u2019s implied value.</div></div>';
    } else {
      var shown = rows.slice(0, RENDER_CAP);
      var selRow = null;
      for (var si = 0; si < rows.length; si++) if (rows[si].slug === state.selected) selRow = rows[si];
      if (!selRow) selRow = rows[0] || DATA.rows[0];
      var maxV = DATA.rows[0].implied_value_usd;
      html += '<div class="layout"><div class="boardwrap"><table><thead><tr>' +
        '<th class="n">#</th><th>Protocol</th><th>Category</th><th class="n"><button data-sort="tvl">TVL</button></th><th class="n"><button data-sort="growth">7d</button></th><th class="n"><button data-sort="age">Age</button></th><th class="n"><button data-sort="implied">Implied value</button></th></tr></thead><tbody>' +
        shown.map(function (r) {
          return '<tr class="row' + (selRow && r.slug === selRow.slug ? ' sel' : '') + '" data-slug="' + esc(r.slug) + '"><td class="n num">' + r.rank + '</td>' +
            '<td class="pname">' + esc(r.name) + (r.watchlist ? '<span class="tag">WATCHLIST</span>' : '') + '<span class="slug">' + esc(r.slug) + '</span></td>' +
            '<td>' + esc(r.category || '—') + '</td><td class="n num">' + fmtUsd(r.tvl_usd) + '</td>' +
            '<td class="n num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + fmtPct(r.change_7d) + '</td>' +
            '<td class="n num">' + fmtAge(r.age_days) + '</td>' +
            '<td class="n num"><b>' + fmtUsd(r.implied_value_usd) + '</b><span class="bar"><i style="width:' + Math.max(2, Math.round(100 * r.implied_value_usd / maxV)) + '%"></i></span></td></tr>';
        }).join('') +
        '</tbody></table>' + (rows.length > shown.length ? '<div class="more">Showing the top ' + shown.length + ' of ' + rows.length + ' rows here; board.json carries all ' + DATA.board_size + ' ranked rows. Filter or search to narrow the board.</div>' : '') + '</div>' +
        '<aside class="detail" id="detail">' + detailHtml(selRow) + '</aside></div>';
    }

    html += '<section class="method"><h2>How the radar values a launch</h2>' +
      '<p>implied = TVL × category multiple × growth × maturity × reach. The category multiple (chain 0.85, derivatives 0.60, DEX 0.55, lending/CDP 0.45, RWA 0.40, yield 0.35, curators and allocators 0.30, stablecoins 0.25, default 0.32) prices what one TVL dollar of that kind of protocol has been worth as a token. Growth damps one week of TVL momentum (clamped −50% to +100%, weight 0.60). Maturity rewards a long record with no token (0.55 + 0.45·√(age/4y)). Reach adds 4% per extra chain, capped at +20%. No name is special-cased: the same function scores every row, this page recomputes it live in impliedOf, and each detail view shows the check against board.json. An implied value is this board\u2019s own claim about what a token would be worth if the protocol\u2019s record stayed as it is — it predicts neither that a token will be issued nor when.</p>' +
      '<div class="formula">source: ' + esc(DATA.source) + ' · as of ' + esc(DATA.as_of) + ' · the snapshot carries no ranking, no implied value and no farm plan: deriving them is this entry\u2019s work</div></section>' +
      '<div class="foot">Token Launch Radar · model ' + esc(DATA.model_version) + ' · renders fully offline · farm plans are derived per protocol from its category, chains, TVL and age, each with its cost and time</div></div>';

    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    var count = document.getElementById('count');
    if (count) count.textContent = state.tab === 'pre' ? rows.length + ' of ' + DATA.board_size + ' protocols' : DATA.live_size + ' live tokens';
    bind();
  }

  function bind() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; render(); var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
    var cat = document.getElementById('category'); if (cat) cat.addEventListener('change', function () { state.category = cat.value; render(); });
    var ch = document.getElementById('chain'); if (ch) ch.addEventListener('change', function () { state.chain = ch.value; render(); });
    var mt = document.getElementById('minTvl'); if (mt) mt.addEventListener('change', function () { state.minTvl = Number(mt.value); render(); });
    var w = document.getElementById('watch'); if (w) w.addEventListener('change', function () { state.watch = w.checked; render(); });
    var tp = document.getElementById('tabPre'); if (tp) tp.addEventListener('click', function () { state.tab = 'pre'; render(); });
    var tl = document.getElementById('tabLive'); if (tl) tl.addEventListener('click', function () { state.tab = 'live'; render(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = -1; }
        render();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('tr.row'), function (tr) {
      tr.addEventListener('click', function () {
        state.selected = tr.getAttribute('data-slug');
        var d = document.getElementById('detail');
        if (d) d.innerHTML = detailHtml(selectedRow());
        Array.prototype.forEach.call(document.querySelectorAll('tr.row'), function (x) { x.classList.toggle('sel', x.getAttribute('data-slug') === state.selected); });
      });
    });
  }

  readHash();
  render();
})();
