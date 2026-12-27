//! Runs a model script (Rhai, Rust-like syntax) and returns the parts it creates as JSON.
use rhai::{Array, Dynamic, Engine};
use serde_json::{json, Value};
use std::{cell::RefCell, rc::Rc};

type Parts = Rc<RefCell<Vec<Value>>>;

fn num(d: &Dynamic) -> f64 { d.as_float().unwrap_or_else(|_| d.as_int().unwrap_or(0) as f64) }
fn nums(a: &[Dynamic]) -> Vec<Value> {
    a.iter().map(|d| match d.clone().try_cast::<Array>() { Some(v) => Value::Array(nums(&v)), None => json!(num(d)) }).collect()
}
fn push(p: &Parts, part: Value) -> i64 {
    let mut p = p.borrow_mut();
    if p.len() < 3000 { p.push(part); }
    p.len() as i64 - 1
}
fn set(p: &Parts, id: i64, key: &str, v: Value) {
    if let Some(part) = p.borrow_mut().get_mut(id as usize) { part[key] = v; }
}

pub fn run(code: &str) -> String {
    let parts: Parts = Default::default();
    let mut e = Engine::new();
    e.set_max_operations(3_000_000);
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

    match e.run(code) {
        Ok(()) => json!({"parts": *parts.borrow()}),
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
    fn errors_are_reported() {
        assert!(super::run("loop {}").contains("error"));
    }
}
