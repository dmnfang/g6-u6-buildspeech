const $ = s => document.querySelector(s);
const get = (pool, id) => ITEMS[pool].find(i => i.id === id);
const shuffle = a => [...a].sort(() => Math.random() - 0.5);
const cap = s => s[0].toUpperCase() + s.slice(1);

// Each question reads its sensible answers from animal[key] (or from the chosen problem for "fix")
const Q = [
  { key: "place", pool: "places", ask: a => `Where do ${a.plural} live?` },
  { key: "food", pool: "foods", ask: a => `What do ${a.plural} eat?` },
  { key: "problem", pool: "problems", ask: () => "What is the big problem?" },
  { key: "fix", pool: "solutions", ask: () => "What can we do?" }
];
const TYPE = { animal: "animals", place: "places", food: "foods", problem: "problems", fix: "solutions" };

// Speech pages, one per line. {s} = slot filled from the quiz, cap = capitalise,
// function = text built from the answers
const LINES = [
  [`Let’s save the `, { s: "animal" }, "."],
  [{ s: "animal", cap: 1 }, " live ", { s: "place" }, "."],
  [{ s: "animal", cap: 1 }, " eat ", { s: "food" }, "."],
  [{ s: "problem", cap: 1 }, R => ` ${R.problem.be || "is"} a big problem.`],
  ["We can ", { s: "fix" }, "."]
];

let st;

// Images: tries .webp first, then .png, then falls back to the emoji. The result is remembered per image.
const EXTS = ["webp", "png"], found = {};
const pic = (pool, it) => {
  const k = `${pool}/${it.id}`, i = found[k] ?? 0;
  if (i >= EXTS.length) return `<span class="pic"><span class="emo">${it.emoji}</span></span>`;
  return `<span class="pic"><img src="images/${k}.${EXTS[i]}" alt="" data-k="${k}" data-i="${i}" data-e="${it.emoji}" onload="imgOk(this)" onerror="imgFail(this)"></span>`;
};
function imgOk(img) { found[img.dataset.k] = +img.dataset.i; }
function imgFail(img) {
  const i = +img.dataset.i + 1;
  if (i < EXTS.length) { img.dataset.i = i; img.src = `images/${img.dataset.k}.${EXTS[i]}`; return; }
  found[img.dataset.k] = EXTS.length;
  img.outerHTML = `<span class="emo">${img.dataset.e}</span>`;
}

function start(animal) {
  st = { animal, step: 0, ans: {}, screen: "quiz", page: 0, show: new Set(), lock: false, opts: {} };
  render();
}
function newAnimal() {
  const others = ITEMS.animals.filter(a => !st || a !== st.animal);
  start(others[Math.floor(Math.random() * others.length)]);
}

// Sensible answers, keeping only ids that exist in the pool.
// Solutions come from the problem the student just picked; everything else from the animal.
function goodIds(q) {
  const ids = q.key === "fix"
    ? [].concat((ITEMS.problems.find(p => p.id === st.ans.problem) || {}).fix || [])
    : [].concat(st.animal[q.key]);
  return ids.filter(id => ITEMS[q.pool].some(i => i.id === id));
}
function opts(q) {
  const good = goodIds(q);
  const pickFrom = good.length ? good : ITEMS[q.pool].map(i => i.id); // never crash on bad data
  const one = pickFrom[Math.floor(Math.random() * pickFrom.length)];
  return (st.opts[st.step] ??= shuffle([
    get(q.pool, one),
    ...shuffle(ITEMS[q.pool].filter(i => !good.includes(i.id) && i.id !== one)).slice(0, 3)
  ]));
}

// Answer scaffold for the A row in the left panel; the blank stays empty during the quiz
function scaffold(q) {
  const a = st.animal, blank = `<span class="blank"></span>`;
  return {
    place: [`${cap(a.plural)} live `, blank, "."],
    food: [`${cap(a.plural)} eat `, blank, "."],
    problem: [blank, " is a big problem."],
    fix: ["We can ", blank, "."]
  }[q.key].join("");
}

function quiz() {
  const bar = `<div class="bar">${Q.map((_, i) => `<i class="${i < st.step ? "on" : ""}"></i>`).join("")}</div>`;
  if (st.step >= Q.length) {
    const chips = Q.map(q => {
      const it = get(q.pool, st.ans[q.key]);
      return `<div class="chip">${pic(q.pool, it)}<span>${it.word}</span></div>`;
    }).join("");
    return `${bar}<div class="done"><div class="chips">${chips}</div><button class="btn pri big" data-a="speech">Make speech</button></div>`;
  }
  const q = Q[st.step];
  const tiles = opts(q).map(it => `<button class="tile" data-id="${it.id}">${pic(q.pool, it)}<span class="lbl">${it.word}</span></button>`).join("");
  return `${bar}<div class="grid">${tiles}</div>`;
}

