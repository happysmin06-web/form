/* 모두 시험한다: node tests/all.mjs */
let good = 0, bad = 0; for (const f of ['./files.mjs', './link.mjs', './figure.mjs', './map.mjs', './route.mjs', './plan.mjs']) { const [a, b] = (await import(f)).default; good += a; bad += b; }
console.log(`통과 ${good} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
