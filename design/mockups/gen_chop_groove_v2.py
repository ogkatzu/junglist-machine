"""Chop & Groove v2: dense tiled 'tracker' layout, one file per colour scheme.

Run: python3 design/mockups/gen_chop_groove_v2.py
Writes design/mockups/v2/<scheme>.html. Imagery: assets/img/amen-art.png (POV-Ray).
"""
import math, random, pathlib

OUT = pathlib.Path(__file__).parent / "v2"
OUT.mkdir(exist_ok=True)

# name, kind (k kick, s snare, h hat, g ghost, c crash)
SLICES = [("KICK","k"),("KICK+HAT","k"),("SNARE","s"),("GHOST","g"),("HAT","h"),("KICK","k"),("SNARE","s"),("GHOST","g"),
          ("KICK","k"),("KICK+HAT","k"),("SNARE","s"),("GHOST","g"),("HAT","h"),("KICK","k"),("CRASH","c"),("SNARE ROLL","s")]
GROOVE = [0,4,2,3, 5,1,6,7, 8,9,2,11, 12,13,6,15,
          0,4,2,3, 5,1,10,7, 8,9,2,2, 12,6,10,15]
MUTED, SELECTED, PLAYHEAD = {21}, 10, 6
TWEAK = {7: "R", 22: "+3", 27: "-2"}

# Each scheme: ground (tile face), line (gaps / app bg), label (tile labels), value (readouts on tiles),
# hi / lo (1px bevel), screen (waveform bg), trace, acc (selection), acctext (text on acc)
SCHEMES = {
 "lilac-486":   dict(title="LILAC 486",   ground="#A7A1F0", line="#2D4BDB", label="#FFFFFF", value="#111133", hi="#CBC7FA", lo="#6E68C8", screen="#000000", trace="#B8F35E", acc="#2D4BDB", acctext="#FFFFFF", shadow="#2D2A7A"),
 "marble-gold": dict(title="MARBLE + GOLD", ground="#D3D3D8", line="#5E5E68", label="#2A2A32", value="#111116", hi="#F2F2F5", lo="#9A9AA4", screen="#0B0B0E", trace="#F2E27A", acc="#C9B53A", acctext="#111116", shadow="#FFFFFF"),
 "sunset-dusk": dict(title="SUNSET DUSK", ground="#3A2440", line="#140A1A", label="#F3D9C9", value="#F2E27A", hi="#57385E", lo="#1E1023", screen="#08040A", trace="#F26A3A", acc="#F26A3A", acctext="#140A1A", shadow="#000000"),
 "tape-brown":  dict(title="TAPE BROWN",  ground="#8E7D64", line="#3B3127", label="#F3EAD8", value="#231C14", hi="#B4A386", lo="#5E5141", screen="#000000", trace="#9EF26C", acc="#D9442A", acctext="#F3EAD8", shadow="#2B231B"),
 "alien-set":   dict(title="ALIEN SET",   ground="#5A2160", line="#12071A", label="#F1E3F3", value="#CDB083", hi="#7D3A84", lo="#2A0E30", screen="#000000", trace="#FFFFFF", acc="#1F2FC8", acctext="#FFFFFF", shadow="#12071A"),
}

PICTO = """<svg width="0" height="0" style="position:absolute"><defs>
<symbol id="p-k" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/></symbol>
<symbol id="p-s" viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="3.4" stroke-linecap="square"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></g></symbol>
<symbol id="p-h" viewBox="0 0 24 24"><path d="M9.5 2h5v7.5H22v5h-7.5V22h-5v-7.5H2v-5h7.5z" fill="currentColor"/></symbol>
<symbol id="p-g" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M5 19L19 5" stroke="currentColor" stroke-width="3.4"/></symbol>
<symbol id="p-c" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></symbol>
<symbol id="up" viewBox="0 0 16 16"><path d="M8 2l6 7H10v5H6V9H2z" fill="currentColor"/></symbol>
<symbol id="dn" viewBox="0 0 16 16"><path d="M8 14L2 7h4V2h4v5h4z" fill="currentColor"/></symbol>
<symbol id="play" viewBox="0 0 16 16"><path d="M3 2l11 6-11 6z" fill="currentColor"/></symbol>
<symbol id="stop" viewBox="0 0 16 16"><path d="M3 3h10v10H3z" fill="currentColor"/></symbol>
</defs></svg>"""

