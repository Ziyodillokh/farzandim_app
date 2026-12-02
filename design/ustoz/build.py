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
    'clockCountdown': (0xED2D, 0xED2C), 'personSimpleWalk': (0xE73B, 0xE73A), 'sun': (0xE473, 0xE472),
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


# ─── v2 ekranlar: kam matn, vizual ierarxiya ───────────────────────────
def pdock(active: str, counts: dict[str, tuple[int, bool]] | None = None) -> str:
    counts = counts or {}
    tabs = [('Bugun', 'house'), ('Xabarlar', 'chatCircleText'), ('Uy ishi', 'notebook'), ('Sinflarim', 'usersThree')]
    out = []
    for label, icon in tabs:
        on = label == active
        cnt = ''
        if label in counts and not on:
            n, hot = counts[label]
            cnt = f'<span class="cnt{" hot" if hot else ""}">{n}</span>'
        inner = f'{ic(icon)}<span>{label}</span>' if on else ic(icon)
        out.append(f'<div class="t{" on" if on else ""}" aria-label="{label}">{inner}{cnt}</div>')
    return '<div class="dock-fade"></div><div class="pdock">' + ''.join(out) + '</div>'


COUNTS = {'Xabarlar': (3, False), 'Uy ishi': (12, False)}


def back(label: str = '') -> str:
    return (f'<div style="display:flex;align-items:center;gap:6px;color:var(--label);font-weight:600;font-size:15px;height:44px">'
            f'{ic("caretLeft", 22)}{label}</div>')


def corners(size: int = 168) -> str:
    spans = ''.join(
        f'<span style="position:absolute;{pos};width:38px;height:38px;border-color:#A9C4FF;border-style:solid;border-width:{bw};border-radius:{br}"></span>'
        for pos, bw, br in [('top:0;left:0', '3px 0 0 3px', '16px 0 0 0'), ('top:0;right:0', '3px 3px 0 0', '0 16px 0 0'),
                             ('bottom:0;left:0', '0 0 3px 3px', '0 0 0 16px'), ('bottom:0;right:0', '0 3px 3px 0', '0 0 16px 0')])
    return (f'<div style="position:relative;width:{size}px;height:{size}px;display:grid;place-items:center">{spans}'
            f'{ic("qrCode", 70, "rgba(169,196,255,.38)")}<span class="scanline"></span></div>')


# E01 · Ulanish
E01 = phone(
    '<div style="text-align:center;padding-top:40px">'
    f'<div style="display:flex;justify-content:center">{tile("chalkboardTeacher", "blue", "lg")}</div>'
    '<div class="h1" style="margin-top:20px">Parvoz Ustoz</div>'
    '<div class="t-body" style="margin-top:8px;color:var(--muted)">Maktab bergan QR kodni skanerlang</div>'
    f'<div class="glass" style="margin:34px auto 0;width:262px;height:262px;border-radius:32px;display:grid;place-items:center">{corners()}</div></div>'
    + bottom(f'<div class="btn btn-primary">{ic("scan")}Skanerlash</div>'
             f'<div class="btn btn-glass glass" style="margin-top:12px">{ic("keyboard")}Kod bilan</div>'
             '<div class="btn btn-ghost" style="margin-top:2px">Login bilan kirish</div>', 22),
)


def code_boxes2() -> str:
    chars = list('K7Q2M9X4P') + ['']
    groups, out, i = [4, 3, 3], [], 0
    for gi, n in enumerate(groups):
        cells = []
        for _ in range(n):
            ch = chars[i]
            focus = ' focus' if ch == '' else ''
            caret = '<span style="width:2px;height:22px;background:#A9C4FF;border-radius:1px"></span>' if ch == '' else ''
            cells.append(f'<div class="field{focus}" style="width:27px;height:50px;padding:0;justify-content:center;font-family:Unbounded;font-weight:600;font-size:17px;border-radius:11px">{ch}{caret}</div>')
            i += 1
        out.append('<div style="display:flex;gap:4px">' + ''.join(cells) + '</div>')
        if gi < 2:
            out.append('<span style="color:var(--faint);font-size:16px;align-self:center">–</span>')
    return '<div style="display:flex;gap:5px;justify-content:center;margin-top:30px">' + ''.join(out) + '</div>'


E01K = phone(
    back()
    + '<div class="h1" style="margin-top:14px">Ulanish kodi</div>'
    + code_boxes2()
    + f'<div class="t-sm" style="display:flex;gap:7px;align-items:center;justify-content:center;margin-top:16px">{ic("clockCountdown", 17)}72 soat amal qiladi</div>'
    + bottom('<div class="btn btn-primary">Davom etish</div>'),
)


def ff(key: str, value: str, icon: str, focus: bool = False, mono: bool = False, right: str = '') -> str:
    st = 'font-family:Unbounded;font-weight:500;letter-spacing:.08em;' if mono else ''
    return (f'<div class="ffield{" focus" if focus else ""}" style="margin-top:12px">{ic(icon)}<div style="flex:1;min-width:0">'
            f'<div class="k">{key}</div><div class="v" style="{st}">{value}</div></div>{right}</div>')


