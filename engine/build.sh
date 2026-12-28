#!/bin/sh
# Rebuilds apps/web/src/code/engine.wasm after changing the Rust engine.
# Needs the wasm32-unknown-unknown target (rustup target add wasm32-unknown-unknown).
set -e
cd "$(dirname "$0")"
cargo test --lib
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/engine.wasm ../apps/web/src/code/engine.wasm
