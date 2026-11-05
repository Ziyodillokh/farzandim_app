# Parvoz Growth kit v5 — component snippets (source-template syntax)

All classes below live in `shared.css` (injected by `/*@SHARED@*/`). Copy these patterns; do not invent
new colors, radii or shadows. Icons: `<ic n="phosphorName" s="SIZE" o="BACK-OPACITY" st="css"></ic>`
(o="0" = line only; default back layer .32). Inline `style` is fine for layout (flex/grid/gap/size).
Reference implementation of the whole look: `Main.html` (B01 · Bugun). Read it first.

## 1. Full skeleton — sub-page (contextual back, no tab bar)

```html
<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<title>Fanning bilim xaritasi</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&family=Unbounded:wght@500;600;700&display=swap" rel="stylesheet">
<style>
/*@SHARED@*/
/* screen-specific classes here, using kit tokens only */
</style>
</helmet>
<div class="app" style="width: 390px; height: 844px">
  <!--@BG:blue@-->
  <main class="scr">
    <header class="top">
      <a href="U01.dc.html" class="ghost iconbtn" aria-label="Orqaga"><ic n="caretLeft" s="20" o="0"></ic></a>
      <div class="top-t"><h1>Matematika</h1><p>6-sinf · 30 ta mavzu</p></div>
    </header>
    <!-- blocks, 14px apart (the .scr gap) -->
  </main>
  <div class="dock">
    <a href="U03.dc.html" class="btn btn-lg">Mavzuni ochish <ic n="arrowRight" s="19" o="0"></ic></a>
  </div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
  renderVals() {
    return {};
  }
}
</script>
</body>
</html>
```

Close button instead of back (tests, full-screen actions): `<a href="U07.dc.html" class="ghost iconbtn" aria-label="Yopish"><ic n="x" s="19" o="0"></ic></a>`.
Trailing header action: another `ghost iconbtn` after `.top-t` (e.g. `magnifyingGlass`, `gear`, `info`).

## 2. Tab root (B01, U01, M01, I01 only)

```html
<main class="scr">
  <header class="top">
    <div class="top-t"><h1 class="h1" style="font-size: 24px">Oʻqish</h1><p>6-sinf · 6 ta fan</p></div>
    <button type="button" class="ghost iconbtn" aria-label="Qidirish"><ic n="magnifyingGlass" s="20" o=".3"></ic></button>
  </header>
  ...
</main>
<div style="position: absolute; left: 0; bottom: 0">
  <dc-import name="TabBar" active="oqish" hint-size="390px,104px"></dc-import>
</div>
```
`active` values: bugun · oqish · maktab · men. (For `.top-t h1` on tab roots override to 24px as shown.)
B03 (grades 1–4 home) passes its own home: `<dc-import name="TabBar" active="bugun" home="B03.dc.html" hint-size="390px,104px"></dc-import>`.
Icon names: `grep -i <word> icon_names.txt` (1510 Phosphor names, camelCase).

## 3. Section label + action

```html
<section class="sec" aria-labelledby="s1">
  <div class="sec-h"><h2 id="s1">Fanlar</h2><a class="act" href="U02.dc.html">Bilim xaritasi</a></div>
  ...
</section>
```

## 4. Glass card with tile, text, chip (the workhorse)

```html
<a href="M03.dc.html" class="g card" style="flex-direction: row; align-items: center; gap: 12px; padding: 14px; text-decoration: none; color: #EDF2FF">
  <span class="t t-blue" style="width: 44px; height: 44px"><ic n="mathOperations" s="24" o=".26"></ic></span>
  <span style="flex-grow: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0">
    <span style="font-size: 15px; font-weight: 700">Foizlar: 10 ta misol</span>
    <span class="cap">Matematika · Nigora Rahimova</span>
  </span>
  <span class="chip c-warn">Bugun 16:00</span>
</a>
```
Featured card (the ONE focal block of a screen): add `feat` → `class="g feat card"`.
Soft hue glow inside a card: put `class="t-gold"` (any hue) on the card + `overflow: hidden`, then first child
`<span class="glow" aria-hidden="true" style="left: -50px; top: -60px; width: 170px; height: 170px; background: radial-gradient(circle, rgba(245, 158, 11, 0.18), rgba(245, 158, 11, 0) 70%)"></span>`.

Hue tiles: `t-blue t-green t-orange t-rose t-gold t-teal t-sky t-slate`. Sizes 34/40/44/46/48; big illustration tile 88–96 (radius 28) with 44–48 icon.
Subjects (fixed): Matematika `t-blue mathOperations o=".26"` · Ona tili `t-green textAa` · Ingliz tili `t-orange globeHemisphereWest` · Rus tili `t-rose translate` · Tarix `t-gold scroll` · Biologiya `t-teal plant` · Fizika `t-sky atom` · Atrof-olam `t-teal tree` · Kutubxona `t-sky books`.

## 5. Grouped list

