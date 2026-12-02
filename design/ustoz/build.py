#!/usr/bin/env python3
"""Parvoz Ustoz dizayn kanvasi — 1-qism (Kirish, «Bugun», «Xabarlar», dizayn tizimi).

Ishga tushirish: python3 -I design/ustoz/build.py  →  design/ustoz/qism-1.html
Skrinshotlar:   node design/ustoz/shoot.mjs qism-1
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Phosphor Duotone: (asosiy qatlam, ikkinchi qatlam .3) — phosphor_flutter 2.1.0 bilan bir xil.
ICONS = {
    'house': (0xE2C3, 0xE2C2), 'chatCircleText': (0xE16F, 0xE16E), 'notebook': (0xE34F, 0xE34E),
    'usersThree': (0xE68F, 0xE68E), 'bell': (0xE0CF, 0xE0CE), 'qrCode': (0xE3E7, 0xE3E6),
    'lockSimple': (0xE309, 0xE308), 'fingerprint': (0xE23F, 0xE23E), 'scan': (0xEBB7, 0xEBB6),
    'clock': (0xE19B, 0xE19A), 'checkCircle': (0xE185, 0xE184), 'xCircle': (0xE4F9, 0xE4F8),
    'warningCircle': (0xE4E3, 0xE4E2), 'paperPlaneRight': (0xE397, 0xE396), 'moonStars': (0xE58F, 0xE58E),
    'gear': (0xE271, 0xE270), 'camera': (0xE10F, 0xE10E), 'images': (0xE837, 0xE836),
    'megaphone': (0xE325, 0xE324), 'doorOpen': (0xE7E7, 0xE7E6), 'shieldCheck': (0xE40F, 0xE40C),
    'calendarCheck': (0xE713, 0xE712), 'identificationBadge': (0xE6F7, 0xE6F6), 'deviceMobile': (0xE1E1, 0xE1E0),
    'signOut': (0xE42B, 0xE42A), 'caretRight': (0xE13B, 0xE13A), 'caretLeft': (0xE139, 0xE138),
    'magnifyingGlass': (0xE30D, 0xE30C), 'dotsThreeVertical': (0xE209, 0xE208), 'chalkboardTeacher': (0xE601, 0xE600),
    'bellSlash': (0xE0D5, 0xE0D4), 'hourglass': (0xE2B3, 0xE2B2), 'mathOperations': (0xE31F, 0xE31E),
    'userCircle': (0xE4C5, 0xE4C4), 'student': (0xE73F, 0xE73E), 'flag': (0xE245, 0xE244), 'checks': (0xE53B, 0xE53A),
    'arrowUUpLeft': (0xE08B, 0xE08A), 'thermometer': (0xE5C7, 0xE5C6), 'sealCheck': (0xE607, 0xE606),
    'backspace': (0xE0AF, 0xE0AE), 'arrowRight': (0xE06D, 0xE06C), 'lightning': (0xE2DF, 0xE2DE),
    'coffee': (0xE1C3, 0xE1C2), 'mapPin': (0xE317, 0xE316), 'keyboard': (0xE2D9, 0xE2D8),
    'bookOpenText': (0xE8F3, 0xE8F2), 'x': (0xE4F7, 0xE4F6), 'plus': (0xE3D5, 0xE3D4), 'info': (0xE2CF, 0xE2CE),
    'clockCountdown': (0xED2D, 0xED2C), 'personSimpleWalk': (0xE73B, 0xE73A),
}


def ic(name: str, size: float | None = None, color: str | None = None) -> str:
    p, s = ICONS[name]
    style = ''.join([f'font-size:{size}px;' if size else '', f'color:{color};' if color else ''])
    style_attr = f' style="{style}"' if style else ''
    return f'<span class="ic"{style_attr}><b>&#x{p:x};</b><i>&#x{s:x};</i></span>'


def tile(name: str, hue: str, cls: str = '') -> str:
    return f'<span class="tile {cls} h-{hue}">{ic(name)}</span>'


def status(time: str = '10:13') -> str:
    return (f'<div class="status"><span>{time}</span><span class="r"><span class="sig"><i style="height:4px"></i><i style="height:6px"></i><i style="height:9px"></i><i style="height:12px"></i></span><span>4G</span>'
            '<span class="bat"></span></span></div>')


def dock(active: str, badges: dict[str, int] | None = None) -> str:
    badges = badges or {}
    tabs = [('Bugun', 'house'), ('Xabarlar', 'chatCircleText'), ('Uy ishi', 'notebook'), ('Sinflarim', 'usersThree')]
    out = []
    for label, icon in tabs:
        on = ' on' if label == active else ''
        badge = f'<span class="badge">{badges[label]}</span>' if label in badges else ''
        out.append(f'<div class="tab{on}">{ic(icon)}{badge}<span>{label}</span></div>')
    return '<div class="dock-fade"></div><div class="dock glass">' + ''.join(out) + '</div>'


def phone(body: str, extra: str = '', time: str = '10:13') -> str:
    return f'<div class="phone">{status(time)}<div class="scr">{body}</div>{extra}<div class="home-ind"></div></div>'


def board(bid: str, title: str, ids: str, desc: str, body: str, states: list[str] | None = None) -> str:
    st = ''.join(f'<li>{s}</li>' for s in (states or []))
    st_html = f'<ul>{st}</ul>' if st else ''
    return (f'<div class="board" id="{bid}"><div class="artboard">{body}</div>'
            f'<div class="note"><span class="ids">{bid} · {ids}</span><b>{title}.</b> {desc}{st_html}</div></div>')


def keypad(left: str = '', right: str = '') -> str:
    keys = ''.join(f'<div class="key">{n}</div>' for n in '123456789')
    return (f'<div class="keypad">{keys}<div class="key ghost">{left}</div><div class="key">0</div>'
            f'<div class="key ghost">{right}</div></div>')


def bottom(html: str, gap: int = 34) -> str:
    return f'<div style="position:absolute;left:20px;right:20px;bottom:{gap}px">{html}</div>'


# ─── E01 · Ilovaga ulanish ─────────────────────────────────────────────
E01 = phone(
    '<div style="padding:18px 4px 0">'
    f'{tile("chalkboardTeacher", "blue", "lg")}'
    '<div class="eyebrow" style="margin-top:26px">Parvoz Ustoz</div>'
    '<div class="h1" style="margin-top:8px">Oʻqituvchi ilovasiga xush kelibsiz</div>'
    '<div class="t-body" style="margin-top:10px">Maktab paneli bergan QR kod yoki 10 belgili kod bilan ulaning. Parol yodlash shart emas.</div>'
    '<div class="glass" style="margin-top:24px;height:212px;display:grid;place-items:center">'
    '<div style="position:relative;width:150px;height:150px;display:grid;place-items:center">'
    '<span style="position:absolute;inset:0;border-radius:18px;border:3px solid transparent;'
    'background:linear-gradient(#0000,#0000) padding-box,conic-gradient(from 0deg,#A9C4FF 0 12%,transparent 12% 13%,transparent 0 37%,#A9C4FF 37% 63%,transparent 63% 87%,#A9C4FF 87%) border-box;'
    '-webkit-mask:linear-gradient(#000 0 0) padding-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;opacity:.0"></span>'
    + ''.join(f'<span style="position:absolute;{pos};width:34px;height:34px;border-color:#A9C4FF;border-style:solid;border-width:{bw};border-radius:{br}"></span>'
              for pos, bw, br in [('top:0;left:0', '3px 0 0 3px', '14px 0 0 0'), ('top:0;right:0', '3px 3px 0 0', '0 14px 0 0'),
                                   ('bottom:0;left:0', '0 0 3px 3px', '0 0 0 14px'), ('bottom:0;right:0', '0 3px 3px 0', '0 0 14px 0')])
    + f'{ic("qrCode", 64, "rgba(169,196,255,.55)")}</div></div>'
    '<div class="t-sm" style="text-align:center;margin-top:10px">Kamerani maktab panelidagi QR kodga qarating</div>'
    '</div>'
    + bottom(
        f'<div class="btn btn-primary">{ic("scan")}QR kodni skanerlash</div>'
        f'<div class="btn btn-glass glass" style="margin-top:12px">{ic("keyboard")}Kod bilan kirish</div>'
        '<div class="btn btn-ghost" style="margin-top:4px">Login va parol bilan</div>'
        '<div class="t-xs" style="text-align:center;margin-top:2px">Hisobni maktab maʼmuriyati ochadi</div>', 26),
)

# ─── E01 · Kod bilan ───────────────────────────────────────────────────
def code_boxes() -> str:
    chars = list('K7Q2M9X4P') + ['']
    groups, out, i = [4, 3, 3], [], 0
    for gi, n in enumerate(groups):
        cells = []
        for _ in range(n):
            ch = chars[i]
            focus = ' focus' if ch == '' else ''
            caret = '<span style="width:2px;height:24px;background:#A9C4FF;border-radius:1px"></span>' if ch == '' else ''
            cells.append(f'<div class="field{focus}" style="width:27px;height:50px;padding:0;justify-content:center;font-family:Unbounded;font-weight:600;font-size:17px;border-radius:11px">{ch}{caret}</div>')
            i += 1
        out.append('<div style="display:flex;gap:4px">' + ''.join(cells) + '</div>')
        if gi < 2:
            out.append('<span style="color:var(--faint);font-size:16px;align-self:center">–</span>')
    return '<div style="display:flex;gap:5px;justify-content:center;margin-top:26px">' + ''.join(out) + '</div>'


E01K = phone(
    f'<div style="display:flex;align-items:center;gap:8px;color:var(--label);font-weight:600">{ic("caretLeft", 22)}Orqaga</div>'
    '<div class="h1" style="margin-top:22px">Ulanish kodi</div>'
    '<div class="t-body" style="margin-top:10px">Kod maktab panelidagi «Ilovaga ulash» varagʻida yozilgan. Katta-kichik harf farq qilmaydi.</div>'
    + code_boxes()
    + f'<div class="t-sm" style="display:flex;gap:8px;align-items:center;margin-top:18px">{ic("clockCountdown", 18)}Kod 72 soat amal qiladi va bir marta ishlatiladi</div>'
    + bottom('<div class="btn btn-primary">Davom etish</div>'),
)

# ─── E02 · Login va parol (zaxira) ─────────────────────────────────────
def field(label: str, value: str, icon: str | None = None, focus: bool = False, mono: bool = False, right: str = '') -> str:
    f = ' focus' if focus else ''
    st = 'font-family:Unbounded;font-weight:500;letter-spacing:.08em;' if mono else ''
    i = ic(icon) if icon else ''
    return (f'<div style="margin-top:16px"><div class="label">{label}</div>'
            f'<div class="field{f}">{i}<span style="flex:1;{st}">{value}</span>{right}</div></div>')


E02 = phone(
    f'<div style="display:flex;align-items:center;gap:8px;color:var(--label);font-weight:600">{ic("caretLeft", 22)}Orqaga</div>'
    '<div class="h1" style="margin-top:22px">Login va parol</div>'
    '<div class="t-body" style="margin-top:10px">QR kod boʻlmasa. Ikki bosqichli tasdiq (2FA) maktab panelida yoqilgan boʻlishi kerak.</div>'
    + field('Maktab kodi', '24-MKT', 'identificationBadge')
    + field('Login', 'm.tosheva', 'userCircle')
    + field('Parol', '••••••••••', 'lockSimple', right='<span class="t-sm" style="color:var(--link);font-weight:600">Koʻrsatish</span>')
    + field('Bir martalik kod (2FA)', '481 220', 'shieldCheck', focus=True, mono=True)
    + bottom('<div class="btn btn-primary">Kirish</div>'),
)

# ─── E03 · Tasdiqlash ──────────────────────────────────────────────────
def hat_row(cls: str, subject: str, chip: str, hue: str, icon: str) -> str:
    return (f'<div class="li" style="min-height:58px">{tile(icon, hue, "sm")}<div class="main"><div class="title">{cls}</div>'
            f'<div class="sub">{subject}</div></div><span class="chip h-{hue}">{chip}</span></div>')


E03 = phone(
    '<div style="text-align:center;padding-top:22px"><div class="av lg" style="margin:0 auto">MT</div>'
    '<div class="eyebrow" style="margin-top:18px">Bu sizmisiz?</div>'
    '<div class="h2" style="margin-top:6px">Malika Tosheva</div>'
    '<div class="t-sm" style="margin-top:4px">24-maktab · Yunusobod tumani</div></div>'
    '<div class="glass" style="margin-top:22px"><div style="padding:14px 16px 4px" class="eyebrow">Vakolatlaringiz</div>'
    + hat_row('6-B', '30 oʻquvchi', 'Sinf rahbari', 'sky', 'student')
    + hat_row('6-B', 'Fan oʻqituvchisi', 'Matematika', 'blue', 'mathOperations')
    + hat_row('7-A', 'Fan oʻqituvchisi', 'Matematika', 'blue', 'mathOperations')
    + '</div>'
    f'<div class="t-sm" style="display:flex;gap:8px;align-items:center;margin-top:14px;padding:0 4px">{ic("deviceMobile", 18)}Qurilma: Samsung Galaxy A15 · shu telefonga bogʻlanadi</div>'
    + bottom('<div class="btn btn-primary">Ha, bu men</div><div class="btn btn-ghost" style="margin-top:6px">Bu men emasman</div>', 24),
)

# ─── E03 · PIN yaratish ────────────────────────────────────────────────
E03P = phone(
    '<div style="text-align:center;padding-top:30px">'
    f'{tile("lockSimple", "blue", "lg")}'
    '<div class="h2" style="margin-top:20px">PIN kod oʻylab toping</div>'
    '<div class="t-sm" style="margin-top:6px">6 ta raqam. Faqat shu telefonda saqlanadi.</div>'
    '<div class="dots" style="margin-top:28px"><span class="on"></span><span class="on"></span><span></span><span></span><span></span><span></span></div></div>'
    f'<div style="margin-top:34px">{keypad("", ic("backspace", 28))}</div>'
    '<div class="glass" style="margin-top:24px"><div class="li" style="min-height:60px">'
    f'{tile("fingerprint", "blue", "sm")}<div class="main"><div class="title">Barmoq izi bilan ochish</div>'
    '<div class="sub">PIN oʻrniga, har safar</div></div><span class="switch"></span></div></div>',
)

# ─── E04 · Bildirishnomalar va sokin soatlar ───────────────────────────
def rule_row(icon: str, hue: str, title: str, sub: str) -> str:
    return (f'<div class="li" style="align-items:flex-start;min-height:72px">{tile(icon, hue, "sm")}'
            f'<div class="main"><div class="title" style="white-space:normal">{title}</div>'
            f'<div class="sub" style="white-space:normal">{sub}</div></div></div>')


E04 = phone(
    '<div style="padding-top:20px">'
    f'{tile("bell", "blue", "lg")}'
    '<div class="h1" style="margin-top:22px">Faqat kerak paytda xabar beramiz</div>'
    '<div class="t-body" style="margin-top:10px">Ilova darsni ham, kechqurunni ham boʻlmaydi.</div></div>'
    '<div class="glass" style="margin-top:20px">'
    + rule_row('lightning', 'rose', 'Shoshilinch — darhol', 'Erta ketish, yoʻqlama va davomat ziddiyati')
    + rule_row('coffee', 'sky', 'Qolganlari — tanaffusda', 'Dars vaqtida bezovta qilmaymiz, kuniga 8 tadan koʻp emas')
    + rule_row('moonStars', 'blue', '19:00–07:30 va yakshanba — sokin', 'Maktab qoidasi. Bu vaqtdagi xabarlar ertalab 07:30 da keladi')
    + '</div>'
    f'<div class="t-sm" style="display:flex;gap:8px;align-items:center;margin-top:14px;padding:0 4px">{ic("lockSimple", 17)}Qulf ekranida bola ismi koʻrinmaydi</div>'
    + bottom('<div class="btn btn-primary">Bildirishnomalarni yoqish</div><div class="btn btn-ghost" style="margin-top:6px">Keyinroq</div>', 24),
)

# ─── E05 · Qulf ekrani ─────────────────────────────────────────────────
E05 = phone(
    '<div style="text-align:center;padding-top:42px"><div class="av lg" style="margin:0 auto">MT</div>'
    '<div class="h2" style="margin-top:18px">Salom, Malika</div>'
    '<div class="t-sm" style="margin-top:6px">PIN kodni kiriting yoki barmoq izini qoʻying</div>'
    '<div class="dots" style="margin-top:28px"><span></span><span></span><span></span><span></span><span></span><span></span></div></div>'
    f'<div style="margin-top:40px">{keypad(ic("fingerprint", 30, "#A9C4FF"), ic("backspace", 28))}</div>'
    '<div class="btn btn-ghost" style="margin-top:18px">PIN kodni unutdim</div>',
    time='07:58',
)

# ─── E06 · Bugun ───────────────────────────────────────────────────────
def lesson_row(no: str, time: str, title: str, sub: str, state: str) -> str:
    if state == 'done':
        mark = ic('checkCircle', 20, '#5FD6A8')
        tcol = 'color:var(--faint)'
    elif state == 'next':
        mark = '<span class="pill h-blue">Keyingi</span>'
        tcol = ''
    else:
        mark = ''
        tcol = ''
    return (f'<div class="li" style="min-height:60px;padding:10px 16px">'
            f'<div style="width:38px;text-align:center"><div class="num" style="font-size:15px;{tcol}">{no}</div>'
            f'<div class="t-xs">{time}</div></div><div class="main"><div class="title" style="{tcol}">{title}</div>'
            f'<div class="sub">{sub}</div></div>{mark}</div>')


def queue_row(icon: str, hue: str, title: str, sub: str, right: str) -> str:
    return (f'<div class="li">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div>{right}</div>')


BUGUN_BODY = (
    '<div style="display:flex;align-items:center;gap:12px"><div class="av">MT</div>'
    '<div style="flex:1;min-width:0"><div class="t-sm">Payshanba, 3-dekabr</div>'
    '<div class="h3" style="font-size:17px;margin-top:2px">Xayrli tong, Malika</div></div>'
    f'<div class="glass" style="width:46px;height:46px;border-radius:16px;display:grid;place-items:center;position:relative">{ic("bell", 23)}'
    '<span class="badge red" style="position:absolute;top:-4px;right:-4px;height:18px;min-width:18px;font-size:10.5px">4</span></div></div>'
    # Hozir
    '<div class="feat" style="margin-top:16px;padding:16px">'
    f'<div style="display:flex;align-items:center;gap:8px" class="eyebrow">{ic("coffee", 15, "#A9C4FF")}Hozir · tanaffus</div>'
    '<div style="display:flex;align-items:baseline;gap:8px;margin-top:8px"><span class="num" style="font-size:30px">7</span><span class="t-body">daqiqa</span></div>'
    '<div class="divider" style="margin:14px -16px"></div>'
    '<div style="display:flex;align-items:center;gap:12px"><div class="main" style="flex:1;min-width:0">'
    '<div class="t-xs">3-dars · 10:20–11:05</div><div class="title" style="font-size:15px;font-weight:600;margin-top:2px">7-A · Matematika</div>'
    f'<div class="t-sm" style="display:flex;gap:5px;align-items:center;margin-top:2px">{ic("mapPin", 14)}214-xona</div></div>'
    f'<span class="btn btn-sm btn-glass glass" style="flex:none">Dars varagʻi{ic("caretRight", 16)}</span></div></div>'
    # Sinf rahbari
    '<div class="glass" style="margin-top:12px;padding:16px">'
    '<div style="display:flex;align-items:center;justify-content:space-between"><span class="chip h-sky">'
    f'{ic("student")}6-B · Sinf rahbari</span><span style="color:var(--link);font-weight:600;font-size:14px">Roʻyxat</span></div>'
    '<div style="display:flex;align-items:baseline;gap:8px;margin-top:12px"><span class="num" style="font-size:28px">27</span>'
    '<span class="num" style="font-size:18px;color:var(--faint)">/ 30</span><span class="t-body">keldi</span></div>'
    '<div class="bar" style="margin-top:10px"><span style="width:90%"></span></div>'
    '<div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap"><span class="pill h-slate">Kutilmoqda 3</span>'
    '<span class="pill h-orange">Kechikdi 1</span><span class="pill h-gold">Erta ketadi 1</span></div></div>'
    # Qaror kutmoqda
    '<div class="eyebrow" style="margin:18px 4px 10px">Qaror kutmoqda · 3</div>'
    '<div class="glass">'
    + queue_row('lightning', 'rose', 'Erta ketish soʻrovi', '6-B · olib ketish 12:00', '<span class="pill h-rose">Hozir</span>')
    + queue_row('chatCircleText', 'blue', '3 ta yangi xabar', 'Ota-onalardan · 6-B, 7-A', f'<span class="chev">{ic("caretRight")}</span>')
    + queue_row('camera', 'teal', '12 ta yangi ish', '7-A · Matematika · tekshirish', f'<span class="chev">{ic("caretRight")}</span>')
    + '</div>'
    # Darslar
    '<div class="eyebrow" style="margin:18px 4px 10px">Bugungi darslar</div>'
    '<div class="glass">'
    + lesson_row('1', '08:30', '6-B · Matematika', '214-xona', 'done')
    + lesson_row('2', '09:25', '7-A · Matematika', '214-xona', 'done')
    + lesson_row('3', '10:20', '7-A · Matematika', '214-xona', 'next')
    + lesson_row('4', '11:15', '6-B · Matematika', '214-xona', '')
    + '</div>'
)

E06 = phone(BUGUN_BODY, dock('Bugun', {'Xabarlar': 3, 'Uy ishi': 12}))

# ─── E07 · Dars varagʻi ────────────────────────────────────────────────
def action_card(icon: str, hue: str, title: str, sub: str) -> str:
    return (f'<div class="glass" style="padding:14px;flex:1">{tile(icon, hue)}'
            f'<div class="title" style="font-size:15px;font-weight:600;margin-top:12px">{title}</div>'
            f'<div class="t-sm" style="margin-top:2px">{sub}</div></div>')


E07 = phone(
    BUGUN_BODY,
    dock('Bugun', {'Xabarlar': 3, 'Uy ishi': 12})
    + '<div class="scrim"></div><div class="sheet"><div class="grab"></div>'
    '<div class="eyebrow">3-dars · 10:20–11:05 · 214-xona</div>'
    '<div class="h2" style="margin-top:6px">7-A · Matematika</div>'
    '<div class="t-sm" style="margin-top:4px">28 oʻquvchi · eshikdan 27 tasi kirgan</div>'
    '<div style="display:flex;gap:12px;margin-top:18px">'
    + action_card('camera', 'teal', 'Rasm bilan tekshiraman', 'Uy ishi · 2 bosishda')
    + action_card('usersThree', 'blue', 'Sinf roʻyxati', 'Eshik holati bilan')
    + '</div>'
    '<div class="glass" style="margin-top:12px"><div class="li">'
    f'{tile("personSimpleWalk", "gold", "sm")}<div class="main"><div class="title">Usmonov Sardor 11:00 da ketadi</div>'
    '<div class="sub">Erta ketish · sinf rahbari tasdiqlagan</div></div></div></div>'
    '<div class="btn btn-ghost" style="margin-top:8px">Yopish</div></div>',
)

# ─── E08 · Bildirishnomalar ────────────────────────────────────────────
def feed_row(icon: str, hue: str, title: str, sub: str, unread: bool) -> str:
    d = '<span class="dot"></span>' if unread else '<span style="width:8px"></span>'
    return (f'<div class="li">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div>{d}</div>')


E08 = phone(
    '<div style="display:flex;align-items:center;gap:10px">'
    f'<span style="color:var(--label)">{ic("caretLeft", 24)}</span><div class="h2" style="flex:1">Bildirishnomalar</div>'
    f'<div class="glass" style="width:46px;height:46px;border-radius:16px;display:grid;place-items:center;color:var(--link)" title="Hammasi oʻqildi">{ic("checks", 22)}</div></div>'
    '<div class="eyebrow" style="margin:22px 4px 10px">Bugun</div><div class="glass">'
    + feed_row('lightning', 'rose', 'Erta ketish soʻrovi', '6-B · 10:02', True)
    + feed_row('chatCircleText', 'blue', 'Yangi xabar', '6-B · 09:58', True)
    + feed_row('camera', 'teal', '12 ta yangi ish', '7-A · Matematika · 08:45', True)
    + feed_row('moonStars', 'blue', 'Ertalabki yigʻma', 'Kechqurun 3 ta xabar keldi · 07:30', False)
    + '</div><div class="eyebrow" style="margin:22px 4px 10px">Kecha</div><div class="glass">'
    + feed_row('warningCircle', 'orange', 'Davomat ziddiyati', '6-B · hal qilindi · 08:51', False)
    + feed_row('personSimpleWalk', 'gold', 'Erta ketish tasdiqlandi', '6-B · 11:20', False)
    + '</div>'
    '<div class="t-sm" style="display:flex;gap:8px;align-items:center;margin-top:16px;padding:0 4px">'
    f'{ic("info", 17)}Ismlar faqat ichkarida, ochilganda koʻrinadi</div>',
    dock('Bugun', {'Xabarlar': 3, 'Uy ishi': 12}),
)

# ─── E09 · Xabarlar ────────────────────────────────────────────────────
def thread(av: str, avc: str, name: str, who: str, topic: str, hue: str, text: str, time: str, unread: bool) -> str:
    dot = '<span class="dot"></span>' if unread else ''
    weight = '600' if unread else '500'
    tcol = 'var(--text)' if unread else 'var(--label)'
    return (f'<div class="li" style="align-items:flex-start;padding:14px 16px"><div class="av {avc}">{av}</div>'
            '<div class="main"><div style="display:flex;align-items:center;gap:8px">'
            f'<div class="title" style="flex:1;font-weight:{weight};color:{tcol}">{name}</div><span class="t-xs">{time}</span></div>'
            f'<div class="sub" style="margin-top:1px">{who}</div>'
            f'<div style="display:flex;align-items:center;gap:8px;margin-top:7px"><span class="pill h-{hue}">{topic}</span>'
            f'<span class="nowrap t-sm" style="flex:1;color:var(--body)">{text}</span>{dot}</div></div></div>')


E09 = phone(
    '<div style="display:flex;align-items:center;justify-content:space-between"><div class="h1">Xabarlar</div>'
    f'<div class="glass" style="width:46px;height:46px;border-radius:16px;display:grid;place-items:center">{ic("magnifyingGlass", 22)}</div></div>'
    '<div class="seg" style="margin-top:16px"><span class="on">Ochiq <span class="badge" style="height:18px;min-width:18px;font-size:10.5px">5</span></span><span>Hal qilindi</span></div>'
    '<div class="glass" style="margin-top:12px;border-radius:16px;padding:10px 14px;display:flex;gap:10px;align-items:center">'
    f'{ic("moonStars", 20, "#A9C4FF")}<span class="t-sm" style="color:var(--body)">19:00–07:30 sokin soatlar. Bu vaqtdagi xabarlar ertalab keladi.</span></div>'
    '<div class="glass" style="margin-top:12px">'
    + thread('DK', 'warm', 'Karimova Dilnoza', 'Aziza · 6-B · onasi', 'Davomat', 'orange', 'Aziza bugun shifokorga boradi, 2-darsdan keyin', '09:58', True)
    + thread('YB', 'teal', 'Yusupov Bekzod', 'Sarvinoz · 6-B · otasi', 'Uy ishi', 'teal', 'Kecha berilgan 3-misol tushunarsiz boʻldi', '08:12', True)
    + thread('RG', 'rose', 'Rahimova Gulnora', 'Diyor · 7-A · onasi', 'Erta ketish', 'gold', 'Ertaga 11:00 da olib ketsam boʻladimi?', '07:41', True)
    + thread('AN', '', 'Azizova Nodira', 'Riana · 6-B · buvisi', 'Boshqa', 'slate', 'Rahmat, hammasi tushunarli.', 'Kecha', False)
    + '</div>',
    dock('Xabarlar', {'Xabarlar': 3, 'Uy ishi': 12}),
)

# ─── E10 · Suhbat ──────────────────────────────────────────────────────
E10 = phone(
    '<div style="display:flex;align-items:center;gap:10px">'
    f'<span style="color:var(--label)">{ic("caretLeft", 24)}</span><div class="av warm sm">DK</div>'
    '<div style="flex:1;min-width:0"><div class="title nowrap" style="font-size:15px;font-weight:600">Karimova Dilnoza</div>'
    '<div class="t-sm nowrap">Aziza Karimova · 6-B · onasi</div></div>'
    f'<span style="color:var(--label)">{ic("dotsThreeVertical", 24)}</span></div>'
    '<div style="display:flex;gap:8px;margin-top:12px"><span class="pill h-orange">Davomat</span><span class="pill h-slate">Ochiq</span></div>'
    '<div class="t-xs" style="text-align:center;margin:18px 0 12px">Bugun</div>'
    '<div class="msg in">Assalomu alaykum. Aziza bugun shifokorga boradi, 2-darsdan keyin keladi.<div class="meta">07:52</div></div>'
    '<div class="feat" style="margin:14px 0;padding:14px">'
    '<div style="display:flex;gap:12px;align-items:flex-start">'
    f'{tile("calendarCheck", "sky", "sm")}<div style="flex:1;min-width:0"><div class="title" style="font-size:15px;font-weight:600">Aziza bugun hali kelmagan</div>'
    '<div class="t-sm" style="margin-top:2px">Sababli deb belgilasangiz, ota-onaga «kelmadi» xabari bormaydi</div></div></div>'
    '<div style="display:flex;gap:8px;margin-top:12px"><span class="btn btn-sm btn-primary" style="flex:1">Sababli deb belgilash</span>'
    '<span class="btn btn-sm btn-glass glass">Keyinroq</span></div></div>'
    f'<div class="msg out">Va alaykum assalom. Rahmat, sababli deb belgilab qoʻydim.<div class="meta">10:05 {ic("checks", 15)}</div></div>'
    '<div style="position:absolute;left:0;right:0;bottom:0;padding:10px 16px 30px;background:linear-gradient(180deg,rgba(5,9,21,0),#050915 30%)">'
    '<div style="display:flex;gap:8px;overflow:hidden;margin-bottom:10px">'
    '<span class="chip plain">Rahmat, tushunarli</span><span class="chip plain">Belgilab qoʻydim</span><span class="chip plain">Ertaga gaplashamiz</span></div>'
    '<div style="display:flex;gap:10px;align-items:center"><div class="field" style="flex:1;height:52px"><span class="ph">Xabar yozing…</span></div>'
    f'<div class="btn btn-primary" style="width:52px;height:52px;border-radius:26px;padding:0;flex:none">{ic("paperPlaneRight", 22)}</div></div></div>',
)

# ─── E31 · Psixolog uchun bloklovchi holat ─────────────────────────────
E31 = phone(
    '<div style="text-align:center;padding-top:96px">'
    f'<div style="display:flex;justify-content:center">{tile("shieldCheck", "slate", "lg")}</div>'
    '<div class="h2" style="margin-top:22px">Ish joyingiz — Maktab paneli</div>'
    '<div class="t-body" style="margin-top:12px;padding:0 8px">Psixolog vakolati faqat veb-panelda ishlaydi. Bolalarning maxfiy maʼlumotlari telefonga tushmaydi.</div>'
    '<div class="glass" style="margin-top:24px;padding:14px 16px;display:flex;align-items:center;gap:10px;text-align:left">'
    f'{ic("bookOpenText", 20, "#A9C4FF")}<span class="t-body" style="flex:1">farzandimedu.uz/school</span>'
    '<span style="color:var(--link);font-weight:600;font-size:14px">Nusxalash</span></div></div>'
    + bottom('<div class="btn btn-glass glass">Chiqish</div>'),
)

# ─── Dizayn tizimi ─────────────────────────────────────────────────────
def swatch(color: str, name: str, hexv: str) -> str:
    return (f'<div style="width:112px"><div style="height:64px;border-radius:14px;background:{color};box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)"></div>'
            f'<div style="font-size:13px;font-weight:600;margin-top:8px">{name}</div><div class="t-xs">{hexv}</div></div>')


SYSTEM = (
    '<div class="phone" style="width:860px;height:auto;border-radius:32px;padding:32px 36px 40px">'
    '<div class="eyebrow">Ranglar</div><div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px">'
    + swatch('#050915', 'Fon', '#050915') + swatch('#EDF2FF', 'Matn', '#EDF2FF') + swatch('#97A5C4', 'Ikkinchi matn', '#97A5C4')
    + swatch('#4F86FF', 'Asosiy', '#4F86FF') + swatch('#7DD3FC', 'Osmon', '#7DD3FC') + swatch('#34D399', 'Muvaffaqiyat', '#34D399')
    + '</div>'
    '<div class="eyebrow" style="margin-top:28px">Tipografiya</div>'
    '<div style="display:flex;gap:40px;margin-top:12px;align-items:flex-end">'
    '<div><div class="h1">Unbounded 24</div><div class="t-xs">Sarlavha · 600</div></div>'
    '<div><div class="h2">Unbounded 20</div><div class="t-xs">Ekran nomi · 600</div></div>'
    '<div><div class="t-body">Onest 15 — asosiy matn</div><div class="t-xs">Matn · 400/600</div></div>'
    '<div><div class="t-sm">Onest 13 — izoh</div><div class="t-xs">Izoh</div></div></div>'
    '<div class="eyebrow" style="margin-top:28px">Davomat holatlari</div>'
    '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">'
    f'<span class="pill h-green">{ic("checkCircle")}Keldi</span><span class="pill h-orange">{ic("clock")}Kechikdi</span>'
    f'<span class="pill h-rose">{ic("xCircle")}Kelmadi</span><span class="pill h-sky">{ic("sealCheck")}Sababli</span>'
    f'<span class="pill h-slate">{ic("hourglass")}Kutilmoqda</span><span class="pill h-gold">{ic("personSimpleWalk")}Erta ketadi</span></div>'
    '<div class="eyebrow" style="margin-top:28px">Vakolat chiplari</div>'
    f'<div style="display:flex;gap:8px;margin-top:12px"><span class="chip h-sky">{ic("student")}6-B · Sinf rahbari</span>'
    f'<span class="chip h-blue">{ic("mathOperations")}7-A · Matematika</span><span class="chip plain">Rahmat, tushunarli</span></div>'
    '<div class="eyebrow" style="margin-top:28px">Tugmalar</div>'
    '<div style="display:flex;gap:12px;margin-top:12px;align-items:center">'
    '<div class="btn btn-primary" style="width:240px">Asosiy amal</div><div class="btn btn-glass glass" style="width:220px">Ikkinchi amal</div>'
    '<div class="btn btn-ghost" style="width:150px">Matnli</div></div>'
    '<div class="eyebrow" style="margin-top:28px">Ikonka plitkalari (Phosphor Duotone)</div>'
    '<div style="display:flex;gap:12px;margin-top:12px">'
    + ''.join(tile(n, h) for n, h in [('lightning', 'rose'), ('chatCircleText', 'blue'), ('camera', 'teal'), ('personSimpleWalk', 'gold'),
                                       ('calendarCheck', 'sky'), ('warningCircle', 'orange'), ('checkCircle', 'green'), ('shieldCheck', 'slate')])
    + '</div>'
    '<div class="t-sm" style="margin-top:28px;max-width:760px">Qoidalar: toʻq «tungi shisha», sutsimon emas; toʻyingan rang faqat asosiy tugma va shoshilinch belgida; '
    'binafsha yoʻq; ism bir qatorda (katta shriftda ≤2); bosiladigan joy ≥48 dp, asosiy ≥56 dp; holat = ikonka + soʻz.</div></div>'
)


def build() -> str:
    boards_a = ''.join([
        board('E01', 'Ilovaga ulanish', 'U01', 'Birinchi ekran: QR, kod yoki zaxira login. Parol yodlash shart emas.', E01,
              ['Kamera ruxsati berilmasa — «Kod bilan kirish» asosiy tugmaga aylanadi']),
        board('E01·b', 'Kod bilan', 'U01', '10 belgili kod (4–3–3), bir marta ishlatiladi, 72 soat amal qiladi.', E01K,
              ['Xato kod: «Kod topilmadi yoki muddati oʻtgan»', '6-xato urinishda kod bloklanadi']),
        board('E02', 'Login va parol (zaxira)', 'U02', 'QR boʻlmaganda. 2FA majburiy; vaqtinchalik parol birinchi kirishda almashtiriladi.', E02,
              ['2FA yoqilmagan boʻlsa: «Avval maktab panelida 2FA ni yoqing»']),
        board('E03', 'Tasdiqlash', 'U01 · U03', 'Shaxs va vakolatlar koʻrsatiladi; «Ha, bu men» qurilma kalitini bogʻlaydi.', E03,
              ['Vakolat yoʻq: E31 «Sizga hali sinf biriktirilmagan»']),
        board('E03·b', 'PIN yaratish', 'U04', '6 raqamli ilova PIN kodi + ixtiyoriy biometriya.', E03P,
              ['Tasdiqlash uchun PIN ikkinchi marta soʻraladi']),
        board('E04', 'Bildirishnomalar va sokin soatlar', 'U41 · U42 · U43', 'Ruxsat soʻrashdan oldin qoidalar tushuntiriladi.', E04,
              ['«Keyinroq» — «Bugun»da eslatma kartasi chiqadi']),
        board('E05', 'Qulf ekrani', 'U04', 'Sovuq ishga tushishda va 5 daqiqa fondan keyin.', E05,
              ['10 ta xato PIN — qurilma tozalanadi va sessiya bekor qilinadi']),
    ])
    boards_b = ''.join([
        board('E06', '«Bugun»', 'U10 · U12', 'Ikki vakolat bitta ekranda: hozirgi holat, sinf rahbari kartasi, qaror navbati, darslar.', E06,
              ['Fan oʻqituvchisida sinf rahbari kartasi boʻlmaydi', 'Jadvalda dars topilmasa: «Darsim jadvalda yoʻq» (U11)', 'Internet yoʻq: oxirgi maʼlumot + «Internet yoʻq» belgisi']),
        board('E07', 'Dars varagʻi', 'U20 · U37', 'Dars kartasidan ochiladi: uy ishi 2 bosishda, sinf roʻyxati, erta ketish ogohlantirishi.', E07,
              ['Birinchi darsda (2-toʻlqin) bu yerda «Yoʻqlama» kartasi chiqadi']),
        board('E08', 'Bildirishnomalar', 'U44', 'Server oʻqilgan holatni saqlaydi: telefonda oʻqilgani panelda ham oʻqilgan. Oʻng tepadagi tugma — «Hammasi oʻqildi».', E08,
              ['Bildirishnoma matnida bola ismi yoʻq; ism ichkarida, ochilganda']),
    ])
    boards_c = ''.join([
        board('E09', '«Xabarlar»', 'U13 · U17', 'Faqat menga yozilgan suhbatlar; mavzu, ochiq/hal qilingan.', E09,
              ['Boʻsh: «Hozircha xabar yoʻq»', 'Sokin soatda oʻqilsa, ota-onaga «koʻrildi» 07:30 dan chiqadi']),
        board('E10', 'Suhbat', 'U13 · U14 · U15 · U16', 'Shablonlar, sinf rahbari uchun «Sababli» amali; menyuda «Hal qilindi» va «Rahbariyatga bildirish».', E10,
              ['Yuborish xatosi: xabar yonida «Qayta yuborish»', 'Takroriy bosish bir marta yuboradi (clientMessageId)']),
        board('E31', 'Bloklovchi holat', 'U07 · U09', 'Psixolog mobil ilovaga kira olmaydi. Xuddi shu andoza: yangilash talabi, maktab toʻxtatilgan, qurilma tozalangan.', E31),
    ])
    return f'''<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Parvoz Ustoz — dizayn · 1-qism</title>
<link rel="stylesheet" href="kit.css"></head><body><div class="canvas">
<header><h1>Parvoz Ustoz — dizayn kanvasi · 1-qism</h1>
<p>Kirish, «Bugun» va «Xabarlar» (MVP-1). «Tungi shisha» v4 — Parvoz Growth bilan bir xil tokenlar va Phosphor Duotone ikonkalar.
Demo: 24-maktab, Malika Tosheva — 6-B sinf rahbari, 6-B va 7-A da matematika. Payshanba, 3-dekabr, 10:13.</p>
<div class="legend"><span><span class="badge">1</span>Kirish va xavfsizlik</span><span><span class="badge">2</span>«Bugun»</span><span><span class="badge">3</span>«Xabarlar» va holatlar</span>
<span style="color:var(--faint)">2-qism: «Uy ishi», «Sinflarim» · 3-qism: «Yoʻqlama», «Sababli», «Profil»</span></div></header>
<section class="band"><h2>1 · Kirish va xavfsizlik</h2><p>QR bilan faollashtirish → tasdiqlash → PIN → bildirishnomalar. Maqsad: ≤8 bosish, ≤90 soniya (F1).</p><div class="row">{boards_a}</div></section>
<section class="band"><h2>2 · «Bugun»</h2><p>Bir qarashda: hozir nima, qaysi qaror kutmoqda, qaysi dars keyingi.</p><div class="row">{boards_b}</div></section>
<section class="band"><h2>3 · «Xabarlar» va holatlar</h2><p>Ota-ona bilan yozishma: tanaffusda 20 soniyada javob (F3).</p><div class="row">{boards_c}</div></section>
<section class="band"><h2>Dizayn tizimi</h2><p>Growth ilovasidagi tokenlar (farzandim_child/lib/design/tokens.dart).</p><div class="row"><div class="board" id="SYS" style="width:860px"><div class="artboard">{SYSTEM}</div></div></div></section>
</div></body></html>'''


if __name__ == '__main__':
    (HERE / 'qism-1.html').write_text(build(), encoding='utf-8')
    print('qism-1.html yozildi')
