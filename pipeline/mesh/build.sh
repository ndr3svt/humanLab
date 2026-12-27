#!/bin/bash
# Builds site/data/mesh.bin, like pipeline/physics/build.sh. The finished file is in the repository.
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -ffast-math -msimd128 -mbulk-memory -nostdlib -fno-builtin-memset -Wall -Wextra -Wno-unused-parameter -Wl,--no-entry -Wl,--strip-all -Wl,--initial-memory=131072 -Wl,-z,stack-size=16384 -o ../../site/data/mesh.bin mesh.c && ls -l ../../site/data/mesh.bin | awk '{print $5" bytes"}'