E02 = phone(
    back()
    + '<div class="h1" style="margin-top:14px;margin-bottom:12px">Login</div>'
    + ff('Maktab kodi', '24-MKT', 'identificationBadge')
    + ff('Login', 'm.tosheva', 'userCircle')
    + ff('Parol', '••••••••••', 'lockSimple')
    + ff('2FA kodi', '481 220', 'shieldCheck', focus=True, mono=True)
    + bottom('<div class="btn btn-primary">Kirish</div>'),
)

E03 = phone(
    '<div style="text-align:center;padding-top:44px"><div class="av lg" style="margin:0 auto">MT</div>'
    '<div class="h2" style="margin-top:18px">Malika Tosheva</div>'
    '<div class="t-sm" style="margin-top:4px">24-maktab</div>'
    '<div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:26px">'
    f'<span class="chip h-sky">{ic("student")}6-B · Sinf rahbari</span>'
    f'<span class="chip h-blue">{ic("mathOperations")}6-B · Matematika</span>'
    f'<span class="chip h-blue">{ic("mathOperations")}7-A · Matematika</span></div></div>'
    + bottom('<div class="t-sm" style="text-align:center;margin-bottom:14px">Bu sizmisiz?</div>'
             '<div class="btn btn-primary">Ha, bu men</div><div class="btn btn-ghost" style="margin-top:2px">Men emasman</div>', 22),
)

E03P = phone(
    '<div style="text-align:center;padding-top:44px">'
    '<div class="h2">PIN oʻylang</div>'
    '<div class="dots" style="margin-top:26px"><span class="on"></span><span class="on"></span><span></span><span></span><span></span><span></span></div></div>'
    f'<div style="margin-top:56px">{keypad("", ic("backspace", 28))}</div>'
    '<div class="glass" style="margin-top:30px;border-radius:20px"><div class="li" style="min-height:58px">'
    f'{ic("fingerprint", 24, "#A9C4FF")}<div class="main"><div class="title">Barmoq izi</div></div><span class="switch"></span></div></div>',
)


def day_bar() -> str:
    # 00:00–24:00 kun chizig'i: sokin (19:00–07:30) va ish vaqti.
    return ('<div style="margin-top:30px"><div style="position:relative;height:14px;border-radius:7px;overflow:hidden;'
            'background:linear-gradient(90deg,rgba(79,134,255,.16) 0 31.25%,rgba(125,211,252,.55) 31.25% 79.17%,rgba(79,134,255,.16) 79.17%)"></div>'
            '<div style="display:flex;justify-content:space-between;margin-top:8px" class="t-xs">'
            '<span>00:00</span><span style="margin-left:22%">07:30</span><span style="margin-left:auto;margin-right:16%">19:00</span><span>24:00</span></div>'
            f'<div style="display:flex;justify-content:space-between;margin-top:10px"><span class="pill h-blue">{ic("moonStars")}Sokin</span>'
            f'<span class="pill h-sky">{ic("sun")}Ish vaqti</span><span class="pill h-blue">{ic("moonStars")}Sokin</span></div></div>')


def rule(icon: str, hue: str, title: str) -> str:
    return f'<div style="display:flex;align-items:center;gap:14px;padding:12px 0">{tile(icon, hue, "sm")}<div class="title" style="font-size:16px;font-weight:600">{title}</div></div>'


E04 = phone(
    '<div style="padding-top:34px">'
    f'{tile("bell", "blue", "lg")}'
    '<div class="h1" style="margin-top:22px">Faqat kerak paytda</div>'
    + day_bar()
    + '<div style="margin-top:22px">'
    + rule('lightning', 'rose', 'Shoshilinch — darhol')
    + rule('coffee', 'sky', 'Qolgani — tanaffusda')
    + rule('lockSimple', 'slate', 'Qulf ekranida ism yoʻq')
    + '</div></div>'
    + bottom('<div class="btn btn-primary">Yoqish</div><div class="btn btn-ghost" style="margin-top:2px">Keyinroq</div>', 22),
)

E05 = phone(
    '<div style="text-align:center;padding-top:56px"><div class="av lg" style="margin:0 auto">MT</div>'
    '<div class="h2" style="margin-top:18px">Salom, Malika</div>'
    '<div class="dots" style="margin-top:26px"><span></span><span></span><span></span><span></span><span></span><span></span></div></div>'
    f'<div style="margin-top:52px">{keypad(ic("fingerprint", 30, "#A9C4FF"), ic("backspace", 28))}</div>'
    '<div class="btn btn-ghost" style="margin-top:14px">PINni unutdim</div>',
    time='07:58',
)


def lsn(no: str, cl: str, tm: str, state: str) -> str:
    cls = {'done': 'glass done', 'now': 'feat now', '': 'glass'}[state]
    mark = ic('checkCircle', 15, '#5FD6A8') if state == 'done' else ''
    return (f'<div class="lsn {cls}"><div style="display:flex;justify-content:space-between;align-items:center">'
            f'<span class="no">{no}</span>{mark}</div><div class="cl">{cl}</div><div class="tm">{tm}</div></div>')


def stat(icon: str, hue: str, n: str, label: str, hot: bool = False) -> str:
    h = '<span class="hot"></span>' if hot else ''
    return f'<div class="stat glass">{h}{tile(icon, hue, "sm")}<div class="n">{n}</div><div class="l">{label}</div></div>'


