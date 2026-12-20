// @ts-check
// Measurement diagrams: original line figures drawn here as SVG, with each
// measurement added on top as a tape band, a dimension line or a landmark dot.
// Nothing is traced or copied from another source; every coordinate is written by hand.
// Where the tape goes follows docs/MEASURING_REFERENCES.md.
//
// Standing figures are drawn about a centre line at x = 0, in units where the body
// is 440 tall: top of the head at y = 20, floor at y = 460. The side view faces right.
import { h, s } from "./dom.js";

// ---- helpers ---------------------------------------------------------------

/** Mirror a path given as its right half: start point and cubic segments [c1x,c1y,c2x,c2y,x,y]. Returns a closed outline. */
function mirrored(start, segs) {
  const f = (n) => +n.toFixed(2);
  let d = `M ${f(start[0])} ${f(start[1])}`;
  for (const [a, b, c, e, x, y] of segs) d += ` C ${f(a)} ${f(b)} ${f(c)} ${f(e)} ${f(x)} ${f(y)}`;
  const pts = [start, ...segs.map((g) => [g[4], g[5]])];
  for (let i = segs.length - 1; i >= 0; i--) {             // back up the other side, x negated
    const [a, b, c, e] = segs[i];
    const [x, y] = pts[i];
    d += ` C ${f(-c)} ${f(e)} ${f(-a)} ${f(b)} ${f(-x)} ${f(y)}`;
  }
  return d + " Z";
}
const open = (start, segs) => `M ${start[0]} ${start[1]}` + segs.map((g) => ` C ${g.join(" ")}`).join("");
const flip = (attrs) => s("path", { ...attrs, transform: "scale(-1,1)" });
/** A shape drawn as a soft fill with an outline on top. */
const shape = (d) => [s("path", { class: "body", d }), s("path", { class: "line", d })];

// ---- standing figure, front and back ------------------------------------------
// Levels (y): chin 72, C7 90, shoulder point 101, armpit 133, chest 146, lowest rib 176,
// natural waist 192, hip-bone top 203, fullest hip 240, crotch 253, knee 337, calf 372, ankle 438.

const NECK_TO_SHOULDER = [[8, 82, 9, 89, 14, 92], [22, 96, 33, 97, 41, 101]];
const ARM = [                                   // from the shoulder point round the hand to the armpit
  [47, 103, 50, 110, 51, 120], [53, 148, 56, 170, 58, 190], [60, 210, 62, 232, 62, 250],
  [65, 262, 64, 281, 59, 292], [55, 295, 52, 286, 52, 268], [52, 262, 52, 256, 52, 250],
  [50, 230, 48, 208, 46, 190], [44, 170, 41, 150, 36, 133],
];
const SIDE_AND_LEG = [                          // from the armpit down the side, round the foot, up to the crotch
  [36, 138, 36, 142, 35.5, 146], [34, 164, 28, 176, 27, 192], [27, 206, 35, 222, 37, 240],
  [38, 270, 31, 305, 25, 337], [25, 348, 27, 360, 27, 372], [27, 396, 22, 420, 21, 438],
  [21, 445, 31, 449, 32, 455], [32.5, 460, 6, 460, 4.5, 458], [4, 452, 11, 447, 11, 438],
  [10, 420, 6, 396, 6.5, 372], [7, 360, 8, 348, 8, 337], [7, 305, 3, 275, 1.5, 256], [1, 254, 0.5, 253, 0, 253],
];
// the right arm with a fist on the hip and the elbow out, for sleeve measurements
const BENT_ARM = "M 41 101 C 49 104 54 114 57 128 L 68 164 C 70 171 67 176 62 178 L 41 210 C 35 213 30 207 33 201 L 51 168 L 36 133 Z";

