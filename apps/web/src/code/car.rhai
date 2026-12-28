// An original track supercar built from code only. Front is +X, units are metres.
let GREEN = "#0d5a34";
let GOLD = "#d0a85c";

fn black(id) { plastic(id, "#0b0c0e", 0.55); }

// A complete wheel: tyre, hub, spokes, brake disc and caliper. s = wheel side
fn wheel(cx, cy, cz, s, R, gold) {
  let w = 0.16;
  let tire = lathe([cx, cy, cz], [[R*0.71,-w*0.95],[R*0.86,-w*1.06],[R*0.96,-w*0.98],[R,-w*0.72],[R,w*0.72],[R*0.96,w*0.98],[R*0.86,w*1.06],[R*0.71,w*0.95],[R*0.71,-w*0.95]]);
  rubber(tire); rotate(tire, [90,0,0]);
  let barrel = lathe([cx, cy, cz], [[R*0.72,-w*0.9],[R*0.72,w*0.93],[R*0.685,w*0.98],[R*0.64,w*0.86],[R*0.64,-w*0.9],[R*0.72,-w*0.9]]);
  paint(barrel, gold); rotate(barrel, [90,0,0]);
  let face = cz + s*w*0.88;
  let spoke = prism("z", [[cx-0.034,cy+0.05],[cx-0.023,cy+R*0.36],[cx-0.084,cy+R*0.665],[cx-0.046,cy+R*0.665],[cx,cy+R*0.47],[cx+0.046,cy+R*0.665],[cx+0.084,cy+R*0.665],[cx+0.023,cy+R*0.36],[cx+0.034,cy+0.05]], face - 0.028, face + 0.022);
  paint(spoke, gold); radial(spoke, 9, [cx,cy,cz], "z");
  let hub = cylinder([cx, cy, face, 0.082, 0.05]); paint(hub, gold); rotate(hub, [90,0,0]);
  let nut = cylinder([cx, cy, face + s*0.035, 0.045, 0.04]); metal(nut, "#1b1d20", 0.35); rotate(nut, [90,0,0]);
  let cap = sphere([cx, cy, face + s*0.055, 0.022]); chrome(cap);
  let disc = lathe([cx, cy, cz], [[0.09,-0.012],[R*0.6,-0.012],[R*0.6,0.012],[0.09,0.012],[0.09,-0.012]]);
  metal(disc, "#6d7178", 0.42); rotate(disc, [90,0,0]);
  for i in 0..24 {
    let a = i.to_float() * PI() / 12.0;
    let hole = cylinder([cx + R*0.47*cos(a), cy + R*0.47*sin(a), cz + s*0.013, 0.009, 0.004]); black(hole); rotate(hole, [90,0,0]);
  }
  let outer = []; let inner = [];
  for i in 0..9 {
    let a = 2.45 + i.to_float() * 0.17;
    outer.push([cx + R*0.625*cos(a), cy + R*0.625*sin(a)]);
    inner.insert(0, [cx + R*0.4*cos(a), cy + R*0.4*sin(a)]);
  }
  let caliper = prism("z", outer + inner, cz + s*0.012, cz + s*0.07); paint(caliper, "#c8161d");
}

// ===== Lower body: 7 points per section, the fourth is the sharp shoulder =====
fn section(x, low, w, side, top, wt, deck, mid) {
  [x, [[low,0.0],[low,w*0.86],[low+0.1,w*0.985],[side,w,1],[top,wt],[deck,wt*0.52],[mid,0.0]]]
}
let body = skin([0,0,0], [
  section(-2.24, 0.45, 0.80, 0.70, 0.90, 0.68, 0.89, 0.90),
  section(-1.95, 0.32, 0.93, 0.78, 0.985, 0.76, 0.945, 0.95),
  section(-1.28, 0.24, 0.985, 0.83, 1.035, 0.76, 0.925, 0.945),
  section(-0.62, 0.19, 0.89, 0.71, 0.885, 0.73, 0.865, 0.885),
  section( 0.10, 0.19, 0.865, 0.69, 0.845, 0.71, 0.85, 0.865),
  section( 0.80, 0.19, 0.89, 0.70, 0.865, 0.72, 0.825, 0.85),
  section( 1.36, 0.21, 0.965, 0.70, 0.895, 0.74, 0.735, 0.745),
  section( 1.90, 0.21, 0.925, 0.54, 0.715, 0.68, 0.595, 0.605),
  section( 2.24, 0.23, 0.80, 0.39, 0.485, 0.57, 0.45, 0.455),
  section( 2.36, 0.27, 0.64, 0.33, 0.385, 0.47, 0.375, 0.378)
]);
paint(body, GREEN);

