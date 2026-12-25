#!/bin/sh
# src/cv.c → src/cv.wasm (clang과 wasm-ld가 있어야 한다)
cd "$(dirname "$0")/.." && clang --target=wasm32 -O3 -msimd128 -ffast-math -nostdlib -fno-builtin-memset -fno-builtin-memcpy -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=65536 -Wl,--initial-memory=1048576 -Wl,--max-memory=536870912 -o src/cv.wasm src/cv.c && ls -l src/cv.wasm
