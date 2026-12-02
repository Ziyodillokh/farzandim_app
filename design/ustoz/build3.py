#!/usr/bin/env python3
"""Parvoz Ustoz dizayn kanvasi — 3-qism: «Yoʻqlama», «Sababli», «Profil».

Ishga tushirish: python3 -I design/ustoz/build3.py  →  design/ustoz/qism-3.html
Skrinshotlar:   node design/ustoz/shoot.mjs qism-3
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import build as k  # noqa: E402
from build import ic, tile, phone, board, bottom, pdock, COUNTS  # noqa: E402
from build2 import head, lbl, info_row  # noqa: E402

k.ICONS.update({'translate': (0xE4A3, 0xE4A2), 'eyeSlash': (0xE225, 0xE224),
                'arrowCounterClockwise': (0xE039, 0xE038), 'desktop': (0xE561, 0xE560)})


def seg3(active: str) -> str:
    items = [('Darsda', 'green'), ('Kechikdi', 'orange'), ('Kelmadi', 'rose')]
    out = []
    for label, hue in items:
        on = label == active
        st = ('background:color-mix(in srgb,var(--h) 24%,transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--h) 70%,transparent);color:var(--hl)'
              if on else 'background:rgba(255,255,255,.045);box-shadow:inset 0 0 0 1px rgba(255,255,255,.09);color:var(--label)')
        out.append(f'<div class="h-{hue}" style="flex:1;height:48px;border-radius:14px;display:grid;place-items:center;font-size:13.5px;font-weight:600;{st}">{label}</div>')
    return '<div style="display:flex;gap:6px;margin-top:10px">' + ''.join(out) + '</div>'


def absent(av: str, avc: str, name: str, sub: str, active: str = '', locked: str = '') -> str:
    right = f'<span class="pill h-sky">{ic("sealCheck")}{locked}</span>' if locked else ''
    body = '' if locked else seg3(active)
    return (f'<div style="padding:12px 14px"><div style="display:flex;align-items:center;gap:10px"><div class="av sm {avc}">{av}</div>'
            f'<div style="flex:1;min-width:0"><div class="title" style="font-size:15px;font-weight:600">{name}</div><div class="t-xs">{sub}</div></div>{right}</div>{body}</div>')


YQ_HEAD = (
    head('1-dars yoʻqlamasi', f'<span class="pill h-gold">{ic("clockCountdown")}17 daq</span>')
    + '<div class="feat" style="margin-top:10px;padding:14px 16px;display:flex;align-items:center;gap:14px">'
    '<div class="ring" style="--p:90;--c1:#10B981;--c2:#34D399;width:64px;height:64px"><div style="width:52px;height:52px">'
    '<div><div class="num" style="font-size:16px;line-height:1">27</div><div class="t-xs">/ 30</div></div></div></div>'
    '<div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:700">6-B · Matematika</div>'
    '<div class="t-sm" style="margin-top:3px">Eshikdan 27 kirdi · 3 kirmadi</div></div></div>'
)

E23 = phone(
    YQ_HEAD
    + lbl('Eshikdan kirmaganlar · 3', 16)
    + '<div class="glass">'
    + absent('AK', 'warm', 'Karimova Aziza', 'Ota-ona ariza bergan', locked='Sababli')
    + '<div class="divider"></div>'
    + absent('SY', 'teal', 'Yusupova Sarvinoz', 'Karta tegilmagan', 'Darsda')
    + '<div class="divider"></div>'
    + absent('RD', 'rose', 'Rahimov Diyor', 'Karta tegilmagan', 'Kelmadi')
    + '</div>'
    + lbl('Eshikdan kirganlar · 27', 16)
    + f'<div class="glass" style="border-radius:18px"><div class="li" style="min-height:56px">{ic("usersThree", 22, "#80E4BA")}'
    '<div class="main"><div class="title">27 oʻquvchi darsda</div><div class="sub">Kimdir yoʻq boʻlsa — belgilang</div></div>'
    f'<span style="color:var(--chev)">{ic("caretRight", 18)}</span></div></div>'
    + bottom('<div class="btn btn-primary">Tasdiqlash · 1 kelmadi</div>'),
    time='08:33',
)


def result(icon: str, hue: str, title: str, sub: str) -> str:
    return (f'<div class="li" style="min-height:60px">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div></div>')


E23B = phone(
    '<div style="text-align:center;padding-top:40px">'
    f'<div style="display:flex;justify-content:center">{tile("checkCircle", "green", "lg")}</div>'
    '<div class="h2" style="margin-top:18px">Yoʻqlama yuborildi</div>'
    '<div class="t-sm" style="margin-top:6px">6-B · 1-dars · 08:34</div></div>'
    '<div class="glass" style="margin-top:24px">'
    + result('xCircle', 'rose', '1 kelmadi', 'Ota-onaga xabar ketdi')
    + result('checkCircle', 'green', '1 karta tegilmagan', 'Darsda deb belgilandi')
    + result('sealCheck', 'sky', '1 sababli', 'Xabar yuborilmadi')
    + '</div>'
    + bottom('<div class="glass" style="border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:10px;margin-bottom:12px">'
             f'{ic("arrowCounterClockwise", 20, "#A9C4FF")}<span style="flex:1;font-size:14px;font-weight:600">Bekor qilish</span>'
             '<span class="num" style="font-size:15px;color:#A9C4FF">8 s</span></div>'
             '<div class="btn btn-glass glass">Yopish</div>'),
    time='08:34',
)

E23C = phone(
    k.BUGUN2,
    pdock('Bugun', COUNTS)
    + '<div class="scrim"></div><div class="sheet"><div class="grab"></div>'
    + f'<div style="display:flex;align-items:center;gap:12px">{tile("warningCircle", "orange")}<div><div class="eyebrow" style="color:#FFB88C">Davomat ziddiyati</div>'
    '<div class="h2" style="margin-top:4px">Yusupov Kamron · 6-B</div></div></div>'
    '<div style="margin-top:10px">'
    + info_row('doorOpen', 'Eshik', '07:52 da kirgan')
    + info_row('chalkboardTeacher', '1-dars', 'Darsda yoʻq', 'Ota-onaga 12 daq')
    + '</div>'
    '<div style="display:flex;flex-direction:column;gap:10px;margin-top:16px">'
    f'<div class="btn btn-primary">{ic("checkCircle")}Topildi — maktabda</div>'
    '<div style="display:flex;gap:10px"><div class="btn btn-glass glass" style="flex:1">Erta ketdi</div><div class="btn btn-glass glass" style="flex:1">Sababli</div></div></div></div>',
    time='08:43',
)

# ─── E24 · «Sababli» arizasi ───────────────────────────────────────────
E24 = phone(
    head('Sababli arizasi', '<span class="pill h-slate">07:40</span>')
    + '<div style="display:flex;align-items:center;gap:14px;margin-top:10px"><div class="av warm" style="width:56px;height:56px;font-size:18px">AK</div>'
    '<div><div style="font-size:18px;font-weight:700">Karimova Aziza</div><div class="t-sm" style="margin-top:2px">6-B · onasi yubordi</div></div></div>'
    '<div style="display:flex;gap:10px;margin-top:18px">'
    f'<div class="glass" style="flex:1;padding:14px;border-radius:20px">{tile("thermometer", "rose", "sm")}<div style="font-size:15px;font-weight:700;margin-top:10px">Kasallik</div><div class="t-xs" style="margin-top:2px">Sabab</div></div>'
    f'<div class="glass" style="flex:1;padding:14px;border-radius:20px">{tile("calendarCheck", "sky", "sm")}<div style="font-size:15px;font-weight:700;margin-top:10px">Bugun</div><div class="t-xs" style="margin-top:2px">1 kun</div></div></div>'
    '<div class="glass" style="margin-top:10px;padding:14px 16px;border-radius:20px">'
    f'<div class="t-xs" style="display:flex;gap:6px;align-items:center">{ic("eyeSlash", 14)}Faqat sinf rahbari koʻradi</div>'
    '<div style="font-size:15px;margin-top:6px;line-height:1.45;color:var(--body)">Shifokorga boradi, 2-darsdan keyin keladi.</div></div>'
    '<div class="glass" style="margin-top:10px;border-radius:18px"><div class="li" style="min-height:56px">'
    f'{ic("sealCheck", 22, "#92DAFF")}<div class="main"><div class="title">Maʼlumotnoma koʻrildi</div></div><span class="switch off"></span></div></div>'
    f'<div class="t-xs" style="display:flex;gap:6px;align-items:center;margin-top:12px;padding:0 2px">{ic("bellSlash", 15)}«Kelmadi» xabari toʻxtatilgan</div>'
    + bottom('<div style="display:flex;gap:10px"><div class="btn btn-glass glass" style="flex:1">Rad etish</div>'
             f'<div class="btn btn-primary" style="flex:1.4">{ic("checkCircle")}Tasdiqlash</div></div>'),
    time='07:52',
)

# ─── E27 · Profil ──────────────────────────────────────────────────────
def prow(icon: str, hue: str, title: str, value: str = '') -> str:
    v = f'<span class="t-sm" style="white-space:nowrap">{value}</span>' if value else ''
    return (f'<div class="li" style="min-height:58px">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div></div>'
            f'{v}<span class="chev">{ic("caretRight")}</span></div>')


E27 = phone(
    head('Profil')
    + '<div style="display:flex;align-items:center;gap:16px;margin-top:6px"><div class="av lg" style="width:64px;height:64px;font-size:22px">MT</div>'
    '<div><div style="font-size:19px;font-weight:700">Malika Tosheva</div><div class="t-sm" style="margin-top:3px">24-maktab</div></div></div>'
    + lbl('Sozlamalar', 20)
    + '<div class="glass">'
    + prow('translate', 'blue', 'Til', 'Oʻzbekcha')
    + prow('moonStars', 'blue', 'Sokin vaqt', '19:00–07:30')
    + prow('lockSimple', 'slate', 'Qulf', 'PIN + barmoq')
    + prow('deviceMobile', 'slate', 'Qurilmalarim', '2')
    + '</div>' + lbl('Maxfiylik', 16) + '<div class="glass">'
    + prow('eyeSlash', 'teal', 'Kim nimani koʻradi')
    + prow('shieldCheck', 'green', 'Ustoz kafolati')
    + '</div>'
    + '<div style="display:flex;gap:10px;margin-top:16px">'
    f'<div class="btn btn-glass glass" style="flex:1;font-size:15px">{ic("signOut")}Chiqish</div>'
    '<div class="btn" style="flex:1;font-size:15px;background:rgba(244,63,94,.1);color:#FFA0B4;box-shadow:inset 0 0 0 1px rgba(244,63,94,.3)">Hisobni oʻchirish</div></div>',
)

# ─── E28 · Qurilmalarim ────────────────────────────────────────────────
def device(icon: str, title: str, sub: str, right: str) -> str:
    return (f'<div class="li" style="min-height:64px">{tile(icon, "slate", "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div>{right}</div>')


E28 = phone(
    head('Qurilmalarim')
    + lbl('Shu qurilma', 14)
    + '<div class="glass">' + device('deviceMobile', 'Samsung Galaxy A15', 'Ilova · hozir', '<span class="pill h-green">Faol</span>') + '</div>'
    + lbl('Boshqalar', 16)
    + '<div class="glass">' + device('desktop', 'Maktab paneli', 'Chrome · bugun 08:12', '<span class="btn btn-sm btn-glass glass">Chiqarish</span>') + '</div>'
    + f'<div class="t-xs" style="display:flex;gap:6px;align-items:center;margin-top:14px;padding:0 2px">{ic("info", 15)}Ilova bir vaqtda bitta telefonda ishlaydi</div>'
    + bottom('<div class="btn btn-glass glass">Hammasidan chiqish</div>'),
)

# ─── E29 · Hisobni oʻchirish ───────────────────────────────────────────
def bullet(icon: str, text: str) -> str:
    return f'<div style="display:flex;align-items:center;gap:12px;padding:9px 0">{ic(icon, 21, "#B2BED6")}<span style="font-size:15px;color:var(--body)">{text}</span></div>'


E29 = phone(
    head('Hisobni oʻchirish')
    + f'<div style="margin-top:14px">{tile("warningCircle", "rose", "lg")}</div>'
    '<div class="h2" style="margin-top:18px">Nima boʻladi?</div>'
    '<div style="margin-top:10px">'
    + bullet('signOut', 'Hamma qurilmadan chiqasiz')
    + bullet('userCircle', 'Direktor xabardor qilinadi')
    + bullet('clockCountdown', '30 kundan keyin maʼlumot anonimlanadi')
    + bullet('notebook', 'Maktab yozuvlari «Sobiq xodim» nomida qoladi')
    + '</div>'
    + bottom('<div class="btn" style="background:rgba(244,63,94,.14);color:#FFA0B4;box-shadow:inset 0 0 0 1px rgba(244,63,94,.4)">Hisobni oʻchirish</div>'
             '<div class="btn btn-ghost" style="margin-top:2px">Bekor qilish</div>', 22),
)


def build3() -> str:
    a = ''.join([
        board('E23', '«Yoʻqlama»', 'U37 · U38', '1-dars boshida push; kirmaganlar tepada, sukut — «Kelmadi»; arizasi borlar «Sababli».', E23,
              ['SHADOW: tepada «Sinov rejimi — ota-onaga yuborilmaydi»', 'Eshik maʼlumoti yoʻq: hammasi «Darsda»']),
        board('E23·b', 'Yoʻqlama natijasi', 'U38 · U39', 'Kim nima oldi — bir qarashda; 10 soniya ichida bekor qilish.', E23B),
        board('E23·c', 'Ziddiyat (sinf rahbari)', 'U31 · U39', 'Kirgan, lekin darsda yoʻq: hal boʻlmasa, ota-onaga 15 daqiqadan keyin.', E23C),
        board('E24', '«Sababli» arizasi', 'U35', 'Ota-ona yuboradi; tasdiq — 1 bosish; izohni faqat sinf rahbari koʻradi.', E24,
              ['Rad etish — sabab bilan', 'Qogʻoz maʼlumotnoma — faqat belgi, rasm yoʻq']),
    ])
    b = ''.join([
        board('E27', '«Profil»', 'U41 · U08', 'Til, sokin vaqt, qulf, qurilmalar, maxfiylik.', E27),
        board('E28', 'Qurilmalarim', 'U06', 'Shu telefon va panel sessiyalari; chiqarish — bir bosish.', E28),
        board('E29', 'Hisobni oʻchirish', 'U08', 'Oqibatlari 4 qatorda; darhol bekor qilinadi.', E29),
    ])
    return f'''<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Parvoz Ustoz — dizayn · 3-qism</title>
<link rel="stylesheet" href="kit.css"></head><body><div class="canvas">
<header><h1>Parvoz Ustoz — dizayn kanvasi · 3-qism</h1>
<p>«Yoʻqlama», «Sababli» (MVP-2) va «Profil». Uslub 1–2-qismlar bilan bir xil.</p>
<div class="legend"><span><span class="badge">1</span>«Yoʻqlama» va «Sababli»</span><span><span class="badge">2</span>«Profil»</span></div></header>
<section class="band"><h2>1 · «Yoʻqlama» va «Sababli»</h2><p>2 bosish, ≤10 soniya; notoʻgʻri «kelmadi» boʻlmasin.</p><div class="row">{a}</div></section>
<section class="band"><h2>2 · «Profil»</h2><p>Sozlamalar, qurilmalar, hisob.</p><div class="row">{b}</div></section>
</div></body></html>'''


if __name__ == '__main__':
    (HERE / 'qism-3.html').write_text(build3(), encoding='utf-8')
    print('qism-3.html yozildi')
