// Lista de espera: grava direto na tabela public.waitlist do Supabase (só insert, via RLS).
(function () {
  var SUPABASE_URL = 'https://vueoehpextmueaxzeznh.supabase.co';
  var ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ1ZW9laHBleHRtdWVheHplem5oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk5MjkxOTEsImV4cCI6MjA5NTUwNTE5MX0.0Zl8Drd5sPrdJGwrQNST8AU6V0WRScCgB1NqFaME9CI';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function utm() {
    var p = new URLSearchParams(location.search);
    return p.get('utm_source') || p.get('ref') || null;
  }

  document.querySelectorAll('form.wl').forEach(function (form) {
    var msg = form.nextElementSibling;
    var btn = form.querySelector('button');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.website && form.website.value) return; // robô
      var email = form.email.value.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        msg.className = 'wl-msg err';
        msg.textContent = 'Confere o e-mail?';
        form.email.focus();
        return;
      }
      btn.disabled = true;
      msg.className = 'wl-msg';
      msg.textContent = 'Enviando...';
      fetch(SUPABASE_URL + '/rest/v1/waitlist', {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: 'Bearer ' + ANON_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          email: email,
          watch: form.watch ? form.watch.value || null : null,
          phone: (form.querySelector('input[name=phone]:checked') || {}).value || null,
          source: form.dataset.source + (utm() ? ':' + utm() : '')
        })
      }).then(function (r) {
        // 409 = e-mail já cadastrado: para a pessoa, tá tudo certo.
        if (r.ok || r.status === 409) {
          msg.className = 'wl-msg ok';
          msg.textContent = 'Pronto, você está na lista. A gente te avisa por e-mail.';
          form.reset();
        } else {
          throw new Error(r.status);
        }
      }).catch(function () {
        msg.className = 'wl-msg err';
        msg.textContent = 'Não rolou agora. Tenta de novo ou escreve pra contato@gryt.com.br.';
      }).finally(function () {
        btn.disabled = false;
      });
    });
  });

  // iPhone/iPad: os botões do topo e do hero levam direto para a App Store.
  if (document.documentElement.classList.contains('ios')) {
    document.querySelectorAll('.top a[href="#beta"], .hero a[href="#beta"]').forEach(function (a) {
      a.href = 'https://apps.apple.com/br/app/id6773316020';
      a.textContent = 'Baixar o app';
    });
  }

  // Botões que levam ao formulário: rola até ele e já deixa o e-mail pronto pra digitar.
  document.querySelectorAll('a[href="#beta"]').forEach(function (a) {
    a.addEventListener('click', function () {
      var email = document.querySelector('#beta input[name=email]');
      if (email) setTimeout(function () { email.focus({ preventScroll: true }); }, 600);
    });
  });

  // Topo fica sólido ao rolar
  var top = document.getElementById('top');
  function onScroll() { top.classList.toggle('solid', window.scrollY > 40); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Animação de entrada
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.15 });
    document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
  }
})();