// Wheel arches
for x in [1.36, -1.30] {
  for s in [-1.0, 1.0] {
    let well = cylinder([x, 0.37, s*0.86, 0.445, 0.66]); rotate(well, [90,0,0]); cut(body, well);
  }
}
// Front intake and side intakes: dark pieces inset in the body
black(inset(body, prism("x", smooth([[-0.46,0.25,1],[0.46,0.25,1],[0.38,0.40],[-0.38,0.40]], 5), 2.12, 2.6)));
for s in [-1.0, 1.0] {
  black(inset(body, prism("x", [[s*0.53,0.26],[s*0.78,0.27],[s*0.71,0.37],[s*0.56,0.39]], 2.08, 2.6)));
  // Air intake behind the door
  black(inset(body, prism("z", smooth([[-0.62,0.50,1],[-0.48,0.73],[-0.84,0.71],[-0.82,0.52]], 5), s*0.80, s*1.2)));
}
// Front hood vents
for s in [-1.0, 1.0] {
  let vent = inset(body, prism("y", smooth([[1.22,s*0.12],[1.72,s*0.17],[1.66,s*0.40],[1.26,s*0.36]], 5), 0.55, 1.1));
  carbon(vent);
  for k in 0..4 {
    let x = 1.31 + k.to_float()*0.095;
    let y = 0.775 - (x - 1.3)*0.21;
    let slat = drape(vent, [[x,y,s*0.155],[x+0.01,y,s*0.355]], 0.008); black(slat);
  }
}
// Headlights
for s in [-1.0, 1.0] {
  let lens = inset(body, prism("y", smooth([[1.70,s*0.60],[1.90,s*0.54],[2.17,s*0.58],[2.14,s*0.70],[1.88,s*0.74]], 6), 0.40, 1.0));
  glass(lens, "#0c1014");
  let drl = drape(lens, [[2.12,0.56,s*0.60],[2.10,0.57,s*0.68],[1.90,0.70,s*0.70],[1.76,0.80,s*0.63]], 0.011);
  light(drl, "#eaf4ff", 2.2);
  let eye = drape(lens, [[1.90,0.69,s*0.62],[2.02,0.63,s*0.62]], 0.026); chrome(eye);
}

// ===== Cabin and glass =====
fn roofline(x, w, top) {
  let h = top - 0.76;
  [x, [[0.70,0.0],[0.70,w],[0.76 + h*0.28, w*0.975],[0.76 + h*0.74, w*0.84],[0.76 + h*0.95, w*0.62],[top, w*0.32],[top+0.008,0.0]]]
}
let cabin = skin([0,0,0], [
  roofline(-1.72, 0.40, 0.955), roofline(-1.20, 0.64, 1.115), roofline(-0.62, 0.70, 1.268),
  roofline(-0.10, 0.71, 1.310), roofline(0.30, 0.70, 1.262), roofline(0.72, 0.685, 1.075),
  roofline(1.12, 0.63, 0.83)
]);
paint(cabin, GREEN);
let screen = inset(cabin, prism("z", [[0.20,1.20],[0.23,1.42],[1.20,0.91],[1.04,0.80]], -0.555, 0.555));
glass(screen, "#070a0f");
let rear = inset(cabin, prism("z", [[-0.66,1.18],[-0.70,1.42],[-1.66,1.03],[-1.52,0.90]], -0.47, 0.47));
glass(rear, "#070a0f");
for s in [-1.0, 1.0] {
  let side = inset(cabin, prism("z", smooth([[0.80,0.89,1],[0.30,1.165],[-0.12,1.232],[-0.52,1.195],[-1.14,0.945,1],[-0.3,0.90]], 6), s*0.45, s*1.2));
  glass(side, "#070a0f");
  let pillar = drape(side, [[-0.30,0.90,s*0.70],[-0.34,1.05,s*0.68],[-0.40,1.21,s*0.56]], 0.02); black(pillar);
}
// Roof ribs
for s in [-1.0, 1.0] {
  for k in 0..3 {
    let z = s*(0.10 + k.to_float()*0.065);
    let rib = drape(cabin, [[-0.05,1.33,z],[-0.35,1.31,z],[-0.62,1.27,z]], 0.012); carbon(rib);
  }
}

