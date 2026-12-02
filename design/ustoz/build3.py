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
from build import (ic, tile, pill, chev, phone, board, bottom, pdock, COUNTS, sec, ident, halo, sheet,  # noqa: E402
                   sheet_head, note, GHOST_GAP, LINK)
from build2 import head, info_row  # noqa: E402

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
    right = pill('sky', 'sealCheck', locked) if locked else ''
    body = '' if locked else seg3(active)
    return (f'<div style="padding:12px 14px 14px"><div style="display:flex;align-items:center;gap:12px"><div class="av sm {avc}">{av}</div>'
            f'<div style="flex:1;min-width:0"><div class="title nowrap" style="font-size:15px;font-weight:600">{name}</div><div class="t-xs nowrap">{sub}</div></div>{right}</div>{body}</div>')


YQ_HEAD = (
    head('1-dars yoʻqlamasi', pill('gold', 'clockCountdown', '17 daq'))
    + '<div class="feat" style="margin-top:12px;padding:14px 16px;display:flex;align-items:center;gap:16px">'
    '<div class="ring" style="--p:90;--c1:#10B981;--c2:#34D399;width:64px;height:64px"><div style="width:52px;height:52px">'
    '<div><div class="num" style="font-size:16px;line-height:1">27</div><div class="t-xs">/ 30</div></div></div></div>'
    '<div style="flex:1;min-width:0"><div class="ct">6-B · Matematika</div>'
    '<div class="t-sm" style="margin-top:3px">Eshikdan 27 kirdi · 3 kirmadi</div></div></div>'
)

E23 = phone(
    YQ_HEAD
    + sec('Eshikdan kirmaganlar · 3')
    + '<div class="glass">'
    + absent('AK', 'warm', 'Karimova Aziza', 'Ota-ona ariza bergan', locked='Sababli')
    + '<div class="divider"></div>'
    + absent('SY', 'teal', 'Yusupova Sarvinoz', 'Karta tegilmagan', 'Darsda')
    + '<div class="divider"></div>'
    + absent('RD', 'rose', 'Rahimov Diyor', 'Karta tegilmagan', 'Kelmadi')
    + '</div>'
    + sec('Eshikdan kirganlar · 27')
    + f'<div class="glass" style="border-radius:20px"><div class="li">{tile("usersThree", "green", "sm")}'
    '<div class="main"><div class="title">27 oʻquvchi darsda</div><div class="sub">Kimdir yoʻq boʻlsa — belgilang</div></div>'
    + chev() + '</div></div>'
    + bottom('<div class="btn btn-primary">Tasdiqlash · 1 kelmadi</div>'),
    time='08:33',
)


def result(icon: str, hue: str, title: str, sub: str) -> str:
    return (f'<div class="li">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div></div>')


E23B = phone(
    '<div style="text-align:center;padding-top:72px">'
    + halo('checkCircle', 'green')
    + '<div class="h2" style="margin-top:16px">Yoʻqlama yuborildi</div>'
    '<div class="t-sm" style="margin-top:8px">6-B · 1-dars · 08:34</div></div>'
    '<div class="glass" style="margin-top:28px">'
    + result('xCircle', 'rose', '1 kelmadi', 'Ota-onaga xabar ketdi')
    + result('checkCircle', 'green', '1 karta tegilmagan', 'Darsda deb belgilandi')
    + result('sealCheck', 'sky', '1 sababli', 'Xabar yuborilmadi')
    + '</div>'
    + bottom('<div class="glass" style="border-radius:20px;height:56px;padding:0 16px;display:flex;align-items:center;gap:12px;margin-bottom:12px">'
             f'{ic("arrowCounterClockwise", 20, LINK)}<span style="flex:1;font-size:15px;font-weight:600">Bekor qilish</span>'
             '<span style="position:relative;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;'
             'background:conic-gradient(#7DA6FF 80%,rgba(255,255,255,.1) 0)"><span style="position:absolute;inset:3px;border-radius:50%;background:#0d1430"></span>'
             f'<span class="num" style="position:relative;font-size:13px;color:{LINK}">8</span></span></div>'
             '<div class="btn btn-glass glass">Yopish</div>'),
    time='08:34',
)

E23C = phone(
    k.BUGUN2,
    pdock('Bugun', COUNTS)
    + sheet(
        sheet_head('warningCircle', 'orange', 'Davomat ziddiyati', 'Yusupov Kamron · 6-B')
        + '<div style="margin-top:8px">'
        + info_row('doorOpen', 'Eshik', '07:52 da kirgan')
        + info_row('chalkboardTeacher', '1-dars', 'Darsda yoʻq', 'Ota-onaga 12 daq')
        + '</div>'
        '<div style="display:flex;flex-direction:column;gap:12px;margin-top:16px">'
        f'<div class="btn btn-primary">{ic("checkCircle")}Topildi — maktabda</div>'
        '<div style="display:flex;gap:12px"><div class="btn btn-glass glass" style="flex:1">Erta ketdi</div><div class="btn btn-glass glass" style="flex:1">Sababli</div></div></div>'
    ),
    time='08:43',
)

