"""Generate design/mockups/chop-groove.html: Chop & Groove screen per design/DESIGN.md.

Run: python3 design/mockups/gen_chop_groove.py
Imagery comes from assets/img/*.png (POV-Ray renders, see design/scenes/).
"""
import math, random, pathlib

HERE = pathlib.Path(__file__).parent

# Amen, 16 slices: (name, kind). kind picks the pictogram.
SLICES = [("KICK","k"),("KICK+HAT","k"),("SNARE","s"),("GHOST","g"),("HAT","h"),("KICK","k"),("SNARE","s"),("GHOST","g"),
          ("KICK","k"),("KICK+HAT","k"),("SNARE","s"),("GHOST","g"),("HAT","h"),("KICK","k"),("CRASH","c"),("SNARE ROLL","s")]
GROOVE = [0,4,2,3, 5,1,6,7, 8,9,2,11, 12,13,6,15,
          0,4,2,3, 5,1,10,7, 8,9,2,2, 12,6,10,15]
MUTED, SELECTED, PLAYHEAD = {21}, 10, 6
TWEAK = {7: "REV", 22: "+3", 27: "-2"}
ON = ' class="on"'
NO = ''
HIDE = ' style="display:none"'
PATH = 'CH.01 / <b>BRK-AMEN</b> / PAT-A MAIN / <b>SUNDAY ROLLER</b>'
PATH_EMPTY = 'CH.01 / <b>NO BREAK</b> / <b>SUNDAY ROLLER</b>'
EMPTY = """<div class="empty"><div class="eart"><img src="../../assets/img/empty-break.png" alt=""></div>
<div class="etext"><div class="flag"><i></i><span class="disp">NO BREAK LOADED</span></div>
<p class="elead">Drop a drum break here to start, or pick a file from your computer.</p>
<p class="help">A break is a few bars of drums from an old record. Start with the Amen: it's the one every jungle track is built on.</p>
<div style="display:flex;gap:8px;margin-top:8px"><button class="hw play">CHOOSE A FILE</button></div>
<p class="meta" style="display:block;margin-top:14px">WAV / AIFF / MP3 · STAYS ON THIS COMPUTER</p></div></div>"""
STAGES = ["CHOP + GROOVE", "BASS", "PADS", "VOCALS", "EFFECTS", "ARRANGE", "EXPORT"]

PICTO = """<svg width="0" height="0" style="position:absolute"><defs>
<symbol id="p-k" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/></symbol>
<symbol id="p-s" viewBox="0 0 24 24"><g stroke="currentColor" stroke-width="3" stroke-linecap="square"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></g></symbol>
<symbol id="p-h" viewBox="0 0 24 24"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" fill="currentColor"/></symbol>
<symbol id="p-g" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M5 19L19 5" stroke="currentColor" stroke-width="3"/></symbol>
<symbol id="p-c" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/></symbol>
<symbol id="i-play" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor"/></symbol>
<symbol id="i-ear" viewBox="0 0 24 24"><path d="M5 9v6h4l5 4V5L9 9z" fill="currentColor"/><path d="M17 8.5c1.5 1.8 1.5 5.2 0 7" stroke="currentColor" stroke-width="2" fill="none"/></symbol>
<symbol id="i-vary" viewBox="0 0 24 24"><path d="M3 7h4l10 10h4M3 17h4l3-3m4-4l3-3h4" stroke="currentColor" stroke-width="2" fill="none"/><path d="M19 4l3 3-3 3M19 14l3 3-3 3" stroke="currentColor" stroke-width="2" fill="none"/></symbol>
</defs></svg>"""

def picto(kind, size=22):
    return f'<svg class="pg" width="{size}" height="{size}" aria-hidden="true"><use href="#p-{kind}"/></svg>'

def cells():
    out = []
    for bar in range(2):
        out.append(f'<div class="barrow"><div class="barno">BAR<b>{bar+1:02d}</b></div>')
        for beat in range(4):
            out.append('<div class="beat">')
            for st in range(4):
                i = bar * 16 + beat * 4 + st
                name, kind = SLICES[GROOVE[i]]
                cls = ["cell"]
                if i in MUTED: cls.append("mute")
                if i == SELECTED: cls.append("sel")
                if i == PLAYHEAD: cls.append("now")
                tag = f'<span class="tag">{TWEAK[i]}</span>' if i in TWEAK else ""
                out.append(f'<button class="{" ".join(cls)}" aria-label="Step {i+1}: {name.lower()}">'
                           f'{picto(kind)}<span class="code">S{GROOVE[i]+1:02d}</span>{tag}</button>')
            out.append('</div>')
        out.append('</div>')
    return "\n".join(out)