// ===== Door lines and handles =====
for s in [-1.0, 1.0] {
  let door = drape(body, [[0.78,0.84,s*0.89],[0.86,0.62,s*0.90],[0.76,0.38,s*0.89],[0.55,0.33,s*0.89],[-0.25,0.33,s*0.88],[-0.42,0.45,s*0.89],[-0.48,0.66,s*0.90],[-0.44,0.82,s*0.88]], 0.0045);
  black(door);
  let handle = drape(body, [[-0.34,0.76,s*0.90],[-0.14,0.765,s*0.89]], 0.014); chrome(handle);
  let stripe = drape(body, [[0.82,0.335,s*0.89],[0.3,0.325,s*0.88],[-0.2,0.325,s*0.88],[-0.66,0.34,s*0.90]], 0.012); metal(stripe, GOLD, 0.3);
  // Mirror
  let arm = sweep([[0.66,0.90,s*0.70],[0.66,0.96,s*0.84],[0.64,0.99,s*0.95]], [[-0.035,-0.008],[0.035,-0.008],[0.035,0.008],[-0.035,0.008]], 0.8); black(arm);
  let cup = skin([0, 0, s*0.99], [[0.53,[[0.99,0.0],[0.985,0.10],[1.03,0.125],[1.08,0.10],[1.09,0.0]]],[0.64,[[0.97,0.0],[0.975,0.11],[1.035,0.135],[1.09,0.11],[1.10,0.0]]],[0.74,[[1.01,0.0],[1.015,0.04],[1.035,0.05],[1.055,0.04],[1.06,0.0]]]]);
  carbon(cup);
}

// ===== Aero: front splitter, side skirts and fins =====
let splitter = prism("y", smooth([[2.44,-0.52],[2.44,0.52],[2.27,0.83],[1.85,0.95,1],[1.84,-0.95,1],[2.27,-0.83]], 6), 0.155, 0.19);
carbon(splitter);
for s in [-1.0, 1.0] {
  let skirt = sweep([[0.90,0.19,s*0.87],[0.1,0.19,s*0.86],[-0.82,0.20,s*0.90]], [[-0.05,-0.035],[0.07,-0.035],[0.07,-0.005],[-0.05,0.04]], 1.0); carbon(skirt);
  for k in 0..2 {
    let y = 0.34 + k.to_float()*0.13;
    let canard = hull([[2.34,y-0.045,s*0.70],[2.02,y+0.035,s*0.90],[2.00,y+0.035,s*0.98],[2.14,y+0.0,s*0.99],[2.34,y-0.06,s*0.70],[2.02,y+0.02,s*0.90],[2.00,y+0.02,s*0.98],[2.14,y-0.015,s*0.99]]);
    carbon(canard);
  }
  for x in [1.36, -1.30] {
    let arc = [];
    for i in 0..13 {
      let a = 0.1 + i.to_float() * 0.245;
      arc.push([x + 0.455*cos(a), 0.37 + 0.455*sin(a), s*(if x > 0.0 { 0.95 } else { 0.975 })]);
    }
    let lip = sweep(arc, [[-0.022,-0.012],[0.022,-0.012],[0.022,0.012],[-0.022,0.012]], 1.0); black(lip);
  }
  for k in 0..3 {
    let x = 1.22 + k.to_float()*0.12;
    let gill = drape(body, [[x,0.90,s*0.80],[x+0.09,0.87,s*0.92]], 0.014); black(gill);
  }
}