# ─── E24 · «Sababli» arizasi ───────────────────────────────────────────
E24 = phone(
    head('Sababli arizasi', pill('slate', 'clock', '07:40'))
    + '<div style="margin-top:16px">' + ident('AK', 'warm', 'Karimova Aziza', '6-B · onasi yubordi') + '</div>'
    '<div style="display:flex;gap:10px;margin-top:20px">'
    f'<div class="glass" style="flex:1;padding:16px;border-radius:20px">{tile("thermometer", "rose", "sm")}<div class="ct" style="font-size:15px;margin-top:12px">Kasallik</div><div class="t-xs" style="margin-top:2px">Sabab</div></div>'
    f'<div class="glass" style="flex:1;padding:16px;border-radius:20px">{tile("calendarCheck", "sky", "sm")}<div class="ct" style="font-size:15px;margin-top:12px">Bugun</div><div class="t-xs" style="margin-top:2px">1 kun</div></div></div>'
    '<div class="glass" style="margin-top:10px;padding:14px 16px;border-radius:20px">'
    f'<div class="t-xs" style="display:flex;gap:6px;align-items:center">{ic("eyeSlash", 14)}Faqat sinf rahbari koʻradi</div>'
    '<div style="font-size:15px;margin-top:6px;line-height:1.45;color:var(--body)">Shifokorga boradi, 2-darsdan keyin keladi.</div></div>'
    '<div class="glass" style="margin-top:10px;border-radius:20px"><div class="li one">'
    f'{tile("sealCheck", "sky", "sm")}<div class="main"><div class="title">Maʼlumotnoma koʻrildi</div></div><span class="switch off"></span></div></div>'
    + note('bellSlash', '«Kelmadi» xabari toʻxtatilgan')
    + bottom('<div class="pair"><div class="btn btn-glass glass" style="flex:1">Rad etish</div>'
             f'<div class="btn btn-primary" style="flex:1.4">{ic("checkCircle")}Tasdiqlash</div></div>'),
    time='07:52',
)

# ─── E27 · Profil ──────────────────────────────────────────────────────
def prow(icon: str, hue: str, title: str, value: str = '') -> str:
    v = f'<span class="t-sm" style="white-space:nowrap">{value}</span>' if value else ''
    return f'<div class="li one">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div></div>{v}{chev()}</div>'


E27 = phone(
    head('Profil')
    + '<div style="margin-top:16px">' + ident('MT', '', 'Malika Tosheva', f'{ic("mapPin", 14)}24-maktab · Yunusobod') + '</div>'
    + sec('Sozlamalar')
    + '<div class="glass">'
    + prow('translate', 'blue', 'Til', 'Oʻzbekcha')
    + prow('moonStars', 'blue', 'Sokin vaqt', '19:00–07:30')
    + prow('lockSimple', 'slate', 'Qulf', 'PIN + barmoq')
    + prow('deviceMobile', 'slate', 'Qurilmalarim', '2')
    + '</div>' + sec('Maxfiylik') + '<div class="glass">'
    + prow('eyeSlash', 'teal', 'Kim nimani koʻradi')
    + prow('shieldCheck', 'green', 'Ustoz kafolati')
    + '</div>'
    + bottom(f'<div class="btn btn-glass glass">{ic("signOut")}Chiqish</div>'
             '<div class="btn btn-ghost" style="color:#FFA6B8">Hisobni oʻchirish</div>', GHOST_GAP),
)

# ─── E28 · Qurilmalarim ────────────────────────────────────────────────
def device(icon: str, title: str, sub: str, right: str) -> str:
    return (f'<div class="li">{tile(icon, "slate", "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub">{sub}</div></div>{right}</div>')


E28 = phone(
    head('Qurilmalarim')
    + sec('Shu qurilma')
    + '<div class="glass">' + device('deviceMobile', 'Samsung Galaxy A15', 'Ilova · hozir', pill('green', 'checkCircle', 'Faol')) + '</div>'
    + sec('Boshqalar')
    + '<div class="glass">' + device('desktop', 'Maktab paneli', 'Chrome · bugun 08:12', f'<span class="btn-tint h-slate">{ic("signOut")}Chiqarish</span>') + '</div>'
    + note('info', 'Ilova bir vaqtda bitta telefonda ishlaydi', 14)
    + bottom('<div class="btn btn-glass glass">Hammasidan chiqish</div>'),
)

# ─── E29 · Hisobni oʻchirish ───────────────────────────────────────────
def bullet(icon: str, text: str) -> str:
    return (f'<div class="li one" style="--inset:48px">{ic(icon, 20, "#B2BED6")}'
            f'<div class="main" style="font-size:15px;line-height:1.35;color:var(--body)">{text}</div></div>')


E29 = phone(
    head('Hisobni oʻchirish')
    + f'<div style="margin-top:20px">{tile("warningCircle", "rose", "lg")}</div>'
    '<div class="h2" style="margin-top:20px">Nima boʻladi?</div>'
    '<div class="glass" style="margin-top:16px">'
    + bullet('signOut', 'Hamma qurilmadan chiqasiz')
    + bullet('userCircle', 'Direktor xabardor qilinadi')
    + bullet('clockCountdown', '30 kundan keyin maʼlumot anonimlanadi')
    + bullet('notebook', 'Maktab yozuvlari «Sobiq xodim» nomida qoladi')
    + '</div>'
    + bottom('<div class="btn btn-danger">Hisobni oʻchirish</div><div class="btn btn-ghost">Bekor qilish</div>', GHOST_GAP),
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