BUGUN2 = (
    '<div style="display:flex;align-items:center;gap:12px"><div class="av">MT</div>'
    '<div style="flex:1;min-width:0"><div class="t-sm">Payshanba, 3-dekabr</div>'
    '<div class="h3" style="font-size:18px;margin-top:2px">Xayrli tong, Malika</div></div>'
    f'<div class="icon-btn glass">{ic("bell")}<span class="cnt">4</span></div></div>'
    # Hero: tanaffus halqasi + keyingi dars
    '<div class="feat" style="margin-top:18px;padding:16px;display:flex;align-items:center;gap:16px">'
    '<div class="ring" style="--p:30"><div><div><div class="num" style="font-size:22px;line-height:1">7</div><div class="t-xs">daq</div></div></div></div>'
    '<div style="flex:1;min-width:0"><div class="eyebrow">Tanaffus · keyin</div>'
    '<div style="font-size:18px;font-weight:700;margin-top:6px">7-A · Matematika</div>'
    f'<div class="t-sm" style="display:flex;gap:10px;margin-top:4px"><span style="display:flex;gap:4px;align-items:center">{ic("clock", 15)}10:20</span>'
    f'<span style="display:flex;gap:4px;align-items:center">{ic("mapPin", 15)}214</span></div></div>'
    f'<span style="color:var(--chev)">{ic("caretRight", 20)}</span></div>'
    # Sinf rahbari: donut + kutilayotganlar
    '<div class="glass" style="margin-top:12px;padding:16px;display:flex;align-items:center;gap:16px">'
    '<div class="ring" style="--p:90;--c1:#10B981;--c2:#34D399"><div><div class="num" style="font-size:19px;line-height:1">27</div><div class="t-xs">/30</div></div></div>'
    '<div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:700">6-B · keldi</div>'
    '<div style="display:flex;align-items:center;gap:10px;margin-top:10px"><div class="avs"><div class="av warm">AK</div><div class="av teal">SY</div><div class="av rose">DR</div></div>'
    '<span class="pill h-slate">3 kutilmoqda</span></div></div>'
    f'<span style="color:var(--chev)">{ic("caretRight", 20)}</span></div>'
    # Raqamli tugmalar
    '<div style="display:flex;gap:10px;margin-top:12px">'
    + stat('personSimpleWalk', 'rose', '1', 'Erta ketish', True)
    + stat('chatCircleText', 'blue', '3', 'Xabar')
    + stat('camera', 'teal', '12', 'Uy ishi')
    + '</div>'
    # Darslar tasmasi
    '<div class="eyebrow" style="margin:20px 2px 10px">Darslar</div>'
    '<div class="strip">'
    + lsn('1', '6-B', '08:30', 'done') + lsn('2', '7-A', '09:25', 'done') + lsn('3', '7-A', '10:20', 'now') + lsn('4', '6-B', '11:15', '')
    + '</div>'
)

E06 = phone(BUGUN2, pdock('Bugun', COUNTS))

E07 = phone(
    BUGUN2,
    pdock('Bugun', COUNTS)
    + '<div class="scrim"></div><div class="sheet"><div class="grab"></div>'
    '<div class="h2">7-A · Matematika</div>'
    f'<div style="display:flex;gap:8px;margin-top:12px"><span class="pill h-slate">{ic("clock")}10:20</span>'
    f'<span class="pill h-slate">{ic("mapPin")}214</span><span class="pill h-green">{ic("doorOpen")}27/28 ichkarida</span></div>'
    '<div style="display:flex;gap:10px;margin-top:18px">'
    f'<div class="glass" style="flex:1;padding:16px;border-radius:22px">{tile("camera", "teal")}<div style="font-size:15px;font-weight:700;margin-top:12px">Uy ishi berish</div><div class="t-xs" style="margin-top:3px">Rasm bilan · 2 bosish</div></div>'
    f'<div class="glass" style="flex:1;padding:16px;border-radius:22px">{tile("usersThree", "blue")}<div style="font-size:15px;font-weight:700;margin-top:12px">Roʻyxat</div><div class="t-xs" style="margin-top:3px">28 oʻquvchi</div></div></div>'
    f'<div class="glass" style="margin-top:10px;border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:10px">{ic("personSimpleWalk", 20, "#FFD480")}'
    '<span style="font-size:14px;font-weight:600;flex:1">Sardor 11:00 da ketadi</span><span class="pill h-gold">Tasdiqlangan</span></div></div>',
)


def frow(icon: str, hue: str, title: str, sub: str, unread: bool) -> str:
    d = '<span class="dot"></span>' if unread else ''
    return (f'<div class="li" style="min-height:62px">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div>{d}</div>')


