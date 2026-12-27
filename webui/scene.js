"use strict";
// The garden: water runs from the disks to this device, and the hose is as
// thick as each part is fast. A boot stands where it gets stuck.

const WIDE = {
  box: "0 112 1120 292", lawn: "M0 262 C180 236 380 272 600 252 S960 230 1120 258 V344 C900 356 260 356 0 344Z",
  barrel: [104, 306], post: [404, 312], can: [1022, 326],
  a: "M168 282 C214 282 224 322 274 320 S338 286 392 286",
  b: "M424 226 C470 226 462 306 516 310 S566 312 590 312",
  c: "M590 312 C670 312 694 338 752 336 C828 332 852 262 804 252 C752 244 744 318 806 328 C880 338 922 318 938 246 C948 190 986 172 1010 196",
  end: [1010, 196], j2: [590, 312], boots: { disk: [276, 320], port: [530, 311], way: [858, 331], core: [404, 168] },
  text: { disk: [104, 374], port: [500, 374], way: [776, 374], here: [1022, 374], core: [404, 150] }, anchor: "middle",
  tufts: [[232, 296], [330, 330], [640, 290], [700, 304], [968, 288], [486, 336]], flowers: [[318, 288], [664, 330], [908, 292]],
};
const TALL = {
  box: "0 6 380 622", lawn: "M0 96 C90 70 210 104 380 84 V612 C250 624 110 604 0 616Z",
  barrel: [66, 186], post: [308, 262], can: [296, 588],
  a: "M128 162 C172 162 166 214 212 226 S268 236 296 236",
  b: "M328 178 C364 178 368 292 330 306 S290 312 268 312",
  c: "M268 312 C172 312 46 306 42 376 C40 434 116 456 154 424 C190 390 128 350 92 392 C52 442 92 520 172 520 C226 520 214 440 262 430 C286 426 288 442 288 456",
  end: [288, 456], j2: [268, 312], boots: { disk: [204, 224], port: [346, 298], way: [140, 517], core: [308, 128] },
  text: { disk: [138, 122], port: [368, 78], way: [366, 368], here: [224, 566], core: [270, 62] }, anchor: null,
  ends: { disk: "start", port: "end", way: "end", here: "end", core: "end" },
  tufts: [[180, 284], [30, 280], [352, 436], [30, 562], [212, 398]], flowers: [[212, 278], [330, 420], [44, 542]],
};

const S = (n, d = 1) => +n.toFixed(d);
const tag = (n, a, inner = "") => `<${n} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(" ")}>${inner}</${n}>`;

function hose(d, mbit, known, run) {
  const w = known ? width(mbit) : 16;
  const speed = known ? S(2.6 - 1.9 * Math.min(1, Math.log10(Math.max(10, mbit)) / 4), 2) : 0;
  return tag("path", { d, class: "hose", "stroke-width": S(w + 9) }) +
    tag("path", { d, class: known ? "water" : "empty", "stroke-width": S(w) }) +
    (known ? tag("path", { d, class: "flow" + (run ? " run" : ""), "stroke-width": S(Math.max(2.5, w * .2)), "data-speed": speed }) : "");
}
const coupling = ([x, y], r) => tag("circle", { cx: x, cy: y, r: S(r), class: "brass" }) + tag("circle", { cx: x, cy: y, r: S(r * .5), class: "brass2" });

const barrel = ([x, y]) => `<g transform="translate(${x} ${y})">
  <path class="wood" d="M-54-170 Q-74-86-52 0 H52 Q74-86 54-170Z"/><path class="grain" d="M-32-168 Q-42-86-30-2 M0-168 V-2 M32-168 Q42-86 30-2"/>
  <path class="hoop" d="M-62-132 Q0-120 62-132 M-62-38 Q0-26 62-38"/><ellipse class="rim" cy="-170" rx="54" ry="11"/><ellipse class="pool" cy="-169" rx="46" ry="7.5"/>
  <circle class="brass" cx="60" cy="-24" r="9"/></g>`;
const post = ([x, y]) => `<g transform="translate(${x} ${y})">
  <rect class="wood" x="-13" y="-142" width="26" height="142" rx="4"/><path class="grain" d="M-4-138V-4 M5-138V-4"/>
  <path class="pipe" d="M-11-26 H-20 M13-86 H22"/><rect class="brass" x="-19" y="-98" width="42" height="24" rx="7"/><path class="handle" d="M2-98V-112 M-12-113H16"/></g>`;
