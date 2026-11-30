/* Parvoz maktab kartasi sahifasi: QR/NFC → maktab va Parvoz haqida. Maktab matni faqat textContent bilan chiqadi. */
(function () {
  'use strict';

  var STORES = {
    parentsIos: 'https://apps.apple.com/app/id6798972223',
    parentsAndroid: 'https://play.google.com/store/apps/details?id=com.farzandim.parent',
    growth: 'https://play.google.com/store/apps/details?id=com.farzandim.growth'
  };
  var ID_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;
  var LOGO_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
  var DEMO_ID = 'DEMO';
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /** Namuna maktab (haqiqiy emas) — `?s=DEMO`. */
  var DEMO = {
    demo: true, name: 'Parvoz namuna maktabi', shortName: 'PNM', city: 'Toshkent', address: 'Toshkent shahri, Yunusobod tumani',
    phone: '+998 71 000 00 00', logo: null, founded: 2005, grades: '1–11-sinflar', languages: 'Oʻzbek, rus', hours: 'Du–Sha, 08:00–17:00',
    director: 'Karimova Dilnoza',
    about: 'Maktabimizda 1–11-sinflar oʻqiydi. Darslar oʻzbek va rus tillarida. Har bir sinfda interaktiv doska bor, IT va ingliz tiliga alohida eʼtibor beramiz.\n\nOʻquvchilar maktabga NFC karta bilan kiradi. Ota-ona farzandi kelgani va ketganini Parvoz Parents ilovasida shu zahoti koʻradi.',
    highlights: ['IT va robototexnika', 'Ingliz tili chuqurlashtirilgan', 'Sport toʻgaraklari', 'Psixolog xizmati', 'NFC karta bilan kirish'],
    website: '', telegram: '', instagram: '', email: '', map: { lat: 41.3111, lng: 69.2797 }
  };

  var T = {
    uz: {
      title: 'Maktab kartasi — Parvoz', kicker: 'Maktab kartasi', demo: 'Namuna', back: 'Orqaga', share: 'Ulashish', copied: 'Havola nusxalandi',
      owner: 'Bu karta shu maktab oʻquvchisiga tegishli.',
      sTile: 'Maktab haqida', sTileSub: 'Yoʻnalishlar, dars vaqti va aloqa', pTile: 'Parvoz haqida', pTileSub: 'Karta nima uchun kerak',
      foundT: 'Kartani topdingizmi?', foundS: 'Maktabga qaytarib bering. Rahmat!', call: 'Qoʻngʻiroq',
      cardT: 'Bu maktab kartasi', cardS: 'Oʻquvchi shu karta bilan maktabga kiradi. Topib olgan boʻlsangiz, eng yaqin maktabga topshiring. Rahmat!',
      notFound: 'Bu kartaga biriktirilgan maktab topilmadi.', netError: 'Internet sekin yoki yoʻq. Yana bir urinib koʻring.', retry: 'Qayta urinish',
      since: '{y}-yildan beri', aboutT: 'Biz haqimizda', more: 'Davomini oʻqish', less: 'Yigʻish', factsT: 'Asosiy maʼlumot',
      founded: 'Tashkil topgan', grades: 'Sinflar', languages: 'Taʼlim tili', hours: 'Ish vaqti', director: 'Direktor', city: 'Shahar',
      highlightsT: 'Nimasi bilan ajralib turadi', contactsT: 'Bogʻlanish', phone: 'Telefon', address: 'Manzil', map: 'Xarita', mapLong: 'Yandex Xaritalarda ochish',
      website: 'Sayt', telegram: 'Telegram', instagram: 'Instagram', email: 'Email',
      noInfo: 'Maktab bu sahifani hali toʻldirmagan. Savolingiz boʻlsa, toʻgʻridan-toʻgʻri qoʻngʻiroq qiling.',
      pKick: 'Parvoz haqida',
      pTitle: 'Farzandingiz maktabga kirdi. Siz buni shu zahoti bilasiz.',
      pLead: 'Parvoz ota-onalar uchun ilova. Bola eshik oldida kartasini tegizadi va telefoningizga xabar keladi. Endi «yetib bordingmi?» deb qoʻngʻiroq qilib oʻtirmaysiz.',
      demoT: 'Oddiy bir kun', demoTag: 'Namuna', demoCap: 'Ilovadagi xabarlar shunday koʻrinadi. Ism misol uchun olingan.',
      notes: [
        ['07:52', 'Parvoz', 'Aziz maktabga keldi', 'Asosiy kirish'],
        ['10:40', 'Sinf rahbari', 'Ertaga jismoniy tarbiya', 'Sport kiyimini unutmasin.'],
        ['13:15', 'Parvoz', 'Aziz maktabdan chiqdi', 'Asosiy kirish']
      ],
      featT: 'Ilovada yana nimalar bor',
      feats: [
        ['door', 'Keldi-ketdi', 'Karta tegizilgan zahoti xabar keladi. Maktabdan chiqqanda ham.'],
        ['chat', 'Maktab bilan bitta joyda', 'Eʼlonlar, sinf rahbarining xabarlari, toʻlov eslatmasi. Guruhlardagi yuzlab xabar orasidan qidirib oʻtirmaysiz.'],
        ['mobile', 'Darsda telefon jim', 'Dars vaqtida maktab belgilagan ilovalar ochilmaydi. Tanaffusda hammasi odatdagidek.'],
        ['pin', 'Qayerdaligi', 'Farzandingiz hozir qayerdaligini xaritada koʻrasiz. Buni faqat siz koʻrasiz, maktab emas.'],
        ['sos', 'SOS tugmasi', 'Bola bitta tugmani bossa, ikkala ota-onaga ham joylashuvi bilan xabar boradi.'],
        ['book', 'Foydali boʻsh vaqt', 'Parvoz Growth ilovasida audiokitoblar, video darslar va testlar bor. Bola oʻqigani uchun ball yigʻadi.']
      ],
      trustT: 'Chipda faqat raqam',
      trustS: 'Karta ichidagi chipga ism, rasm yoki telefon yozilmaydi, unda faqat raqam bor. Bu raqam kimga tegishli ekanini maktab biladi. Karta yoʻqolsa, maktab uni darhol bloklaydi.',
      appsT: 'Qanday boshlash mumkin', appsLead: 'Parvoz Parents ilovasini oʻrnating va maktab bergan taklif kodini kiriting. Hammasi ikki daqiqa.',
      parents: 'Parvoz Parents', parentsSub: 'Ota-ona telefoniga', growth: 'Parvoz Growth', growthSub: 'Farzandning Android telefoniga',
      site: 'Saytimizga oʻtish',
      days: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
      months: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
      date: function (d, m, day) { return day + ', ' + d + '-' + m; }
    },
    ru: {
      title: 'Школьная карта — Parvoz', kicker: 'Школьная карта', demo: 'Образец', back: 'Назад', share: 'Поделиться', copied: 'Ссылка скопирована',
      owner: 'Эта карта принадлежит ученику этой школы.',
      sTile: 'О школе', sTileSub: 'Расписание и контакты', pTile: 'О Parvoz', pTileSub: 'Зачем нужна эта карта',
      foundT: 'Нашли карту?', foundS: 'Пожалуйста, верните её в школу. Спасибо!', call: 'Позвонить',
      cardT: 'Это школьная карта', cardS: 'По этой карте ученик проходит в школу. Если вы её нашли, отдайте в ближайшую школу. Спасибо!',
      notFound: 'Школа для этой карты не найдена.', netError: 'Интернет слабый или его нет. Попробуйте ещё раз.', retry: 'Повторить',
      since: 'с {y} года', aboutT: 'О нас', more: 'Читать дальше', less: 'Свернуть', factsT: 'Главное',
      founded: 'Основана', grades: 'Классы', languages: 'Язык обучения', hours: 'Часы работы', director: 'Директор', city: 'Город',
      highlightsT: 'Чем отличается', contactsT: 'Связаться', phone: 'Телефон', address: 'Адрес', map: 'Карта', mapLong: 'Открыть в Яндекс Картах',
      website: 'Сайт', telegram: 'Telegram', instagram: 'Instagram', email: 'Email',
      noInfo: 'Школа ещё не заполнила эту страницу. Если есть вопросы, позвоните напрямую.',
      pKick: 'О Parvoz',
      pTitle: 'Ребёнок зашёл в школу. Вы узнаёте об этом сразу.',
      pLead: 'Parvoz — приложение для родителей. Ребёнок прикладывает карту у входа, и вам на телефон приходит уведомление. Больше не нужно звонить и спрашивать «ты дошёл?».',
      demoT: 'Обычный день', demoTag: 'Образец', demoCap: 'Так выглядят уведомления в приложении. Имя взято для примера.',
      notes: [
        ['07:52', 'Parvoz', 'Азиз пришёл в школу', 'Главный вход'],
        ['10:40', 'Классный руководитель', 'Завтра физкультура', 'Не забудьте спортивную форму.'],
        ['13:15', 'Parvoz', 'Азиз вышел из школы', 'Главный вход']
      ],
      featT: 'Что ещё есть в приложении',
      feats: [
        ['door', 'Пришёл — ушёл', 'Уведомление приходит, как только приложили карту. И когда ребёнок выходит из школы.'],
        ['chat', 'Школа в одном месте', 'Объявления, сообщения классного руководителя, напоминания об оплате. Не нужно искать среди сотен сообщений в чатах.'],
        ['mobile', 'На уроке телефон молчит', 'Во время уроков приложения, которые выбрала школа, не открываются. На перемене всё как обычно.'],
        ['pin', 'Где сейчас ребёнок', 'Вы видите на карте, где ребёнок. Это видите только вы, школа — нет.'],
        ['sos', 'Кнопка SOS', 'Ребёнок нажимает одну кнопку, и обоим родителям приходит сигнал с геолокацией.'],
        ['book', 'Полезный досуг', 'В приложении Parvoz Growth есть аудиокниги, видеоуроки и тесты. За учёбу ребёнок получает баллы.']
      ],
      trustT: 'В чипе только номер',
      trustS: 'В чип карты не записываются ни имя, ни фото, ни телефон, только номер. Чей это номер, знает школа. Если карта потерялась, школа сразу её заблокирует.',
      appsT: 'Как начать', appsLead: 'Установите Parvoz Parents и введите код приглашения от школы. Всё займёт пару минут.',
      parents: 'Parvoz Parents', parentsSub: 'Для телефона родителя', growth: 'Parvoz Growth', growthSub: 'Для Android-телефона ребёнка',
      site: 'Перейти на наш сайт',
      days: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
      months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
      date: function (d, m, day) { return day + ', ' + d + ' ' + m; }
    }
  };

  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var lang = pickLang();
  var state = { status: 'none', school: null };
  var cleanups = [];

  function pickLang() {
    try { var saved = localStorage.getItem('parvoz.k.lang'); if (saved === 'uz' || saved === 'ru') return saved; } catch (e) { /* maxfiy rejim */ }
    return /^ru\b/i.test(navigator.language || '') ? 'ru' : 'uz';
  }
  function t(key) { return T[lang][key]; }

  // ── DOM yordamchilari ────────────────────────────────────────
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'on') n.addEventListener('click', v);
      else n.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function icon(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS(ns, 'use'); u.setAttribute('href', '#i-' + name); s.appendChild(u);
    return s;
  }
  function tel(phone) { return 'tel:' + String(phone).replace(/[^\d+]/g, ''); }
  function nameClass(name) { var n = String(name || '').length; return n > 56 ? 'xlong' : n > 30 ? 'long' : null; }
  function initials(s) {
    if (s.shortName && s.shortName.length <= 4) return s.shortName.toUpperCase();
    var p = String(s.name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
  }
  function logo(s, cls) {
    var box = el('div', { 'class': 'logo ' + (cls || ''), 'aria-hidden': 'true' });
    if (s.logo && LOGO_RE.test(s.logo)) box.appendChild(el('img', { src: s.logo, alt: '' }));
    else box.textContent = initials(s);
    return box;
  }
  function tick() { if (navigator.vibrate && !REDUCED) try { navigator.vibrate(8); } catch (e) { /* yo'q */ } }
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('on'); }, 1800);
  }

  // ── Yuqori panel ─────────────────────────────────────────────
  function langSwitch() {
    var box = el('div', { 'class': 'lang', role: 'group', 'aria-label': 'Til / Язык', 'data-on': lang });
    ['uz', 'ru'].forEach(function (code) {
      box.appendChild(el('button', { type: 'button', 'aria-pressed': String(code === lang), text: code.toUpperCase(), on: function () {
        if (code === lang) return;
        lang = code; try { localStorage.setItem('parvoz.k.lang', lang); } catch (e) { /* yo'q */ }
        render(null);
      } }));
    });
    return box;
  }
  function homeBar() {
    return el('header', { 'class': 'bar' }, [
      el('a', { 'class': 'brand', href: '/', 'aria-label': 'Parvoz' }, [el('img', { src: '/icon-192.png', alt: '', width: '30', height: '30' }), el('span', { text: 'Parvoz' })]),
      langSwitch()
    ]);
  }
  function detailBar(title, withShare) {
    return el('header', { 'class': 'bar' }, [
      el('button', { type: 'button', 'class': 'round', 'aria-label': t('back'), on: function () { tick(); go('', 'back'); } }, [icon('back')]),
      el('span', { 'class': 'bar-title', text: title }),
      withShare ? el('button', { type: 'button', 'class': 'round', 'aria-label': t('share'), on: share }, [icon('share')]) : null,
      langSwitch()
    ]);
  }
  function share() {
    tick();
    var url = location.href.split('#')[0];
    var title = state.school ? state.school.name : 'Parvoz';
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () { /* bekor qilindi */ }); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast(t('copied')); }, function () { /* ruxsat yo'q */ });
  }

  // ── Bosh sahifa ──────────────────────────────────────────────
  function cardHero(s) {
    var face = el('div', { 'class': 'face' }, [
      el('div', { 'class': 'top' }, [
        el('span', { 'class': 'kicker', text: t('kicker') }),
        el('span', { 'class': 'nfc', 'aria-hidden': 'true' }, [icon('nfc')])
      ]),
      el('div', { 'class': 'crest' }, [logo(s)]),
      el('div', { 'class': 'who' }, [
        el('h1', { 'class': nameClass(s.name), text: s.name }),
        (s.city || s.demo) ? el('div', { 'class': 'city' }, [s.city ? icon('pin') : null, s.city || null, s.demo ? el('span', { 'class': 'badge', text: t('demo') }) : null]) : null
      ]),
      el('div', { 'class': 'sheen' }), el('div', { 'class': 'glare' })
    ]);
    var card = el('div', { 'class': 'card3d' }, [face]);
    return el('div', { 'class': 'stage' }, [card, el('div', { 'class': 'card-shadow', 'aria-hidden': 'true' })]);
  }

  function tile(kind, title, sub, ic, wide, delay) {
    var a = el('a', { 'class': 'glass tile up ' + kind + (wide ? ' wide' : ''), href: '#' + (kind === 's' ? 'maktab' : 'parvoz'), style: 'animation-delay:' + delay + 'ms' }, [
      el('span', { 'class': 'halo', 'aria-hidden': 'true' }),
      el('span', { 'class': 'tic' }, [ic]),
      el('span', { 'class': 'txt' }, [el('b', { text: title }), el('small', { text: sub })]),
      el('span', { 'class': 'go', 'aria-hidden': 'true' }, [icon('arrow')])
    ]);
    a.addEventListener('click', function (e) { e.preventDefault(); tick(); go(kind === 's' ? 'maktab' : 'parvoz', 'fwd'); });
    return a;
  }

  function plainHero() {
    var box = el('section', { 'class': 'glass plain up' }, [el('span', { 'class': 'tic' }, [icon('card')]), el('h1', { text: t('cardT') }), el('p', { text: t('cardS') })]);
    if (state.status === 'notfound' || state.status === 'error') {
      var alert = el('div', { 'class': 'alert', role: 'status' }, [icon('sos'), el('span', { text: t(state.status === 'notfound' ? 'notFound' : 'netError') })]);
      if (state.status === 'error') alert.appendChild(el('button', { type: 'button', 'class': 'btn sec', text: t('retry'), on: load }));
      box.appendChild(alert);
    }
    return box;
  }

  function homeView() {
    var s = state.school;
    var kids = [homeBar()];
    if (state.status === 'loading') {
      kids.push(el('div', { 'class': 'stage' }, [el('div', { 'class': 'skel', 'aria-busy': 'true' })]));
    } else if (s) {
      kids.push(cardHero(s), el('p', { 'class': 'owner up', style: 'animation-delay:250ms', text: t('owner') }));
    } else {
      kids.push(plainHero());
    }
    var tiles = el('nav', { 'class': 'tiles' });
    if (s) tiles.appendChild(tile('s', t('sTile'), t('sTileSub'), icon('school'), false, 320));
    tiles.appendChild(tile('p', t('pTile'), t('pTileSub'), el('img', { src: '/icon-192.png', alt: '' }), !s, s ? 400 : 200));
    if (state.status !== 'loading') kids.push(tiles);
    if (s) {
      var found = el('div', { 'class': 'glass found up', style: 'animation-delay:480ms' }, [icon('card'), el('p', null, [el('b', { text: t('foundT') }), t('foundS')])]);
      if (s.phone) found.appendChild(el('a', { 'class': 'btn pri', href: tel(s.phone) }, [icon('phone'), t('call')]));
      kids.push(found);
    }
    return kids;
  }

  // ── Maktab sahifasi ──────────────────────────────────────────
  function section(title, ic, body) { return el('section', { 'class': 'glass sec rv' }, [el('h2', null, [icon(ic), title]), body]); }
  function row(ic, label, value, href) {
    var ext = href && /^https:/.test(href);
    return el(href ? 'a' : 'div', { 'class': 'row', href: href || null, target: ext ? '_blank' : null, rel: ext ? 'noopener noreferrer' : null }, [
      el('span', { 'class': 'tic' }, [icon(ic)]),
      el('div', null, [el('small', { text: label }), el('strong', { text: value })]),
      href ? el('span', { 'class': 'out' }, [icon('out')]) : null
    ]);
  }
  function links(s) {
    var l = {};
    if (s.phone) l.phone = tel(s.phone);
    if (s.map && isFinite(s.map.lat) && isFinite(s.map.lng)) l.map = 'https://yandex.uz/maps/?pt=' + Number(s.map.lng) + ',' + Number(s.map.lat) + '&z=17&l=map';
    if (s.telegram) l.telegram = 'https://t.me/' + encodeURIComponent(s.telegram);
    if (s.instagram) l.instagram = 'https://instagram.com/' + encodeURIComponent(s.instagram);
    if (s.website && /^https:\/\//.test(s.website)) l.website = s.website;
    if (s.email) l.email = 'mailto:' + encodeURIComponent(s.email).replace('%40', '@');
    return l;
  }

  function schoolView() {
    var s = state.school;
    var l = links(s);
    var meta = [s.city, s.founded ? t('since').replace('{y}', s.founded) : ''].filter(Boolean).join(' · ');
    var kids = [detailBar(t('sTile'), true), el('div', { 'class': 'head up' }, [logo(s), el('h1', { 'class': nameClass(s.name), text: s.name }), meta ? el('p', { 'class': 'meta', text: meta }) : null])];

    var acts = [['phone', 'phone', 'call'], ['map', 'map', 'map'], ['telegram', 'tg', 'telegram'], ['website', 'globe', 'website'], ['instagram', 'ig', 'instagram'], ['email', 'mail', 'email']]
      .filter(function (a) { return l[a[0]]; }).slice(0, 4);
    if (acts.length) kids.push(el('div', { 'class': 'actions up', style: 'animation-delay:120ms' }, acts.map(function (a) {
      var ext = /^https:/.test(l[a[0]]);
      return el('a', { 'class': 'act', href: l[a[0]], target: ext ? '_blank' : null, rel: ext ? 'noopener noreferrer' : null }, [el('span', null, [icon(a[1])]), t(a[2])]);
    })));

    if (s.about) {
      var p = el('p', { 'class': 'prose', text: s.about });
      var body = el('div', null, [p]);
      if (s.about.length > 320) {
        p.classList.add('clamp');
        var btn = el('button', { type: 'button', 'class': 'more', 'aria-expanded': 'false' }, [el('span', { text: t('more') }), icon('down')]);
        btn.addEventListener('click', function () {
          var open = p.classList.toggle('clamp') === false;
          btn.setAttribute('aria-expanded', String(open)); btn.firstChild.textContent = t(open ? 'less' : 'more');
        });
        body.appendChild(btn);
      }
      kids.push(section(t('aboutT'), 'school', body));
    }

    var facts = [['cal', 'founded', s.founded ? String(s.founded) : ''], ['student', 'grades', s.grades], ['lang', 'languages', s.languages],
      ['clock', 'hours', s.hours], ['users', 'director', s.director], ['pin', 'city', s.city]].filter(function (f) { return f[2]; });
    if (facts.length) kids.push(section(t('factsT'), 'card', el('div', { 'class': 'facts' }, facts.map(function (f) {
      return el('div', { 'class': 'fact' }, [icon(f[0]), el('small', { text: t(f[1]) }), el('strong', { text: f[2] })]);
    }))));

    if (s.highlights && s.highlights.length) kids.push(section(t('highlightsT'), 'check', el('div', { 'class': 'chips' }, s.highlights.map(function (h) {
      return el('span', { 'class': 'chip' }, [icon('check'), h]);
    }))));

    var rows = [];
    if (s.phone) rows.push(row('phone', t('phone'), s.phone, l.phone));
    if (s.address) rows.push(row('pin', t('address'), s.address, l.map || null));
    else if (l.map) rows.push(row('map', t('map'), t('mapLong'), l.map));
    if (l.telegram) rows.push(row('tg', t('telegram'), '@' + s.telegram, l.telegram));
    if (l.instagram) rows.push(row('ig', t('instagram'), '@' + s.instagram, l.instagram));
    if (l.website) rows.push(row('globe', t('website'), s.website.replace(/^https:\/\//, ''), l.website));
    if (l.email) rows.push(row('mail', t('email'), s.email, l.email));
    if (rows.length) kids.push(section(t('contactsT'), 'phone', el('div', { 'class': 'rows' }, rows)));
    if (!s.about && !facts.length && !(s.highlights && s.highlights.length)) kids.push(el('div', { 'class': 'glass empty rv', text: t('noInfo') }));
    return kids;
  }

  // ── Parvoz sahifasi ──────────────────────────────────────────
  function phoneDemo() {
    var now = new Date();
    var L = T[lang];
    var clock = el('div', { 'class': 'clock', text: '07:41' });
    var stack = el('div', { 'class': 'stack', 'aria-live': 'off' });
    var phone = el('div', { 'class': 'phone rv', role: 'img', 'aria-label': L.demoCap }, [
      el('span', { 'class': 'tag', text: t('demoTag') }), clock,
      el('div', { 'class': 'date', text: L.date(now.getDate(), L.months[now.getMonth()], L.days[now.getDay()]) }), stack
    ]);
    function note(n) {
      return el('div', { 'class': 'note' }, [el('img', { src: '/icon-192.png', alt: '' }), el('div', { 'class': 'nt' }, [
        el('div', { 'class': 'nh' }, [el('span', { text: n[1] }), el('span', { text: n[0] })]), el('b', { text: n[2] }), el('p', { text: n[3] })
      ])]);
    }
    if (REDUCED) { L.notes.slice().reverse().forEach(function (n) { var x = note(n); x.classList.add('on'); stack.appendChild(x); }); clock.textContent = L.notes[2][0]; return phone; }

    var timers = [];
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function cycle() {
      stack.replaceChildren(); clock.textContent = '07:41';
      L.notes.forEach(function (n, i) {
        later(function () {
          var x = note(n); stack.insertBefore(x, stack.firstChild); clock.textContent = n[0];
          requestAnimationFrame(function () { requestAnimationFrame(function () { x.classList.add('on'); }); });
        }, 700 + i * 1700);
      });
      later(function () { Array.prototype.forEach.call(stack.children, function (x) { x.classList.remove('on'); }); }, 700 + 3 * 1700 + 3200);
      later(cycle, 700 + 3 * 1700 + 3900);
    }
    var started = false;
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting && !started) { started = true; cycle(); } }, { threshold: .35 });
    io.observe(phone);
    cleanups.push(function () { io.disconnect(); timers.forEach(clearTimeout); });
    return phone;
  }

  function storeBtn(kind, href, primary) {
    return el('a', { 'class': 'btn ' + (primary ? 'pri' : 'sec'), href: href, target: '_blank', rel: 'noopener' }, [icon(kind === 'ios' ? 'apple' : 'play'), kind === 'ios' ? 'App Store' : 'Google Play']);
  }

  function parvozView() {
    var parentsBtns = IS_IOS
      ? [storeBtn('ios', STORES.parentsIos, true), storeBtn('play', STORES.parentsAndroid, false)]
      : [storeBtn('play', STORES.parentsAndroid, true), storeBtn('ios', STORES.parentsIos, false)];
    return [
      detailBar('Parvoz', false),
      el('div', { 'class': 'head up' }, [
        el('img', { 'class': 'appicon', src: '/icon-192.png', alt: 'Parvoz', width: '84', height: '84' }),
        el('span', { 'class': 'kick', text: t('pKick') }),
        el('h1', { text: t('pTitle') }),
        el('p', { 'class': 'lead', text: t('pLead') })
      ]),
      phoneDemo(),
      el('p', { 'class': 'caption rv', text: t('demoCap') }),
      section(t('featT'), 'bell', el('div', { 'class': 'feats' }, t('feats').map(function (f) {
        return el('div', { 'class': 'feat' }, [el('span', { 'class': 'tic' }, [icon(f[0])]), el('div', null, [el('b', { text: f[1] }), el('p', { text: f[2] })])]);
      }))),
      el('section', { 'class': 'glass sec rv' }, [el('div', { 'class': 'trust' }, [el('span', { 'class': 'tic' }, [icon('lock')]), el('div', null, [el('b', { text: t('trustT') }), el('p', { text: t('trustS') })])])]),
      section(t('appsT'), 'mobile', el('div', null, [
        el('div', { 'class': 'apps' }, [
          el('div', { 'class': 'app' }, [el('div', { 'class': 'ai' }, [el('b', { text: t('parents') }), el('small', { text: t('parentsSub') })]), el('div', { 'class': 'btns' }, parentsBtns)]),
          el('div', { 'class': 'app' }, [el('div', { 'class': 'ai' }, [el('b', { text: t('growth') }), el('small', { text: t('growthSub') })]), el('div', { 'class': 'btns' }, [storeBtn('play', STORES.growth, false)])])
        ]),
        el('p', { 'class': 'hint', text: t('appsLead') })
      ])),
      el('div', { 'class': 'site rv' }, [el('a', { 'class': 'btn sec', href: '/' }, [icon('globe'), t('site')])])
    ];
  }

  // ── Effektlar ────────────────────────────────────────────────
  /**
   * Karta egilishi: maqsad qiymatga har kadrda yumshoq yaqinlashadi (giroskop shovqini silliqlanadi),
   * faqat transform o'zgaradi — qayta chizish yo'q, GPU'da ishlaydi.
   */
  function setupTilt() {
    var card = app.querySelector('.card3d');
    if (!card || REDUCED) return;
    var stage = card.parentNode;
    var glare = card.querySelector('.glare');
    var sheen = card.querySelector('.sheen');
    var cur = { x: 0, y: 0 }, goal = { x: 0, y: 0 };
    var raf = 0, active = false, idle = 0;
    var MAX_X = 8, MAX_Y = 10, EASE = 0.12;

    function frame() {
      cur.x += (goal.x - cur.x) * EASE;
      cur.y += (goal.y - cur.y) * EASE;
      card.style.transform = 'perspective(1100px) rotateX(' + (-cur.y * MAX_X).toFixed(2) + 'deg) rotateY(' + (cur.x * MAX_Y).toFixed(2) + 'deg)';
      if (glare) glare.style.transform = 'translate3d(' + (cur.x * 22).toFixed(1) + '%,' + (cur.y * 18).toFixed(1) + '%,0)';
      if (Math.abs(goal.x - cur.x) > 0.001 || Math.abs(goal.y - cur.y) > 0.001) raf = requestAnimationFrame(frame);
      else raf = 0;
    }
    function aim(x, y) {
      goal.x = Math.max(-1, Math.min(1, x)); goal.y = Math.max(-1, Math.min(1, y));
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function wake() {
      if (!active) { active = true; if (sheen) sheen.style.animationPlayState = 'paused'; }
      clearTimeout(idle);
      idle = setTimeout(function () { active = false; if (sheen) sheen.style.animationPlayState = ''; }, 2500);
    }
    function move(e) {
      if (e.pointerType === 'touch' && !e.isPrimary) return;
      var r = card.getBoundingClientRect();
      wake(); aim((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1);
    }
    function release() { aim(0, 0); }
    stage.addEventListener('pointermove', move, { passive: true });
    stage.addEventListener('pointerleave', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('pointerup', release);

    var base = null;
    function orient(e) {
      if (e.gamma == null || e.beta == null) return;
      if (base === null) base = e.beta;
      base += (e.beta - base) * 0.004; // telefon holati asta o'zgarsa, «nol» ham unga moslashadi
      wake(); aim(e.gamma / 22, (e.beta - base) / 22);
    }
    // Android: ruxsatsiz; iOS ruxsat so'raydi — u yerda faqat barmoq bilan.
    if ('DeviceOrientationEvent' in window && typeof DeviceOrientationEvent.requestPermission !== 'function') {
      window.addEventListener('deviceorientation', orient, { passive: true });
      cleanups.push(function () { window.removeEventListener('deviceorientation', orient); });
    }
    cleanups.push(function () { cancelAnimationFrame(raf); clearTimeout(idle); });
  }

  function setupReveal() {
    var items = app.querySelectorAll('.rv');
    if (!items.length) return;
    if (REDUCED || !('IntersectionObserver' in window)) { Array.prototype.forEach.call(items, function (x) { x.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    Array.prototype.forEach.call(items, function (x) { io.observe(x); });
    cleanups.push(function () { io.disconnect(); });
  }

  function setupBar() {
    var bar = app.querySelector('.bar');
    if (!bar) return;
    function onScroll() { bar.classList.toggle('solid', window.scrollY > 24); }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    cleanups.push(function () { window.removeEventListener('scroll', onScroll); });
  }

  // ── Yo'nalish va chizish ─────────────────────────────────────
  function route() { var h = location.hash.replace('#', ''); return h === 'maktab' && state.school ? 'maktab' : h === 'parvoz' ? 'parvoz' : ''; }

  function draw() {
    cleanups.forEach(function (fn) { fn(); }); cleanups = [];
    var r = route();
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-view', r ? 'detail' : 'home');
    document.title = r === 'parvoz' ? 'Parvoz' : state.school ? state.school.name + ' — Parvoz' : t('title');
    app.replaceChildren.apply(app, r === 'maktab' ? schoolView() : r === 'parvoz' ? parvozView() : homeView());
    setupBar(); setupReveal(); setupTilt();
  }

  /** dir: 'fwd' | 'back' | null — View Transitions bo'lsa sahifa siljib almashadi. */
  function render(dir) {
    var root = document.documentElement;
    if (!dir || REDUCED || !document.startViewTransition) { draw(); return; }
    root.setAttribute('data-dir', dir);
    var vt = document.startViewTransition(function () { draw(); window.scrollTo(0, 0); });
    vt.finished.then(function () { root.removeAttribute('data-dir'); }, function () { root.removeAttribute('data-dir'); });
  }

  var navDir = null;
  var pushed = false; // ichki sahifaga shu sahifadan o'tilgan — «Orqaga» brauzer tarixidan qaytadi
  function go(hash, dir) {
    navDir = dir;
    if (hash) { pushed = true; location.hash = hash; return; }
    if (pushed && location.hash) { pushed = false; history.back(); return; }
    if (location.hash) { history.replaceState(null, '', location.pathname + location.search); }
    navDir = null; render(dir); if (!document.startViewTransition || REDUCED) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () {
    var dir = navDir || (route() ? 'fwd' : 'back'); navDir = null;
    if (!route()) pushed = false;
    render(dir); if (!document.startViewTransition || REDUCED) window.scrollTo(0, 0);
  });

  // ── Ma'lumot ─────────────────────────────────────────────────
  function schoolId() {
    var raw = new URLSearchParams(location.search).get('s') || '';
    if (!raw) return '';
    var id = raw.replace(/[\s-]/g, '').toUpperCase();
    return id === DEMO_ID || ID_RE.test(id) ? id : 'BAD';
  }

  function load() {
    var id = schoolId();
    if (!id) { state = { status: 'none', school: null }; return render(null); }
    if (id === 'BAD') { state = { status: 'notfound', school: null }; return render(null); }
    if (id === DEMO_ID) { state = { status: 'ok', school: DEMO }; return render(null); }
    state = { status: 'loading', school: null }; render(null);
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    fetch('/api/school/public/page/' + encodeURIComponent(id), { signal: ctrl ? ctrl.signal : undefined, headers: { accept: 'application/json' } })
      .then(function (res) {
        if (res.status === 404) return { status: 'notfound' };
        if (!res.ok) throw new Error('http ' + res.status);
        return res.json().then(function (s) { return s && typeof s.name === 'string' ? { status: 'ok', school: s } : { status: 'error' }; });
      })
      .catch(function () { return { status: 'error' }; })
      .then(function (next) { clearTimeout(timer); state = { status: next.status, school: next.school || null }; render(null); });
  }

  load();
})();
