//! Runs a model script (Rhai, Rust-like syntax) and returns the parts it creates as JSON.
use rhai::{Array, Dynamic, Engine};
use serde_json::{json, Value};
use std::{cell::RefCell, rc::Rc};

type Parts = Rc<RefCell<Vec<Value>>>;

fn num(d: &Dynamic) -> f64 { d.as_float().unwrap_or_else(|_| d.as_int().unwrap_or(0) as f64) }
fn nums(a: &[Dynamic]) -> Vec<Value> {
    a.iter().map(|d| match d.clone().try_cast::<Array>() { Some(v) => Value::Array(nums(&v)), None => json!(num(d)) }).collect()
}
const MAX_PARTS: usize = 3000;

fn push(p: &Parts, part: Value) -> i64 {
    let mut p = p.borrow_mut();
    if p.len() <= MAX_PARTS { p.push(part); }
    p.len() as i64 - 1
}
fn set(p: &Parts, id: i64, key: &str, v: Value) {
    if let Some(part) = p.borrow_mut().get_mut(id as usize) { if !part.is_null() { part[key] = v; } }
}

type Res<T> = Result<T, Box<rhai::EvalAltResult>>;

fn fail<T>(msg: String) -> Res<T> { Err(msg.into()) }

/// A shape that is still on the scene (operations consume parts and leave `null` behind).
fn take(p: &Parts, id: i64) -> Res<Value> {
    match p.borrow().get(id as usize) {
        Some(v) if !v.is_null() => Ok(v.clone()),
        _ => fail(format!("part {id} does not exist or was already consumed")),
    }
}
fn ids(d: &Dynamic) -> Vec<i64> {
    match d.clone().try_cast::<Array>() {
        Some(a) => a.iter().filter_map(|x| x.as_int().ok()).collect(),
        None => d.as_int().into_iter().collect(),
    }
}
/// Replaces part `id` with an operation node over `children`; the look (colour, material) is kept.
fn wrap(p: &Parts, id: i64, kind: &str, params: Vec<Value>) {
    let mut p = p.borrow_mut();
    let mut node = json!({"kind": kind, "position": [0, 0, 0], "scale": [1, 1, 1], "params": params});
    for key in LOOK { if let Some(v) = p[id as usize].get(key) { node[key] = v.clone(); } }
    p[id as usize] = node;
}
const LOOK: [&str; 7] = ["color", "metalness", "roughness", "clearcoat", "opacity", "mat", "glow"];

fn boolean(p: &Parts, op: &str, a: i64, tools: &Dynamic) -> Res<()> {
    for b in ids(tools) {
        if a == b { return fail(format!("{op}: a part cannot be combined with itself")); }
        let (x, y) = (take(p, a)?, take(p, b)?);
        wrap(p, a, "bool", vec![json!(op), x, y]);
        p.borrow_mut()[b as usize] = Value::Null;
    }
    Ok(())
}

/// Smooths a closed 2D outline (Catmull-Rom); points with a third value 1 stay sharp.
fn smooth(points: &[Dynamic], per: i64) -> Array {
    let pts: Vec<(f64, f64, bool)> = points.iter().filter_map(|d| d.clone().try_cast::<Array>())
        .filter(|a| a.len() >= 2).map(|a| (num(&a[0]), num(&a[1]), a.get(2).is_some_and(|s| num(s) > 0.5))).collect();
    let n = pts.len();
    let per = per.clamp(1, 24);
    let mut out = Array::new();
    let pair = |x: f64, y: f64| Dynamic::from(vec![Dynamic::from(x), Dynamic::from(y)]);
    for i in 0..n {
        if n < 3 { break; }
        let (a, b, c, d) = (pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]);
        let m1 = if b.2 { (c.0 - b.0, c.1 - b.1) } else { ((c.0 - a.0) / 2.0, (c.1 - a.1) / 2.0) };
        let m2 = if c.2 { (c.0 - b.0, c.1 - b.1) } else { ((d.0 - b.0) / 2.0, (d.1 - b.1) / 2.0) };
        for k in 0..per {
            let t = k as f64 / per as f64;
            let (t2, t3) = (t * t, t * t * t);
            let h = |p0: f64, v0: f64, p1: f64, v1: f64| (2.0 * t3 - 3.0 * t2 + 1.0) * p0 + (t3 - 2.0 * t2 + t) * v0 + (-2.0 * t3 + 3.0 * t2) * p1 + (t3 - t2) * v1;
            out.push(pair(h(b.0, m1.0, c.0, m2.0), h(b.1, m1.1, c.1, m2.1)));
        }
    }
    out
}

