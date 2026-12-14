"""Chop & Groove v3: drum-machine front panel, Alien Set palette.

Run: python3 design/mockups/gen_chop_groove_v3.py  ->  design/mockups/v3/chop-groove.html
Imagery: assets/img/amen-art.png (POV-Ray render, design/scenes/amen-art.pov).
"""
import math, random, pathlib

OUT = pathlib.Path(__file__).parent / "v3"
OUT.mkdir(exist_ok=True)

SLICES = [("KICK","k"),("KICK+HAT","k"),("SNARE","s"),("GHOST","g"),("HAT","h"),("KICK","k"),("SNARE","s"),("GHOST","g"),
          ("KICK","k"),("KICK+HAT","k"),("SNARE","s"),("GHOST","g"),("HAT","h"),("KICK","k"),("CRASH","c"),("SNARE ROLL","s")]
GROOVE = [0,4,2,3, 5,1,6,7, 8,9,2,11, 12,13,6,15,
          0,4,2,3, 5,1,10,7, 8,9,2,2, 12,6,10,15]
MUTED, SELECTED, PLAYHEAD = {21}, 10, 6
TWEAK = {7: "REV", 22: "+3", 27: "-2"}
STAGES = ["CHOP+GROOVE", "BASS", "PADS", "VOCALS", "EFFECTS", "ARRANGE", "EXPORT"]

# ---------- 7-segment LED ----------
#  segments: a top, b top-right, c bottom-right, d bottom, e bottom-left, f top-left, g middle
SEG = {"0":"abcdef","1":"bc","2":"abged","3":"abgcd","4":"fgbc","5":"afgcd","6":"afgedc","7":"abc",
       "8":"abcdefg","9":"abcdfg","-":"g","+":"g"," ":"", "F":"aefg","U":"bcdef","L":"def","O":"abcdef","N":"ceg"}
def led(text, h=40, cls="led"):
    """7-segment LED readout (DSEG7 Classic): lit digits over dim unlit segments."""
    ghost = "".join("." if c == "." else ("!" if c in "+-" else "8") for c in text)
    return (f'<span class="{cls}" style="font-size:{h}px" aria-label="{text}">'
            f'<span class="ghost" aria-hidden="true">{ghost}</span><span class="lit">{text}</span></span>')

PICTO = """<svg width="0" height="0" style="position:absolute"><defs>
<symbol id="p-k" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/></symbol>
<symbol id="p-s" viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="3.4" stroke-linecap="square"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></g></symbol>
<symbol id="p-h" viewBox="0 0 24 24"><path d="M9.5 2h5v7.5H22v5h-7.5V22h-5v-7.5H2v-5h7.5z" fill="currentColor"/></symbol>
<symbol id="p-g" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M5 19L19 5" stroke="currentColor" stroke-width="3.4"/></symbol>
<symbol id="p-c" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></symbol>
</defs></svg>"""
def pg(kind, size=14):
    return f'<svg width="{size}" height="{size}" aria-hidden="true"><use href="#p-{kind}"/></svg>'

def key(label="", cls="", led_on=None, under=None, big=False):
    l = "" if led_on is None else f'<i class="lamp{" lit" if led_on else ""}"></i>'
    u = f'<span class="under">{under}</span>' if under else ""
    return f'<div class="kwrap {cls}">{l}<button class="key{" big" if big else ""}" aria-label="{label or under}"><span class="cap">{label}</span></button>{u}</div>'

def wave():
    W, H = 900, 200
    mid = H / 2
    r = random.Random(11)
    hits = [(0,1.0),(0.125,.55),(0.25,.95),(0.3125,.4),(0.375,.5),(0.5,1.0),(0.5625,.45),(0.625,.55),
            (0.6875,.9),(0.75,.5),(0.8125,.45),(0.875,.7),(0.9375,.6)]
    seg = []
    for i in range(W):
        tt = i / W
        env = 0.05
        for p, a in hits:
            if tt >= p: env = max(env, a * math.exp(-(tt - p) * 38))
        amp = env * (0.35 + 0.65 * r.random()) * (H * 0.44)
        seg.append(f"M{i} {mid-amp*(0.6+0.4*r.random()):.1f}V{mid+amp*(0.6+0.4*r.random()):.1f}")
    sw = W / 16
    marks = "".join(f'<line x1="{k*sw:.1f}" y1="18" x2="{k*sw:.1f}" y2="{H}" class="mk"/>' for k in range(1, 16))
    nums = "".join(f'<text x="{k*sw+sw/2:.1f}" y="12" class="num{" on" if k == 2 else ""}">{k+1:02d}</text>' for k in range(16))
    return (f'<svg class="wave" viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label="Amen break waveform in 16 slices">'
            f'<rect x="{2*sw:.1f}" y="18" width="{sw:.1f}" height="{H-18}" class="sel"/>'
            f'<path class="tr" d="{" ".join(seg)}"/>{marks}{nums}'
            f'<line x1="{6.4*sw:.1f}" y1="18" x2="{6.4*sw:.1f}" y2="{H}" class="ph"/></svg>')

