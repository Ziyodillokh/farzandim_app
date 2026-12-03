#!/usr/bin/env python3
"""Parvoz Ustoz dizayn kanvasi — 4-qism: «Rahbar» rejimi (direktor) va rolga qarab ochilish (RBAC).

Ishga tushirish: python3 -I design/ustoz/build4.py  →  design/ustoz/qism-4.html
Skrinshotlar:   node design/ustoz/shoot.mjs qism-4
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import build as k  # noqa: E402
from build import (ic, tile, pill, phone, board, bottom, sec, ident, sheet, sheet_head, note, nav, top, ibtn,  # noqa: E402
                   hat, link, steps, legend_dot, frow, th2, topic, back_btn, GHOST_GAP, LINK)
from build2 import info_row, picked  # noqa: E402
from build4b import (rdock, cls_badge, choice, stepup, D10, D11, D12, D13, D14, D15, D16, D17, D18, D19)  # noqa: E402


# ─── R00 · Bir ilova — rolga qarab ochiladi ────────────────────────────
def mini_tab(icon: str, label: str) -> str:
    return f'<span class="chip plain" style="height:26px;padding:0 8px;gap:4px;font-size:11.5px;border-radius:9px">{ic(icon)}{label}</span>'


T_USTOZ = ''.join(mini_tab(i, n) for n, i in [('Bugun', 'house'), ('Xabarlar', 'chatCircleText'), ('Uy ishi', 'notebook'), ('Sinflarim', 'usersThree')])
T_RAHBAR = ''.join(mini_tab(i, n) for n, i in [('Maktab', 'buildings'), ('Davomat', 'chartBar'), ('Xabarlar', 'chatCircleText'), ('Boshqaruv', 'squaresFour')])


def role_row(icon: str, hue: str, role: str, shell: str, tabs: str, opens: str, closed: str) -> str:
    closed_html = (f'<div class="t-sm" style="display:flex;gap:6px;align-items:flex-start">{ic("prohibit", 15, "#FFA0B4")}<span>{closed}</span></div>'
                   if closed else '<div></div>')
    return (f'<div class="glass" style="display:grid;grid-template-columns:180px 1fr 170px;gap:16px;align-items:center;padding:14px 16px;margin-top:10px;border-radius:18px">'
            f'<div style="display:flex;align-items:center;gap:12px">{tile(icon, hue, "sm")}<div style="min-width:0"><div class="ct nowrap" style="font-size:15px">{role}</div>'
            f'<div class="t-xs" style="margin-top:2px">{shell}</div></div></div>'
            f'<div><div style="display:flex;gap:5px;flex-wrap:nowrap">{tabs}</div><div class="t-sm" style="margin-top:6px;color:var(--body)">{opens}</div></div>'
            f'{closed_html}</div>')


def flow_box(icon: str, title: str, sub: str) -> str:
    return (f'<div class="glass" style="flex:1;padding:14px 16px;border-radius:18px;display:flex;align-items:center;gap:12px">{tile(icon, "blue", "sm")}'
            f'<div style="min-width:0"><div class="ct nowrap" style="font-size:14.5px">{title}</div><div class="t-xs" style="margin-top:2px">{sub}</div></div></div>')


ARROW = f'<span style="color:var(--chev);flex:none">{ic("arrowRight", 20, mono=True)}</span>'


def guard(icon: str, text: str) -> str:
    return f'<span class="chip h-green" style="height:34px">{ic(icon)}{text}</span>'


RBAC = (
    '<div class="phone" style="width:860px;height:auto;border-radius:32px;padding:32px 36px 36px">'
    '<div class="eyebrow">Bir ilova · bitta kirish</div>'
    '<div class="h2" style="margin-top:8px">Login bir xil — ilova vakolatga qarab ochiladi</div>'
    '<div style="display:flex;align-items:center;gap:10px;margin-top:20px">'
    + flow_box('qrCode', 'QR yoki login + PIN', 'Hamma uchun bir xil')
    + ARROW + flow_box('shieldCheck', 'Server vakolat beradi', 'Rol + sinf + fan')
    + ARROW + flow_box('squaresFour', 'Ilova qobigʻi', 'Ustoz · Rahbar · Darvoza')
    + '</div>'
    '<div style="display:grid;grid-template-columns:180px 1fr 170px;gap:16px;padding:0 16px;margin-top:24px">'
    '<span class="eyebrow">Rol</span><span class="eyebrow">Ilovada ochiladi</span><span class="eyebrow">Telefonda yoʻq</span></div>'
    + role_row('chalkboardTeacher', 'blue', 'Fan oʻqituvchisi', 'Ustoz qobigʻi', T_USTOZ,
               'Oʻz darslari, uy ishi, yoʻqlama, ota-ona xabarlari', 'Davomat tuzatish, eʼlon')
    + role_row('student', 'sky', 'Sinf rahbari', 'Ustoz qobigʻi', T_USTOZ,
               '+ oʻz sinfi: davomat, erta ketish, istisno, sinfga eʼlon', 'Boshqa sinflar')
    + role_row('doorOpen', 'teal', 'Navbatchi', 'Darvoza', mini_tab('doorOpen', 'Darvoza'),
               'Kartasiz kelganni ism yoki kod bilan qayd etish', 'Qolgan hammasi')
    + role_row('buildings', 'gold', 'Direktor', 'Rahbar qobigʻi', T_RAHBAR,
               'Butun maktab: davomat, eʼlon, School Mode, favqulodda, xodimlar, karta, toʻlov, hisobot, audit',
               'Davomat belgilash, jadval, import, sozlamalar')
    + role_row('identificationBadge', 'blue', 'Admin', 'Oʻrinbosar · Rahbar qobigʻi', T_RAHBAR,
               '+ davomat belgilash va tuzatish, erta ketish', 'Xodim qoʻshish, toʻlov tasdigʻi, sozlamalar')
    + role_row('shieldCheck', 'slate', 'Psixolog', '—', pill('slate', 'desktop', 'Faqat panel'),
               'Ilova ochilmaydi (E31)', 'Hammasi')
    + role_row('userSwitch', 'blue', 'Ikki vakolat', 'Rahbar ↔ Ustoz', mini_tab('userSwitch', 'Rejim'),
               'Direktor dars ham oʻtsa — rejim almashtirgich (D02)', '')
    + '<div class="eyebrow" style="margin-top:28px">Rahbar xavfsizligi</div>'
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'
    + guard('shieldCheck', '2FA majburiy') + guard('deviceMobile', 'Bitta telefon') + guard('fingerprint', 'Sezgir amal — barmoq izi')
    + guard('clipboardText', 'Har amal auditda') + guard('lockKey', 'Huquqni server tekshiradi')
    + '</div>'
    '<div class="t-sm" style="margin-top:16px;max-width:780px">Ilova faqat koʻrsatadi: tugma yashirilgan boʻlsa ham server '
    'har soʻrovda rolni qayta tekshiradi. Vakolat oʻzgarsa — keyingi ochilishda qobiq yangilanadi.</div></div>'
)

# ─── D01 · Tasdiqlash (direktor) ───────────────────────────────────────
def rule_s(icon: str, text: str) -> str:
    return f'<div class="li one" style="--inset:48px">{ic(icon, 20, "#80E4BA")}<div class="main" style="font-size:14.5px;font-weight:600">{text}</div></div>'


D01 = phone(
    steps(2)
    + '<div style="margin-top:24px">'
    + ident('AR', '', 'Rahmonov Aziz', f'{ic("mapPin", 14)}24-maktab · Yunusobod', eyebrow='Bu sizmisiz?')
    + '</div>'
    + sec('Vakolatlaringiz · 2')
    + '<div class="glass">'
    + hat('buildings', 'gold', '24-maktab', 'Direktor', 'Rahbar rejimi · butun maktab')
    + hat('mathOperations', 'blue', '8-B', 'Matematika', 'Ustoz rejimi')
    + '</div>'
    + sec('Rahbar uchun')
    + '<div class="glass">'
    + rule_s('shieldCheck', '2FA majburiy')
    + rule_s('deviceMobile', 'Faqat shu telefon')
    + rule_s('fingerprint', 'Sezgir amal — barmoq izi bilan')
    + '</div>'
    + bottom('<div class="btn btn-primary">Ha, bu men</div><div class="btn btn-ghost">Men emasman</div>', GHOST_GAP),
)

# ─── D03 · «Maktab» (bosh sahifa) ──────────────────────────────────────
def alert(icon: str, hue: str, title: str, sub: str) -> str:
    return frow(icon, hue, title, sub, True)


def quick(icon: str, hue: str, label: str) -> str:
    return (f'<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px">{tile(icon, hue)}'
            f'<span style="font-size:12.5px;font-weight:600;color:var(--label);white-space:nowrap">{label}</span></div>')


MAKTAB = (
    '<div class="lt" style="gap:12px"><div class="av">AR</div>'
    '<div style="flex:1;min-width:0"><div class="t-sm">Payshanba, 3-dekabr</div>'
    '<div class="h3 nowrap" style="font-size:18px;margin-top:2px">Xayrli tong, Aziz</div></div>'
    + ibtn('bell', '6') + '</div>'
    '<div class="feat" style="margin-top:16px;padding:16px">'
    f'<div style="display:flex;align-items:center;justify-content:space-between"><div class="eyebrow" style="color:{LINK}">Maktabda hozir</div>'
    + pill('green', 'trendUp', '+1,2%') + '</div>'
    '<div style="display:flex;align-items:center;gap:18px;margin-top:12px">'
    '<div class="ring big" style="--p:95;--c1:#10B981;--c2:#34D399"><div><div><div class="num" style="font-size:22px;line-height:1">95%</div>'
    '<div class="t-xs" style="margin-top:3px">keldi</div></div></div></div>'
    '<div style="flex:1;min-width:0"><div class="ct">618 / 648 oʻquvchi</div>'
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:7px 10px;margin-top:10px">'
    + legend_dot('#34D399', '604 vaqtida') + legend_dot('#FFB88C', '14 kechikdi')
    + legend_dot('#FFA0B4', '21 kelmadi') + legend_dot('#92DAFF', '9 sababli')
    + '</div></div></div></div>'
    + sec('Diqqat · 3', link('Hammasi'))
    + '<div class="glass">'
    + alert('chatCircleText', 'rose', 'Rahbariyatga murojaat', '7-A · Rahimova G. · 09:40')
    + alert('warningCircle', 'orange', 'Davomat ziddiyati', '6-B · Yusupov K. · 08:43')
    + alert('lockKey', 'gold', 'Istisno soʻrovi', '9-A · 1 oʻquvchi · 09:05')
    + '</div>'
    + sec('Tez amallar')
    + '<div class="glass" style="display:flex;padding:14px 6px 12px">'
    + quick('megaphone', 'blue', 'Eʼlon') + quick('siren', 'rose', 'Favqulodda')
    + quick('prohibit', 'orange', 'Karta') + quick('magnifyingGlass', 'slate', 'Qidirish')
    + '</div>'
)

D03 = phone(MAKTAB, rdock('Maktab'))

# ─── D02 · Rejim almashtirish ──────────────────────────────────────────
def mode(icon: str, hue: str, title: str, sub: str, on: bool) -> str:
    mark = ic('checkCircle', 22, '#A9C4FF') if on else '<span style="width:22px;height:22px;border-radius:11px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.25)"></span>'
    return (f'<div style="display:flex;align-items:center;gap:12px;padding:14px;border-radius:20px;margin-top:10px;{picked(on)}">{tile(icon, hue)}'
            f'<div style="flex:1;min-width:0"><div class="ct">{title}</div><div class="t-sm nowrap" style="margin-top:2px">{sub}</div></div>{mark}</div>')


D02 = phone(
    MAKTAB,
    rdock('Maktab')
    + sheet(
        sheet_head('userSwitch', 'blue', 'Rejim', 'Qaysi rejimda ishlaysiz?')
        + '<div style="margin-top:8px">'
        + mode('buildings', 'gold', 'Rahbar', 'Butun maktab · 4 boʻlim', True)
        + mode('chalkboardTeacher', 'blue', 'Ustoz', '8-B · Matematika · bugun 2 dars', False)
        + '</div>'
        + note('info', 'Tanlov eslab qolinadi; push oʻz rejimini ochadi', 14)
    ),
)

# ─── D04 · «Davomat» ───────────────────────────────────────────────────
def stack_bar() -> str:
    parts = [(93.2, '#34D399'), (2.2, '#FFB88C'), (1.4, '#92DAFF'), (3.2, '#FFA0B4')]
    segs = ''.join(f'<span style="width:{w}%;background:{c}"></span>' for w, c in parts)
    return f'<div style="display:flex;gap:2px;height:10px;border-radius:5px;overflow:hidden;margin-top:12px">{segs}</div>'


def crow(cls: str, name: str, p: int, sub: str, flag: str = '') -> str:
    col = '#FFB88C' if p < 90 else 'var(--text)'
    return (f'<div class="li">{cls_badge(cls)}<div class="main"><div class="title">{name}</div><div class="sub">{sub}</div></div>'
            f'{flag}<span class="num" style="font-size:16px;color:{col};min-width:44px;text-align:right">{p}%</span></div>')


D04 = phone(
    top('Davomat', f'<span class="chip plain">{ic("calendarDots")}Bugun</span>')
    + '<div class="seg" style="margin-top:16px"><span class="on">Sinflar</span><span>Kechikdi · 14</span><span>Kelmadi · 21</span></div>'
    + '<div class="glass" style="margin-top:12px;padding:14px 16px">'
    '<div style="display:flex;align-items:baseline;justify-content:space-between"><span class="ct" style="font-size:15px">Maktab · 618 / 648</span>'
    '<span class="num" style="font-size:16px">95%</span></div>'
    + stack_bar()
    + '<div style="display:flex;gap:12px;margin-top:10px;flex-wrap:wrap">'
    + legend_dot('#34D399', 'Keldi') + legend_dot('#FFB88C', 'Kechikdi') + legend_dot('#92DAFF', 'Sababli') + legend_dot('#FFA0B4', 'Kelmadi')
    + '</div></div>'
    + sec('Sinflar · 32', '<span class="lnk">Pastdan</span>')
    + '<div class="glass">'
    + crow('9-A', 'Nazarova Saida', 86, '25 / 29 · 3 kelmadi')
    + crow('5-V', 'Mirzayeva Dilfuza', 88, '23 / 26 · 2 kechikdi')
    + crow('11-B', 'Usmonov Rustam', 91, '<span style="color:#FFD480">Yoʻqlama kutilmoqda</span> · 20 / 22')
    + crow('6-B', 'Tosheva Malika', 93, '28 / 30')
    + crow('7-A', 'Qosimova Feruza', 96, '27 / 28')
    + '</div>',
    rdock('Davomat'),
)

# ─── D05 · Sinf (9-A) ──────────────────────────────────────────────────
def kid(av: str, avc: str, name: str, sub: str, right: str) -> str:
    return (f'<div class="li"><div class="av sm {avc}">{av}</div><div class="main"><div class="title">{name}</div>'
            f'<div class="sub">{sub}</div></div>{right}</div>')


CALL = ibtn('phone')

D05 = phone(
    nav('9-A', ibtn('chatCircleText'))
    + '<div class="feat" style="margin-top:12px;padding:14px 16px;display:flex;align-items:center;gap:16px">'
    '<div class="ring" style="--p:86;--c1:#10B981;--c2:#34D399;width:64px;height:64px"><div style="width:52px;height:52px">'
    '<div><div class="num" style="font-size:16px;line-height:1">25</div><div class="t-xs">/ 29</div></div></div></div>'
    '<div style="flex:1;min-width:0"><div class="t-xs">Sinf rahbari</div><div class="ct nowrap" style="margin-top:2px">Nazarova Saida</div>'
    '<div class="t-sm" style="margin-top:2px">Yoʻqlama 08:34 da yuborildi</div></div></div>'
    + sec('Kelmadi · 3')
    + '<div class="glass">'
    + kid('TB', 'rose', 'Tursunov Bekzod', 'Sababsiz · onasiga 08:45', CALL)
    + kid('QS', 'warm', 'Qodirov Samandar', 'Sababsiz · ilovasiz oila', CALL)
    + kid('OM', 'teal', 'Olimova Madina', 'Kasallik · onasi yozdi', pill('sky', 'sealCheck', 'Sababli'))
    + '</div>'
    + sec('Kechikdi · 1')
    + '<div class="glass">'
    + kid('SJ', 'teal', 'Sobirov Jahongir', 'Kartasiz · navbatchi qayd etdi', pill('orange', 'clock', '08:41'))
    + '</div>'
    + note('info', 'Belgilashni sinf rahbari yoki admin qiladi', 14),
)

# ─── D06 · «Xabarlar» (rahbar) ─────────────────────────────────────────
def esc(av: str, avc: str, name: str, who: str, hue: str, tlabel: str, text: str, time: str, via: str, unread: bool) -> str:
    row = th2(av, avc, name, who, hue, tlabel, text, time, unread)
    via_html = (f'<div class="t-xs" style="display:flex;gap:5px;align-items:center;margin-top:5px;color:{LINK}">'
                f'{ic("arrowUUpLeft", 13)}{via}</div></div></div>')
    return row[:-12] + via_html if row.endswith('</div></div>') else row


D06 = phone(
    top('Xabarlar', ibtn('megaphone', color=LINK) + ibtn('magnifyingGlass'))
    + '<div class="seg" style="margin-top:16px"><span class="on" style="flex:1.35">Rahbariyatga · 2</span><span>Ota-onalar</span><span>Xodimlar</span></div>'
    + '<div class="glass" style="margin-top:16px">'
    + esc('RG', 'rose', 'Rahimova Gulnora', 'Diyor · 7-A', 'rose', 'Shikoyat', 'Direktor bilan gaplashmoqchiman', '09:40', 'Tosheva M. yubordi', True)
    + esc('DK', 'warm', 'Karimova Dilnoza', 'Aziza · 6-B', 'orange', 'Davomat', 'Xabar nega kech keldi?', 'Kecha', 'Tosheva M. yubordi', False)
    + '</div>'
    + sec('Toʻgʻridan-toʻgʻri · 2')
    + '<div class="glass">'
    + th2('SB', 'teal', 'Sobirov Baxtiyor', 'Jahongir · 9-A', 'slate', 'Karta', 'Karta yoʻqoldi, nima qilamiz?', '08:05', True)
    + th2('AN', '', 'Azizova Nodira', 'Riana · 6-B', 'gold', 'Toʻlov', 'Chekni yubordim', '08:12', False)
    + '</div>',
    rdock('Xabarlar', {'Boshqaruv': (5, False)}),
)

# ─── D07 · Rahbariyatga yuborilgan suhbat ──────────────────────────────
QUICK = ''.join(f'<span class="chip plain" style="height:40px;border-radius:20px;padding:0 16px;font-size:14px">{t}</span>'
                for t in ['Qabulga taklif', 'Koʻrib chiqamiz', 'Rahmat'])


def who_lbl(text: str) -> str:
    return f'<div class="t-xs" style="margin:12px 0 4px 6px">{text}</div>'


D07 = phone(
    '<div class="nav">' + back_btn() + '<div class="av rose sm">RG</div>'
    '<div style="flex:1;min-width:0"><div class="title nowrap" style="font-size:15px;font-weight:600">Rahimova Gulnora</div>'
    f'<div style="display:flex;gap:8px;align-items:center;margin-top:2px"><span class="t-sm">Diyor · 7-A</span>{topic("rose", "Shikoyat")}</div></div>'
    + ibtn('checkCircle', color='#80E4BA') + '</div>'
    f'<div class="glass" style="margin-top:12px;border-radius:18px"><div class="li">{tile("arrowUUpLeft", "blue", "sm")}'
    '<div class="main"><div class="title">Tosheva Malika yubordi</div><div class="sub">09:40 · «Uchrashuv kerak»</div></div></div></div>'
    + who_lbl('Ota-ona · 07:41')
    + '<div class="msg in">Diyorga uy ishi juda koʻp, kechgacha oʻtiradi.</div>'
    + who_lbl('Tosheva M. · ustoz · 08:02')
    + '<div class="msg in" style="background:rgba(125,211,252,.08);box-shadow:inset 0 0 0 1px rgba(125,211,252,.18)">Kuniga 20 daqiqalik topshiriq beraman. Keling, gaplashamiz.</div>'
    + who_lbl('Ota-ona · 09:35')
    + '<div class="msg in">Direktor bilan gaplashmoqchiman.</div>'
    '<div class="actions" style="padding:24px 0 28px">'
    f'<div class="fade-r" style="display:flex;gap:8px;overflow:hidden;padding:0 16px;margin-bottom:12px">{QUICK}</div>'
    '<div style="display:flex;gap:10px;align-items:center;padding:0 16px"><div class="field" style="flex:1;height:52px;border-radius:26px"><span class="ph">Javob…</span></div>'
    f'<div class="btn btn-primary" style="width:52px;height:52px;border-radius:26px;padding:0;flex:none">{ic("paperPlaneRight", 22)}</div></div></div>',
)

# ─── D08 · Maktabga e'lon ──────────────────────────────────────────────
def when(label: str, on: bool) -> str:
    return f'<div style="flex:1;height:48px;border-radius:15px;display:grid;place-items:center;font-size:14px;font-weight:600;white-space:nowrap;{picked(on)}">{label}</div>'


ELON = (
    nav('Yangi eʼlon')
    + sec('Kimga')
    + '<div style="display:flex;gap:8px">' + choice('Butun maktab', '648 oila', True) + choice('Sinflar', 'tanlash', False)
    + choice('Xodimlar', '54 kishi', False) + '</div>'
    + '<div class="ffield focus" style="margin-top:12px;height:auto;align-items:flex-start;padding:12px 16px">'
    + ic('bookOpenText') + '<div style="flex:1"><div class="k">Matn</div><div class="v" style="line-height:1.4">Juma, 4-dekabr — qisqartirilgan kun: darslar 12:30 da tugaydi.</div>'
    '<div class="t-xs" style="text-align:right;margin-top:6px">64 / 1000</div></div></div>'
    + sec('Qachon')
    + '<div style="display:flex;gap:8px">' + when('Hozir', False) + when('Tanaffusda', True) + when('Ertaga 07:30', False) + '</div>'
    + f'<div class="glass" style="margin-top:12px;border-radius:20px"><div class="li">{tile("lightning", "rose", "sm")}'
    '<div class="main"><div class="title">Shoshilinch</div><div class="sub">Sokin soatda ham boradi</div></div><span class="switch off"></span></div></div>'
    + bottom('<div class="btn btn-primary">Yuborish · 648 oila</div>')
)

D08 = phone(ELON)

D09 = phone(
    ELON,
    stepup('Butun maktabga eʼlon',
           info_row('usersFour', 'Kimga', '648 oila · 612 ilovada')
           + info_row('clock', 'Qachon', 'Tanaffusda · 10:55')),
)


# ─── Sahifa ────────────────────────────────────────────────────────────
def build4() -> str:
    a = ''.join([
        '<div class="board" id="R00" style="width:860px"><div class="artboard">' + RBAC + '</div>'
        '<div class="note"><span class="ids">R00 · U52</span><b>Rolga qarab ochilish.</b> Bitta ilova, bitta login. '
        'Server vakolatlarni beradi, ilova mos qobiqni ochadi. Backend: MOBILE token rahbar huquqlarini oladi (hozir 403 MOBILE_NOT_ALLOWED).</div></div>',
        board('D01', 'Tasdiqlash (direktor)', 'U52 · U03', 'E03 bilan bir xil; vakolatlar va rahbar qoidalari koʻrinadi.', D01,
              ['2FA yoqilmagan → «Avval panelda 2FA ni yoqing»', 'Ikkinchi telefon → eskisi chiqariladi']),
        board('D02', 'Rejim', 'U52', 'Avatar → varaq. Ikki vakolatli xodim uchun; bittasi boʻlsa koʻrinmaydi.', D02),
    ])
    b = ''.join([
        board('D03', '«Maktab»', 'U53', 'Hozirgi davomat, diqqat talab 3 ish, tez amallar.', D03,
              ['«Diqqat» boʻsh → «Hammasi joyida» belgisi', 'Internet yoʻq → oxirgi maʼlumot + vaqt']),
        board('D04', '«Davomat»', 'U54', 'Sinflar foiz boʻyicha, eng pasti tepada; yoʻqlama kechiksa — belgi.', D04),
        board('D05', 'Sinf', 'U54', 'Kim yoʻq va nima uchun; ota-onaga bir bosishda qoʻngʻiroq.', D05,
              ['Direktor belgilamaydi — faqat koʻradi va bogʻlanadi']),
    ])
    c = ''.join([
        board('D06', '«Xabarlar»', 'U55 · U16', 'Ustoz «Rahbariyatga» yuborganlar alohida; ota-onalar toʻgʻridan-toʻgʻri ham yozadi.', D06),
        board('D07', 'Suhbat', 'U55', 'Kim yubordi — tepada; ustoz xabari boshqa rangda. ✓ — hal qilindi.', D07,
              ['Javob ustozga ham koʻrinadi']),
        board('D08', 'Eʼlon', 'U56', 'Butun maktab, sinflar yoki xodimlar. Sukut — tanaffusda.', D08,
              ['Shoshilinch — faqat direktor, auditga yoziladi']),
        board('D09', 'Tasdiqlang', 'U62', 'Sezgir amal: barmoq izi yoki PIN.', D09,
              ['Shu varaq: maktab eʼloni, karta bloki, xodimni chiqarish, toʻlov tasdigʻi']),
    ])
    d = ''.join([
        board('D10', '«Boshqaruv»', 'U57–U61', 'School Mode holati tepada; 6 boʻlim; panelga qoladiganlar pastda.', D10),
        board('D11', 'Favqulodda', 'U57', 'Barmoq izi oʻrniga 3 soniya bosib turish — tezlik muhim.', D11,
              ['Yoqilgach: tepada qizil tasma + «Qaytarish»', 'Ota-onalarga xabar — ixtiyoriy']),
        board('D12', 'Xodimlar', 'U58', 'Kim ilovada, kim ulanmagan.', D12),
        board('D13', 'Xodim', 'U58 · U06', 'Haftalik faollik, vakolatlar, ilovadan chiqarish.', D13,
              ['«Vaqtincha toʻxtatish» — sabab bilan, auditda']),
        board('D14', 'Yangi xodim', 'U58', 'Rol + sinf/fan → QR taklif (72 soat, bir martalik).', D14,
              ['Psixolog roli yoʻq — operator beradi']),
        board('D15', 'Kartani bloklash', 'U59', 'Oʻquvchi kartasidan; sabab 1 bosishda.', D15),
        board('D16', 'Toʻlovlar', 'U60', 'Oy holati va ota-ona yuborgan cheklar.', D16,
              ['Summalar faqat rahbarga koʻrinadi']),
        board('D17', 'Hisobotlar', 'U61', 'Hafta/oy/chorak; eʼtibor talab sinflar; kayfiyat — faqat umumiy (≥10 javob).', D17,
              ['Excel — joriy koʻrinish yuklanadi']),
        board('D18', 'Audit', 'U61', 'Telefon va paneldagi har bir amal.', D18),
    ])
    e = board('D19', 'Profil', 'U52 · U41', 'Rejim, xavfsizlik, sozlamalar.', D19)
    return f'''<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Parvoz Ustoz — dizayn · 4-qism (Rahbar)</title>
<link rel="stylesheet" href="kit.css"></head><body><div class="canvas">
<header><h1>Parvoz Ustoz — dizayn kanvasi · 4-qism: Rahbar</h1>
<p>Direktor (va admin) uchun «Rahbar» rejimi. Login bir xil — ilova rolga qarab ochiladi. Uslub 1–3-qismlar bilan bir xil.
Demo: Rahmonov Aziz — 24-maktab direktori, 8-B da matematika ham oʻtadi. Talablar U52–U62 — TZ ga qoʻshiladi.</p>
<div class="legend"><span><span class="badge">1</span>Rolga qarab ochilish</span><span><span class="badge">2</span>«Maktab» va «Davomat»</span>
<span><span class="badge">3</span>«Xabarlar» va eʼlon</span><span><span class="badge">4</span>«Boshqaruv»</span><span><span class="badge">5</span>Profil</span></div></header>
<section class="band"><h2>1 · Rolga qarab ochilish (RBAC)</h2><p>Bitta ilova: Ustoz, Rahbar yoki Darvoza qobigʻi.</p><div class="row">{a}</div></section>
<section class="band"><h2>2 · «Maktab» va «Davomat»</h2><p>Butun maktab bir qarashda, sinfgacha tushish.</p><div class="row">{b}</div></section>
<section class="band"><h2>3 · «Xabarlar» va eʼlon</h2><p>Rahbariyatga yuborilgan suhbatlar va maktab eʼloni.</p><div class="row">{c}</div></section>
<section class="band"><h2>4 · «Boshqaruv»</h2><p>School Mode, favqulodda, xodimlar, kartalar, toʻlovlar, hisobot, audit.</p><div class="row">{d}</div></section>
<section class="band"><h2>5 · Profil</h2><p>Rahbar ↔ Ustoz rejimi va xavfsizlik.</p><div class="row">{e}</div></section>
</div></body></html>'''


if __name__ == '__main__':
    (HERE / 'qism-4.html').write_text(build4(), encoding='utf-8')
    print('qism-4.html yozildi')