/** @param {{back?: boolean, bentArm?: boolean}} [o] */
function standing({ back = false, bentArm = false } = {}) {
  const torso = mirrored([0, 70], [[4, 70, 8, 71, 8, 74], ...NECK_TO_SHOULDER, [39, 110, 36, 122, 36, 133], ...SIDE_AND_LEG]);
  const arm = open([41, 101], ARM) + " Z";
  const armLine = open([8, 71], [[8, 73, 8, 73, 8, 74], ...NECK_TO_SHOULDER, ...ARM]);
  const neckLine = open([8, 71], [[8, 73, 8, 73, 8, 74], ...NECK_TO_SHOULDER]);
  const sideLine = open([36, 133], SIDE_AND_LEG);
  return [
    s("line", { class: "floor", x1: -70, y1: 460.5, x2: 70, y2: 460.5 }),
    bentArm ? s("path", { class: "body", d: BENT_ARM }) : s("path", { class: "body", d: arm }),
    flip({ class: "body", d: arm }),
    s("path", { class: "body", d: torso }),
    s("ellipse", { class: "body", cx: 0, cy: 46, rx: 18, ry: 26 }),
    s("ellipse", { class: "line", cx: 0, cy: 46, rx: 18, ry: 26 }),
    bentArm ? [s("path", { class: "line", d: neckLine }), s("path", { class: "line", d: BENT_ARM })] : s("path", { class: "line", d: armLine }),
    flip({ class: "line", d: armLine }),
    s("path", { class: "line", d: sideLine }), flip({ class: "line", d: sideLine }),
    back ? [                                      // what tells you this is the back: spine, shoulder blades, seat
      s("path", { class: "hint", d: "M 0 92 L 0 232" }),
      s("path", { class: "hint", d: "M 9 118 C 16 128 18 140 14 152" }), s("path", { class: "hint", d: "M -9 118 C -16 128 -18 140 -14 152" }),
      s("path", { class: "hint", d: "M 0 232 C 4 246 14 252 26 250" }), s("path", { class: "hint", d: "M 0 232 C -4 246 -14 252 -26 250" }),
    ] : [                                         // and the front: collar bones, navel
      s("path", { class: "hint", d: "M 4 97 C 14 99 24 99 33 101" }), s("path", { class: "hint", d: "M -4 97 C -14 99 -24 99 -33 101" }),
      s("circle", { class: "hint", cx: 0, cy: 200, r: 1.3 }),
    ],
  ];
}

// ---- standing figure, side view (facing right) ---------------------------------
const PROFILE = "M 8 74 C 9 84 14 96 20 112 C 27 128 31 138 31 146 C 31 160 27 176 27 192 C 27 210 24 228 21 240 " +
  "C 19 262 18 300 12 337 C 12 348 9 360 8 372 C 7 400 6 420 6 438 C 8 446 30 450 38 455 C 40 458 38 460 34 460 " +
  "C 10 460 -6 460 -10 460 C -14 460 -14 452 -11 446 C -9 442 -8 440 -8 438 C -9 420 -17 395 -17 372 " +
  "C -17 355 -12 347 -12 337 C -14 310 -22 285 -24 262 C -26 252 -31 248 -31 240 C -31 225 -22 208 -19 192 " +
  "C -17 176 -24 160 -26 146 C -28 128 -27 110 -20 98 C -14 90 -9 84 -8 74 Z";
const PROFILE_ARM = "M -9 104 C -10 140 -8 170 -6 190 C -4 215 0 235 2 250 C 2 265 4 285 8 292 C 12 292 13 275 12 250 " +
  "C 11 225 9 200 8 190 C 8 160 8 130 7 104 C 4 98 -6 98 -9 104 Z";
const PROFILE_HEAD = "M 2 20 C 14 20 22 30 22 42 L 27 53 L 22 56 C 22 64 18 72 8 74 L -8 74 C -16 68 -19 58 -19 46 C -19 30 -10 20 2 20 Z";

function profile({ wall = false } = {}) {
  return [
    s("line", { class: "floor", x1: -70, y1: 460.5, x2: 70, y2: 460.5 }),
    wall ? s("line", { class: "floor", x1: -33, y1: 10, x2: -33, y2: 460 }) : null,
    shape(PROFILE), shape(PROFILE_HEAD), shape(PROFILE_ARM),
  ];
}