const SVG = `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;
const ARROW_L = `<svg ${SVG} width="32" height="32"><path d="M15 5l-7 7 7 7"/></svg>`;
const ARROW_R = `<svg ${SVG} width="32" height="32"><path d="M9 5l7 7-7 7"/></svg>`;

function speechLine(i, R) {
  const out = [];
  LINES[i].forEach((p, j) => {
    if (typeof p === "string") {
      // closing punctuation is glued to the box before it, so the two wrap as one and the period never sits alone on a line
      if (/^[.,!?]+$/.test(p) && out.length) out.push(`<span class="nw">${out.pop()}${p}</span>`);
      else out.push(p);
      return;
    }
    if (typeof p === "function") { out.push(p(R)); return; }
    const it = R[p.s], k = `${i}-${j}`;
    let w = p.s === "animal" ? it.plural : it.word;
    if (p.cap) w = cap(w);
    out.push(st.show.has(k)
      ? `<button class="slot word c-${p.s}" data-k="${k}">${w}</button>`
      : `<button class="slot img c-${p.s}" data-k="${k}">${pic(TYPE[p.s], it)}</button>`);
  });
  return out.join("");
}

// One line of the speech per page, with back/next arrows at the bottom right
function speech() {
  const R = { animal: st.animal };
  Q.forEach(q => (R[q.key] = get(q.pool, st.ans[q.key])));
  const last = LINES.length - 1;
  return `
    <div class="script"><p>${speechLine(st.page, R)}</p></div>
    <div class="pager">
      <span class="pg">${st.page + 1} / ${LINES.length}</span>
      <button class="btn arrow" data-a="prev" aria-label="Previous" ${st.page === 0 ? "disabled" : ""}>${ARROW_L}</button>
      <button class="btn pri arrow" data-a="next" aria-label="Next" ${st.page === last ? "disabled" : ""}>${ARROW_R}</button>
    </div>`;
}

function go(d) {
  st.page = Math.min(LINES.length - 1, Math.max(0, st.page + d));
  render();
}
function flipAll() {
  const keys = [];
  LINES.forEach((l, i) => l.forEach((p, j) => p.s && keys.push(`${i}-${j}`)));
  st.show = keys.every(k => st.show.has(k)) ? new Set() : new Set(keys);
  render();
}

const HOME_ICON = `<svg viewBox="0 0 256 256" fill="currentColor" width="20" height="20" aria-hidden="true" focusable="false"><path d="M224,120v96a8,8,0,0,1-8,8H160a8,8,0,0,1-8-8V164a4,4,0,0,0-4-4H108a4,4,0,0,0-4,4v52a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V120a16,16,0,0,1,4.69-11.31l80-80a16,16,0,0,1,22.62,0l80,80A16,16,0,0,1,224,120Z"/></svg>`;

// Full screen (hidden where the browser doesn't support it)
const root = document.documentElement;
const FS_OK = !!(root.requestFullscreen || root.webkitRequestFullscreen);
const inFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const fsIcon = () => `<svg ${SVG} width="22" height="22" stroke-width="2.5"><path d="${inFs() ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"}"/></svg>`;
function toggleFs() {
  if (inFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
}
["fullscreenchange", "webkitfullscreenchange"].forEach(ev =>
  document.addEventListener(ev, () => { const b = $("[data-a=fs]"); if (b) b.innerHTML = fsIcon(); }));

function render() {
  const sp = st.screen === "speech", a = st.animal;
  const asking = !sp && st.step < Q.length, q = Q[st.step];
  const under = asking
    ? `<div class="qa c-${q.key}"><div class="q">${q.ask(a)}</div><div class="a">${scaffold(q)}</div></div>`
    : `<div class="name">${a.word}</div>`;
  $("#app").innerHTML = `
    <header>
      <div class="head-left">
        <a class="btn icon" href="https://dmnfang.github.io/unit-corner/#g6-u6" aria-label="Unit Corner" title="Unit Corner">${HOME_ICON}</a>
        <h1>Save the animals</h1>
      </div>
      <div class="nav">
        ${sp ? `<button class="btn" data-a="flip">Flip all</button>` : ""}
        <button class="btn" data-a="redo">Redo quiz</button>
        <button class="btn pri" data-a="new">New animal</button>
        ${FS_OK ? `<button class="btn icon" data-a="fs" aria-label="Full screen">${fsIcon()}</button>` : ""}
      </div>
    </header>
    <main>
      <section class="panel left"><div class="animal-card">${pic("animals", a)}${under}</div></section>
      <section class="panel right ${sp ? "speech" : ""}">${sp ? speech() : quiz()}</section>
    </main>`;
}

$("#app").onclick = e => {
  const b = e.target.closest("[data-a],.tile,.slot");
  if (!b) return;
  if (b.dataset.a) {
    ({
      new: newAnimal, redo: () => start(st.animal), flip: flipAll, fs: toggleFs,
      speech: () => { st.screen = "speech"; st.page = 0; render(); },
      prev: () => go(-1), next: () => go(1)
    })[b.dataset.a]();
    return;
  }
  if (b.classList.contains("slot")) {
    const k = b.dataset.k;
    st.show.has(k) ? st.show.delete(k) : st.show.add(k);
    render();
    return;
  }
  if (st.lock) return;
  const q = Q[st.step];
  if (REQUIRE_CORRECT && !goodIds(q).includes(b.dataset.id)) {
    b.classList.add("wrong");
    setTimeout(() => b.classList.remove("wrong"), 400);
    return;
  }
  b.classList.add("right");
  st.lock = true;
  setTimeout(() => { st.ans[q.key] = b.dataset.id; st.step++; st.lock = false; render(); }, 500);
};

document.addEventListener("keydown", e => {
  if (!st || st.screen !== "speech") return;
  if (e.key === "ArrowRight") go(1);
  if (e.key === "ArrowLeft") go(-1);
});

// Warn about answers that point at ids missing from the data
const missing = (who, pool, ids) => [].concat(ids).forEach(id => {
  if (!ITEMS[pool].some(i => i.id === id)) console.warn(`data.js: ${who} uses "${id}" which is not in ${pool}`);
});
ITEMS.animals.forEach(an => Q.filter(q => q.key !== "fix").forEach(q => missing(`${an.id}.${q.key}`, q.pool, an[q.key])));
ITEMS.problems.forEach(pr => pr.fix ? missing(`${pr.id}.fix`, "solutions", pr.fix) : console.warn(`data.js: problem "${pr.id}" has no fix`));

newAnimal();
