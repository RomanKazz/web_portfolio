const byId = id => document.getElementById(id);
const arena = byId("arena");
const world = byId("world");
const dot = byId("dot");
const progress = byId("progress");
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const tiles = [...world.querySelectorAll(".tile")].map(el => {
  const x = Number(el.dataset.x), y = Number(el.dataset.y);
  el.style.left = x + "px";
  el.style.top = y + "px";
  return { el, x, y, w: el.offsetWidth, h: el.offsetHeight, sink: 0, speed: 0 };
});
const size = 24, step = 1 / 120;
const keys = new Map();
const held = action => [...keys.values()].includes(action);
const p = { x: 0, y: 0, vx: 0, vy: 0, facing: 1 };
let ground, checkpoint, camera, scale, visibleWidth, buffer, grace, squash, squashSpeed;
let won, elapsed, started, bestX, deaths, dust = [];

// Align the landing edge with the ink of each word, including its font's ascender space.
const metrics = document.createElement("canvas").getContext("2d");
for (const tile of tiles.filter(t => t.el.classList.contains("word"))) {
  const style = getComputedStyle(tile.el);
  metrics.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
  const ascent = metrics.measureText(tile.el.textContent).actualBoundingBoxAscent;
  const baseline = document.createElement("span");
  baseline.style.display = "inline-block";
  tile.el.append(baseline);
  tile.inkInset = baseline.offsetTop - ascent;
  baseline.remove();
  tile.el.style.top = (tile.y - tile.inkInset) + "px";
}
function resize() {
  scale = Math.min(arena.clientHeight / 355, arena.clientWidth / 355);
  visibleWidth = arena.clientWidth / scale;
  byId("view").style.transform = 'translateY(' + (arena.clientHeight - 355 * scale) / 2 + 'px) scale(' + scale + ')';
  for (const tile of tiles) {
    tile.w = tile.el.offsetWidth;
    tile.h = tile.el.offsetHeight - (tile.inkInset || 0);
  }
}
function targetCamera() {
  return clamp(p.x - visibleWidth * .31, 0, Math.max(0, world.offsetWidth - visibleWidth));
}
function spawn() {
  ground = checkpoint;
  Object.assign(p, { x: ground.x + 14, y: ground.y + ground.sink - size, vx: 0, vy: 0, facing: 1 });
  camera = targetCamera();
  grace = .095;
  buffer = squash = squashSpeed = 0;
}
function restart() {
  checkpoint = tiles[0];
  for (const t of tiles) { t.sink = t.speed = 0; t.el.style.transform = ""; }
  for (const f of dust) f.el.remove();
  dust = [];
  elapsed = bestX = deaths = 0;
  started = won = false;
  keys.clear();
  byId("chapter").textContent = checkpoint.el.dataset.save;
  byId("notice").textContent = "";
  byId("result").hidden = true;
  spawn();
  render();
}
function burst(x, y, power) {
  if (reduced.matches) return;
  for (let i = 0; i < 6; i++) {
    const el = document.createElement("i");
    el.className = "puff";
    const radius = 2 + Math.random() * 3;
    el.style.width = el.style.height = radius + "px";
    world.append(el);
    dust.push({ el, x, y, vx: (i % 2 ? 1 : -1) * (22 + Math.random() * power),
      vy: -15 - Math.random() * 65, life: .32 });
  }
}
function finish() {
  won = true;
  keys.clear();
  progress.value = 1;
  byId("score").textContent = 'Время: ' + elapsed.toFixed(1).replace('.', ',') + ' с · Падений: ' + deaths;
  byId("notice").textContent = "Выход найден.";
  byId("result").hidden = false;
  byId("replay").focus({ preventScroll: true });
}
function land(tile, impact) {
  ground = tile;
  p.y = tile.y + tile.sink - size;
  p.vy = 0;
  const force = clamp(impact / 550, .12, 1);
  tile.speed = 105 * force;
  squashSpeed = 7 * force;
  burst(p.x + size / 2, p.y + size, 68 * force);
  if (tile.el.dataset.save && tile.x > checkpoint.x) {
    checkpoint = tile;
    byId("chapter").textContent = tile.el.dataset.save;
    byId("notice").textContent = "Точка возврата сохранена.";
  }
  if (tile.el.hasAttribute("data-exit")) finish();
}
function simulate(dt) {
  if (won) return;
  if (started) elapsed += dt;
  for (const t of tiles) {
    if (t.speed === 0 && t.sink === 0 && t !== ground) continue;
    const rest = t === ground ? 1.8 : 0;
    t.speed += ((rest - t.sink) * 295 - t.speed * 16) * dt;
    t.sink += t.speed * dt;
    if (Math.abs(t.sink - rest) + Math.abs(t.speed) < .02) { t.sink = rest; t.speed = 0; }
    t.el.style.transform = 'scaleY(' + (1 - t.sink / t.h) + ')';
  }
  if (ground) p.y = ground.y + ground.sink - size;
  grace = ground ? .095 : Math.max(0, grace - dt);
  if (buffer > 0 && grace > 0) {
    if (ground) ground.speed += 28;
    ground = null;
    buffer = grace = 0;
    p.vy = held("jump") ? -585 : -385;
    squash = -.16;
    squashSpeed = 0;
  }
  buffer = Math.max(0, buffer - dt);
  const direction = Number(held("right")) - Number(held("left"));
  if (direction) p.facing = direction;
  const accel = ground ? 2900 : 1850;
  p.vx += clamp(direction * 325 - p.vx, -accel * dt, accel * dt);
  const oldX = p.x;
  p.x = clamp(p.x + p.vx * dt, 0, world.offsetWidth - size);
  for (const t of tiles) {
    if (p.y + size <= t.y + t.sink + .1 || p.y >= t.y + t.h) continue;
    if (oldX + size <= t.x && p.x + size > t.x) { p.x = t.x - size; p.vx = 0; }
    if (oldX >= t.x + t.w && p.x < t.x + t.w) { p.x = t.x + t.w; p.vx = 0; }
  }
  const overlaps = t => p.x + size - 2 > t.x && p.x + 2 < t.x + t.w;
  if (ground && !overlaps(ground)) ground = null;
  if (!ground) {
    const oldY = p.y;
    p.vy += (p.vy < 0 && !held("jump") ? 2650 : 1500) * dt;
    p.y += p.vy * dt;
    for (const t of tiles) {
      if (!overlaps(t)) continue;
      const top = t.y + t.sink;
      if (p.vy >= 0 && oldY + size <= top + 1 && p.y + size >= top) {
        land(t, p.vy); break;
      }
      if (p.vy < 0 && oldY >= t.y + t.h && p.y < t.y + t.h) {
        p.y = t.y + t.h; p.vy = 0; squashSpeed = 2;
        break;
      }
    }
  }
  if (p.y > 386) {
    deaths++;
    byId("notice").textContent = "Ещё попытка. Ты снова на платформе.";
    spawn();
  }
  bestX = Math.max(bestX, p.x);
  camera += (targetCamera() - camera) * (1 - Math.exp(-9 * dt));
  squashSpeed += (-260 * squash - 17 * squashSpeed) * dt;
  squash += squashSpeed * dt;
  for (const f of dust) {
    f.life -= dt; f.vy += 290 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.life <= 0) f.el.remove();
  }
  dust = dust.filter(f => f.life > 0);
}
function render() {
  world.style.transform = 'translateX(' + -camera + 'px)';
  const stretch = reduced.matches ? 0 : clamp(squash, -.2, .26);
  dot.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) scale(' +
    p.facing * (1 + stretch) + ',' + (1 - stretch) + ')';
  progress.value = won ? 1 : clamp((bestX - 48) / (tiles.at(-1).x - 48), 0, 1);
  for (const f of dust) {
    f.el.style.transform = 'translate(' + f.x + 'px,' + f.y + 'px)';
    f.el.style.opacity = Math.min(1, f.life * 5);
  }
}
function press(id, action) {
  if (won || keys.has(id)) return;
  if (action === "jump" && !held("jump")) buffer = .13;
  keys.set(id, action);
  started = true;
}
const bindings = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Space: "jump", ArrowUp: "jump", KeyW: "jump" };
document.addEventListener("keydown", e => {
  const action = bindings[e.code];
  if (!action || won || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("a, button, input")) return;
  e.preventDefault();
  press(e.code, action);
});
document.addEventListener("keyup", e => keys.delete(e.code));
function clearInput() { keys.clear(); buffer = 0; }
window.addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", clearInput);
for (const button of document.querySelectorAll("[data-key]")) {
  button.addEventListener("pointerdown", e => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    press(e.pointerId, button.dataset.key);
  });
  button.addEventListener("lostpointercapture", e => keys.delete(e.pointerId));
}
for (const id of ["restart", "replay"]) byId(id).addEventListener("click", () => {
  restart();
  arena.focus({ preventScroll: true });
});
resize();
new ResizeObserver(resize).observe(arena);
restart();
let previous, accumulated = 0;
function frame(now) {
  accumulated += Math.min((now - (previous ?? now)) / 1000, .05);
  previous = now;
  while (accumulated >= step) { simulate(step); accumulated -= step; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