// ---- seated, side view: for the body rise ---------------------------------------
const SEATED = "M 8 74 C 9 84 14 96 20 112 C 27 128 31 138 31 146 C 31 160 27 176 27 192 C 27 206 27 218 30 226 " +
  "L 88 226 C 98 226 105 232 105 242 L 100 372 C 108 378 124 382 128 388 C 129 391 127 392 124 392 L 86 392 " +
  "C 83 392 82 388 84 384 L 84 372 L 80 264 L 60 260 L -22 260 C -30 260 -33 254 -32 246 C -31 228 -22 208 -19 192 " +
  "C -17 176 -24 160 -26 146 C -28 128 -27 110 -20 98 C -14 90 -9 84 -8 74 Z";
const SEATED_ARM = "M -9 104 C -10 140 -8 165 -4 186 C -2 196 4 202 12 204 L 50 222 C 56 224 60 218 55 213 L 20 190 " +
  "C 12 172 9 135 7 104 C 4 98 -6 98 -9 104 Z";

function seated() {
  return [
    s("line", { class: "floor", x1: -80, y1: 392.5, x2: 140, y2: 392.5 }),
    s("path", { class: "prop", d: "M -46 260 L 70 260 L 70 268 L -46 268 Z M -40 268 L -40 392 M 62 268 L 62 392" }),
    shape(SEATED), shape(PROFILE_HEAD), shape(SEATED_ARM),
  ];
}

// ---- hand, seen from the back, fingers together and thumb held away -----------------
function hand() {
  const finger = (x, top) => s("rect", { class: "body line", x, y: top, width: 16, height: 140 - top, rx: 8 });
  const palm = "M -34 120 L -34 150 C -34 180 -24 200 -22 235 L 22 235 C 24 200 33 180 33 150 L 33 120";
  return [
    s("rect", { class: "body line", x: -78, y: 150, width: 56, height: 18, rx: 9, transform: "rotate(-38 -30 165)" }),
    finger(-34, 40), finger(-17, 26), finger(0, 36), finger(17, 62),
    s("path", { class: "body", d: palm + " Z" }), s("path", { class: "line", d: palm }),
  ];
}

// ---- foot, seen from above, heel against a wall -----------------------------------
const FOOT = "M 0 222 C -16 222 -22 205 -20 185 C -18 160 -27 135 -30 108 C -32 88 -30 62 -25 44 C -22 30 -8 24 -2 36 " +
  "C 6 30 14 36 16 46 C 24 44 28 54 28 62 C 34 66 36 80 34 100 C 34 130 24 168 20 190 C 20 210 12 222 0 222 Z";

function foot() {
  return [
    s("rect", { class: "prop", x: -62, y: 8, width: 126, height: 216 }),
    s("line", { class: "floor", x1: -100, y1: 224.5, x2: 100, y2: 224.5 }),
    shape(FOOT),
    s("path", { class: "hint", d: "M -2 36 L 0 48 M 16 46 L 16 56 M 28 62 L 26 70" }),
  ];
}

const FIGURES = {
  front: { caption: "Front", viewBox: "-158 8 322 462", draw: () => standing() },
  back: { caption: "Back", viewBox: "-158 8 322 462", draw: () => standing({ back: true }) },
  backArm: { caption: "Back, hand on hip", viewBox: "-158 8 322 462", draw: () => standing({ back: true, bentArm: true }), tx: 80 },
  side: { caption: "Side", viewBox: "-158 8 322 462", draw: () => profile() },
  sideWall: { caption: "Side, against a wall", viewBox: "-158 2 322 468", draw: () => profile({ wall: true }) },
  seated: { caption: "Seated, side", viewBox: "-158 8 322 395", draw: seated, tx: 64 },
  hand: { caption: "Back of the hand", viewBox: "-128 12 322 232", draw: hand, tx: 62 },
  foot: { caption: "Foot from above", viewBox: "-150 0 322 236", draw: foot, tx: 78 },
};

