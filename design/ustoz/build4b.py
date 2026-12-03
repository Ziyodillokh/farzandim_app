#!/usr/bin/env python3
"""Parvoz Ustoz dizayn kanvasi — 4-qism («Rahbar» rejimi): umumiy yordamchilar va «Boshqaruv» ekranlari.

build4.py shu fayldan import qiladi; sahifani build4.py yozadi.
Huquqlar backend/src/school/auth/permissions.ts dagi DIRECTOR roliga mos.
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import build as k  # noqa: E402
from build import (ic, tile, pill, chev, phone, bottom, sec, ident, halo, sheet, sheet_head, note, nav, ibtn,  # noqa: E402
                   hat, ff, link, GHOST_GAP, LINK)
from build2 import picked, kv  # noqa: E402
from build3 import prow  # noqa: E402

# phosphor_flutter 2.1.0 / phosphor_icons_duotone.dart dan tekshirilgan
k.ICONS.update({
    'buildings': (0xE105, 0xE102), 'chartBar': (0xE151, 0xE150), 'squaresFour': (0xE465, 0xE464),
    'siren': (0xE9B9, 0xE9B8), 'identificationCard': (0xE2C9, 0xE2C8), 'phone': (0xE3B9, 0xE3B8),
    'trendUp': (0xE4AF, 0xE4AE), 'listChecks': (0xEADD, 0xEADC), 'clipboardText': (0xE199, 0xE198),
    'userPlus': (0xE4D1, 0xE4D0), 'prohibit': (0xE3DF, 0xE3DE), 'handCoins': (0xEA8D, 0xEA8C),
    'lockKey': (0xE2FF, 0xE2FE), 'receipt': (0xE3F1, 0xE3EC), 'usersFour': (0xE68D, 0xE68C),
    'userSwitch': (0xE757, 0xE756), 'bellRinging': (0xE5E9, 0xE5E8), 'funnel': (0xE267, 0xE266),
    'calendarDots': (0xE7B5, 0xE7B4), 'fileXls': (0xEB23, 0xEB22), 'smiley': (0xE437, 0xE436),
})

# ─── Rahbar qobig'i: 4 tab ─────────────────────────────────────────────
RTABS = [('Maktab', 'buildings'), ('Davomat', 'chartBar'), ('Xabarlar', 'chatCircleText'), ('Boshqaruv', 'squaresFour')]
RCOUNTS = {'Xabarlar': (2, True), 'Boshqaruv': (5, False)}


def rdock(active: str, counts: dict[str, tuple[int, bool]] | None = None) -> str:
    counts = RCOUNTS if counts is None else counts
    out = []
    for label, icon in RTABS:
        on = label == active
        cnt = ''
        if label in counts and not on:
            n, hot = counts[label]
            cnt = f'<span class="cnt{" hot" if hot else ""}">{n}</span>'
        inner = f'{ic(icon)}<span>{label}</span>' if on else ic(icon)
        out.append(f'<div class="t{" on" if on else ""}" aria-label="{label}">{inner}{cnt}</div>')
    return '<div class="dock-fade"></div><div class="pdock">' + ''.join(out) + '</div>'


def cls_badge(cls: str) -> str:
    """Sinf nomi plitkada (Unbounded); chiziqcha uzilmaydi."""
    return (f'<div style="width:48px;height:44px;border-radius:14px;display:grid;place-items:center;flex:none;font-family:Unbounded;'
            f'font-weight:600;font-size:14px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)">'
            f'{cls.replace("-", "&#8209;")}</div>')


def choice(label: str, sub: str, on: bool) -> str:
    sub_html = f'<div class="t-xs" style="margin-top:2px;white-space:nowrap">{sub}</div>' if sub else ''
    return (f'<div style="flex:1;min-width:0;border-radius:16px;padding:10px 12px;{picked(on)}">'
            f'<div style="font-size:14px;font-weight:700;white-space:nowrap">{label}</div>{sub_html}</div>')


def tint(icon: str, hue: str, text: str, extra: str = '') -> str:
    return f'<span class="btn-tint h-{hue}" style="{extra}">{ic(icon)}{text}</span>'


def stepup(what: str, rows: str) -> str:
    """Sezgir amal: barmoq izi (yoki PIN) bilan qayta tasdiq."""
    return sheet(
        sheet_head('fingerprint', 'blue', 'Tasdiqlang', what)
        + f'<div style="margin-top:8px">{rows}</div>'
        '<div style="display:flex;flex-direction:column;gap:4px;margin-top:16px">'
        f'<div class="btn btn-primary">{ic("fingerprint")}Barmoq izi bilan</div><div class="btn btn-ghost">PIN bilan</div></div>'
    )


def fchip(text: str, on: bool = False) -> str:
    cls = 'chip h-blue' if on else 'chip plain'
    return f'<span class="{cls}" style="height:36px;border-radius:18px;padding:0 14px">{text}</span>'


# ─── D10 · «Boshqaruv» ─────────────────────────────────────────────────
def hub(icon: str, hue: str, title: str, sub: str, badge: str = '') -> str:
    b = f'<span class="cnt" style="top:12px;right:12px;--ring:#0d1430">{badge}</span>' if badge else ''
    return (f'<div class="glass" style="padding:14px 12px;border-radius:20px">{b}{tile(icon, hue, "sm")}'
            f'<div class="ct nowrap" style="font-size:14.5px;margin-top:10px">{title}</div><div class="t-xs nowrap" style="margin-top:2px">{sub}</div></div>')


D10 = phone(
    k.top('Boshqaruv', ibtn('magnifyingGlass'))
    + '<div class="feat" style="margin-top:16px;padding:16px">'
    f'<div style="display:flex;align-items:center;gap:12px">{tile("lockKey", "blue")}'
    f'<div style="flex:1;min-width:0"><div class="eyebrow" style="color:{LINK}">School Mode</div>'
    '<div class="ct" style="margin-top:4px">Yoqilgan · 3-dars</div><div class="t-sm" style="margin-top:2px">11:05 gacha · 618 telefon</div></div>'
    + pill('green', 'checkCircle', 'Ishlayapti') + '</div>'
    '<div style="display:flex;gap:10px;margin-top:14px">'
    + tint('listChecks', 'blue', 'Istisnolar · 2', 'flex:1;justify-content:center;height:44px')
    + tint('siren', 'rose', 'Favqulodda', 'flex:1;justify-content:center;height:44px')
    + '</div></div>'
    + sec('Maktab')
    + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">'
    + hub('usersFour', 'blue', 'Xodimlar', '54 kishi')
    + hub('student', 'sky', 'Oʻquvchilar', '648 · karta')
    + hub('handCoins', 'green', 'Toʻlovlar', '5 soʻrov', '5')
    + hub('chartBar', 'teal', 'Hisobotlar', 'Hafta, oy')
    + hub('bellRinging', 'gold', 'Eslatmalar', '3 faol')
    + hub('clipboardText', 'slate', 'Audit', 'Kim nima qildi')
    + '</div>'
    + note('desktop', 'Jadval, import va sozlamalar — panelda', 14),
    rdock('Boshqaruv', {'Xabarlar': (2, True)}),
)

# ─── D11 · Favqulodda ──────────────────────────────────────────────────
D11 = phone(
    nav('Favqulodda')
    + '<div style="text-align:center;margin-top:4px">' + halo('siren', 'rose')
    + '<div class="h2" style="margin-top:4px">Hamma telefonlar ochiladi</div>'
    '<div class="t-sm" style="margin-top:6px">School Mode butun maktabda oʻchadi</div></div>'
    + sec('Sabab')
    + '<div style="display:flex;gap:8px">' + choice('Evakuatsiya', 'yongʻin, gaz', True) + choice('Zilzila', 'silkinish', False)
    + choice('Boshqa', 'izoh bilan', False) + '</div>'
    + '<div class="glass" style="margin-top:12px;border-radius:20px">'
    + f'<div class="li">{tile("usersFour", "rose", "sm")}<div class="main"><div class="title">648 oʻquvchi</div><div class="sub">1 daqiqada ochiladi</div></div></div>'
    + f'<div class="li">{tile("bellRinging", "gold", "sm")}<div class="main"><div class="title">Ota-onalarga xabar</div><div class="sub">«Bolalar xavfsiz joyda»</div></div><span class="switch"></span></div>'
    + f'<div class="li">{tile("clockCountdown", "slate", "sm")}<div class="main"><div class="title">Oʻzi qaytadi</div><div class="sub">60 daqiqadan keyin</div></div>{chev()}</div>'
    + '</div>'
    + bottom('<div class="btn btn-danger" style="position:relative;overflow:hidden">'
             '<span style="position:absolute;left:0;top:0;bottom:0;width:38%;background:rgba(244,63,94,.30)"></span>'
             f'<span style="position:relative;display:flex;align-items:center;gap:10px">{ic("siren")}Bosib turing · 3 soniya</span></div>'
             '<div class="btn btn-ghost">Bekor qilish</div>', GHOST_GAP),
)

# ─── D12 · Xodimlar ────────────────────────────────────────────────────
ON = pill('green', 'checkCircle', 'Faol')


def staff(av: str, avc: str, name: str, sub: str, right: str) -> str:
    return (f'<div class="li"><div class="av sm {avc}">{av}</div><div class="main"><div class="title">{name}</div>'
            f'<div class="sub">{sub}</div></div>{right}</div>')


D12 = phone(
    nav('Xodimlar', ibtn('userPlus', color=LINK))
    + f'<div class="field" style="height:48px;margin-top:12px">{ic("magnifyingGlass")}<span class="ph">Ism yoki fan</span></div>'
    + '<div class="fade-r" style="display:flex;gap:8px;margin-top:12px;overflow:hidden">'
    + fchip('Hammasi · 54', True) + fchip('Ulanmagan · 3') + fchip('Rahbariyat · 4') + fchip('Navbatchi · 6') + '</div>'
    + sec('Bugun ilovada · 51 / 54')
    + '<div class="glass">'
    + staff('MT', '', 'Tosheva Malika', '6-B rahbari · Matematika', ON)
    + staff('NS', 'warm', 'Nazarova Saida', '9-A rahbari · Ingliz tili', ON)
    + staff('XB', 'teal', 'Xolmatov Bobur', 'Navbatchi · Fizika', ON)
    + staff('RJ', 'rose', 'Raximov Jasur', 'Admin · oʻrinbosar', ON)
    + staff('EL', 'warm', 'Ergasheva Lola', 'Ingliz tili · taklif 2 kun', pill('slate', 'hourglass', 'Ulanmagan'))
    + staff('MD', '', 'Mirzayeva Dilfuza', '5-V rahbari · Tarix', ON)
    + '</div>',
)

# ─── D13 · Xodim kartasi ───────────────────────────────────────────────
D13 = phone(
    nav('', ibtn('phone') + ibtn('chatCircleText'))
    + '<div style="margin-top:12px">'
    + ident('MT', '', 'Tosheva Malika', '6-B sinf rahbari · Matematika',
            f'<div style="display:flex;gap:6px;margin-top:8px">{ON}{pill("slate", "deviceMobile", "Samsung A15")}</div>')
    + '</div>'
    + sec('Bu hafta')
    + '<div style="display:flex;gap:10px">'
    + k.stat3('listChecks', 'green', '15/15', 'Yoʻqlama', 'oʻz vaqtida')
    + k.stat3('notebook', 'teal', '6', 'Uy ishi', 'berildi')
    + k.stat3('chatCircleText', 'blue', '14', 'daqiqa', 'javob vaqti')
    + '</div>'
    + sec('Vakolatlar · 3', link('Oʻzgartirish'))
    + '<div class="glass">'
    + hat('student', 'sky', '6-B', 'Sinf rahbari', 'Davomat, erta ketish, eʼlon')
    + hat('mathOperations', 'blue', '6-B', 'Matematika', 'Uy ishi, ota-ona xabarlari')
    + hat('mathOperations', 'blue', '7-A', 'Matematika', 'Uy ishi, ota-ona xabarlari')
    + '</div>'
    + bottom(f'<div class="btn btn-glass glass">{ic("signOut")}Ilovadan chiqarish</div>'
             '<div class="btn btn-ghost" style="color:#FFA6B8">Vaqtincha toʻxtatish</div>', GHOST_GAP),
)

# ─── D14 · Yangi xodim (QR taklif) ─────────────────────────────────────
def role_opt(label: str, sub: str, on: bool) -> str:
    return (f'<div style="border-radius:16px;padding:11px 12px;{picked(on)}"><div style="font-size:14px;font-weight:700;white-space:nowrap">{label}</div>'
            f'<div class="t-xs" style="margin-top:2px;white-space:nowrap">{sub}</div></div>')


D14 = phone(
    nav('Yangi xodim')
    + ff('Ism familiya', 'Ergasheva Lola', 'userCircle')
    + ff('Telefon', '+998 90 123 45 67', 'phone', focus=True)
    + sec('Rol')
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'
    + role_opt('Oʻqituvchi', 'oʻz darslari', True) + role_opt('Sinf rahbari', '+ oʻz sinfi', False)
    + role_opt('Navbatchi', 'faqat «Darvoza»', False) + role_opt('Admin', 'davomat, kartalar', False)
    + '</div>'
    + note('lockSimple', 'Psixologni faqat Parvoz operatori qoʻshadi')
    + sec('Sinf va fan')
    + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
    + f'<span class="chip h-blue">{ic("bookOpenText")}8-A · Ingliz tili</span><span class="chip h-blue">{ic("bookOpenText")}9-B · Ingliz tili</span>'
    + f'<span class="chip plain">{ic("plus")}Qoʻshish</span></div>'
    + bottom(f'<div class="btn btn-primary">{ic("qrCode")}Taklif QR yaratish</div>'),
)

# ─── D15 · O'quvchi → kartani bloklash ─────────────────────────────────
PUPIL = (
    nav('', ibtn('dotsThreeVertical'))
    + '<div style="margin-top:12px">' + ident('SJ', 'teal', 'Sobirov Jahongir', '9-A · P-0912') + '</div>'
    + sec('Bugun')
    + '<div class="glass">' + kv('identificationCard', 'Karta', '0024 0019 12 · faol') + kv('doorOpen', 'Kirish', 'Kartasiz · 08:41, navbatchi') + '</div>'
    + sec('Vasiylar')
    + '<div class="glass">' + kv('userCircle', 'Otasi', 'Sobirov Baxtiyor · ilovada') + '</div>'
)


def reason3(label: str, on: bool) -> str:
    return f'<div style="flex:1;height:48px;border-radius:15px;display:grid;place-items:center;font-size:14px;font-weight:600;{picked(on)}">{label}</div>'


D15 = phone(
    PUPIL,
    sheet(
        sheet_head('prohibit', 'rose', 'Kartani bloklash', 'Sobirov Jahongir · 9-A')
        + '<div style="display:flex;gap:8px;margin-top:16px">' + reason3('Yoʻqoldi', True) + reason3('Singan', False) + reason3('Boshqa', False) + '</div>'
        + '<div style="margin-top:8px">'
        + k.frow('prohibit', 'slate', 'Karta darhol ishlamaydi', 'Kiosk rad etadi', False)
        + k.frow('bellRinging', 'gold', 'Otasiga xabar ketadi', 'Ilova orqali', False)
        + k.frow('identificationCard', 'blue', 'Yangi karta — panelda', 'Bosmaxona fayliga tushadi', False)
        + '</div>'
        '<div style="display:flex;flex-direction:column;gap:4px;margin-top:12px">'
        f'<div class="btn btn-danger">{ic("prohibit")}Bloklash</div><div class="btn btn-ghost">Bekor qilish</div></div>'
    ),
)

# ─── D16 · To'lovlar ───────────────────────────────────────────────────
NNBSP = '&#8239;'  # raqam guruhlari orasida uzilmaydigan ingichka bo'shliq


def pay_row(av: str, avc: str, name: str, sub: str) -> str:
    return (f'<div class="li"><div class="av sm {avc}">{av}</div><div class="main"><div class="title">{name}</div>'
            f'<div class="sub">{sub}</div></div>{pill("slate", "receipt", "Chek")}{chev()}</div>')


D16 = phone(
    nav('Toʻlovlar', f'<span class="chip plain">{ic("calendarDots")}Dekabr</span>')
    + '<div class="feat" style="margin-top:12px;padding:14px 16px;display:flex;align-items:center;gap:16px">'
    '<div class="ring" style="--p:82;--c1:#10B981;--c2:#34D399;width:64px;height:64px"><div style="width:52px;height:52px">'
    '<div class="num" style="font-size:16px">82%</div></div></div>'
    '<div style="flex:1;min-width:0"><div class="ct">531 / 648 oila toʻladi</div>'
    '<div class="t-sm" style="margin-top:3px">117 qarzdor · eslatma 5-dekabr</div></div></div>'
    + sec('Tasdiqlash soʻrovlari · 5', link('Hammasi'))
    + '<div class="glass" style="padding:14px 16px">'
    '<div style="display:flex;align-items:center;gap:12px"><div class="av sm">AN</div><div style="flex:1;min-width:0">'
    '<div class="title nowrap" style="font-size:15px;font-weight:600">Azizova Nodira</div><div class="t-sm nowrap">Riana · 6-B · dekabr</div></div>'
    f'<div style="text-align:right;white-space:nowrap"><span class="num" style="font-size:15px">450{NNBSP}000</span><div class="t-xs">soʻm</div></div></div>'
    '<div style="margin-top:12px;height:64px;border-radius:14px;display:flex;align-items:center;gap:12px;padding:0 14px;'
    'background:repeating-linear-gradient(135deg,rgba(255,255,255,.035) 0 8px,rgba(255,255,255,.015) 8px 16px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)">'
    f'{ic("receipt", 26, "#B2BED6")}<div><div style="font-size:14px;font-weight:600">Click · chek</div><div class="t-xs">Bugun 08:12 · koʻrish</div></div></div>'
    '<div style="display:flex;gap:10px;margin-top:12px">'
    '<div class="btn btn-glass glass" style="flex:1;height:44px;font-size:15px">Rad etish</div>'
    f'<div class="btn btn-primary" style="flex:1.4;height:44px;font-size:15px">{ic("checkCircle")}Tasdiqlash</div></div></div>'
    + '<div class="glass" style="margin-top:10px">'
    + pay_row('YB', 'teal', 'Yusupov Bekzod', f'Sarvinoz · 6-B · 450{NNBSP}000')
    + pay_row('MS', 'warm', 'Mahmudova Sevara', f'Doston · 8-B · 900{NNBSP}000')
    + '</div>',
)

# ─── D17 · Hisobotlar ──────────────────────────────────────────────────
def wbar(day: str, p: int | None, today: bool = False) -> str:
    if p is None:
        col = ('<div style="width:100%;height:14px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);'
               'background:repeating-linear-gradient(135deg,rgba(255,255,255,.05) 0 4px,transparent 4px 8px)"></div>')
        top_ = '<span class="t-xs">—</span>'
    else:
        h = max(14, int((p - 88) / 10 * 84))
        grad = ('linear-gradient(180deg,rgba(125,211,252,.55),rgba(79,134,255,.25))' if today
                else 'linear-gradient(180deg,#4F86FF,#2F5BEA)')
        ring = ';box-shadow:inset 0 0 0 1.5px rgba(125,211,252,.7)' if today else ''
        col = f'<div style="width:100%;height:{h}px;border-radius:10px;background:{grad}{ring}"></div>'
        top_ = f'<span class="t-xs" style="color:var(--label);font-weight:600">{p}%</span>'
    lab = f'<span class="t-xs" style="color:{"#92DAFF" if today else "var(--faint)"};font-weight:{600 if today else 400}">{day}</span>'
    return (f'<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px">'
            f'<div style="width:100%;height:106px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px">{top_}{col}</div>{lab}</div>')


def low_row(cls: str, name: str, p: int, sub: str) -> str:
    return (f'<div class="li">{cls_badge(cls)}<div class="main"><div class="title">{name}</div><div class="sub">{sub}</div></div>'
            f'<span class="num" style="font-size:16px;color:#FFB88C">{p}%</span></div>')


D17 = phone(
    nav('Hisobotlar', tint('fileXls', 'green', 'Excel'))
    + '<div class="seg" style="margin-top:12px"><span class="on">Hafta</span><span>Oy</span><span>Chorak</span></div>'
    + '<div class="glass" style="margin-top:12px;padding:16px">'
    '<div style="display:flex;align-items:center;justify-content:space-between"><div><div class="t-xs">Davomat · oʻrtacha</div>'
    '<div class="num" style="font-size:24px;margin-top:4px">94,3%</div></div>' + pill('green', 'trendUp', '+1,2%') + '</div>'
    '<div style="display:flex;gap:10px;margin-top:14px">'
    + wbar('Du', 94) + wbar('Se', 95) + wbar('Ch', 93) + wbar('Pa', 95, True) + wbar('Ju', None)
    + '</div></div>'
    + sec('Eʼtibor talab · 2')
    + '<div class="glass">'
    + low_row('9-A', 'Nazarova S.', 86, '3 kun ketma-ket pasaymoqda')
    + low_row('5-V', 'Mirzayeva D.', 88, 'Kechikish 1-darsda')
    + '</div>'
    + sec('Kayfiyat · umumiy')
    + f'<div class="glass" style="border-radius:20px"><div class="li one">{tile("smiley", "teal", "sm")}<div class="main"><div class="title">7,4 / 10 · 412 javob</div></div>'
    + pill('slate', 'eyeSlash', 'Ismsiz') + '</div></div>',
)

# ─── D18 · Audit jurnali ───────────────────────────────────────────────
def log_row(icon: str, hue: str, title: str, sub: str, dev: str) -> str:
    return (f'<div class="li">{tile(icon, hue, "sm")}<div class="main"><div class="title">{title}</div>'
            f'<div class="sub" style="display:flex;align-items:center;gap:5px">{ic(dev, 14)}{sub}</div></div></div>')


D18 = phone(
    nav('Audit jurnali', ibtn('funnel'))
    + '<div class="fade-r" style="display:flex;gap:8px;margin-top:12px;overflow:hidden">'
    + fchip('Hammasi', True) + fchip('Sezgir') + fchip('Telefondan') + fchip('Paneldan') + '</div>'
    + sec('Bugun')
    + '<div class="glass">'
    + log_row('megaphone', 'blue', 'Butun maktabga eʼlon', 'Siz · 09:41', 'deviceMobile')
    + log_row('arrowUUpLeft', 'blue', 'Suhbat rahbariyatga', 'Tosheva M. · 09:40', 'deviceMobile')
    + log_row('pencilSimple', 'orange', '6-B davomati tuzatildi', 'Raximov J. · 08:52', 'desktop')
    + log_row('prohibit', 'rose', 'Karta bloklandi · 9-A', 'Raximov J. · 08:44', 'desktop')
    + log_row('lockKey', 'slate', 'School Mode yoqildi', 'Tizim · 08:00', 'clock')
    + '</div>'
    + note('shieldCheck', 'Yozuvni hech kim oʻchira olmaydi', 14),
)

# ─── D19 · Profil (Rahbar) ─────────────────────────────────────────────
D19 = phone(
    nav('Profil')
    + '<div style="margin-top:16px">' + ident('AR', '', 'Rahmonov Aziz', f'{ic("buildings", 14)}Direktor · 24-maktab') + '</div>'
    + sec('Rejim')
    + '<div class="seg"><span class="on">' + ic('buildings', 18) + 'Rahbar</span><span>' + ic('chalkboardTeacher', 18) + 'Ustoz · 8-B</span></div>'
    + sec('Xavfsizlik')
    + '<div class="glass">'
    + prow('shieldCheck', 'green', '2FA', 'Yoqilgan')
    + prow('fingerprint', 'blue', 'Sezgir amallar', 'Barmoq izi')
    + prow('deviceMobile', 'slate', 'Qurilmalarim', '1')
    + '</div>' + sec('Sozlamalar') + '<div class="glass">'
    + prow('moonStars', 'blue', 'Sokin vaqt', '20:00–07:00')
    + prow('bellRinging', 'rose', 'Shoshilinch', 'Doim')
    + '</div>'
    + bottom(f'<div class="btn btn-glass glass">{ic("signOut")}Chiqish</div>'),
)