E08 = phone(
    '<div style="display:flex;align-items:center;gap:8px">'
    f'<span style="color:var(--label)">{ic("caretLeft", 24)}</span><div class="h2" style="flex:1">Bildirishnomalar</div>'
    f'<div class="icon-btn glass" style="color:var(--link)">{ic("checks")}</div></div>'
    '<div class="eyebrow" style="margin:20px 2px 10px">Bugun</div><div class="glass">'
    + frow('personSimpleWalk', 'rose', 'Erta ketish', '6-B · 10:02', True)
    + frow('chatCircleText', 'blue', 'Yangi xabar', '6-B · 09:58', True)
    + frow('camera', 'teal', '12 ta uy ishi', '7-A · 08:45', True)
    + frow('moonStars', 'blue', 'Kechki xabarlar: 3', '07:30', False)
    + '</div><div class="eyebrow" style="margin:20px 2px 10px">Kecha</div><div class="glass">'
    + frow('warningCircle', 'orange', 'Davomat ziddiyati', '6-B · hal qilindi', False)
    + '</div>',
    pdock('Bugun', COUNTS),
)


def th(av: str, avc: str, name: str, who: str, hue: str, topic: str, text: str, time: str, unread: bool) -> str:
    dot = '<span class="dot"></span>' if unread else ''
    tcol = 'var(--text)' if unread else 'var(--label)'
    return (f'<div class="li" style="padding:13px 16px;min-height:76px"><div class="av {avc}">{av}</div>'
            '<div class="main"><div style="display:flex;align-items:center;gap:8px">'
            f'<div class="title" style="flex:1;color:{tcol}">{name}</div><span class="t-xs">{time}</span></div>'
            f'<div style="display:flex;align-items:center;gap:6px;margin-top:3px"><span class="t-sm" style="flex:none">{who}</span>'
            f'<span style="width:6px;height:6px;border-radius:3px;background:var(--hl);flex:none" class="h-{hue}"></span>'
            f'<span class="t-sm" style="flex:none;color:var(--hl)" class="h-{hue}">{topic}</span></div>'
            f'<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span class="nowrap" style="flex:1;font-size:14px;color:var(--body)">{text}</span>{dot}</div></div></div>')


def topic(hue: str, label: str) -> str:
    return f'<span class="h-{hue}" style="display:inline-flex;align-items:center;gap:5px;color:var(--hl);font-size:13px;font-weight:600"><span style="width:6px;height:6px;border-radius:3px;background:var(--hl)"></span>{label}</span>'


def th2(av: str, avc: str, name: str, who: str, hue: str, tlabel: str, text: str, time: str, unread: bool) -> str:
    dot = '<span class="dot"></span>' if unread else ''
    tcol = 'var(--text)' if unread else 'var(--label)'
    return (f'<div class="li" style="padding:13px 16px;min-height:76px"><div class="av {avc}">{av}</div>'
            '<div class="main"><div style="display:flex;align-items:center;gap:8px">'
            f'<div class="title" style="flex:1;color:{tcol}">{name}</div><span class="t-xs">{time}</span></div>'
            f'<div style="display:flex;align-items:center;gap:8px;margin-top:3px"><span class="t-sm">{who}</span>{topic(hue, tlabel)}</div>'
            f'<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span class="nowrap" style="flex:1;font-size:14px;color:var(--body)">{text}</span>{dot}</div></div></div>')


E09 = phone(
    '<div style="display:flex;align-items:center;justify-content:space-between"><div class="h1">Xabarlar</div>'
    f'<div style="display:flex;gap:8px"><div class="icon-btn glass" style="color:#A9C4FF">{ic("moonStars")}</div>'
    f'<div class="icon-btn glass">{ic("magnifyingGlass")}</div></div></div>'
    '<div class="seg" style="margin-top:16px"><span class="on">Ochiq · 5</span><span>Hal qilindi</span></div>'
    '<div class="glass" style="margin-top:14px">'
    + th2('DK', 'warm', 'Karimova Dilnoza', 'Aziza · 6-B', 'orange', 'Davomat', 'Aziza bugun shifokorga boradi', '09:58', True)
    + th2('YB', 'teal', 'Yusupov Bekzod', 'Sarvinoz · 6-B', 'teal', 'Uy ishi', '3-misol tushunarsiz boʻldi', '08:12', True)
    + th2('RG', 'rose', 'Rahimova Gulnora', 'Diyor · 7-A', 'gold', 'Erta ketish', 'Ertaga 11:00 da olib ketsam?', '07:41', True)
    + th2('AN', '', 'Azizova Nodira', 'Riana · 6-B', 'slate', 'Boshqa', 'Rahmat!', 'Kecha', False)
    + '</div>',
    pdock('Xabarlar', COUNTS),
)