// ---- marks -------------------------------------------------------------------
// Every mark function takes the mark and tx, the x position where labels start.

/** Break a label into lines of at most n characters, at spaces. */
function wrap(text, n) {
  const out = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > n) { out.push(line); line = word; } else line = line ? line + " " + word : word;
  }
  if (line) out.push(line);
  return out;
}

/** A label beside the figure, joined to a point by a thin line. side "left" puts it on the left. */
function callout(x, y, text, ghost, side, tx) {
  const lines = wrap(String(text).replace(/\n/g, " "), 16);
  const left = side === "left";
  const lx = left ? -tx : tx;
  return [
    s("line", { class: "leader", x1: left ? x - 2 : x + 2, y1: y, x2: left ? lx + 3 : lx - 3, y2: y }),
    s("text", { class: ghost ? "ghost-text" : null, "text-anchor": left ? "end" : "start", y: y - (lines.length - 1) * 6.5 + 4 },
      lines.map((t, i) => s("tspan", { x: lx, dy: i ? 13 : 0 }, t))),
  ];
}

/** A tape round the body or a limb at one level: solid across the front, dashed behind. */
function girth({ y, rx, cx = 0, ry = Math.max(2, rx * 0.15), label, ghost = false, side = "right" }, tx) {
  const cls = ghost ? "tape ghost" : "tape";
  return [
    s("path", { class: cls + " back", d: `M ${cx - rx} ${y} A ${rx} ${ry} 0 0 1 ${cx + rx} ${y}` }),
    s("path", { class: cls, d: `M ${cx - rx} ${y} A ${rx} ${ry} 0 0 0 ${cx + rx} ${y}` }),
    label ? callout(side === "left" ? cx - rx : cx + rx, y, label, ghost, side, tx) : null,
  ];
}

/** A straight piece of tape, as a girth looks from the side. */
function seg({ x1, y1, x2, y2, label, ghost = false, side = "right" }, tx) {
  const left = side === "left";
  const [ax, ay] = (left ? x1 < x2 : x1 > x2) ? [x1, y1] : [x2, y2];
  return [s("line", { class: ghost ? "tape ghost" : "tape", x1, y1, x2, y2 }), label ? callout(ax, ay, label, ghost, side, tx) : null];
}

/** A tape lying along the surface of the body, given as an SVG path. */
function path({ d, label, at, ghost = false, side = "right" }, tx) {
  return [s("path", { class: ghost ? "tape ghost" : "tape", d }), label ? callout(at[0], at[1], label, ghost, side, tx) : null];
}

/** A straight distance with a tick at each end. */
function dim({ x1, y1, x2, y2, label, side = "right", at }, tx) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = (-(y2 - y1) / len) * 5, ny = ((x2 - x1) / len) * 5;
  const p = at || [(x1 + x2) / 2, (y1 + y2) / 2];
  return [
    s("path", { class: "dim", d: `M ${x1} ${y1} L ${x2} ${y2} M ${x1 - nx} ${y1 - ny} L ${x1 + nx} ${y1 + ny} M ${x2 - nx} ${y2 - ny} L ${x2 + nx} ${y2 + ny}` }),
    label ? callout(p[0], p[1], label, false, side, tx) : null,
  ];
}

/** A landmark: a small ring with an optional label. */
const dot = ({ x, y, label, side = "left" }, tx) => [s("circle", { class: "lm", cx: x, cy: y, r: 2.6 }), label ? callout(x, y, label, true, side, tx) : null];

/** A prop such as a book or a ruler. */
const box = ({ x, y, w, h: hh, label, side = "right" }, tx) => [s("rect", { class: "prop", x, y, width: w, height: hh }),
  label ? callout(side === "left" ? x : x + w, y + hh / 2, label, true, side, tx) : null];

const MARKS = { girth, seg, path, dim, dot, box };