def pg(kind, cls="pg"):
    return f'<svg class="{cls}" aria-hidden="true"><use href="#p-{kind}"/></svg>'

def stepper(label, value, wide=False):
    return (f'<div class="srow"><div class="t lab">{label}</div><div class="t val">{value}</div>'
            f'<button class="t arr" aria-label="{label} up"><svg><use href="#up"/></svg></button>'
            f'<button class="t arr" aria-label="{label} down"><svg><use href="#dn"/></svg></button></div>')

def wave_svg():
    W, H = 1420, 220
    mid = H / 2
    r = random.Random(11)
    seg = []
    n = 1420
    hits = [(0, 1.0), (0.125, .55), (0.25, .95), (0.3125, .4), (0.375, .5), (0.5, 1.0), (0.5625, .45), (0.625, .55),
            (0.6875, .9), (0.75, .5), (0.8125, .45), (0.875, .7), (0.9375, .6)]
    for i in range(n):
        t = i / n
        env = 0.05
        for (p, a) in hits:
            if t >= p:
                env = max(env, a * math.exp(-(t - p) * 38))
        amp = env * (0.35 + 0.65 * r.random()) * (H * 0.47)
        up = amp * (0.6 + 0.4 * r.random())
        dn = amp * (0.6 + 0.4 * r.random())
        seg.append(f"M{i:.0f} {mid-up:.1f}V{mid+dn:.1f}")
    sw = W / 16
    marks = "".join(f'<line x1="{k*sw:.1f}" y1="0" x2="{k*sw:.1f}" y2="{H}" class="mk"/>' for k in range(1, 16))
    nums = "".join(f'<text x="{k*sw+5:.1f}" y="15" class="num{" on" if k == 2 else ""}">{k+1:02d}</text>' for k in range(16))
    sel = f'<rect x="{2*sw:.1f}" y="0" width="{sw:.1f}" height="{H}" class="sel"/>'
    play = f'<line x1="{6.4*sw:.1f}" y1="0" x2="{6.4*sw:.1f}" y2="{H}" class="ph"/>'
    return (f'<svg class="wave" viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label="Amen break waveform in 16 slices">'
            f'{sel}<path class="tr" d="{" ".join(seg)}"/>{marks}{nums}{play}</svg>')