E10 = phone(
    '<div style="display:flex;align-items:center;gap:10px">'
    f'<span style="color:var(--label)">{ic("caretLeft", 24)}</span><div class="av warm sm">DK</div>'
    '<div style="flex:1;min-width:0"><div class="title nowrap" style="font-size:15px;font-weight:600">Karimova Dilnoza</div>'
    f'<div style="display:flex;gap:8px;align-items:center;margin-top:2px"><span class="t-sm">Aziza · 6-B</span>{topic("orange", "Davomat")}</div></div>'
    f'<span style="color:var(--label)">{ic("dotsThreeVertical", 24)}</span></div>'
    '<div class="t-xs" style="text-align:center;margin:22px 0 12px">Bugun</div>'
    '<div class="msg in">Assalomu alaykum. Aziza bugun shifokorga boradi, 2-darsdan keyin keladi.<div class="meta">07:52</div></div>'
    '<div class="feat" style="margin:14px 0;padding:12px 12px 12px 14px;border-radius:20px;display:flex;align-items:center;gap:10px">'
    f'{ic("hourglass", 20, "#B2BED6")}<span style="flex:1;font-size:14px;font-weight:600">Aziza hali kelmagan</span>'
    f'<span class="btn btn-sm btn-primary">{ic("sealCheck")}Sababli</span></div>'
    f'<div class="msg out">Va alaykum assalom. Rahmat, belgilab qoʻydim.<div class="meta">10:05 {ic("checks", 15)}</div></div>'
    '<div style="position:absolute;left:0;right:0;bottom:0;padding:10px 16px 30px;background:linear-gradient(180deg,rgba(5,9,21,0),#050915 30%)">'
    '<div style="display:flex;gap:8px;overflow:hidden;margin-bottom:10px">'
    '<span class="chip plain">Rahmat</span><span class="chip plain">Tushunarli</span><span class="chip plain">Belgilab qoʻydim</span><span class="chip plain">Ertaga</span></div>'
    '<div style="display:flex;gap:10px;align-items:center"><div class="field" style="flex:1;height:52px"><span class="ph">Xabar…</span></div>'
    f'<div class="btn btn-primary" style="width:52px;height:52px;border-radius:26px;padding:0;flex:none">{ic("paperPlaneRight", 22)}</div></div></div>',
)

E31 = phone(
    '<div style="text-align:center;padding-top:150px">'
    f'<div style="display:flex;justify-content:center">{tile("shieldCheck", "slate", "lg")}</div>'
    '<div class="h2" style="margin-top:22px">Faqat maktab panelida</div>'
    '<div class="t-sm" style="margin-top:8px">Psixolog vakolati telefonda ishlamaydi</div></div>'
    + bottom('<div class="btn btn-glass glass">Chiqish</div>'),
)


# ─── v3: tushunarlilik + vizual (kirish va «Bugun») ────────────────────
def steps(n: int, total: int = 4) -> str:
    segs = ''.join(f'<span style="flex:1;height:4px;border-radius:2px;background:{"#7DA6FF" if i < n else "rgba(255,255,255,.1)"}"></span>' for i in range(total))
    return (f'<div style="display:flex;align-items:center;gap:12px;height:44px"><span style="color:var(--label)">{ic("caretLeft", 22)}</span>'
            f'<div style="flex:1;display:flex;gap:6px">{segs}</div><span class="t-xs" style="width:28px;text-align:right">{n}/{total}</span></div>')


def how_step(no: str, icon: str, label: str) -> str:
    return (f'<div style="flex:1;text-align:center"><div style="position:relative;display:inline-block">{tile(icon, "blue", "sm")}'
            f'<span style="position:absolute;top:-6px;right:-8px;width:18px;height:18px;border-radius:9px;background:#1e2b52;color:#A9C4FF;font-size:10.5px;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2px #0b1124">{no}</span></div>'
            f'<div style="font-size:12.5px;font-weight:600;color:var(--label);margin-top:8px;line-height:1.3">{label}</div></div>')


E01 = phone(
    '<div style="padding-top:22px">'
    f'<div style="display:flex;align-items:center;gap:14px">{tile("chalkboardTeacher", "blue", "lg")}'
    '<div><div class="h2">Parvoz Ustoz</div><div class="t-sm" style="margin-top:4px">Oʻqituvchi ilovasi</div></div></div>'
    '<div class="h1" style="margin-top:30px;font-size:22px">Maktab bergan QR kod bilan ulaning</div>'
    '<div class="glass" style="margin-top:18px;padding:16px 10px;display:flex;gap:4px">'
    + how_step('1', 'identificationBadge', 'Maktab paneli QR beradi')
    + how_step('2', 'scan', 'Siz skanerlaysiz')
    + how_step('3', 'lockSimple', 'PIN qoʻyasiz')
    + '</div>'
    f'<div class="glass" style="margin:16px auto 0;width:212px;height:212px;border-radius:30px;display:grid;place-items:center">{corners(140)}</div></div>'
    + bottom(f'<div class="btn btn-primary">{ic("scan")}QR kodni skanerlash</div>'
             '<div style="display:flex;gap:10px;margin-top:12px">'
             f'<div class="btn btn-glass glass" style="flex:1;font-size:15px">{ic("keyboard")}Kod bilan</div>'
             f'<div class="btn btn-glass glass" style="flex:1;font-size:15px">{ic("userCircle")}Login bilan</div></div>', 26),
)

E01K = phone(
    steps(1)
    + '<div class="h1" style="margin-top:18px">Ulanish kodi</div>'
    '<div class="t-sm" style="margin-top:8px">«Ilovaga ulash» varagʻidagi 10 belgili kod</div>'
    + code_boxes2()
    + '<div style="display:flex;gap:8px;justify-content:center;margin-top:18px">'
    f'<span class="pill h-slate">{ic("clockCountdown")}72 soat amal qiladi</span><span class="pill h-slate">{ic("lockSimple")}Bir martalik</span></div>'
    + bottom('<div class="btn btn-primary">Davom etish</div>'),
)