```html
<ul class="g list" aria-label="Bildirishnomalar">
  <li class="li">
    <span class="t t-blue" style="width: 40px; height: 40px"><ic n="clipboardText" s="22"></ic></span>
    <span class="li-t"><b>Foizlar: 10 ta misol</b><small>Uy vazifasi · Matematika · 08:40</small></span>
    <span class="chip c-info">Yangi</span>
  </li>
  <li><a class="li" href="M06.dc.html"> ... <span class="chev"><ic n="caretRight" s="18" o="0"></ic></span></a></li>
</ul>
```
(Whole-row links: put `class="li"` on the `<a>` inside the `<li>`; keep the divider on the li via inline border if needed.)

## 6. Bottom dock (primary actions sit here; content must end above it)

```html
<div class="dock">
  <a href="A02.dc.html" class="btn btn-lg">Boshlash <ic n="arrowRight" s="19" o="0"></ic></a>
  <a href="B01-or-other.dc.html" class="ghost btn2">Keyinroq</a>
</div>
```
Disabled primary: `<button type="button" class="btn btn-lg" disabled>Javobni tanla</button>`.
Side-by-side: `<div class="dock-row"><a class="ghost btn2" ...>Oʻzgartirish</a><a class="btn btn-lg" ...>Saqlash</a></div>`.
SOS button: `class="btn-sos"` (only on SOS surfaces).
Text action: `<a class="link" href="A03.dc.html">Kira olmayapman</a>`.

## 7. Form fields

```html
<div class="field">
  <label class="fl" for="login">Login</label>
  <input id="login" class="inp" type="text" autocomplete="username" placeholder="Maktab bergan login">
</div>
<div class="field">
  <label class="fl" for="pw">Parol</label>
  <div class="inp-wrap">
    <input id="pw" class="inp" type="password" value="parolim1" autocomplete="current-password">
    <button type="button" class="iconbtn" aria-label="Parolni koʻrsatish"><ic n="eye" s="20" o=".3"></ic></button>
  </div>
  <p class="ferr"><ic n="warningCircle" s="16" o=".3"></ic>Login yoki parol notoʻgʻri.</p>   <!-- error state only -->
</div>
<textarea class="inp" aria-label="Izoh" placeholder="Nima xato ekanini yoz…"></textarea>
<p class="hint">Login va parolni maktab yoki ota-onang beradi.</p>
```
Error input: add class `err`. Focused input: class `focus`.

## 8. Six-digit code

```html
<div class="otp" role="group" aria-label="6 xonali kod">
  <input aria-label="1-raqam" inputmode="numeric" maxlength="1" value="0">
  <input aria-label="2-raqam" inputmode="numeric" maxlength="1" value="4">
  <input aria-label="3-raqam" inputmode="numeric" maxlength="1" value="7" >
  <input aria-label="4-raqam" inputmode="numeric" maxlength="1" class="focus">
  <input aria-label="5-raqam" inputmode="numeric" maxlength="1">
  <input aria-label="6-raqam" inputmode="numeric" maxlength="1">
</div>
```

## 9. Segmented control / filter tabs

```html
<div class="segc" role="tablist" aria-label="Tur">
  <button type="button" role="tab" aria-selected="true">Mashq</button>
  <button type="button" role="tab" aria-selected="false">Olimpiada</button>
  <button type="button" role="tab" aria-selected="false">Baholash</button>
</div>
```

## 10. Switch row

```html
<div class="li" style="border-bottom: 0">
  <span class="t t-sky" style="width: 40px; height: 40px"><ic n="speakerHigh" s="22"></ic></span>
  <span class="li-t" id="sw1"><b>Ovozli oʻqish</b><small>Savollarni ovoz bilan oʻqib beradi</small></span>
  <button type="button" class="sw" role="switch" aria-checked="true" aria-labelledby="sw1"></button>
</div>
```

## 11. Selectable options (interactive — selection lives in state)

```html
<div role="radiogroup" aria-labelledby="q" style="display: flex; flex-direction: column; gap: 10px">
  <sc-for list="{{opts}}" as="o" hint-placeholder-count="3">
    <button type="button" role="radio" class="opt" aria-checked="{{o.checked}}" onClick="{{o.pick}}">
      <span class="t {{o.hue}}" style="width: 40px; height: 40px">…icon…</span>   <!-- optional -->
      <span style="flex-grow: 1">{{o.label}}</span>
      <span class="radio" aria-hidden="true"></span>
    </button>
  </sc-for>
</div>
```
```js
class Component extends DCLogic {
  constructor(props) { super(props); this.state = { sel: null }; }
  renderVals() {
    const sel = this.state ? this.state.sel : null;
    const labels = ['Xotirjam', 'Turlicha', 'Bezovta'];
    const opts = labels.map((label, i) => ({
      label, checked: sel === i ? 'true' : 'false', pick: () => this.setState({ sel: i }),
    }));
    return { opts, has: sel !== null, none: sel === null };
  }
}
```
Pair with `<sc-if value="{{has}}" hint-placeholder-val="{{false}}">…enabled button…</sc-if>` and
`<sc-if value="{{none}}" hint-placeholder-val="{{true}}">…disabled button…</sc-if>`.
NOTE: icons inside `<sc-for>` are static markup (same for every item). For per-item icons, don't loop:
write the items out by hand and keep the interactive state on a simple index.