def fader(label, ro, pos):
    """pos 0..1 from bottom"""
    ticks = "".join(f'<i style="bottom:{k*10}%"></i>' for k in range(11))
    return (f'<div class="fader"><div class="ro">{led(ro, 22, "led sm")}</div>'
            f'<div class="ftrack"><div class="fscale l">{ticks}</div><div class="slot"></div>'
            f'<div class="fcap" style="bottom:calc({pos*100:.0f}% - 14px)"></div><div class="fscale r">{ticks}</div></div>'
            f'<span class="flab">{label}</span></div>')

def lane():
    """two-bar overview strip, like the printed track lines on a drum machine"""
    out = []
    for bar in range(2):
        cells = []
        for st in range(16):
            i = bar * 16 + st
            _, kind = SLICES[GROOVE[i]]
            c = "on" if i == SELECTED else ("mute" if i in MUTED else "")
            cells.append(f'<span class="{c}">{pg(kind, 9)}</span>')
        out.append(f'<div class="lrow{" cur" if bar == 0 else ""}"><b>{bar+1}</b>{"".join(cells)}</div>')
    return "".join(out)

def steps(bar=0):
    out = []
    for st in range(16):
        i = bar * 16 + st
        sl = GROOVE[i]
        name, kind = SLICES[sl]
        c = ["step"]
        if i == SELECTED: c.append("sel")
        if i in MUTED: c.append("mute")
        lit = i == PLAYHEAD
        tw = f'<em>{TWEAK[i]}</em>' if i in TWEAK else ""
        out.append(f'<div class="{" ".join(c)}"><i class="lamp{" lit" if lit else ""}"></i>'
                   f'<div class="tagd">{pg(kind, 12)}<b>{sl+1:02d}</b>{tw}</div>'
                   f'<button class="key" aria-label="Step {st+1}: slice {sl+1}, {name.lower()}"><span class="cap"></span></button>'
                   f'<span class="sn">{st+1}</span></div>')
    return "".join(out)