def groove():
    rows = []
    rows.append('<div class="ruler"><div></div>' + "".join(f'<div>{b+1}</div>' for b in range(4)) + '</div>')
    for bar in range(2):
        beats = []
        for beat in range(4):
            cells = []
            for st in range(4):
                i = bar * 16 + beat * 4 + st
                sl = GROOVE[i]
                name, kind = SLICES[sl]
                c = ["cell"]
                if i in MUTED: c.append("mute")
                if i == SELECTED: c.append("on")
                if i == PLAYHEAD: c.append("now")
                tw = f'<i class="tw">{TWEAK[i]}</i>' if i in TWEAK else ""
                cells.append(f'<button class="{" ".join(c)}" aria-label="Step {i+1}: slice {sl+1}, {name.lower()}">{pg(kind)}<b>{sl+1:02d}</b>{tw}</button>')
            beats.append(f'<div class="beat">{"".join(cells)}</div>')
        rows.append(f'<div class="brow"><div class="t lab bar">BAR {bar+1}</div>{"".join(beats)}</div>')
    return "".join(rows)

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden;background:var(--line);color:var(--value);font-family:'Michroma',sans-serif}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.m{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
.app{display:grid;grid-template-rows:198px 40px 1fr 196px 56px;gap:4px;padding:4px;height:900px}
/* tile = bevelled hardware-ish cell */
.t{background:var(--ground);box-shadow:inset 1px 1px 0 var(--hi),inset -1px -1px 0 var(--lo);display:flex;align-items:center;justify-content:center;min-width:0}
.lab{color:var(--label);font-size:13px;letter-spacing:.12em;text-shadow:1px 1px 0 var(--shadow);white-space:nowrap}
.val{color:var(--value);font:500 19px 'IBM Plex Mono',monospace;letter-spacing:.02em}
.arr{color:var(--value)}.arr svg{width:16px;height:16px}
.t:active{box-shadow:inset -1px -1px 0 var(--hi),inset 1px 1px 0 var(--lo)}
/* top band */
.top{display:grid;grid-template-columns:600px 1fr;gap:4px}
.steps{display:grid;grid-template-rows:repeat(5,1fr);gap:4px}
.srow{display:grid;grid-template-columns:186px 1fr 56px 56px;gap:4px}
.srow .lab{justify-content:flex-end;padding-right:16px}
.banner{display:grid;grid-template-rows:1fr 38px;gap:4px}
.art{position:relative;overflow:hidden;background:#000;box-shadow:inset 1px 1px 0 var(--hi),inset -1px -1px 0 var(--lo)}
.art img{position:absolute;inset:-60% 0 auto 0;width:100%;image-rendering:pixelated}
.logo{position:absolute;left:26px;bottom:18px;font-size:44px;line-height:.95;letter-spacing:.08em;color:#fff;text-shadow:1px 1px 0 #000}
.logo small{display:block;font-size:13px;letter-spacing:.42em;margin-top:10px}
.bpm{position:absolute;right:20px;top:16px;background:#000;color:var(--trace);font:500 30px 'IBM Plex Mono',monospace;padding:6px 12px 4px;border:1px solid var(--trace)}
.bpm small{font-size:12px;margin-left:6px}
.strip{display:grid;grid-template-columns:1fr auto;gap:4px}.strip .t{justify-content:space-between;padding:0 16px;font-size:11px}
/* name bar */
.namebar{display:grid;grid-template-columns:1fr 150px repeat(4,72px) 170px;gap:4px}
.namebar .lab{justify-content:flex-start;padding-left:16px;gap:14px}
.namebar .lab .m{color:var(--value);text-shadow:none;font-size:15px;letter-spacing:.04em}
.opt{font-size:12px;color:var(--value)}
.opt.on,.st.on{background:var(--acc);color:var(--acctext);box-shadow:inset 1px 1px 0 rgba(255,255,255,.35),inset -1px -1px 0 rgba(0,0,0,.4)}
/* screen */
.screenwrap{display:grid;grid-template-rows:1fr 12px;gap:4px;min-height:0}
.screen{background:var(--screen);box-shadow:inset 2px 2px 0 var(--lo),inset -2px -2px 0 var(--hi);padding:6px;min-height:0}
.wave{width:100%;height:100%;display:block}
.wave .tr{stroke:var(--trace);stroke-width:1.1;fill:none}
.wave .mk{stroke:var(--trace);stroke-opacity:.28;stroke-dasharray:3 4}
.wave .num{fill:var(--trace);fill-opacity:.7;font:500 12px 'IBM Plex Mono',monospace}
.wave .num.on{fill:#fff;fill-opacity:1}
.wave .sel{fill:var(--trace);fill-opacity:.22}
.wave .ph{stroke:#fff;stroke-width:2}
.pos{background:var(--screen);position:relative;box-shadow:inset 1px 1px 0 var(--lo)}
.pos i{position:absolute;left:0;top:2px;bottom:2px;width:40%;background:var(--trace)}
/* groove */
.gwrap{display:grid;grid-template-columns:186px 1fr;gap:4px}
.gside{display:grid;grid-template-rows:repeat(4,1fr) 1.4fr;gap:4px}
.pats{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.gside .opt,.gside .lab{font-size:11px}
.grid{display:grid;grid-template-rows:22px 1fr 1fr;gap:4px}
.ruler,.brow{display:grid;grid-template-columns:92px repeat(4,1fr);gap:4px}
.ruler div{color:var(--label);font:500 12px 'IBM Plex Mono',monospace;padding-left:6px;display:flex;align-items:center;border-left:2px solid var(--label)}
.ruler div:first-child{border:0}
.bar{font-size:11px}
.beat{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
.cell{position:relative;background:var(--ground);box-shadow:inset 1px 1px 0 var(--hi),inset -1px -1px 0 var(--lo);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:var(--value)}
.cell .pg{width:13px;height:13px}
.cell b{font:500 15px 'IBM Plex Mono',monospace}
.cell.on{background:var(--acc);color:var(--acctext)}
.cell.now{outline:2px solid var(--trace);outline-offset:-4px}
.cell.mute{background:repeating-linear-gradient(135deg,var(--ground) 0 5px,var(--lo) 5px 10px);color:var(--lo)}
.tw{position:absolute;top:3px;right:4px;font:500 9px 'IBM Plex Mono',monospace;font-style:normal}
/* bottom */
.bottom{display:grid;grid-template-columns:150px 110px 110px 140px repeat(7,1fr);gap:4px}
.bottom .t{font-size:11px;letter-spacing:.1em;gap:10px}
.bottom svg{width:14px;height:14px}
.play{background:var(--acc);color:var(--acctext);font-size:13px!important}
.st{flex-direction:column;gap:3px!important;color:var(--label);text-shadow:1px 1px 0 var(--shadow)}
.st .m{font-size:10px;text-shadow:none;opacity:.8}
.st.on{text-shadow:none}
.key{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;padding:0 14px;justify-content:stretch;font:500 11px 'IBM Plex Mono',monospace;color:var(--label)}
.key span{display:flex;align-items:center;gap:5px}.key svg{width:11px;height:11px}
"""

STAGES = ["CHOP+GROOVE", "BASS", "PADS", "VOCALS", "EFFECTS", "ARRANGE", "EXPORT"]

def page(key, s):
    vars_ = ";".join(f"--{k}:{v}" for k, v in s.items() if k != "title")
    stages = "".join(f'<button class="t st{" on" if i == 0 else ""}"><span class="m">{i+1:02d}</span>{n}</button>' for i, n in enumerate(STAGES))
    legend = "".join(f'<span>{pg(k)}{n}</span>' for k, n in [("k","KICK"),("s","SNARE"),("h","HAT"),("g","GHOST")])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Junglist Machine · {s['title']}</title>
<link href="https://fonts.googleapis.com/css2?family=Michroma&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>:root{{{vars_}}}{CSS}</style></head><body>{PICTO}
<div class="app">
 <section class="top">
  <div class="steps">
   {stepper("SLICE", "03 · SNARE")}
   {stepper("PITCH", "+0 ST")}
   {stepper("VOLUME", "90 %")}
   {stepper("LENGTH", "FULL")}
   {stepper("BACKWARDS", "OFF")}
  </div>
  <div class="banner">
   <div class="art"><img src="../../../assets/img/amen-art.png" alt="">
     <div class="logo">JUNGLIST<br>MACHINE<small>CHOP + GROOVE</small></div>
     <div class="bpm">170.0<small>BPM</small></div></div>
   <div class="strip"><div class="t lab"><span>JM V0.1</span><span class="m" style="text-shadow:none;color:var(--value)">SUNDAY ROLLER · AUTOSAVED</span></div></div>
  </div>
 </section>
 <section class="namebar">
  <div class="t lab">BREAK:<span class="m">AMEN · 4 BARS · ORIGINAL 136.6 BPM</span></div>
  <div class="t lab" style="justify-content:center;padding:0">CHOP INTO</div>
  <button class="t opt">8</button><button class="t opt on">16</button><button class="t opt">32</button><button class="t opt">HITS</button>
  <button class="t lab">LOAD BREAK</button>
 </section>
 <section class="screenwrap"><div class="screen">{wave_svg()}</div><div class="pos"><i></i></div></section>
 <section class="gwrap">
  <div class="gside">
   <div class="t lab">GROOVE</div>
   <div class="pats"><button class="t opt on">A</button><button class="t opt">B</button><button class="t opt">C</button></div>
   <div class="pats"><button class="t opt">1 BAR</button><button class="t opt on">2</button><button class="t opt">4</button></div>
   <button class="t lab">VARY</button>
   <div class="t key">{legend}</div>
  </div>
  <div class="grid">{groove()}</div>
 </section>
 <section class="bottom">
  <button class="t play"><svg><use href="#play"/></svg>PLAY</button>
  <button class="t lab"><svg><use href="#stop"/></svg>STOP</button>
  <button class="t lab">UNDO</button>
  <button class="t lab">HEAR SLICE</button>
  {stages}
 </section>
</div></body></html>"""

for key, s in SCHEMES.items():
    (OUT / f"{key}.html").write_text(page(key, s))
print("wrote", len(SCHEMES), "schemes to", OUT)