E02 = phone(
    steps(1)
    + '<div class="h1" style="margin-top:18px">Login va parol</div>'
    '<div class="t-sm" style="margin-top:8px;margin-bottom:8px">QR boʻlmasa. 2FA kodi telefoningizdagi ilovada</div>'
    + ff('Maktab kodi', '24-MKT', 'identificationBadge')
    + ff('Login', 'm.tosheva', 'userCircle')
    + ff('Parol', '••••••••••', 'lockSimple', right='<span style="color:var(--link);font-weight:600;font-size:13px">Koʻrsatish</span>')
    + ff('2FA kodi', '481 220', 'shieldCheck', focus=True, mono=True)
    + bottom('<div class="btn btn-primary">Kirish</div>'),
)


def hat(icon: str, hue: str, cls: str, role: str, sub: str) -> str:
    return (f'<div class="li" style="min-height:58px">{tile(icon, hue, "sm")}<div class="main"><div class="title">{cls} · {role}</div>'
            f'<div class="sub">{sub}</div></div></div>')


E03 = phone(
    steps(2)
    + '<div style="display:flex;align-items:center;gap:16px;margin-top:20px"><div class="av lg" style="width:72px;height:72px;font-size:24px">MT</div>'
    '<div><div class="eyebrow">Bu sizmisiz?</div><div class="h2" style="margin-top:6px">Malika Tosheva</div>'
    f'<div class="t-sm" style="display:flex;gap:5px;align-items:center;margin-top:4px">{ic("mapPin", 14)}24-maktab · Yunusobod</div></div></div>'
    '<div class="eyebrow" style="margin:26px 2px 10px">Vakolatlaringiz · 3</div><div class="glass">'
    + hat('student', 'sky', '6-B', 'Sinf rahbari', 'Davomat, erta ketish, eʼlon')
    + hat('mathOperations', 'blue', '6-B', 'Matematika', 'Uy ishi, ota-ona xabarlari')
    + hat('mathOperations', 'blue', '7-A', 'Matematika', 'Uy ishi, ota-ona xabarlari')
    + '</div>'
    f'<div class="t-xs" style="display:flex;gap:6px;align-items:center;margin-top:12px;padding:0 2px">{ic("deviceMobile", 15)}Shu telefonga bogʻlanadi</div>'
    + bottom('<div class="btn btn-primary">Ha, bu men</div><div class="btn btn-ghost" style="margin-top:2px">Men emasman</div>', 22),
)

E03P = phone(
    steps(3)
    + '<div style="text-align:center;margin-top:28px">'
    '<div class="h2">PIN kod oʻylang</div>'
    '<div class="t-sm" style="margin-top:6px">6 raqam · ilovani har ochganda soʻraladi</div>'
    '<div class="dots" style="margin-top:26px"><span class="on"></span><span class="on"></span><span></span><span></span><span></span><span></span></div></div>'
    f'<div style="margin-top:40px">{keypad("", ic("backspace", 28))}</div>'
    '<div class="glass" style="margin-top:26px;border-radius:20px"><div class="li" style="min-height:58px">'
    f'{tile("fingerprint", "blue", "sm")}<div class="main"><div class="title">Barmoq izi bilan ochish</div><div class="sub">PIN oʻrniga</div></div><span class="switch"></span></div></div>',
)


def rule2(icon: str, hue: str, title: str, sub: str) -> str:
    return (f'<div style="display:flex;align-items:center;gap:14px;padding:10px 0">{tile(icon, hue, "sm")}'
            f'<div><div style="font-size:15.5px;font-weight:600">{title}</div><div class="t-sm" style="margin-top:2px">{sub}</div></div></div>')


E04 = phone(
    steps(4)
    + '<div style="margin-top:18px">'
    '<div class="h1">Xabarlar faqat kerak paytda</div>'
    '<div class="t-sm" style="margin-top:8px">Sokin soatlarni maktab belgilaydi</div>'
    + day_bar()
    + '<div style="margin-top:14px">'
    + rule2('lightning', 'rose', 'Shoshilinch — darhol', 'Erta ketish, davomat')
    + rule2('coffee', 'sky', 'Qolgani — tanaffusda', 'Darsda bezovta qilmaydi')
    + rule2('lockSimple', 'slate', 'Qulf ekranida ism yoʻq', 'Faqat sinf va mavzu')
    + '</div></div>'
    + bottom('<div class="btn btn-primary">Bildirishnomalarni yoqish</div><div class="btn btn-ghost" style="margin-top:2px">Keyinroq</div>', 22),
)


def lsn3(no: str, subj_icon: str, cl: str, tm: str, state: str) -> str:
    cls = {'done': 'glass done', 'now': 'feat now', '': 'glass'}[state]
    mark = ic('checkCircle', 15, '#5FD6A8') if state == 'done' else ''
    foot = '<span style="color:#A9C4FF;font-weight:600"> · keyingi</span>' if state == 'now' else ''
    return (f'<div class="lsn {cls}" style="width:100px"><div style="display:flex;justify-content:space-between;align-items:center">'
            f'<span class="no" style="white-space:nowrap">{no}-dars</span>{mark}</div>'
            f'<div class="cl" style="display:flex;align-items:center;gap:6px">{ic(subj_icon, 16, "#A0C0FF")}{cl}</div>'
            f'<div class="tm" style="white-space:nowrap">{tm}{foot}</div></div>')