CSS = """
:root{
 --chassis:#5A2160; --chassis-hi:#7A3A82; --chassis-lo:#35103A;
 --well:#12071A; --label:#F1E3F3; --dim:#C9A9CE;
 --strip:#1F2FC8; --strip-text:#F1E3F3;
 --cap:#CDB083; --cap-hi:#E8D3AE; --cap-lo:#8F7550; --cap-lip:#6B5636;
 --cap-sel:#1F2FC8; --cap-sel-hi:#4A5AE8; --cap-sel-lo:#121C80;
 --silk:#D9BF8C; --led-on:#FF4A2E; --led-off:#3A0F14; --screen:#000; --trace:#FFFFFF;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden;background:var(--well);font-family:'Michroma',sans-serif;color:var(--label)}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.mono{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
.chassis{position:absolute;inset:10px;border-radius:2px;
  background:repeating-linear-gradient(0deg,rgba(255,255,255,.028) 0 1px,transparent 1px 3px),
    linear-gradient(180deg,#7B3383 0%,#5E2264 34%,#4E1A55 70%,#3F1346 100%);
  box-shadow:inset 2px 2px 0 var(--chassis-hi),inset -2px -2px 0 var(--chassis-lo);padding:14px 22px 16px;
  display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:60px 306px 100px 1fr;gap:14px}
/* raised / recessed */
.raised{box-shadow:inset 2px 2px 0 var(--chassis-hi),inset -2px -2px 0 var(--chassis-lo)}
.recess{background:var(--well);box-shadow:inset 2px 2px 0 #000,inset -2px -2px 0 var(--chassis-hi)}
/* labels */
.lab{font-size:11px;letter-spacing:.16em;text-shadow:1px 1px 0 var(--chassis-lo);white-space:nowrap}
.strip{display:flex;align-items:center;gap:12px;height:18px;color:var(--silk);font-size:10px;letter-spacing:.26em;white-space:nowrap}
.strip::before,.strip::after{content:'';flex:1;height:7px;margin-top:7px;border-top:1px solid var(--silk)}
.strip::before{border-left:1px solid var(--silk)}.strip::after{border-right:1px solid var(--silk)}
.beats .strip::before,.beats .strip::after{margin-top:-7px;border-top:0;border-bottom:1px solid var(--silk)}
.plate{background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(0,0,0,.10));padding:10px 12px;
  box-shadow:inset 1px 1px 0 rgba(255,255,255,.16),inset -1px -1px 0 rgba(0,0,0,.45),0 2px 0 rgba(0,0,0,.35)}
.screw{position:absolute;width:12px;height:12px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#e6e6ee,#8a8a96 60%,#4a4a54);box-shadow:1px 1px 0 rgba(0,0,0,.5)}
.screw::after{content:'';position:absolute;left:2px;right:2px;top:5px;height:2px;background:#3a3a44;transform:rotate(var(--r,35deg))}
.sect{display:flex;align-items:center;gap:10px;font-size:10px;letter-spacing:.24em;color:var(--silk);white-space:nowrap}
.sect::before,.sect::after{content:'';flex:1;height:1px;background:var(--silk);opacity:.8}
/* brand */
.brand{display:flex;align-items:center;padding-bottom:2px;gap:22px;border-bottom:1px solid var(--chassis-lo);box-shadow:0 1px 0 var(--chassis-hi)}
.wm{position:relative;white-space:nowrap;font-size:21px;letter-spacing:.2em;color:#22102a;padding:9px 40px 8px;
  background:linear-gradient(180deg,#fbfbfe 0%,#d2d2dc 42%,#9c9cab 52%,#c9c9d4 78%,#e9e9f0 100%);
  box-shadow:inset 1px 1px 0 #fff,inset -1px -1px 0 #5c5c68,0 0 0 2px #2a0c30,0 4px 0 2px #1c0820;
  text-shadow:0 1px 0 rgba(255,255,255,.7)}
.wm .screw{top:50%;margin-top:-6px;width:10px;height:10px}.wm .screw::after{top:4px}
.wm .screw.l{left:13px}.wm .screw.r{right:13px}
.model{display:flex;align-items:baseline;gap:14px}
.model b{padding:4px 12px 3px;color:#1f140a;background:linear-gradient(180deg,#efe0bf,#CDB083 55%,#a88d5e);box-shadow:inset 1px 1px 0 #fff3d6,inset -1px -1px 0 #6b5636,0 0 0 2px #2a0c30,0 3px 0 2px #1c0820;text-shadow:0 1px 0 rgba(255,255,255,.5)!important}
.stages{margin-left:auto;display:flex;gap:6px;align-items:flex-end;padding-bottom:4px}
.stages .kwrap{gap:4px}
.kwrap.stage.cur .cap{background:linear-gradient(var(--cap-sel-hi),var(--cap-sel) 40%,var(--cap-sel-lo));box-shadow:inset 2px 2px 0 var(--cap-sel-hi),inset -2px -2px 0 var(--cap-sel-lo),0 4px 0 #0a1050}
.model .lab{color:#9fb0ff;letter-spacing:.3em}
.model b{white-space:nowrap;font-size:16px;letter-spacing:.12em;font-weight:400}
.proj{white-space:nowrap;font:500 12px 'IBM Plex Mono',monospace;color:var(--dim);letter-spacing:.06em}
/* keys */
.kwrap{display:flex;flex-direction:column;align-items:center;gap:6px}
.lamp{display:block;width:12px;height:7px;background:var(--led-off);box-shadow:inset 1px 1px 0 #000}
.lamp.lit{background:var(--led-on);box-shadow:inset 1px 1px 0 #ffb4a6}
.key{display:block;padding:3px;background:var(--well);box-shadow:inset 1px 1px 0 #000,1px 1px 0 var(--chassis-hi)}
.key .cap{display:flex;align-items:center;justify-content:center;min-width:44px;height:30px;padding:0 10px;
  background:linear-gradient(var(--cap-hi),var(--cap) 30%,var(--cap) 70%,var(--cap-lo));
  box-shadow:inset 2px 2px 0 var(--cap-hi),inset -2px -2px 0 var(--cap-lo),0 4px 0 var(--cap-lip);
  margin-bottom:4px;font-size:9px;letter-spacing:.12em;color:#2a1b10;white-space:nowrap}
.key:active .cap{transform:translateY(3px);box-shadow:inset 2px 2px 0 var(--cap-lo),0 1px 0 var(--cap-lip)}
.key.big .cap{min-width:96px;height:58px;font-size:11px}
.under{font-size:9px;letter-spacing:.14em;color:var(--label);white-space:nowrap}
.kwrap.dark .cap{background:linear-gradient(#4a4452,#2c2732 70%,#1d1a22);box-shadow:inset 2px 2px 0 #5e5868,inset -2px -2px 0 #141118,0 4px 0 #0b090d;color:var(--label)}
.kwrap.go .cap{background:linear-gradient(#ff8466,var(--led-on) 40%,#c22e16);box-shadow:inset 2px 2px 0 #ffb19e,inset -2px -2px 0 #8c1c0c,0 4px 0 #5f1307;color:#fff}
/* LED */
@font-face{font-family:'DSEG7';src:url(https://cdn.jsdelivr.net/npm/dseg@0.46.0/fonts/DSEG7-Classic/DSEG7Classic-BoldItalic.woff2) format('woff2')}
.led{position:relative;display:inline-block;font-family:'DSEG7',monospace;line-height:1;color:var(--led-on)}
.led .ghost{position:absolute;right:0;top:0;color:var(--led-off)}
.led .lit{position:relative}
.ledbox{background:#000;padding:10px 14px 8px;box-shadow:inset 2px 2px 0 #000,inset -1px -1px 0 var(--chassis-hi),0 0 0 3px var(--well)}
/* row A */
.rowA{display:grid;grid-template-columns:232px 1fr 456px;gap:18px}
.cart{display:flex;flex-direction:column;gap:10px}
.slotwell{flex:1;padding:12px 12px 0;display:flex;flex-direction:column;align-items:center}
.cartridge{width:184px;flex:1;background:linear-gradient(#3b3b44,#26262d);box-shadow:inset 2px 2px 0 #5a5a66,inset -2px 0 0 #141418;
  padding:10px 10px 0;display:flex;flex-direction:column;gap:8px}
.cartridge .grip{height:10px;background:repeating-linear-gradient(90deg,#1a1a1f 0 3px,#4a4a55 3px 6px)}
.cartridge .art{height:118px;overflow:hidden;background:#000;box-shadow:0 0 0 2px #e8e3d8}
.cartridge img{width:100%;height:100%;object-fit:cover;image-rendering:pixelated;display:block}
.cartridge .clabel{background:#e8e3d8;color:#1a1420;padding:6px 8px;display:flex;justify-content:space-between;font:500 11px 'IBM Plex Mono',monospace}
.cartridge .clabel b{font:13px 'Michroma',sans-serif;letter-spacing:.12em}
.cartkeys{display:flex;gap:10px;justify-content:center}
.window{display:flex;flex-direction:column;gap:10px;min-width:0}
.bezel{flex:1;padding:12px;background:#24102a;box-shadow:inset 2px 2px 0 #000,inset -2px -2px 0 var(--chassis-hi);display:grid;grid-template-rows:1fr auto;gap:8px;min-height:0}
.screen{background:var(--screen);box-shadow:inset 0 0 0 1px #3a2140;min-height:0;padding:4px 4px 0}
.wave{width:100%;height:100%;display:block}
.wave .tr{stroke:var(--trace);stroke-width:1.1;fill:none}
.wave .mk{stroke:#8a7fa0;stroke-dasharray:2 4}
.wave .num{fill:#b8a9c9;font:500 11px 'IBM Plex Mono',monospace;text-anchor:middle}
.wave .num.on{fill:var(--led-on)}
.wave .sel{fill:var(--strip);fill-opacity:.55}
.wave .ph{stroke:var(--led-on);stroke-width:2}
.readline{display:flex;gap:22px;font:500 12px 'IBM Plex Mono',monospace;color:#cfc3db;letter-spacing:.04em;padding:0 4px}
.readline b{color:#fff;font-weight:500}
.chops{display:flex;align-items:flex-end;gap:12px}
.chops .lab{margin-right:6px;padding-bottom:12px}
.slice{display:flex;flex-direction:column;gap:10px}
.slicehead{display:flex;align-items:center;gap:12px}
.slicehead .tagbig{display:flex;align-items:center;gap:10px;font-size:15px;letter-spacing:.12em;text-shadow:1px 1px 0 var(--chassis-lo)}
.faders{flex:1;display:grid;grid-template-columns:repeat(3,1fr) 120px;gap:14px;padding:12px 14px}
.fader{display:flex;flex-direction:column;align-items:center;gap:8px}
.ro{min-width:86px;display:flex;justify-content:center}
.ftrack{position:relative;flex:1;width:70px;display:flex;justify-content:center}
.fscale{position:absolute;top:0;bottom:0;width:8px}.fscale.l{left:4px}.fscale.r{right:4px}
.fscale i{position:absolute;left:0;width:8px;height:1px;background:var(--dim)}
.slot{width:6px;height:100%;background:#000;box-shadow:1px 1px 0 var(--chassis-hi)}
.fcap{position:absolute;left:50%;width:34px;height:28px;margin-left:-17px;
  background:linear-gradient(#5d5866,#2c2833 45%,#1c1921);box-shadow:inset 1px 1px 0 #8a8496,inset -1px -1px 0 #0d0b10,0 3px 0 #0b090d}
.fcap::after{content:'';position:absolute;left:4px;right:4px;top:13px;height:2px;background:var(--label)}
.flab{font-size:10px;letter-spacing:.16em}
.sidekeys{display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:4px 0}
/* row B */
.rowB{display:flex;gap:34px;align-items:flex-start}
.grp{display:flex;flex-direction:column;gap:8px}
.grp .keys{display:flex;gap:10px;align-items:flex-end}
.tempo{display:flex;gap:12px;align-items:center}
.stage .cap{min-width:0;padding:0 9px;height:26px;font-size:8px}
/* row C */
.rowC{display:grid;grid-template-columns:132px 1fr;gap:20px;min-height:0}
.transport{display:flex;flex-direction:column;gap:16px;align-items:center;padding-top:6px}
.legend{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px;font-size:8px;letter-spacing:.12em;margin-top:auto}
.seq{display:flex;flex-direction:column;gap:8px;min-width:0}
.lane{padding:6px 10px;display:flex;flex-direction:column;gap:3px}
.lrow{display:grid;grid-template-columns:20px repeat(16,1fr);align-items:center;font:500 10px 'IBM Plex Mono',monospace;color:#8a7fa0;height:20px;border-bottom:1px solid #3a2140}
.lrow.cur{color:#fff}
.lrow span{display:flex;justify-content:center;color:#8a7fa0}.lrow.cur span{color:#cfc3db}
.lrow span.on{color:var(--led-on)}.lrow span.mute{opacity:.3}
.steps{display:grid;grid-template-columns:repeat(16,1fr);gap:8px}
.step{display:flex;flex-direction:column;align-items:center;gap:6px}
.tagd{width:100%;height:24px;background:#000;box-shadow:inset 1px 1px 0 #000,1px 1px 0 var(--chassis-hi);display:flex;align-items:center;justify-content:center;gap:5px;color:#e9e0f0;position:relative}
.tagd b{font:500 13px 'IBM Plex Mono',monospace}
.tagd em{position:absolute;top:-9px;right:-2px;font:500 8px 'IBM Plex Mono',monospace;font-style:normal;background:var(--strip);padding:0 3px;color:#fff}
.step .key{width:100%}.step .key .cap{min-width:0;height:70px}
.step.sel .cap{background:linear-gradient(var(--cap-sel-hi),var(--cap-sel) 40%,var(--cap-sel-lo));box-shadow:inset 2px 2px 0 var(--cap-sel-hi),inset -2px -2px 0 var(--cap-sel-lo),0 4px 0 #0a1050}
.step.sel .tagd{color:#fff;background:var(--cap-sel)}
.step.mute .cap{background:repeating-linear-gradient(135deg,#3a2f22 0 5px,#5c4a33 5px 10px);box-shadow:inset 2px 2px 0 #6b5a44,inset -2px -2px 0 #241c12,0 4px 0 #1a140c}
.step.mute .tagd{color:#5a4f63}
.sn{font:500 11px 'IBM Plex Mono',monospace;color:var(--dim)}
.beats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.barsel{display:flex;gap:8px;align-items:center}
"""