## 12. Chips (status = text + icon, never color only)

`chip c-ok` Tasdiqlandi · `chip c-warn` Kutilmoqda · `chip c-info` Yangi/Navbatda · `chip c-neu` Shanba · `chip c-sos` Shoshilinch.
With icon: `<span class="chip c-ok"><ic n="checkCircle" s="14" o=".35"></ic>Tasdiqlandi</span>`.

## 13. Notice / explanation box

```html
<p class="note note-info" style="margin: 0"><ic n="info" s="18" o=".3" st="color: #A9C4FF"></ic>Javoblaring ismingga bogʻlanmaydi.</p>
```
Variants: `note` (neutral) `note-info` `note-warn` `note-ok` `note-sos`.

## 14. Status steps (receipts, verification, delivery)

```html
<ol class="steps">
  <li class="step done"><span class="dot"><ic n="check" s="15" o="0"></ic></span><span class="step-t"><b>Murojaat qabul qilindi</b><small>09:41</small></span></li>
  <li class="step now"><span class="dot"><ic n="hourglassMedium" s="15" o=".3"></ic></span><span class="step-t"><b>Psixolog hali ochmagan</b><small>Ish vaqti: 09:00–17:00</small></span></li>
  <li class="step"><span class="dot"><ic n="chatCircle" s="15" o=".3"></ic></span><span class="step-t"><b>Javob</b><small>Hali yoʻq</small></span></li>
</ol>
```
`step.warn` for failed/unsent. Timestamps only for events that actually happened.

## 15. Sheet over a dimmed screen (confirmation dialogs)

```html
<div class="scrim" aria-hidden="true"></div>
<section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t">
  <span class="grab" aria-hidden="true"></span>
  <h2 id="sh-t" class="h2">Mashqni toʻxtatasanmi?</h2>
  <p class="body">Javoblaring saqlanadi.</p>
  <a class="btn btn-lg" href="U04.dc.html">Davom ettirish</a>
  <a class="ghost btn2" href="U01.dc.html">Saqlash va chiqish</a>
</section>
```
Draw the underlying screen first (simplified), then the scrim + sheet on top.

## 16. Chat

```html
<div style="display: flex; flex-direction: column; gap: 8px">
  <div class="bub them">Salom! Seni tinglashga tayyorman.</div>
  <span class="meta" style="align-self: flex-start">Dilnoza opa · 10:24</span>
  <div class="bub me">Rahmat, opa.</div>
  <span class="meta" style="align-self: flex-end">Yetkazildi · 10:26</span>
</div>
```

## 17. Progress

- Bar: `<div class="pbar" role="progressbar" aria-label="Haftalik maqsad" aria-valuemin="0" aria-valuemax="3" aria-valuenow="1"><span style="width: 33%"></span></div>`
- Segments: `<div class="segs" role="progressbar" aria-label="Savollar" aria-valuemin="0" aria-valuemax="10" aria-valuenow="4"><i class="ok"></i><i class="ok"></i><i class="warn"></i><i class="now"></i><i></i>…</div>`
- Ring: copy the 84px ring SVG from Main.html (circumference 2πr; dasharray "<filled> <circ>").

## 18. Avatars, brand, illustrations

- Avatar: `<span class="av t t-rose" aria-hidden="true">N</span>` (tile tint + initial).
- Brand app mark: `<!--@LOGO:56@-->`; wing only (for a glowing orb on welcome screens): `<!--@WING:72@-->`.
- Illustrative empty/hero visual: a big tile `class="t t-sky" style="width: 96px; height: 96px; border-radius: 28px"` with a 48px icon. Keep illustrations few and purposeful.
- Nonfunctional QR: draw a stylized 21×21 grid of small rounded squares inside an inline `<svg role="img" aria-label="Namunaviy QR-kod">` (white on dark tile), clearly decorative.

## 19. Type helpers

`.h1` 24 Unbounded (tab roots) · `.top-t h1` 19 Unbounded (sub-pages) · `.h2` 20 Unbounded (focal headings, sheets) ·
`.h3` 17 Onest 700 (card headings) · `.body` 15 · `.cap` 12.5 grey · `.lb` 11 uppercase label · `.d` Unbounded numerals.
Text colors (all pass 4.5:1 on the dark glass): #EDF2FF primary · #D6DEF0 body · #C3CDE6 · #B4C0DA · #97A5C4 secondary · #8592B2 only ≥ 12px.
Accent text: #A9C4FF (links), #BFF3DB/#8BE8C0 (ok), #FFE3A3/#FFD27A (warn), #FFC2CD (error), #92DAFF (info).