pub fn run(code: &str) -> String {
    let parts: Parts = Default::default();
    let mut e = Engine::new();
    e.set_max_operations(3_000_000);
    e.set_max_expr_depths(128, 96);
    e.set_max_array_size(10_000);
    e.set_max_string_size(10_000);
    e.set_max_call_levels(32);

    // Every shape takes one array of numbers, so integers and decimals can be mixed.
    macro_rules! shape {
        ($name:literal, $kind:literal, $pos:expr, $size:expr, $params:expr) => {{
            let p = parts.clone();
            e.register_fn($name, move |a: Array| {
                let v: Vec<f64> = a.iter().map(num).collect();
                let g = |i: usize| v.get(i).copied().unwrap_or(1.0);
                push(&p, json!({"kind": $kind, "position": $pos(&g), "scale": $size(&g), "params": $params(&g)}))
            });
        }};
    }
    type G<'a> = &'a dyn Fn(usize) -> f64;
    let at = |g: G| [g(0), g(1), g(2)];
    let none = |_: G| Vec::<f64>::new();
    shape!("cube", "box", at, |g: G| [g(3), g(4), g(5)], none);
    shape!("rbox", "rbox", at, |_: G| [1.0; 3], |g: G| vec![g(3), g(4), g(5), g(6)]);
    shape!("sphere", "sphere", at, |g: G| [g(3) * 2.0; 3], none);
    shape!("cylinder", "cylinder", at, |g: G| [g(3) * 2.0, g(4), g(3) * 2.0], none);
    shape!("cone", "cone", at, |g: G| [g(3) * 2.0, g(4), g(3) * 2.0], none);
    shape!("torus", "torus", at, |_: G| [1.0; 3], |g: G| vec![g(3), g(4)]);

    let p = parts.clone();
    e.register_fn("lathe", move |at: Array, profile: Array| {
        push(&p, json!({"kind": "lathe", "position": nums(&at), "scale": [1, 1, 1], "params": nums(&profile)}))
    });
    let p = parts.clone();
    e.register_fn("extrude", move |at: Array, profile: Array, width: Dynamic, bevel: Dynamic, taper: Dynamic| {
        push(&p, json!({"kind": "extrude", "position": nums(&at), "scale": [1, 1, 1], "params": [nums(&profile), num(&width), num(&bevel), num(&taper)]}))
    });
    let p = parts.clone();
    e.register_fn("finish", move |id: i64, clearcoat: Dynamic, opacity: Dynamic| {
        set(&p, id, "clearcoat", json!(num(&clearcoat)));
        set(&p, id, "opacity", json!(num(&opacity)));
    });
    let p = parts.clone();
    e.register_fn("loft", move |at: Array, sections: Array, arches: Array| {
        push(&p, json!({"kind": "loft", "position": nums(&at), "scale": [1, 1, 1], "params": [nums(&sections), nums(&arches)]}))
    });
    let p = parts.clone();
    e.register_fn("tube", move |path: Array, r0: Dynamic, r1: Dynamic| {
        push(&p, json!({"kind": "tube", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [nums(&path), num(&r0), num(&r1)]}))
    });
    let p = parts.clone();
    e.register_fn("color", move |id: i64, c: &str| set(&p, id, "color", json!(c)));
    let p = parts.clone();
    e.register_fn("rotate", move |id: i64, a: Array| set(&p, id, "rotation", Value::Array(nums(&a))));
    let p = parts.clone();
    e.register_fn("material", move |id: i64, metal: Dynamic, rough: Dynamic| {
        set(&p, id, "metalness", json!(num(&metal)));
        set(&p, id, "roughness", json!(num(&rough)));
    });

    // Operations: they combine or repeat parts (the geometry itself is built by the viewer).
    for op in ["cut", "join", "common"] {
        let p = parts.clone();
        e.register_fn(op, move |a: i64, b: Dynamic| boolean(&p, op, a, &b));
    }
    let p = parts.clone();
    e.register_fn("copy", move |id: i64| -> Res<i64> { let v = take(&p, id)?; Ok(push(&p, v)) });
    let p = parts.clone();
    e.register_fn("remove", move |id: i64| { if let Some(v) = p.borrow_mut().get_mut(id as usize) { *v = Value::Null; } });
    let p = parts.clone();
    e.register_fn("inset", move |body: i64, tool: i64| -> Res<i64> {
        let (b, t) = (take(&p, body)?, take(&p, tool)?);
        let piece = push(&p, b.clone());
        wrap(&p, piece, "bool", vec![json!("common"), b.clone(), t.clone()]);
        wrap(&p, body, "bool", vec![json!("cut"), b, t]);
        p.borrow_mut()[tool as usize] = Value::Null;
        Ok(piece)
    });
    let p = parts.clone();
    e.register_fn("mirror", move |id: i64| -> Res<i64> {
        let v = take(&p, id)?;
        let new = push(&p, v.clone());
        wrap(&p, new, "mirror", vec![v]);
        Ok(new)
    });
    let p = parts.clone();
    e.register_fn("radial", move |id: i64, count: i64, center: Array, axis: &str| -> Res<()> {
        let v = take(&p, id)?;
        wrap(&p, id, "radial", vec![v, json!(count.clamp(1, 200)), Value::Array(nums(&center)), json!(axis)]);
        Ok(())
    });
    let p = parts.clone();
    e.register_fn("drape", move |id: i64, path: Array, radius: Dynamic| -> Res<i64> {
        let v = take(&p, id)?;
        Ok(push(&p, json!({"kind": "drape", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [v, nums(&path), num(&radius)]})))
    });
    let p = parts.clone();
    e.register_fn("move", move |id: i64, d: Array| -> Res<()> {
        let v = take(&p, id)?;
        let at: Vec<f64> = (0..3).map(|i| v["position"][i].as_f64().unwrap_or(0.0) + d.get(i).map(num).unwrap_or(0.0)).collect();
        set(&p, id, "position", json!(at));
        Ok(())
    });
    let p = parts.clone();
    e.register_fn("scale", move |id: i64, by: Array| -> Res<()> {
        let v = take(&p, id)?;
        let s: Vec<f64> = (0..3).map(|i| v["scale"][i].as_f64().unwrap_or(1.0) * by.get(i).map(num).unwrap_or(1.0)).collect();
        set(&p, id, "scale", json!(s));
        Ok(())
    });

    // Free-form surfaces.
    let p = parts.clone();
    e.register_fn("skin", move |at: Array, sections: Array| {
        push(&p, json!({"kind": "skin", "position": nums(&at), "scale": [1, 1, 1], "params": [nums(&sections)]}))
    });
    let p = parts.clone();
    e.register_fn("prism", move |axis: &str, outline: Array, from: Dynamic, to: Dynamic| {
        push(&p, json!({"kind": "prism", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [axis, nums(&outline), num(&from), num(&to)]}))
    });
    let p = parts.clone();
    e.register_fn("sweep", move |path: Array, profile: Array, end_scale: Dynamic| {
        push(&p, json!({"kind": "sweep", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [nums(&path), nums(&profile), num(&end_scale)]}))
    });
    let p = parts.clone();
    e.register_fn("hull", move |points: Array| {
        push(&p, json!({"kind": "hull", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [nums(&points)]}))
    });
    let p = parts.clone();
    e.register_fn("nurbs", move |rows: Array, degree_u: i64, degree_v: i64, thickness: Dynamic| {
        push(&p, json!({"kind": "nurbs", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [nums(&rows), degree_u, degree_v, num(&thickness)]}))
    });
    let p = parts.clone();
    e.register_fn("subd", move |vertices: Array, faces: Array, creases: Array, levels: i64| {
        push(&p, json!({"kind": "subd", "position": [0, 0, 0], "scale": [1, 1, 1], "params": [nums(&vertices), nums(&faces), nums(&creases), levels.clamp(0, 5)]}))
    });
    e.register_fn("smooth", |points: Array, per: i64| smooth(&points, per));

    // Ready-made materials.
    macro_rules! material {
        ($name:literal, $color:expr, $metal:expr, $rough:expr, $coat:expr) => {{
            let p = parts.clone();
            e.register_fn($name, move |id: i64| {
                set(&p, id, "mat", json!($name));
                set(&p, id, "color", json!($color));
                set(&p, id, "metalness", json!($metal));
                set(&p, id, "roughness", json!($rough));
                set(&p, id, "clearcoat", json!($coat));
            });
        }};
    }
    material!("carbon", "#2a2d31", 0.35, 0.42, 0.8);
    material!("rubber", "#0e0f11", 0.0, 0.82, 0.0);
    material!("chrome", "#eef1f5", 1.0, 0.08, 0.0);
    macro_rules! tinted {
        ($name:literal, $metal:expr, $rough:expr, $coat:expr) => {{
            let p = parts.clone();
            e.register_fn($name, move |id: i64, c: &str| {
                set(&p, id, "mat", json!($name));
                set(&p, id, "color", json!(c));
                set(&p, id, "metalness", json!($metal));
                set(&p, id, "roughness", json!($rough));
                set(&p, id, "clearcoat", json!($coat));
            });
        }};
    }
    tinted!("paint", 0.55, 0.32, 1.0);
    tinted!("glass", 0.2, 0.02, 1.0);
    tinted!("metal", 1.0, 0.3, 0.0);
    tinted!("plastic", 0.0, 0.5, 0.0);
    for name in ["metal", "plastic"] {
        let p = parts.clone();
        e.register_fn(name, move |id: i64, c: &str, rough: Dynamic| {
            set(&p, id, "mat", json!(name));
            set(&p, id, "color", json!(c));
            set(&p, id, "metalness", json!(if name == "metal" { 1.0 } else { 0.0 }));
            set(&p, id, "roughness", json!(num(&rough)));
        });
    }
    let p = parts.clone();
    e.register_fn("light", move |id: i64, c: &str, power: Dynamic| {
        set(&p, id, "color", json!(c));
        set(&p, id, "glow", json!(num(&power)));
    });

    match e.run(code) {
        Ok(()) if parts.borrow().len() > MAX_PARTS => json!({"error": format!("too many parts: the limit is {MAX_PARTS}")}),
        Ok(()) => json!({"parts": parts.borrow().iter().filter(|v| !v.is_null()).collect::<Vec<_>>()}),
        Err(err) => json!({"error": err.to_string()}),
    }
    .to_string()
}