def stat3(icon: str, hue: str, n: str, label: str, sub: str, hot: bool = False) -> str:
    h = '<span class="hot"></span>' if hot else ''
    return (f'<div class="stat glass">{h}{tile(icon, hue, "sm")}<div class="n">{n}</div><div class="l" style="color:var(--text);font-weight:600">{label}</div>'
            f'<div class="t-xs" style="margin-top:2px">{sub}</div></div>')


def legend_dot(color: str, label: str) -> str:
    return f'<span style="display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--body)"><span style="width:8px;height:8px;border-radius:4px;background:{color}"></span>{label}</span>'


BUGUN2 = (
    '<div style="display:flex;align-items:center;gap:12px"><div class="av">MT</div>'
    '<div style="flex:1;min-width:0"><div class="t-sm">Payshanba, 3-dekabr</div>'
    '<div class="h3" style="font-size:18px;margin-top:2px">Xayrli tong, Malika</div></div>'
    f'<div class="icon-btn glass">{ic("bell")}<span class="cnt">4</span></div></div>'
    # Keyingi dars
    '<div class="feat" style="margin-top:16px;padding:16px;display:flex;align-items:center;gap:16px">'
    '<div class="ring" style="--p:30"><div><div><div class="num" style="font-size:22px;line-height:1">7</div><div class="t-xs">daq</div></div></div></div>'
    '<div style="flex:1;min-width:0"><div class="eyebrow" style="color:#A9C4FF">Keyingi dars</div>'
    '<div style="font-size:18px;font-weight:700;margin-top:6px">7-A · Matematika</div>'
    f'<div class="t-sm" style="display:flex;gap:12px;margin-top:4px"><span style="display:flex;gap:4px;align-items:center">{ic("clock", 15)}10:20–11:05</span>'
    f'<span style="display:flex;gap:4px;align-items:center">{ic("mapPin", 15)}214-xona</span></div></div></div>'
    # Davomat
    '<div class="glass" style="margin-top:12px;padding:16px">'
    '<div style="display:flex;align-items:center;justify-content:space-between"><div style="font-size:15px;font-weight:700">6-B · bugungi davomat</div>'
    f'<span style="display:flex;align-items:center;gap:2px;color:var(--link);font-weight:600;font-size:13.5px">Roʻyxat{ic("caretRight", 15)}</span></div>'
    '<div style="display:flex;align-items:center;gap:16px;margin-top:12px">'
    '<div class="ring" style="--p:90;--c1:#10B981;--c2:#34D399"><div><div class="num" style="font-size:19px;line-height:1">27</div><div class="t-xs">/ 30</div></div></div>'
    '<div style="display:flex;flex-direction:column;gap:7px">'
    + legend_dot('#34D399', '26 keldi') + legend_dot('#FFB88C', '1 kechikdi') + legend_dot('#94A3B8', '3 kutilmoqda')
    + '</div><div class="avs" style="margin-left:auto;align-self:flex-end"><div class="av warm">AK</div><div class="av teal">SY</div><div class="av rose">DR</div></div></div></div>'
    # Qaror kutmoqda
    '<div class="eyebrow" style="margin:18px 2px 10px">Qaror kutmoqda</div>'
    '<div style="display:flex;gap:10px">'
    + stat3('personSimpleWalk', 'rose', '1', 'Erta ketish', 'soʻrovi · hozir', True)
    + stat3('chatCircleText', 'blue', '3', 'Yangi xabar', 'ota-onalardan')
    + stat3('camera', 'teal', '12', 'Uy ishi', 'tekshirishga')
    + '</div>'
    # Darslar
    '<div style="display:flex;justify-content:space-between;align-items:center;margin:18px 2px 10px"><span class="eyebrow">Bugungi darslar · 5</span></div>'
    '<div class="strip">'
    + lsn3('1', 'mathOperations', '6-B', '08:30', 'done') + lsn3('2', 'mathOperations', '7-A', '09:25', 'done')
    + lsn3('3', 'mathOperations', '7-A', '10:20', 'now') + lsn3('4', 'mathOperations', '6-B', '11:15', '')
    + '</div>'
)

E06 = phone(BUGUN2, pdock('Bugun', COUNTS))