def page():
    chop = "".join(key("", cls="", led_on=(n == "16"), under=n) for n in ["8", "16", "32", "HITS"])
    pats = "".join(key("", led_on=(p == "A"), under=p) for p in ["A", "B", "C"])
    lens = "".join(key("", led_on=(p == "2"), under=p) for p in ["1", "2", "4"])
    stages = "".join(key(f"{s}", cls="stage dark" + (" cur" if i == 0 else ""), led_on=(i == 0)) for i, s in enumerate(STAGES))
    legend = "".join(f'<span style="display:flex;align-items:center;gap:6px">{pg(k,11)}{n}</span>' for k, n in [("k","KICK"),("s","SNARE"),("h","HAT"),("g","GHOST")])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Junglist Machine · Chop + Groove</title>
<link href="https://fonts.googleapis.com/css2?family=Michroma&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>{PICTO}
<div class="chassis"><i class="screw" style="left:8px;top:8px"></i><i class="screw" style="right:8px;top:8px;--r:-50deg"></i><i class="screw" style="left:8px;bottom:8px;--r:80deg"></i><i class="screw" style="right:8px;bottom:8px;--r:10deg"></i>
 <header class="brand">
  <div class="wm"><i class="screw l"></i>JUNGLIST MACHINE<i class="screw r" style="--r:-20deg"></i></div><span class="proj">SUNDAY ROLLER · SAVED</span>
  <nav class="stages">{stages}</nav>
  <div class="model"><b>JM-01</b></div>
 </header>

 <section class="rowA">
  <div class="cart plate">
   <div class="strip">BREAK CARTRIDGE</div>
   <div class="slotwell recess"><div class="cartridge"><div class="grip"></div>
     <div class="art"><img src="../../../assets/img/amen-art.png" alt="Amen break artwork"></div>
     <div class="clabel"><b>AMEN</b><span>BRK-01</span></div></div></div>
   <div class="cartkeys">{key("LOAD", cls="dark")}{key("EJECT", cls="dark")}</div>
  </div>

  <div class="window plate">
   <div class="strip">BREAK · WAVEFORM</div>
   <div class="bezel"><div class="screen">{wave()}</div>
    <div class="readline"><span>BREAK <b>AMEN</b></span><span>LENGTH <b>4 BARS</b></span><span>ORIGINAL <b>136.6 BPM</b></span><span>SLICE <b>03 / 16</b></span></div></div>
   <div class="chops"><span class="lab">CHOP INTO</span>{chop}</div>
  </div>

  <div class="slice plate">
   <div class="strip">SLICE</div>
   <div class="slicehead"><span class="tagbig">{pg("s",16)} 03 · SNARE</span></div>
   <div class="faders recess">
    {fader("PITCH", "-0", 0.5)}{fader("VOLUME", "90", 0.9)}{fader("LENGTH", "100", 1.0)}
    <div class="sidekeys">{key("", led_on=False, under="BACKWARDS")}{key("HEAR", cls="go", big=False)}{key("", cls="dark", under="RESET")}</div>
   </div>
  </div>
 </section>

 <section class="rowB">
  <div class="grp"><div class="sect">TEMPO</div><div class="tempo"><div class="ledbox">{led("170.0", 40)}</div>
    <div style="display:flex;flex-direction:column;gap:6px">{key("UP", cls="dark")}{key("DOWN", cls="dark")}</div></div></div>
  <div class="grp"><div class="sect">SWING</div><div class="tempo"><div class="ledbox">{led("10", 40)}</div></div></div>
  <div class="grp"><div class="sect">PATTERN</div><div class="keys">{pats}</div></div>
  <div class="grp"><div class="sect">BARS</div><div class="keys">{lens}{key("VARY", cls="go")}{key("UNDO", cls="dark")}</div></div>
 </section>

 <section class="rowC">
  <div class="transport">{key("START", cls="go", big=True, under="PLAY")}{key("STOP", big=True, under="STOP")}<div class="legend">{legend}</div></div>
  <div class="seq plate">
   <div class="lane recess">{lane()}</div>
   <div class="steps">{steps(0)}</div>
   <div class="beats"><div class="strip">BEAT 1</div><div class="strip">BEAT 2</div><div class="strip">BEAT 3</div><div class="strip">BEAT 4</div></div>
   <div class="barsel"><span class="lab">BAR</span>{key("", led_on=True, under="1")}{key("", led_on=False, under="2")}
</div>
  </div>
 </section>
</div></body></html>"""

(OUT / "chop-groove.html").write_text(page())
print("wrote", OUT / "chop-groove.html")