def ruler():
    marks = "".join(f'<span>{b//4+1}.{b%4+1}</span>' for b in range(4) for _ in [0])
    return f'<div class="ruler"><span></span>{"".join(f"<span>{n}</span>" for n in ["1","2","3","4"])}</div>'

def wave():
    W, H, n = 1000, 96, 250
    r = random.Random(3)
    lines = []
    for i in range(n):
        local = (i % 15.6) / 15.6
        hit = 1.0 if int(i // 15.6) % 4 in (0, 2) else 0.6
        a = (0.10 + 0.9 * math.exp(-local * 4) * hit) * (0.65 + 0.35 * r.random())
        x = i * W / n + 1
        h = a * H
        sel = 2 * W / 16 <= x < 3 * W / 16
        lines.append(f'<rect x="{x:.1f}" y="{(H-h)/2:.1f}" width="2" height="{h:.1f}"{ON if sel else NO}/>')
    ticks = "".join(f'<line x1="{k*W/16:.1f}" y1="0" x2="{k*W/16:.1f}" y2="{H}"/>' for k in range(1, 16))
    codes = "".join(f'<text x="{k*W/16+4:.1f}" y="{H+16}"{ON if k==2 else NO}>S{k+1:02d}</text>' for k in range(16))
    bracket = f'<path class="br" d="M{2*W/16+1:.1f} 6V0H{3*W/16-1:.1f}V6M{2*W/16+1:.1f} {H-6}V{H}H{3*W/16-1:.1f}V{H-6}"/>'
    return (f'<svg class="wave" viewBox="0 0 {W} {H+22}" preserveAspectRatio="none" role="img" aria-label="Amen break waveform, 16 slices, slice 3 selected">'
            f'<g class="ticks">{ticks}</g><g class="bars">{"".join(lines)}</g>{bracket}<g class="codes">{codes}</g></svg>')

def stripes(n=46):
    return "".join(f'<i style="width:{1 + (k * 7) % 3}px"></i>' for k in range(n))

def slider(label, readout, pct, help_text="", ticks=9):
    t = "".join(f'<i style="left:{k*100/(ticks-1):.2f}%"></i>' for k in range(ticks))
    h = f'<p class="help">{help_text}</p>' if help_text else ""
    return (f'<div class="ctl"><div class="ctlhead"><span class="lbl">{label}</span><span class="ro">{readout}</span></div>'
            f'<div class="slider"><div class="ticks">{t}</div><div class="fill" style="width:{pct}%"></div><div class="thumb" style="left:{pct}%"></div></div>{h}</div>')

CSS = """
:root{--bg:#0E0E12;--panel:#1A1A22;--rule:#2E2E3A;--text:#E8E8EC;--dim:#8A8A96;--acc:#F26A3A;--ink:#0E0E12}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1440px;height:900px;overflow:hidden;background:var(--bg);color:var(--text);
  font:14px/1.35 'Archivo Narrow',sans-serif;-webkit-font-smoothing:antialiased}
::selection{background:var(--acc);color:var(--ink)}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.disp,.lbl,.tab,.stage,.btn,.seg b{font-family:'Michroma',sans-serif;text-transform:uppercase}
.mono,.ro,.code,.tag,.meta,.ruler,.barno,.wave text{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
.app{display:grid;grid-template-rows:72px 1fr 28px;height:900px}
/* header */
.top{display:grid;grid-template-columns:232px 1fr auto;align-items:stretch;border-bottom:1px solid var(--rule)}
.mark{padding:16px 20px 0;border-right:1px solid var(--rule)}
.mark .disp{font-size:13px;letter-spacing:.32em;line-height:1.5}
.mark .disp b{color:var(--acc);font-weight:400}
.hcenter{display:flex;flex-direction:column;justify-content:center;gap:9px;padding:0 24px}
.stripes{display:flex;gap:2px;height:14px}.stripes i{display:block;background:var(--dim)}
.path{font-size:12px;letter-spacing:.08em;color:var(--dim)}.path b{color:var(--text);font-weight:500}
.transport{display:flex;align-items:center;gap:14px;padding:0 20px;border-left:1px solid var(--rule)}
.readout{display:flex;flex-direction:column;align-items:flex-end;gap:2px;min-width:92px;padding:6px 10px;background:#000;border:1px solid var(--rule)}
.readout .lbl{font-size:7px;letter-spacing:.24em;color:var(--dim)}
.readout .ro{font-size:22px;line-height:1;color:var(--acc)}
.readout .ro small{font-size:11px;color:var(--dim);margin-left:4px}
.hw{display:flex;align-items:center;gap:10px;height:44px;padding:0 20px;background:#2a2a34;
  box-shadow:inset 1px 1px 0 #4a4a58,inset -1px -1px 0 #000;font-size:11px;letter-spacing:.2em}
.hw.play{background:var(--acc);color:var(--ink);box-shadow:inset 1px 1px 0 #ff9a70,inset -1px -1px 0 #9e3a16}
.hw svg{width:16px;height:16px}
.btn{display:inline-flex;align-items:center;gap:8px;height:30px;padding:0 12px;border:1px solid var(--rule);font-size:9px;letter-spacing:.18em;color:var(--text)}
.btn:hover{border-color:var(--dim)}.btn svg{width:14px;height:14px}
.btn.acc{border-color:var(--acc);color:var(--acc)}
/* body */
.body{display:grid;grid-template-columns:232px 1fr 300px;min-height:0}
.rail{border-right:1px solid var(--rule);padding:18px 0;display:flex;flex-direction:column}
.rail .lbl{font-size:8px;letter-spacing:.3em;color:var(--dim);padding:0 20px 10px}
.stage{display:grid;grid-template-columns:34px 1fr;align-items:center;height:42px;padding:0 20px;font-size:10px;letter-spacing:.16em;color:var(--dim);text-align:left;border-top:1px solid transparent}
.stage .mono{font-size:11px;letter-spacing:0}
.stage.on{color:var(--ink);background:var(--acc)}
.stage.on .mono{color:var(--ink)}
.stage:not(.on):hover{color:var(--text)}
.legend{margin-top:auto;border-top:1px solid var(--rule);padding:16px 20px 0;display:grid;gap:9px}
.legend div{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--text)}
.legend svg{width:14px;height:14px;color:var(--text)}
.main{display:grid;grid-template-rows:auto 1fr auto;min-width:0;overflow:hidden}
.sect{display:flex;align-items:center;gap:10px;height:52px;padding:0 24px;border-bottom:1px solid var(--rule)}
.flag{display:flex;align-items:center;gap:10px;height:26px;padding:0 22px 0 10px;background:var(--text);color:var(--ink);
  clip-path:polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%)}
.flag i{width:9px;height:9px;background:var(--ink)}
.flag .disp{font-size:11px;letter-spacing:.22em;white-space:nowrap}
.tab{white-space:nowrap;font-size:8px;letter-spacing:.14em;color:var(--dim);height:52px;padding:0 7px;border-bottom:2px solid transparent}
.tab.on{color:var(--text);border-bottom-color:var(--acc)}
.sp{flex:1}
.seg{display:flex;border:1px solid var(--rule)}
.seg b{white-space:nowrap;font-weight:400;font-size:8px;letter-spacing:.12em;padding:8px 9px;color:var(--dim);border-left:1px solid var(--rule)}
.seg b:first-child{border-left:0}.seg b.on{background:var(--text);color:var(--ink)}
/* groove */
.groove{padding:18px 24px 0;display:flex;flex-direction:column;gap:10px;min-height:0}
.ruler{display:grid;grid-template-columns:52px repeat(4,1fr);gap:12px;font-size:10px;color:var(--dim)}
.ruler span{border-left:1px solid var(--rule);padding-left:6px}.ruler span:first-child{border:0}
.barrow{display:grid;grid-template-columns:52px repeat(4,1fr);gap:12px}
.barno{font-size:9px;color:var(--dim);display:flex;flex-direction:column;justify-content:center;border-right:1px solid var(--rule)}
.barno b{font-size:20px;color:var(--text);font-weight:500}
.beat{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.cell{position:relative;height:196px;background:var(--panel);border:1px solid var(--rule);display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:16px;color:var(--text)}
.cell .code{font-size:11px;color:var(--dim)}
.cell:hover{border-color:var(--dim)}
.cell.now{border-color:var(--text);box-shadow:inset 0 -3px 0 var(--text)}
.cell.sel{background:var(--acc);border-color:var(--acc);color:var(--ink)}
.cell.sel .code{color:var(--ink)}
.cell.mute{background:repeating-linear-gradient(135deg,#1A1A22 0 7px,#26262f 7px 14px);color:#4a4a56}
.cell.mute .code{color:#4a4a56}
.cell.mute::after{content:'MUTE';position:absolute;bottom:10px;font:9px 'IBM Plex Mono',monospace;letter-spacing:.1em;color:var(--dim)}
.tag{position:absolute;top:7px;right:6px;font-size:9px;padding:1px 4px;border:1px solid currentColor}
/* break */
.brk{border-top:1px solid var(--rule);display:grid;grid-template-columns:248px 1fr}
.art{border-right:1px solid var(--rule);padding:16px 20px 16px 24px;display:flex;flex-direction:column;gap:10px}
.art .frame{width:204px;height:153px;border:1px solid var(--rule);background:#000;position:relative;overflow:hidden}
.art img{width:100%;height:100%;object-fit:cover;image-rendering:pixelated;display:block}
.art .pending{position:absolute;inset:0;display:grid;place-items:center;font:9px 'IBM Plex Mono',monospace;color:var(--dim);letter-spacing:.1em}
.meta{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:10px;color:var(--dim)}
.meta b{font-weight:500;color:var(--text);text-align:right}
.brkr{padding:0 24px 16px;display:flex;flex-direction:column;min-width:0}
.brkr .sect{padding:0;border:0}
.wave{width:100%;height:128px;display:block}
.wave .bars rect{fill:#5d5d6c}.wave .bars rect.on{fill:var(--acc)}
.wave .ticks line{stroke:var(--rule);stroke-width:1}
.wave .codes text{font-size:10px;fill:var(--dim)}.wave .codes text.on{fill:var(--acc)}
.wave .br{stroke:var(--acc);stroke-width:2;fill:none}
/* slice panel */
.panel{border-left:1px solid var(--rule);background:var(--panel);display:flex;flex-direction:column}
.phead{padding:18px 22px;border-bottom:1px solid var(--rule);display:grid;grid-template-columns:auto 1fr;gap:4px 16px;align-items:center}
.phead .big{grid-row:span 2;width:56px;height:56px;background:var(--acc);color:var(--ink);display:grid;place-items:center}
.phead .big svg{width:30px;height:30px}
.phead .lbl{font-size:8px;letter-spacing:.3em;color:var(--dim)}
.phead .disp{font-size:16px;letter-spacing:.14em}
.ctls{padding:20px 22px;display:flex;flex-direction:column;gap:22px}
.ctlhead{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px}
.ctl .lbl{font-size:9px;letter-spacing:.24em}
.ctl .ro{font-size:15px;color:var(--acc);text-align:right;min-width:64px}
.slider{position:relative;height:20px}
.slider .ticks i{position:absolute;top:0;width:1px;height:6px;background:var(--rule)}
.slider::before{content:'';position:absolute;left:0;right:0;top:12px;height:2px;background:var(--rule)}
.slider .fill{position:absolute;left:0;top:12px;height:2px;background:var(--acc)}
.slider .thumb{position:absolute;top:6px;width:10px;height:14px;margin-left:-5px;background:var(--text);box-shadow:inset -1px -1px 0 #9a9aa6}
.help{font-size:13px;color:var(--dim);margin-top:8px;line-height:1.4}
.pfoot{margin-top:auto;padding:16px 22px;border-top:1px solid var(--rule);display:flex;gap:8px}
.empty{grid-row:1 / span 3;display:grid;grid-template-columns:auto 1fr;gap:40px;align-items:center;padding:0 48px}
.eart{width:576px;height:432px;border:1px solid var(--rule);background:#000}
.eart img{width:100%;height:100%;display:block;image-rendering:pixelated}
.etext{display:flex;flex-direction:column;gap:14px;max-width:360px}
.etext .flag{align-self:flex-start}
.elead{font-size:22px;line-height:1.3}
/* status */
.status{display:flex;align-items:center;gap:24px;padding:0 20px;border-top:1px solid var(--rule);font:10px 'IBM Plex Mono',monospace;color:var(--dim);letter-spacing:.06em}
.status .hz{width:72px;height:8px;background:repeating-linear-gradient(135deg,var(--acc) 0 4px,transparent 4px 8px)}
.status b{color:var(--text);font-weight:500}
"""

def page(empty=False):
    stages = "".join(f'<button class="stage{" on" if i==0 else ""}"><span class="mono">{i+1:02d}</span>{s}</button>' for i, s in enumerate(STAGES))
    legend = "".join(f'<div>{picto(k,14)}{n}</div>' for k, n in [("k","Kick"),("s","Snare"),("h","Hat"),("g","Ghost note"),("c","Crash")])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Junglist Machine · Chop + Groove</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Michroma&family=IBM+Plex+Mono:wght@400;500&family=Archivo+Narrow:wght@400;500&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>{PICTO}
<div class="app">
<header class="top">
  <div class="mark"><div class="disp">JUNGLIST<br>MACHINE<b>.</b></div></div>
  <div class="hcenter"><div class="stripes" aria-hidden="true">{stripes()}</div>
    <div class="path">{PATH_EMPTY if empty else PATH}</div></div>
  <div class="transport">
    <button class="btn">UNDO</button>
    <div class="readout"><span class="lbl">TEMPO</span><span class="ro">170.0<small>BPM</small></span></div>
    <div class="readout"><span class="lbl">SWING</span><span class="ro">10<small>%</small></span></div>
    <button class="hw play"><svg><use href="#i-play"/></svg>PLAY</button>
  </div>
</header>
<div class="body">
  <nav class="rail"><div class="lbl">STAGES</div>{stages}
    <div class="legend"><div class="lbl" style="padding:0">KEY</div>{legend}</div></nav>
  <main class="main">
    <div class="sect"{HIDE if empty else NO}><div class="flag"><i></i><span class="disp">GROOVE</span></div>
      <button class="tab on">A · MAIN</button><button class="tab">B · FILL</button><button class="tab">C · SPARSE</button><button class="tab">+ NEW</button>
      <span class="sp"></span><div class="seg"><b>1 BAR</b><b class="on">2 BARS</b><b>4 BARS</b></div>
      <button class="btn acc"><svg><use href="#i-vary"/></svg>VARY</button></div>
    {EMPTY if empty else '<div class="groove">' + ruler() + cells() + '</div>'}
    <section class="brk"{HIDE if empty else NO}>
      <div class="art"><div class="frame"><img src="../../assets/img/amen-art.png" alt="Amen break artwork: chrome spheres over a sunset sea"></div>
        <div class="meta"><span>BREAK</span><b>AMEN</b><span>LENGTH</span><b>4 BARS</b><span>ORIGINAL</span><b>136.6 BPM</b><span>SLICES</span><b>16</b></div></div>
      <div class="brkr"><div class="sect"><div class="flag"><i></i><span class="disp">BREAK</span></div><span class="sp"></span>
        <span class="lbl" style="font-size:8px;letter-spacing:.24em;color:var(--dim)">CHOP INTO</span>
        <div class="seg"><b>8</b><b class="on">16</b><b>32</b><b>BY HITS</b></div><button class="btn">LOAD BREAK</button></div>
        {wave()}</div>
    </section>
  </main>
  <aside class="panel"{HIDE if empty else NO}>
    <div class="phead"><div class="big">{picto("s",30)}</div><span class="lbl">SLICE S03 · STEP 1.3.3</span><span class="disp">SNARE</span></div>
    <div class="ctls">
      {slider("PITCH", "+00 ST", 50, "Higher plays faster too. That sped-up snare is the jungle sound.", 25)}
      {slider("VOLUME", "090%", 90)}
      {slider("LENGTH", "FULL", 100, "Shorter cuts the tail off for a tight, choppy hit.")}
      <div class="ctl"><div class="ctlhead"><span class="lbl">PLAY BACKWARDS</span></div><div class="seg" style="width:max-content"><b class="on">OFF</b><b>ON</b></div></div>
    </div>
    <div class="pfoot"><button class="hw"><svg><use href="#i-ear"/></svg>HEAR</button><button class="btn">RESET SLICE</button></div>
  </aside>
</div>
<footer class="status"><span class="hz" aria-hidden="true"></span><span>AUTOSAVED <b>00:14 AGO</b></span><span>SPACE <b>PLAY / STOP</b></span><span>KEY <b>A MIN</b></span><span class="sp"></span><span>JM-01 / PHASE 1</span></footer>
</div></body></html>"""

(HERE / "chop-groove.html").write_text(page())
(HERE / "chop-groove-empty.html").write_text(page(empty=True))
print("wrote", HERE / "chop-groove.html")