# E07 yangi «Bugun» ustida qayta quriladi
E07 = phone(
    BUGUN2,
    pdock('Bugun', COUNTS)
    + '<div class="scrim"></div><div class="sheet"><div class="grab"></div>'
    '<div class="h2">7-A · Matematika</div>'
    f'<div style="display:flex;gap:8px;margin-top:12px"><span class="pill h-slate">{ic("clock")}10:20</span>'
    f'<span class="pill h-slate">{ic("mapPin")}214</span><span class="pill h-green">{ic("doorOpen")}27/28 ichkarida</span></div>'
    '<div style="display:flex;gap:10px;margin-top:18px">'
    f'<div class="glass" style="flex:1;padding:16px;border-radius:22px">{tile("camera", "teal")}<div style="font-size:15px;font-weight:700;margin-top:12px">Uy ishi berish</div><div class="t-xs" style="margin-top:3px">Rasm bilan · 2 bosish</div></div>'
    f'<div class="glass" style="flex:1;padding:16px;border-radius:22px">{tile("usersThree", "blue")}<div style="font-size:15px;font-weight:700;margin-top:12px">Roʻyxat</div><div class="t-xs" style="margin-top:3px">28 oʻquvchi</div></div></div>'
    f'<div class="glass" style="margin-top:10px;border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:10px">{ic("personSimpleWalk", 20, "#FFD480")}'
    '<span style="font-size:14px;font-weight:600;flex:1">Sardor 11:00 da ketadi</span><span class="pill h-gold">Tasdiqlangan</span></div></div>',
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
        board('E01', 'Ulanish', 'U01', 'Ilova nima ekani va 3 qadam bir qarashda; QR — asosiy yoʻl.', E01, ['Kamera ruxsati yoʻq → «Kod bilan» asosiy tugma']),
        board('E01·b', 'Kod', 'U01', '10 belgi (4–3–3), bir martalik.', E01K, ['Xato: «Kod notoʻgʻri»', '6-xato → kod bloklanadi']),
        board('E02', 'Login', 'U02', 'Zaxira yoʻl; 2FA majburiy.', E02, ['2FA yoʻq → «Panelda 2FA ni yoqing»']),
        board('E03', 'Tasdiqlash', 'U01 · U03', 'Ism, maktab, vakolatlar. «Ha» — qurilma bogʻlanadi.', E03, ['Vakolat yoʻq → E31']),
        board('E03·b', 'PIN', 'U04', '6 raqam + barmoq izi.', E03P, ['PIN ikki marta kiritiladi']),
        board('E04', 'Bildirishnomalar', 'U41 · U42 · U43', 'Kun chizigʻi sokin soatlarni koʻrsatadi.', E04, ['«Keyinroq» → «Bugun»da eslatma']),
        board('E05', 'Qulf', 'U04', 'Ochilishda va 5 daqiqa fondan keyin.', E05, ['10 xato PIN → tozalanadi']),
    ])
    boards_b = ''.join([
        board('E06', '«Bugun»', 'U10 · U12', 'Keyingi dars, sinf davomati (izohli), qaror kutayotgan 3 ish, darslar tasmasi.', E06, ['Fan oʻqituvchisida davomat kartasi yoʻq', 'Internet yoʻq → oxirgi maʼlumot + belgi']),
        board('E07', 'Dars varagʻi', 'U20 · U37', 'Dars kartasidan: uy ishi 2 bosishda, roʻyxat.', E07, ['1-darsda «Yoʻqlama» qoʻshiladi (MVP-2)']),
        board('E08', 'Bildirishnomalar', 'U44', 'Ism yoʻq; ochilganda tafsilot. ✓✓ — hammasi oʻqildi.', E08),
    ])
    boards_c = ''.join([
        board('E09', '«Xabarlar»', 'U13 · U17', 'Faqat menga yozilganlar. Oy belgisi — sokin soatlar.', E09, ['Boʻsh: «Xabar yoʻq»']),
        board('E10', 'Suhbat', 'U13–U16', 'Shablonlar va «Sababli» — bitta bosish.', E10, ['Menyu: «Hal qilindi», «Rahbariyatga»']),
        board('E31', 'Toʻsiq', 'U07 · U09', 'Psixolog; xuddi shu andoza: yangilash, maktab toʻxtatilgan.', E31),
    ])
    return f'''<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Parvoz Ustoz — dizayn · 1-qism</title>
<link rel="stylesheet" href="kit.css"></head><body><div class="canvas">
<header><h1>Parvoz Ustoz — dizayn kanvasi · 1-qism</h1>
<p>Kirish, «Bugun», «Xabarlar». «Tungi shisha» v4 · Phosphor Duotone. Demo: Malika Tosheva — 6-B sinf rahbari, matematika.</p>
<div class="legend"><span><span class="badge">1</span>Kirish va xavfsizlik</span><span><span class="badge">2</span>«Bugun»</span><span><span class="badge">3</span>«Xabarlar» va holatlar</span>
<span style="color:var(--faint)">2-qism: «Uy ishi», «Sinflarim» · 3-qism: «Yoʻqlama», «Sababli», «Profil»</span></div></header>
<section class="band"><h2>1 · Kirish va xavfsizlik</h2><p>4 qadam: ulanish → tasdiq → PIN → bildirishnoma. Tepada qadam koʻrsatkichi. ≤8 bosish.</p><div class="row">{boards_a}</div></section>
<section class="band"><h2>2 · «Bugun»</h2><p>Bir qarashda: hozir, sinf, qarorlar, darslar.</p><div class="row">{boards_b}</div></section>
<section class="band"><h2>3 · «Xabarlar» va holatlar</h2><p>Javob — tanaffusda, 20 soniyada.</p><div class="row">{boards_c}</div></section>
<section class="band"><h2>Dizayn tizimi</h2><p>Growth ilovasidagi tokenlar (farzandim_child/lib/design/tokens.dart).</p><div class="row"><div class="board" id="SYS" style="width:860px"><div class="artboard">{SYSTEM}</div></div></div></section>
</div></body></html>'''


if __name__ == '__main__':
    (HERE / 'qism-1.html').write_text(build(), encoding='utf-8')
    print('qism-1.html yozildi')
