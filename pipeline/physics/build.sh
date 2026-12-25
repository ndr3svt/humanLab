#!/bin/bash
# Builds site/data/physics.wasm. Needs only clang with the wasm32 target and wasm-ld. The finished file is in the repository; nobody has to run this to use the page.
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -ffast-math -fno-finite-math-only -msimd128 -mbulk-memory -nostdlib -fno-builtin-memset -fno-builtin-memcpy -Wall -Wextra -Wno-unused-parameter -Wl,--no-entry -Wl,--strip-all -Wl,--initial-memory=4194304 -Wl,-z,stack-size=65536 -o ../../site/data/physics.wasm *.c && ls -l ../../site/data/physics.wasm | awk '{print $5" bytes"}'
