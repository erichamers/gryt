(function () {
  var SUPABASE_URL = 'https://vueoehpextmueaxzeznh.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ1ZW9laHBleHRtdWVheHplem5oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk5MjkxOTEsImV4cCI6MjA5NTUwNTE5MX0.0Zl8Drd5sPrdJGwrQNST8AU6V0WRScCgB1NqFaME9CI';
  var PHONE = { iphone: 'iPhone', android: 'Android' };
  var WATCH = { garmin: 'Garmin', apple: 'Apple Watch', coros: 'Coros', polar: 'Polar', samsung: 'Samsung', outro: 'Outro', nenhum: 'Sem relógio' };

  var sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' }
  });
  var $ = function (id) { return document.getElementById(id); };
  var all = [];

  function show(id) { $('login').hidden = id !== 'login'; $('app').hidden = id !== 'app'; }
  function fmt(d) {
    return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function render() {
    var q = $('q').value.trim().toLowerCase(), w = $('fw').value;
    var list = all.filter(function (r) {
      return (!q || r.email.toLowerCase().indexOf(q) >= 0) && (!w || (r.watch || '') === w);
    });
    $('rows').innerHTML = list.map(function (r) {
      return '<tr><td>' + esc(r.email) + '</td><td>' + esc(WATCH[r.watch] || '—') + '</td><td>' + esc(PHONE[r.phone] || '—') + '</td><td class="mono">' + esc(r.source || '—') + '</td><td class="mono">' + fmt(r.created_at) + '</td></tr>';
    }).join('');
    $('empty').hidden = list.length > 0;
  }

  function kpis() {
    var now = Date.now(), today = new Date(); today.setHours(0, 0, 0, 0);
    $('kTotal').textContent = all.length;
    $('kGarmin').textContent = all.filter(function (r) { return r.watch === 'garmin'; }).length;
    $('kAndroid').textContent = all.filter(function (r) { return r.phone === 'android'; }).length;
    $('k7').textContent = all.filter(function (r) { return now - new Date(r.created_at) < 7 * 864e5; }).length;
    $('kToday').textContent = all.filter(function (r) { return new Date(r.created_at) >= today; }).length;
    var counts = {};
    all.forEach(function (r) { var k = r.watch || ''; counts[k] = (counts[k] || 0) + 1; });
    var cur = $('fw').value;
    $('fw').innerHTML = '<option value="">Todos os relógios</option>' + Object.keys(WATCH).filter(function (k) { return counts[k]; })
      .map(function (k) { return '<option value="' + k + '">' + WATCH[k] + ' (' + counts[k] + ')</option>'; }).join('');
    $('fw').value = cur;
  }

  async function load() {
    $('appErr').hidden = true;
    var res = await sb.from('waitlist').select('email,watch,phone,source,created_at').order('created_at', { ascending: false });
    if (res.error) {
      $('appErr').textContent = 'Erro ao ler a lista: ' + res.error.message;
      $('appErr').hidden = false;
      return;
    }
    all = res.data || [];
    kpis(); render();
  }

  function csv() {
    var lines = [['email', 'relogio', 'celular', 'origem', 'data']].concat(all.map(function (r) {
      return [r.email, r.watch || '', r.phone || '', r.source || '', r.created_at];
    })).map(function (row) { return row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); });
    var blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gryt-waitlist-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
  }

  async function start() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) { $('who').textContent = ''; show('login'); return; }
    $('who').innerHTML = esc(s.user.email) + ' · <a href="#" id="out" style="color:#999">Sair</a>';
    $('out').onclick = async function (e) { e.preventDefault(); await sb.auth.signOut(); start(); };
    show('app');
    load();
  }

  $('google').onclick = async function () {
    var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    if (r.error) { $('loginErr').textContent = r.error.message; $('loginErr').hidden = false; }
  };
  $('q').oninput = render;
  $('fw').onchange = render;
  $('csv').onclick = csv;
  $('reload').onclick = load;

  start();
})();
