#!/usr/bin/env python3
"""Parvoz Ustoz dizayn kanvasi — 2-qism: «Uy ishi», «Sinflarim», sinf rahbari varaqlari.

Ishga tushirish: python3 -I design/ustoz/build2.py  →  design/ustoz/qism-2.html
Skrinshotlar:   node design/ustoz/shoot.mjs qism-2
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import build as k  # noqa: E402  (1-qism yordamchilari: ic, tile, phone, pdock, ...)
from build import (ic, tile, pill, chev, phone, board, bottom, pdock, ff, steps, COUNTS, nav, top, sec, ibtn,  # noqa: E402
                   link, ident, sheet, sheet_head, note, GHOST_GAP, LINK)

k.ICONS.update({'pencilSimple': (0xE3B5, 0xE3B4), 'trash': (0xE4A7, 0xE4A6)})

COUNTS2 = {'Xabarlar': (3, False), 'Bugun': (1, True)}


def head(title: str, right: str = '', back: bool = True) -> str:
    """Eski nom saqlangan (3-qism import qiladi): endi yagona nav()/top()."""
    return nav(title, right) if back else top(title, right)


def lbl(text: str, top_: int = 24) -> str:
    return sec(text)


def bar(p: int, c1: str = '#4F86FF', c2: str = '#7DD3FC') -> str:
    return f'<div class="bar" style="height:6px;margin-top:10px"><span style="width:{p}%;background:linear-gradient(90deg,{c1},{c2})"></span></div>'


def picked(on: bool) -> str:
    return ('background:linear-gradient(180deg,rgba(79,134,255,.28),rgba(79,134,255,.1));box-shadow:inset 0 0 0 1.5px rgba(150,185,255,.6);color:var(--text)'
            if on else 'background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);color:var(--body)')


# ─── E12 · «Uy ishi» ───────────────────────────────────────────────────
def task(cls: str, title: str, due: str, due_hue: str, got: int, total: int, review: int) -> str:
    rv = pill('teal', 'camera', f'{review} tekshirishga') if review else pill('green', 'checkCircle', 'Tekshirildi')
    return (f'<div class="glass" style="padding:14px 16px;margin-top:12px"><div style="display:flex;align-items:center;gap:8px">'
            f'<span class="t-xs" style="flex:1">{cls}</span>{pill(due_hue, "calendarCheck", due)}</div>'
            f'<div class="ct nowrap" style="margin-top:8px">{title}</div>'
            f'{bar(int(got / total * 100))}<div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px">'
            f'<span class="t-sm"><b style="color:var(--text)">{got}</b> / {total} topshirdi</span>{rv}</div></div>')


E12 = phone(
    top('Uy ishi', ibtn('plus', color=LINK))
    + '<div class="feat" style="margin-top:16px;padding:16px;display:flex;align-items:center;gap:14px">'
    f'{tile("camera", "teal", "lg")}<div style="flex:1;min-width:0"><div class="eyebrow" style="color:{LINK}">Tekshirishga</div>'
    '<div style="display:flex;align-items:baseline;gap:6px;margin-top:4px"><span class="num" style="font-size:28px">12</span><span class="t-sm">ta yangi ish</span></div></div>'
    '<span class="btn btn-sm btn-primary">Boshlash</span></div>'
    + lbl('Mening topshiriqlarim')
    + task('7-A · Matematika', 'Kasrlarni qoʻshish, 45-bet', 'Ertaga', 'gold', 18, 28, 12)
    + task('6-B · Matematika', 'Tenglamalar: 3–7-misollar', 'Shanba', 'slate', 9, 30, 0)
    + task('7-A · Matematika', 'Burchaklar, 41-bet', 'Oʻtdi', 'slate', 26, 28, 0),
    pdock('Uy ishi', COUNTS2),
)

# ─── E13 · Yangi uy ishi ───────────────────────────────────────────────
def due_chip(label: str, sub: str, on: bool) -> str:
    return (f'<div style="flex:1;border-radius:16px;padding:10px;{picked(on)}"><div style="font-size:14px;font-weight:700;white-space:nowrap">{label}</div>'
            f'<div class="t-xs" style="margin-top:2px;white-space:nowrap">{sub}</div></div>')


E13 = phone(
    head('Yangi uy ishi')
    + f'<div style="display:flex;gap:8px;margin-top:10px"><span class="chip h-blue">{ic("mathOperations")}7-A · Matematika</span></div>'
    + ff('Sarlavha', 'Matematika: uy ishi', 'pencilSimple')
    + '<div class="ffield focus" style="margin-top:12px;height:auto;align-items:flex-start;padding:12px 16px">'
    f'{ic("bookOpenText")}<div style="flex:1"><div class="k">Topshiriq</div><div class="v" style="line-height:1.4">45-bet, 3–7-misollar. Yechimini daftarga yozing.</div>'
    '<div class="t-xs" style="text-align:right;margin-top:6px">47 / 300</div></div></div>'
    + lbl('Muddat')
    + '<div style="display:flex;gap:8px">' + due_chip('Keyingi dars', 'Shanba, 10:20', True) + due_chip('Ertaga', 'Juma', False) + due_chip('Boshqa', 'sana', False) + '</div>'
    + '<div class="glass" style="margin-top:12px;border-radius:20px"><div class="li">'
    f'{tile("camera", "teal", "sm")}<div class="main"><div class="title">Rasm bilan tekshiraman</div><div class="sub">Oʻquvchi daftarni suratga oladi</div></div><span class="switch"></span></div></div>'
    + bottom('<div class="btn btn-primary">Berish · 28 oʻquvchi</div>'),
)

# ─── E14 · Tekshirish pleyeri ──────────────────────────────────────────
PAPER = (
    '<div style="position:absolute;inset:0;border-radius:18px;overflow:hidden;background:#F4F1E8;'
    'background-image:linear-gradient(rgba(70,110,200,.18) 1px,transparent 1px),linear-gradient(90deg,rgba(70,110,200,.18) 1px,transparent 1px);'
    'background-size:22px 22px;transform:rotate(-1deg)">'
    '<div style="position:absolute;top:0;bottom:0;left:52px;width:2px;background:rgba(220,70,90,.35)"></div>'
    '<div style="position:absolute;left:66px;top:40px;right:20px;color:#2B3A78;font-family:Onest;font-weight:500;font-size:19px;line-height:44px;font-style:italic">'
    '<div>3-dekabr. Uy ishi</div><div>3) 2/5 + 1/5 = 3/5</div><div>4) 3/8 + 1/4 = 5/8</div>'
    '<div>5) 1/2 + 1/3 = 5/6</div><div>6) 2/3 + 1/6 = 5/6</div><div>7) 3/4 + 1/8 = 7/8</div></div></div>'
)

STORY = '<div class="story" style="margin-top:12px">' + ''.join(f'<span class="{"on" if i < 3 else ""}"></span>' for i in range(12)) + '</div>'

PLAYER_BODY = (
    '<div class="nav">' + ibtn('x') + '<div style="flex:1;min-width:0;text-align:center">'
    '<div class="nowrap" style="font-size:15px;font-weight:700">Aziza Karimova</div><div class="t-xs" style="margin-top:2px">Kasrlarni qoʻshish · 3 / 12</div></div>'
    + ibtn('dotsThreeVertical') + '</div>'
    + STORY
    + '<div style="position:relative;margin:20px 10px 0;height:500px;border-radius:18px">' + PAPER + '</div>'
    '<div style="display:flex;justify-content:center;gap:6px;margin-top:14px"><span style="width:18px;height:6px;border-radius:3px;background:#DCE7FF"></span>'
    '<span style="width:6px;height:6px;border-radius:3px;background:rgba(255,255,255,.3)"></span></div>'
)

E14 = phone(
    PLAYER_BODY
    + bottom('<div class="pair">'
             f'<div class="btn btn-glass glass" style="flex:1">{ic("arrowUUpLeft")}Qaytarish</div>'
             f'<div class="btn btn-primary" style="flex:1.3">{ic("checkCircle")}Qabul</div></div>'),
)

# ─── E14b · Qaytarish sababi ───────────────────────────────────────────
def reason(label: str, on: bool) -> str:
    return f'<span style="display:inline-flex;align-items:center;height:48px;padding:0 16px;border-radius:16px;font-size:14.5px;font-weight:600;white-space:nowrap;{picked(on)}">{label}</span>'


E14B = phone(
    PLAYER_BODY,
    sheet(
        sheet_head('arrowUUpLeft', 'orange', 'Aziza Karimova · 3 / 12', 'Nega qaytaryapsiz?')
        + f'<div class="t-sm" style="display:flex;gap:6px;align-items:center;margin-top:12px">{ic("info", 15)}Sabab oʻquvchiga koʻrinadi</div>'
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">'
        + reason('Toʻliq emas', True) + reason('Xato bor', False) + reason('Oʻqib boʻlmaydi', False) + reason('Boshqa topshiriq', False)
        + '</div>'
        '<div class="field" style="margin-top:12px"><span class="ph">Izoh (ixtiyoriy)</span></div>'
        '<div class="btn btn-primary" style="margin-top:16px">Qaytarish</div>'
    ),
)

# ─── E16 · «Sinflarim» ─────────────────────────────────────────────────
def class_card(cls: str, roles: str, ring_p: int, ring_n: str, ring_t: str, pills: str) -> str:
    return (f'<div class="glass" style="padding:16px;margin-top:12px"><div style="display:flex;align-items:center;gap:16px">'
            f'<div class="ring" style="--p:{ring_p};--c1:#10B981;--c2:#34D399;width:64px;height:64px"><div style="width:52px;height:52px">'
            f'<div><div class="num" style="font-size:16px;line-height:1">{ring_n}</div><div class="t-xs">{ring_t}</div></div></div></div>'
            f'<div style="flex:1;min-width:0"><div class="h2" style="font-size:22px">{cls}</div>'
            f'<div class="t-sm nowrap" style="margin-top:4px">{roles}</div></div>{chev()}</div>'
            f'<div class="divider" style="margin:14px -16px 12px"></div><div style="display:flex;gap:6px;flex-wrap:wrap">{pills}</div></div>')


DOCK3 = COUNTS2 | {'Uy ishi': (12, False)}

E16 = phone(
    top('Sinflarim')
    + class_card('6-B', f'<span style="color:#92DAFF;font-weight:600">Sinf rahbari</span> · Matematika', 90, '27', '/ 30',
                 pill('slate', 'hourglass', '3 kutilmoqda') + pill('gold', 'personSimpleWalk', '1 erta ketadi'))
    + class_card('7-A', 'Matematika', 96, '27', '/ 28',
                 pill('teal', 'camera', '12 tekshirishga') + pill('gold', 'personSimpleWalk', '1 erta ketadi'))
    + note('info', 'Halqa — bugun eshikdan kirganlar', 14),
    pdock('Sinflarim', DOCK3),
)

# ─── E17 · Sinf sahifasi (sinf rahbari) ────────────────────────────────
def act(icon: str, hue: str, title: str, sub: str, badge: str = '') -> str:
    b = f'<span style="position:absolute;top:14px;right:14px">{pill("rose", "lightning", badge)}</span>' if badge else ''
    return (f'<div class="glass" style="position:relative;padding:16px;border-radius:20px">{b}{tile(icon, hue, "sm")}'
            f'<div class="ct" style="font-size:15px;margin-top:12px">{title}</div><div class="t-xs" style="margin-top:2px">{sub}</div></div>')


def pupil(av: str, avc: str, name: str, sub: str, right: str) -> str:
    return (f'<div class="li"><div class="av sm {avc}">{av}</div><div class="main">'
            f'<div class="title">{name}</div><div class="sub">{sub}</div></div>{right}</div>')


WAIT = pill('slate', 'hourglass', 'Kutilmoqda')
CAME = pill('green', 'checkCircle', 'Keldi')


E17 = phone(
    head('6-B', pill('sky', 'student', 'Sinf rahbari'))
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">'
    + act('usersThree', 'green', 'Davomat', '27 / 30 keldi')
    + act('personSimpleWalk', 'rose', 'Erta ketish', '1 soʻrov', 'Hozir')
    + act('megaphone', 'blue', 'Sinfga eʼlon', 'Ota-onalarga')
    + act('clockCountdown', 'gold', 'Istisno', 'Ilovalar bloki')
    + '</div>'
    + sec('Oʻquvchilar · 30', link('Hammasi'))
    + '<div class="glass">'
    + pupil('AK', 'warm', 'Karimova Aziza', 'Eshikdan kirmagan', WAIT)
    + pupil('SY', 'teal', 'Yusupova Sarvinoz', 'Eshikdan kirmagan', WAIT)
    + pupil('AB', '', 'Abdullayev Bobur', 'Kirdi 07:48', CAME)
    + '</div>',
    pdock('Sinflarim', DOCK3),
)

# ─── E18 · Sinf kuni roʻyxati ──────────────────────────────────────────
def mark_btns(active: str = '') -> str:
    items = [('Keldi', 'checkCircle', 'green'), ('Kechikdi', 'clock', 'orange'), ('Kelmadi', 'xCircle', 'rose'), ('Sababli', 'sealCheck', 'sky')]
    out = []
    for label, icon, hue in items:
        on = label == active
        st = ('background:color-mix(in srgb,var(--h) 24%,transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--h) 70%,transparent);color:var(--hl)'
              if on else 'background:rgba(255,255,255,.045);box-shadow:inset 0 0 0 1px rgba(255,255,255,.09);color:var(--label)')
        out.append(f'<div class="h-{hue}" style="flex:1;height:56px;border-radius:15px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:11.5px;font-weight:600;{st}">'
                   f'{ic(icon, 19)}{label}</div>')
    return '<div style="display:flex;gap:6px;margin-top:10px">' + ''.join(out) + '</div>'


def waiting(av: str, avc: str, name: str, sub: str, active: str = '') -> str:
    return (f'<div style="padding:12px 14px 14px"><div style="display:flex;align-items:center;gap:12px"><div class="av sm {avc}">{av}</div>'
            f'<div style="flex:1;min-width:0"><div class="title nowrap" style="font-size:15px;font-weight:600">{name}</div><div class="t-xs nowrap">{sub}</div></div></div>{mark_btns(active)}</div>')


E18 = phone(
    head('6-B · davomat', pill('slate', 'calendarCheck', 'Bugun'))
    + '<div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap">'
    + pill('green', 'checkCircle', '26 keldi') + pill('orange', 'clock', '1 kechikdi') + pill('slate', 'hourglass', '3 kutilmoqda') + '</div>'
    + lbl('Kutilmoqda · 3')
    + '<div class="glass">'
    + waiting('AK', 'warm', 'Karimova Aziza', 'Ota-ona: 2-darsdan keyin keladi', 'Sababli')
    + '<div class="divider"></div>'
    + waiting('SY', 'teal', 'Yusupova Sarvinoz', 'Eshikdan kirmagan')
    + '</div>'
    + sec('Keldi · 26', link('Hammasi'))
    + '<div class="glass">'
    + pupil('AB', '', 'Abdullayev Bobur', 'Kirdi 07:48', CAME)
    + pupil('AM', 'teal', 'Alimova Madina', 'Kirdi 07:51', CAME)
    + pupil('BO', 'warm', 'Boboyev Otabek', 'Kirdi 08:04', pill('orange', 'clock', 'Kechikdi'))
    + '</div>',
)

# ─── E19 · Oʻquvchi kartasi ────────────────────────────────────────────
def kv(icon: str, k_: str, v: str) -> str:
    return (f'<div class="li" style="--inset:48px">{ic(icon, 20, "#8592B2")}<div class="main"><div class="sub" style="margin:0">{k_}</div>'
            f'<div class="title" style="font-size:15px;margin-top:2px">{v}</div></div></div>')


E19 = phone(
    head('')
    + '<div style="margin-top:16px">'
    + ident('AK', 'warm', 'Karimova Aziza', '6-B · P-1043', f'<div style="display:flex;margin-top:8px">{pill("sky", "sealCheck", "Sababli")}</div>')
    + '</div>'
    + lbl('Bugun')
    + '<div class="glass">' + kv('doorOpen', 'Eshik', 'Hali kirmagan') + kv('thermometer', 'Sabab', 'Shifokor · 2-darsdan keyin') + '</div>'
    + lbl('Vasiylar')
    + '<div class="glass">' + kv('userCircle', 'Onasi', 'Karimova Dilnoza · ilovada') + kv('userCircle', 'Otasi', 'Karimov Akmal · ilovada') + '</div>'
    + lbl('Topshiriqlar')
    + '<div class="glass">' + kv('notebook', '6-B · Matematika', 'Tenglamalar · topshirdi') + '</div>',
)

# ─── E20 · Erta ketish ─────────────────────────────────────────────────
def info_row(icon: str, k_: str, v: str, accent: str = '') -> str:
    a = pill('rose', 'clockCountdown', accent) if accent else ''
    return (f'<div class="li" style="--inset:32px;min-height:60px;padding:10px 0">{ic(icon, 20, "#8592B2")}<div class="main"><div class="sub" style="margin:0">{k_}</div>'
            f'<div class="title" style="font-size:15px;margin-top:2px">{v}</div></div>{a}</div>')


E20 = phone(
    k.BUGUN2,
    pdock('Bugun', COUNTS)
    + sheet(
        sheet_head('personSimpleWalk', 'rose', 'Erta ketish soʻrovi', 'Karimov Aziz · 6-B')
        + '<div style="margin-top:8px">'
        + info_row('clock', 'Ketish vaqti', '12:00', '45 daq qoldi')
        + info_row('userCircle', 'Olib ketadi', 'Karimov Akmal · otasi')
        + info_row('info', 'Sabab', 'Shifokor qabuli')
        + '</div>'
        '<div style="display:flex;gap:12px;margin-top:16px">'
        f'<div class="btn btn-glass glass" style="flex:1">Rad etish</div><div class="btn btn-primary" style="flex:1.4">{ic("fingerprint")}Tasdiqlash</div></div>'
    ),
)

# ─── E21 · Istisno ─────────────────────────────────────────────────────
def preset(label: str, sub: str, on: bool) -> str:
    return (f'<div style="border-radius:18px;padding:14px;{picked(on)}"><div style="font-size:15px;font-weight:700">{label}</div>'
            f'<div class="t-xs" style="margin-top:3px">{sub}</div></div>')


E21 = phone(
    head('Istisno')
    + f'<div class="t-sm" style="display:flex;gap:6px;align-items:center;margin-top:8px;padding:0 4px">{ic("clockCountdown", 15)}Ilovalar bloki vaqtincha ochiladi</div>'
    + '<div class="glass" style="margin-top:16px;border-radius:20px"><div class="li">'
    '<div class="av sm teal">SY</div><div class="main"><div class="title">Yusupova Sarvinoz</div><div class="sub">6-B</div></div>'
    f'<span style="color:{LINK};font-weight:600;font-size:14px">Almashtirish</span></div></div>'
    + lbl('Qancha vaqt')
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'
    + preset('15 daqiqa', 'hozirdan', False) + preset('1 dars', '10:20–11:05', True)
    + preset('Kun oxirigacha', 'bugun', False) + preset('Boshqa vaqt', 'bugun ichida', False)
    + '</div>'
    + '<div class="ffield focus" style="margin-top:12px">' + ic('pencilSimple') + '<div style="flex:1"><div class="k">Sabab</div><div class="v">Onlayn test uchun</div></div></div>'
    + bottom('<div class="btn btn-primary">Ruxsat berish</div>'),
)

# ─── E22 · «Sinfga eʼlon» ─────────────────────────────────────────────
def tpl(icon: str, hue: str, label: str, on: bool = False) -> str:
    st = 'box-shadow:inset 0 0 0 1.5px rgba(150,185,255,.6);background:linear-gradient(180deg,rgba(79,134,255,.22),rgba(79,134,255,.06))' if on else ''
    return (f'<div class="glass" style="padding:12px;border-radius:18px;display:flex;align-items:center;gap:10px;{st}">{tile(icon, hue, "sm")}'
            f'<span style="font-size:14px;font-weight:600">{label}</span></div>')


E22 = phone(
    steps(1, 2)
    + '<div class="h1" style="margin-top:20px">Sinfga eʼlon</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px">'
    + tpl('calendarCheck', 'blue', 'Majlis', True) + tpl('megaphone', 'gold', 'Tadbir') + tpl('bookOpenText', 'teal', 'Uy ishi') + tpl('pencilSimple', 'slate', 'Boshqa')
    + '</div>'
    + '<div class="ffield" style="margin-top:12px">' + ic('pencilSimple') + '<div style="flex:1"><div class="k">Sarlavha</div><div class="v">Ota-onalar majlisi</div></div></div>'
    + '<div class="ffield focus" style="margin-top:12px;height:auto;align-items:flex-start;padding:12px 16px">'
    + ic('bookOpenText') + '<div style="flex:1"><div class="k">Matn</div><div class="v" style="line-height:1.4">Shanba, 6-dekabr, 10:00 da 214&#8209;xonada majlis boʻladi. Iltimos, kelinglar.</div>'
    '<div class="t-xs" style="text-align:right;margin-top:6px">72 / 1000</div></div></div>'
    + bottom('<div class="btn btn-primary">Davom etish</div>'),
)


def aud(icon: str, hue: str, v: str, label: str) -> str:
    return (f'<div style="flex:1;text-align:center;padding:14px 6px" class="glass">{tile(icon, hue, "sm")}'
            f'<div class="num" style="font-size:20px;margin-top:10px">{v}</div><div class="t-xs" style="margin-top:3px">{label}</div></div>')


def when(label: str, on: bool) -> str:
    return f'<div style="flex:1;height:48px;border-radius:15px;display:grid;place-items:center;font-size:14px;font-weight:600;white-space:nowrap;{picked(on)}">{label}</div>'


E22B = phone(
    steps(2, 2)
    + '<div class="h1" style="margin-top:20px">Kimga boradi?</div>'
    + '<div style="display:flex;gap:10px;margin-top:20px">'
    + aud('usersThree', 'blue', '28', 'ota-ona') + aud('warningCircle', 'orange', '2', 'ilovasiz oila') + aud('student', 'slate', '0', 'oʻquvchiga')
    + '</div>'
    + '<div class="glass" style="margin-top:12px;padding:14px 16px;border-radius:20px"><div class="t-xs">6-B · Ota-onalar majlisi</div>'
    '<div style="font-size:14px;margin-top:6px;color:var(--body);line-height:1.4">Shanba, 6-dekabr, 10:00 da 214&#8209;xonada majlis boʻladi…</div></div>'
    + lbl('Qachon')
    + '<div style="display:flex;gap:8px">' + when('Hozir', False) + when('Bugun 18:00', True) + when('Ertaga 07:30', False) + '</div>'
    + bottom('<div class="btn btn-primary">Yuborish · 28 ota-ona</div>'),
)


def build2() -> str:
    a = ''.join([
        board('E12', '«Uy ishi»', 'U21 · U24', 'Tekshirishga kutayotganlar va topshiriqlarim: kim topshirdi, nechtasi tekshirilmagan.', E12,
              ['Boʻsh: «Hali topshiriq yoʻq» + «Uy ishi berish»']),
        board('E13', 'Yangi uy ishi', 'U20', 'Sinf va fan oldindan tanlangan; muddat — keyingi dars.', E13,
              ['1–4-sinflar uchun rasm tekshiruvi maktab yoqsa chiqadi']),
        board('E14', 'Tekshirish', 'U22 · U23', 'Rasm katta; «Qabul» — 1 bosish, keyingisi oʻzi ochiladi.', E14,
              ['Rasm saqlanmaydi, skrinshot bloklanadi', '409 «Yangilandi» — boshqa qurilmada oʻzgargan']),
        board('E14·b', 'Qaytarish sababi', 'U22', 'Sababsiz qaytarib boʻlmaydi; sabab oʻquvchiga koʻrinadi.', E14B),
    ])
    b = ''.join([
        board('E16', '«Sinflarim»', 'U10', 'Har sinf oʻz vakolati bilan; halqa — bugun eshikdan kirganlar.', E16),
        board('E17', 'Sinf (sinf rahbari)', 'U12 · U29', 'Toʻrt amal bir joyda; oʻquvchilar holati bilan.', E17,
              ['Fan oʻqituvchisi faqat roʻyxat va topshiriqlarni koʻradi']),
        board('E18', 'Sinf kuni roʻyxati', 'U29 · U30 · U31', 'Kutilayotganlar tepada; 4 tugma, har biri ≥56 dp.', E18,
              ['Tuzatish — sabab bilan; 3 kundan eskisi panelda', 'Karta tegsa: 409 «Yangilandi»']),
        board('E19', 'Oʻquvchi kartasi', 'B4', 'Faqat ruxsat etilgan maʼlumot; telefon raqamlari yoʻq.', E19,
              ['Rasm — maktab yoqsa (Q10)']),
    ])
    c = ''.join([
        board('E20', 'Erta ketish', 'U32', 'Push orqali ochiladi; tasdiq — barmoq izi bilan.', E20,
              ['Rad etish — sabab tanlanadi', 'Panelda hal qilingan boʻlsa: 409']),
        board('E21', 'Istisno', 'U33', 'Faqat bugun ichida; tayyor variantlar; sabab majburiy.', E21),
        board('E22', 'Sinfga eʼlon · 1', 'U34', 'Shablon tanlanadi, matn yoziladi.', E22),
        board('E22·b', 'Sinfga eʼlon · 2', 'U34', 'Aniq auditoriya va vaqt.', E22B),
    ])
    return f'''<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Parvoz Ustoz — dizayn · 2-qism</title>
<link rel="stylesheet" href="kit.css"></head><body><div class="canvas">
<header><h1>Parvoz Ustoz — dizayn kanvasi · 2-qism</h1>
<p>«Uy ishi», «Sinflarim» va sinf rahbari varaqlari. Uslub 1-qism (v3) bilan bir xil.</p>
<div class="legend"><span><span class="badge">1</span>«Uy ishi»</span><span><span class="badge">2</span>«Sinflarim»</span><span><span class="badge">3</span>Sinf rahbari varaqlari</span>
<span style="color:var(--faint)">3-qism: «Yoʻqlama», «Sababli», «Profil»</span></div></header>
<section class="band"><h2>1 · «Uy ishi»</h2><p>Berish — 2 bosish; qabul — 1 bosish; 30 daftar ≈ 5 daqiqa.</p><div class="row">{a}</div></section>
<section class="band"><h2>2 · «Sinflarim»</h2><p>Sinf, roʻyxat, oʻquvchi — faqat ruxsat etilgani.</p><div class="row">{b}</div></section>
<section class="band"><h2>3 · Sinf rahbari varaqlari</h2><p>Erta ketish, istisno, eʼlon — internet kerak.</p><div class="row">{c}</div></section>
</div></body></html>'''


if __name__ == '__main__':
    (HERE / 'qism-2.html').write_text(build2(), encoding='utf-8')
    print('qism-2.html yozildi')