// Wheel arches
for x in [1.36, -1.30] {
  for s in [-1.0, 1.0] {
    let arc = [];
    for i in 0..13 {
      let a = 0.0 + i.to_float() * PI() / 12.0;
      arc.push([x + 0.438*cos(a), 0.37 + 0.438*sin(a), s*0.71]);
    }
    black(sweep(arc, [[-0.18,-0.006],[0.18,-0.006],[0.18,0.006],[-0.18,0.006]], 1.0));
  }
}

// Dark core, so nothing shows through the openings
for x in [1.36, -1.30] {
  let core = rbox([x, 0.42, 0.0, 0.8, 0.34, 1.06, 0.05]); black(core);
}
for k in 0..3 {
  let y = 0.285 + k.to_float()*0.036;
  let bar = drape(body, [[2.34,y,-0.40],[2.37,y,0.0],[2.34,y,0.40]], 0.005); metal(bar, "#4a4e55", 0.4);
}

// ===== Rear =====
black(rbox([-2.22, 0.56, 0.0, 0.10, 0.24, 1.42, 0.03]));
let tail = drape(body, [[-2.26,0.80,-0.70],[-2.27,0.80,-0.3],[-2.27,0.80,0.3],[-2.26,0.80,0.70]], 0.022);
light(tail, "#ff1a22", 1.6);
let diffuser = prism("y", [[-1.82,-0.78],[-2.36,-0.84],[-2.36,0.84],[-1.82,0.78]], 0.27, 0.31); carbon(diffuser);
for k in 0..7 {
  let z = -0.66 + k.to_float()*0.22;
  let fin = prism("z", [[-1.80,0.28],[-2.38,0.30],[-2.40,0.17],[-2.05,0.19]], z - 0.008, z + 0.008); carbon(fin);
}
for s in [-1.0, 1.0] {
  let pipe = lathe([-2.30, 0.46, s*0.11], [[0.062,-0.09],[0.085,-0.09],[0.085,0.09],[0.062,0.09],[0.062,-0.09]]); chrome(pipe); rotate(pipe, [0,0,90]);
  let soot = cylinder([-2.25, 0.46, s*0.11, 0.063, 0.02]); black(soot); rotate(soot, [0,0,90]);
}

// Rear wing with top-mounted supports
let blade = smooth([[-1.90,1.355],[-2.02,1.385],[-2.22,1.385],[-2.34,1.425,1],[-2.20,1.345],[-2.02,1.325]], 6);
carbon(prism("z", blade, -0.95, 0.95));
for s in [-1.0, 1.0] {
  let plate = prism("z", smooth([[-1.86,1.43,1],[-2.40,1.47,1],[-2.40,1.27],[-2.24,1.21],[-1.98,1.27]], 4), s*0.95, s*0.975);
  carbon(plate);
  let mark = drape(plate, [[-2.02,1.33,s*0.98],[-2.28,1.39,s*0.98]], 0.012); metal(mark, GOLD, 0.3);
  let neck = sweep([[-1.66,0.93,s*0.42],[-1.80,1.30,s*0.42],[-1.93,1.47,s*0.42],[-2.08,1.455,s*0.42],[-2.12,1.39,s*0.42]], [[-0.012,-0.028],[0.012,-0.028],[0.012,0.028],[-0.012,0.028]], 1.0);
  metal(neck, "#24272b", 0.35);
}

// ===== Wheels =====
for s in [-1.0, 1.0] {
  wheel(1.36, 0.365, s*0.83, s, 0.365, GOLD);
  wheel(-1.30, 0.385, s*0.84, s, 0.385, GOLD);
}