// Plain C ABI, so the web side needs no binding generator.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 { Box::leak(vec![0u8; len].into_boxed_slice()).as_mut_ptr() }

/// Returns a pointer to [u32 length][utf-8 JSON]. The page creates a fresh instance per run, so memory is not freed.
///
/// # Safety
/// `ptr`/`len` must describe a buffer obtained from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn run_script(ptr: *const u8, len: usize) -> *const u8 {
    let out = run(&String::from_utf8_lossy(std::slice::from_raw_parts(ptr, len)));
    let mut buf = (out.len() as u32).to_le_bytes().to_vec();
    buf.extend_from_slice(out.as_bytes());
    Box::leak(buf.into_boxed_slice()).as_ptr()
}

#[cfg(test)]
mod tests {
    #[test]
    fn loops_make_parts() {
        let out = super::run("for i in 0..4 { let c = cube([i, 0, 0, 1, 1, 1]); color(c, \"#ff0000\"); }");
        assert_eq!(out.matches("\"box\"").count(), 4);
    }
    #[test]
    fn operations_consume_their_tools() {
        let out = super::run("let a = cube([0,0,0, 2,2,2]); paint(a, \"#ff0000\"); let b = sphere([0,0,0, 1]); cut(a, b);");
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["parts"].as_array().unwrap().len(), 1);
        assert_eq!(v["parts"][0]["kind"], "bool");
        assert_eq!(v["parts"][0]["color"], "#ff0000");
    }
    #[test]
    fn a_consumed_part_is_an_error() {
        assert!(super::run("let a = cube([0,0,0,1,1,1]); let b = cube([0,0,0,1,1,1]); cut(a, b); cut(a, b);").contains("consumed"));
    }
    #[test]
    fn nurbs_keeps_the_control_grid() {
        let out = super::run("nurbs([[[0,0,0],[0,0,1]], [[1,0,0],[1,0,1,2.0]]], 3, 3, 0.01);");
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["parts"][0]["kind"], "nurbs");
        assert_eq!(v["parts"][0]["params"][0][1][1][3], 2.0);
    }
    #[test]
    fn too_many_parts_is_an_error() {
        assert!(super::run("for i in 0..3001 { cube([0,0,0,1,1,1]); }").contains("too many parts"));
    }
    #[test]
    fn errors_are_reported() {
        assert!(super::run("loop {}").contains("error"));
    }
}