const can = ([x, y], level) => `<g transform="translate(${x} ${y})">
  <path class="tin2" d="M44-84 C92-96 92-18 46-16"/><path class="tin" d="M-46-92 H46 L54 0 H-54Z"/>
  <clipPath id="inCan"><path d="M-46-92 H46 L54 0 H-54Z"/></clipPath><g clip-path="url(#inCan)"><rect id="level" class="pool" x="-60" y="-86" width="120" height="90" data-level="${level}"/></g>
  <path class="shine" d="M-34-78 L-40-12"/><ellipse class="rim2" cy="-92" rx="46" ry="9"/></g>`;
const boot = ([x, y]) => `<g class="boot" transform="translate(${x} ${y})"><g class="stamp">
  <path class="rubber" d="M-22-92 H14 L16-44 C30-36 50-34 52-16 V-8 H-24Z"/><path class="cuff" d="M-24-96 H16 V-82 H-24Z"/><path class="sole" d="M-26-9 H55 V0 H-26Z"/><path class="gleam" d="M-13-74 V-30"/></g></g>`;
const tuft = ([x, y]) => `<path class="tuft" d="M${x} ${y}q-3-9-8-12 M${x} ${y}q0-10 1-15 M${x} ${y}q4-9 9-11"/>`;
const flower = ([x, y]) => `<g transform="translate(${x} ${y})"><path class="tuft" d="M0 0V-13"/><circle class="petal" cy="-17" r="5.5"/><circle class="heart" cy="-17" r="2.2"/></g>`;

// garden draws into el. parts: { disk, port, way } in Mbit/s or 0 when not known; spot: where the
// boot stands; words: { disk: [title, value], ... }; level: water in the can.
function garden(el, parts, spot, words, level, run, narrow) {
  const g = narrow ? TALL : WIDE;
  const lay = (k) => {
    const [x, y] = g.text[k], l = words[k];
    if (!l) return "";
    const short = (x) => esc(x.length > 23 ? x.slice(0, 22).trimEnd() + "…" : x);
    return tag("text", { x, y, class: "part" + (spot === k ? " slow" : ""), "text-anchor": g.anchor || g.ends[k] },
      tag("tspan", { class: "what", x }, k === "here" ? short(l[0]) : esc(l[0])) + (l[1] ? tag("tspan", { x, dy: narrow ? 19 : 22 }, esc(l[1])) : ""));
  };
  const half = (mbit) => (mbit ? width(mbit) : 16) / 2 + 4;
  const at = g.boots[spot];
  const up = spot === "core" ? 0 : at ? half(parts[spot]) - 3 : 0;
  el.innerHTML = `<svg viewBox="${g.box}" aria-hidden="true">
    <path class="lawn" d="${g.lawn}"/>${g.tufts.map(tuft).join("")}${g.flowers.map(flower).join("")}
    ${barrel(g.barrel)}${hose(g.a, parts.disk, !!parts.disk, run)}${hose(g.b, parts.port, !!parts.port, run)}${post(g.post)}
    ${can(g.can, level)}${hose(g.c, parts.way, !!parts.way, run)}${coupling(g.j2, Math.max(half(parts.port), half(parts.way)) + 4)}
    ${parts.way ? `<path class="fall${run ? " run" : ""}" d="M${g.end[0]} ${g.end[1]} V${g.can[1] - 90}" stroke-width="${S(width(parts.way) * .72)}"/>` : ""}
    <circle class="brass" cx="${g.end[0]}" cy="${g.end[1]}" r="${S(half(parts.way) + 1)}"/>
    ${at ? boot([at[0], S(at[1] - up)]) : ""}${["disk", spot === "core" ? "core" : "port", "way", "here"].map(lay).join("")}</svg>`;
  // The page forbids style attributes, so these two are set by hand.
  for (const f of el.querySelectorAll("[data-speed]")) f.style.animationDuration = f.dataset.speed + "s";
  fill(level);
}
function fill(level) {
  const l = document.getElementById("level");
  if (l) l.style.transform = `translateY(${S(86 * (1 - level))}px)`;
}