// ---- which measurement is drawn on which figure ---------------------------------
// Close-ups, so the labels are readable: "x y width height" of the part of the figure to show.
const HEAD = "-158 6 322 150", UPPER = "-158 40 322 200", TORSO = "-158 58 322 232", LEGS = "-158 212 322 256";
const WAIST_GHOST = { type: "girth", y: 192, rx: 28, ghost: true, side: "left", label: "Natural waist" };

/** @type {Record<string, Array<{fig: keyof typeof FIGURES, box?: string, alt: string, marks: Array<Record<string, any>>}>>} */
const OVERLAYS = {
  height: [{ fig: "sideWall", alt: "Side view of a figure standing with heels, seat and shoulders against a wall, a book flat on the head, and the height measured from the floor to the underside of the book.",
    marks: [{ type: "box", x: -33, y: 14, w: 60, h: 6, label: "Book flat on the head,\nsquare to the wall" },
      { type: "dim", x1: -46, y1: 20, x2: -46, y2: 460, label: "Height: floor\nto top of head", side: "left" }] }],
  head: [
    { fig: "front", box: HEAD, alt: "Front view of the head with a tape drawn round it just above the eyebrows.",
      marks: [{ type: "girth", y: 38, rx: 18.6, ry: 2.5, label: "Just above the\neyebrows and ears" }] },
    { fig: "side", box: HEAD, alt: "Side view of the head with the tape slightly higher at the front than at the back, round the widest part of the back of the head.",
      marks: [{ type: "seg", x1: 22.5, y1: 38, x2: -19.5, y2: 47, label: "Round the widest part\nof the back of the head", side: "left" }] },
  ],
  neck: [
    { fig: "front", box: HEAD, alt: "Front view of the neck with a tape drawn round it just below the Adam's apple.",
      marks: [{ type: "girth", y: 82, rx: 8.8, ry: 2, label: "Just below the\nAdam's apple" }] },
    { fig: "side", box: HEAD, alt: "Side view of the neck with the tape sloping down from the front to the bump at the base of the neck.",
      marks: [{ type: "seg", x1: 10.5, y1: 82, x2: -11, y2: 89, label: "Slopes down to the bump\nat the base of the neck", side: "left" },
        { type: "dot", x: -11.5, y: 90, side: "right", label: "C7" }] },
  ],
  shoulder_width: [{ fig: "back", box: UPPER, alt: "Back view of the shoulders with a tape running from one shoulder point to the other, curving over the upper back.",
    marks: [{ type: "path", d: "M -41 101 C -20 90 20 90 41 101", at: [41, 101], label: "Shoulder point to\nshoulder point, over\nthe curve of the back" },
      { type: "dot", x: -41, y: 101, label: "Shoulder point:\nbony tip" }, { type: "dot", x: 41, y: 101 }] }],
  chest: [
    { fig: "front", box: TORSO, alt: "Front view of a standing figure with a tape drawn level round the fullest part of the chest, passing under the arms.",
      marks: [{ type: "girth", y: 146, rx: 36.5, label: "Chest / bust:\nfullest part,\nunder the arms" }, { type: "dot", x: -36, y: 133, label: "Armpit" }] },
    { fig: "side", box: TORSO, alt: "Side view showing the tape level from front to back, with a dotted line showing the mistake of the tape dipping at the back.",
      marks: [{ type: "seg", x1: 32, y1: 146, x2: -27, y2: 146, label: "Level, over the\nshoulder blades", side: "left" },
        { type: "seg", x1: 32, y1: 146, x2: -24, y2: 166, ghost: true, label: "Not dipping\nat the back" }] },
  ],
  upper_chest: [{ fig: "front", box: TORSO, alt: "Front view with a tape drawn level high under the armpits, above the fullest part of the chest.",
    marks: [{ type: "girth", y: 134, rx: 36.5, label: "Upper chest: high\nunder the armpits" },
      { type: "girth", y: 148, rx: 36.5, ghost: true, side: "left", label: "Fullest chest\nis lower" }] }],
  underbust: [{ fig: "front", box: TORSO, alt: "Front view with a tape drawn level round the ribcage just below the bust.",
    marks: [{ type: "girth", y: 163, rx: 33.5, label: "Underbust: ribcage\njust below the bust" },
      { type: "girth", y: 146, rx: 36.5, ghost: true, side: "left", label: "Fullest bust" }] }],
  waist_natural: [{ fig: "front", box: TORSO, alt: "Front view with a tape drawn level round the narrowest part of the torso, between the lowest rib and the top of the hip bone.",
    marks: [{ type: "girth", y: 192, rx: 28, label: "Natural waist:\nnarrowest part" },
      { type: "dot", x: -29.5, y: 176, label: "Lowest rib" }, { type: "dot", x: -31, y: 206, label: "Top of hip bone:\nwaist is halfway" }] }],
  waist_trouser: [{ fig: "front", box: TORSO, alt: "Front view with a tape drawn round the body where a trouser waistband sits, below the natural waist.",
    marks: [{ type: "girth", y: 210, rx: 31.5, label: "Where the\nwaistband sits" }, WAIST_GHOST] }],
  high_hip: [{ fig: "front", box: TORSO, alt: "Front view with a tape drawn level round the body at the top of the hip bones, below the natural waist and above the fullest hip.",
    marks: [{ type: "girth", y: 205, rx: 30.5, label: "High hip: level with\nthe top of the hip bones" },
      { type: "girth", y: 240, rx: 38, ghost: true, side: "left", label: "Fullest hip" }, { ...WAIST_GHOST, y: 190 }] }],
  hip: [
    { fig: "front", box: TORSO, alt: "Front view of a standing figure with feet together and a tape drawn level round the fullest part of the hips and seat.",
      marks: [{ type: "girth", y: 240, rx: 38, label: "Hip / seat:\nfullest part" }, WAIST_GHOST] },
    { fig: "side", box: TORSO, alt: "Side view showing the tape level at the height where the seat sticks out furthest to the rear.",
      marks: [{ type: "seg", x1: 21.5, y1: 240, x2: -32, y2: 240, label: "Level with where the\nseat sticks out most", side: "left" }, { type: "dot", x: -31, y: 240, side: "right" }] },
  ],
  back_length: [{ fig: "back", box: TORSO, alt: "Back view with a tape running from the bump at the base of the neck straight down the spine to the natural waist.",
    marks: [{ type: "dim", x1: 0, y1: 90, x2: 0, y2: 192, label: "Down the spine,\nfollowing the back" }, { type: "dot", x: 0, y: 90, label: "C7: bump at the\nbase of the neck" },
      { ...WAIST_GHOST, label: "Natural waist\n(tie a cord)" }] }],
  torso_girth: [
    { fig: "front", alt: "Front view with a tape running from the middle of one shoulder down over the chest and through the legs.",
      marks: [{ type: "path", d: "M 24 96 C 28 130 22 200 3 254", at: [24, 150], label: "From mid-shoulder,\ndown the front,\nthrough the legs" },
        { type: "dot", x: 24, y: 96, side: "left", label: "Mid-shoulder" }] },
    { fig: "side", alt: "Side view showing the tape as one loop: down the front, through the legs and up the back over the seat to the same shoulder point.",
      marks: [{ type: "path", d: "M 0 97 C 24 104 36 135 31 160 C 27 200 22 240 0 257 C -20 262 -34 248 -31 232 C -24 195 -30 120 0 97", at: [-27, 150], side: "left",
        label: "One loop, up the back\nto the same point" }] },
  ],
  arm_length: [{ fig: "backArm", box: TORSO, alt: "Back view with the hand on the hip and the elbow bent, and a tape from the shoulder point over the point of the elbow to the wrist bone.",
    marks: [{ type: "path", d: "M 41 101 C 52 108 58 135 67 168 L 40 205", at: [67, 166], label: "Over the point\nof the elbow" },
      { type: "dot", x: 41, y: 101, label: "Shoulder point" }, { type: "dot", x: 40, y: 205, label: "Wrist bone,\nlittle-finger side" }] }],
  cb_sleeve: [{ fig: "backArm", box: TORSO, alt: "Back view with the hand on the hip, and a tape from the centre back of the neck across the shoulder point, over the elbow to the wrist bone.",
    marks: [{ type: "path", d: "M 0 90 C 14 92 30 96 41 101 C 52 108 58 135 67 168 L 40 205", at: [67, 166], label: "Across the shoulder,\nover the elbow" },
      { type: "dot", x: 0, y: 90, label: "Start: C7, centre\nback of the neck" }, { type: "dot", x: 40, y: 205, label: "End: wrist bone" }] }],
  bicep: [{ fig: "front", box: TORSO, alt: "Front view with a tape round the fullest part of the relaxed upper arm, near the armpit.",
    marks: [{ type: "girth", cx: 44.5, y: 140, rx: 8, label: "Upper arm: fullest part,\narm hanging relaxed" }] }],
  forearm: [{ fig: "front", box: TORSO, alt: "Front view with a tape round the fullest part of the forearm, just below the elbow.",
    marks: [{ type: "girth", cx: 52.5, y: 204, rx: 7, label: "Forearm: fullest part,\njust below the elbow" }] }],
  wrist: [{ fig: "hand", alt: "Back of a hand with a tape round the wrist over the bony knob on the little-finger side.",
    marks: [{ type: "girth", y: 218, rx: 23.5, ry: 3.5, label: "Wrist: over the\nwrist bone" }, { type: "dot", x: 19, y: 216, side: "right" }] }],
  hand: [{ fig: "hand", alt: "Back of a flat hand, fingers together and thumb held away, with a tape round the knuckles and the thumb left outside.",
    marks: [{ type: "girth", cx: -0.5, y: 130, rx: 35, ry: 4, label: "Hand: round the knuckles,\nthumb left out" }] }],
  ring_finger: [{ fig: "hand", alt: "Back of a hand with a strip round the base of the ring finger and a dot on its knuckle.",
    marks: [{ type: "girth", cx: 8, y: 112, rx: 8.8, ry: 2, label: "Base of the finger" }, { type: "dot", x: 8, y: 80, side: "left", label: "Knuckle: the ring\nmust pass it" }] }],
  inseam: [{ fig: "front", box: LEGS, alt: "Front view of the legs with a book held level between them against the body, and the distance from the book straight down to the floor.",
    marks: [{ type: "box", x: -15, y: 249, w: 30, h: 5, side: "left", label: "Book held level,\nsnug against the body" },
      { type: "dim", x1: 0, y1: 254, x2: 0, y2: 460, label: "Inside leg: straight\ndown to the floor" }] }],
  outseam: [{ fig: "front", alt: "Front view with a tape from the natural waist at the side, over the curve of the hip, straight down to the floor.",
    marks: [{ type: "path", d: "M 28 192 C 29 210 39 224 39.5 240 L 39.5 460", at: [39.5, 330], label: "From the waist at the\nside, over the hip,\nto the floor" }, WAIST_GHOST] }],
  rise: [{ fig: "seated", alt: "Side view of a figure sitting upright on a hard flat stool, with the distance from the natural waist at the side straight down to the seat.",
    marks: [{ type: "seg", x1: 27, y1: 192, x2: -19, y2: 192, ghost: true, side: "left", label: "Natural waist" },
      { type: "dim", x1: 2, y1: 192, x2: 2, y2: 260, side: "left", at: [-32, 236], label: "Body rise: waist\ndown to the seat" }] }],
  thigh: [{ fig: "front", box: LEGS, alt: "Front view of the legs with a tape round the top of one thigh, just below the crotch.",
    marks: [{ type: "girth", cx: 19.7, y: 268, rx: 17.8, label: "Thigh: fullest part,\njust below the crotch" }] }],
  knee: [{ fig: "front", box: LEGS, alt: "Front view of the legs with a tape level round one knee over the middle of the kneecap.",
    marks: [{ type: "girth", cx: 16.5, y: 337, rx: 9, label: "Knee: over the middle\nof the kneecap" }] }],
  calf: [{ fig: "front", box: LEGS, alt: "Front view of the legs with a tape level round the fullest part of one calf.",
    marks: [{ type: "girth", cx: 16.8, y: 372, rx: 10.6, label: "Calf: fullest part" }] }],
  ankle: [{ fig: "front", box: LEGS, alt: "Front view of the legs with a tape level round the narrowest part of one ankle, just above the ankle bones.",
    marks: [{ type: "girth", cx: 16, y: 434, rx: 5.6, label: "Ankle: narrowest point,\nabove the ankle bone" }] }],
  foot_length: [{ fig: "foot", alt: "A foot seen from above on a sheet of paper with the heel against a wall, and the length from the wall to the tip of the longest toe.",
    marks: [{ type: "dim", x1: 50, y1: 224, x2: 50, y2: 24, label: "Foot length: wall to\nthe longest toe" }, { type: "dot", x: -14, y: 25, label: "Longest toe" }] }],
  foot_width: [{ fig: "foot", alt: "A foot seen from above with a straight line across the widest part of the forefoot, between the bulges at the base of the big toe and the little toe.",
    marks: [{ type: "box", x: -44, y: 60, w: 12, h: 80 }, { type: "box", x: 36, y: 60, w: 12, h: 80, label: "A book against\neach side" },
      { type: "dim", x1: -32, y1: 100, x2: 36, y2: 100, at: [-32, 100], side: "left", label: "Foot width:\nstraight across" }] }],
  // not a measurement: the points the guide keeps referring to
  _landmarks: [
    { fig: "front", alt: "Front view of a standing figure with the landmarks used in the guide marked: shoulder point, armpit, lowest rib, top of the hip bone, crotch level, wrist bone, kneecap and ankle bone.",
      marks: [{ type: "dot", x: 41, y: 101, side: "right", label: "Shoulder point" }, { type: "dot", x: -36, y: 133, label: "Armpit level" },
        { type: "dot", x: -29.5, y: 176, label: "Lowest rib" }, { type: "dot", x: 0, y: 200, side: "right", label: "Navel" },
        { type: "dot", x: -31, y: 206, label: "Top of hip bone" }, { type: "dot", x: 0, y: 253, label: "Crotch level" },
        { type: "dot", x: 61, y: 249, side: "right", label: "Wrist bone" }, { type: "dot", x: 16.5, y: 337, side: "right", label: "Kneecap" },
        { type: "dot", x: 21.5, y: 440, side: "right", label: "Ankle bone" }] },
    { fig: "back", box: UPPER, alt: "Back view of the shoulders with the bump at the base of the neck and the shoulder points marked.",
      marks: [{ type: "dot", x: 0, y: 90, label: "C7: bump at the\nbase of the neck" }, { type: "dot", x: 41, y: 101, side: "right", label: "Shoulder point" }] },
  ],
};

/** Keys that have a diagram. */
export const DIAGRAM_KEYS = Object.keys(OVERLAYS).filter((k) => !k.startsWith("_"));

/**
 * The diagram for one measurement: one figure per view, or null when it has none.
 * @param {string} key @returns {Element|null}
 */
export function diagramFor(key) {
  const views = OVERLAYS[key];
  if (!views) return null;
  return h("div", { class: "fig-set" }, views.map((v) => {
    const fig = FIGURES[v.fig];
    const tx = fig.tx || 64;
    return h("figure", {},
      s("svg", { class: "fig", viewBox: v.box || fig.viewBox, role: "img", "aria-label": v.alt },
        s("title", {}, v.alt), fig.draw(), v.marks.map((m) => MARKS[m.type](m, tx))),
      views.length > 1 ? h("figcaption", {}, fig.caption) : null);
  }));
}
