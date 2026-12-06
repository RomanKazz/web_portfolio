const INITIAL_SPEED = 420, TOP_SPEED = 1160, SHOT_RADIUS = 8.25;
const SPEED_RAMP_SECONDS = 115;
const PLAYER_HIT_RADIUS = 7.5;
const edges = ["right", "bottom", "left", "top"];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function createDrones(add, reduced) {
  let delay = 1.25, nextEdge = 0;
  const drones = [], shots = [];

  function reset() {
    for (const drone of drones) drone.el.remove();
    for (const shot of shots) shot.el.remove();
    drones.length = shots.length = 0;
    delay = 1.25;
    nextEdge = 0;
  }

  function position(el, x, y) {
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }

  function spawn(x, y, width, height) {
    const edge = edges[nextEdge];
    nextEdge = (nextEdge + 1) % edges.length;
    const left = edge === "left", right = edge === "right", top = edge === "top";
    // Offset along the edge so a drone never materializes directly on the player.
    const across = clamp(x + (x < width / 2 ? 1 : -1) * Math.min(150, width * .35), 20, width - 20);
    const down = clamp(y + (y < height / 2 ? 1 : -1) * Math.min(135, height * .32), 22, height - 22);
    drones.push({ el: add("descent-drone"), age: 0, fired: false,
      x: left ? 20 : right ? width - 20 : across,
      screenY: left || right ? down : top ? 24 : height - 24,
      dx: left ? -1 : right ? 1 : 0, dy: left || right ? 0 : top ? -1 : 1 });
  }

  function advance(shot, dt, width, height, x, y, protectedPlayer) {
    // Move in screen space so scrolling the portfolio never sweeps a wall through a shot.
    const right = width - SHOT_RADIUS, bottom = height - SHOT_RADIUS;
    shot.x = clamp(shot.x, SHOT_RADIUS, right);
    shot.y = clamp(shot.y, SHOT_RADIUS, bottom);
    shot.speed += (TOP_SPEED - shot.speed) * -Math.expm1(-dt / SPEED_RAMP_SECONDS);
    let remaining = shot.speed * dt;
    while (remaining > 0) {
      const wallX = shot.dx ? ((shot.dx > 0 ? right : SHOT_RADIUS) - shot.x) / shot.dx : Infinity;
      const wallY = shot.dy ? ((shot.dy > 0 ? bottom : SHOT_RADIUS) - shot.y) / shot.dy : Infinity;
      const step = Math.min(remaining, wallX, wallY);
      const nearest = clamp((x - shot.x) * shot.dx + (y - shot.y) * shot.dy, 0, step);
      if (!protectedPlayer && Math.hypot(shot.x + nearest * shot.dx - x, shot.y + nearest * shot.dy - y) < PLAYER_HIT_RADIUS + SHOT_RADIUS) return true;
      shot.x += step * shot.dx; shot.y += step * shot.dy;
      if (wallX <= step) { shot.x = shot.dx > 0 ? right : SHOT_RADIUS; shot.dx *= -1; }
      if (wallY <= step) { shot.y = shot.dy > 0 ? bottom : SHOT_RADIUS; shot.dy *= -1; }
      remaining -= step;
    }
    position(shot.el, shot.x, shot.y);
    return false;
  }

  function tick(dt, x, y, width, height, protectedPlayer) {
    if (width <= SHOT_RADIUS * 2 || height <= SHOT_RADIUS * 2) return false;
    for (const shot of shots) {
      if (advance(shot, dt, width, height, x, y, protectedPlayer)) return true;
    }

    const visible = y >= 0 && y <= height;
    delay -= dt;
    if (visible && delay <= 0) {
      spawn(x, y, width, height);
      // Existing shots stay in play. Introduce reinforcements one at a time.
      delay = 3.5 + shots.length * 1.25;
    }
    for (let i = drones.length - 1; i >= 0; i--) {
      const d = drones[i];
      d.age += dt;
      if (d.age >= 1.35) {
        d.el.remove(); drones.splice(i, 1); continue;
      }
      const slide = reduced ? 0 : 44 * Math.max(0, 1 - d.age / .32, (d.age - 1.05) / .30);
      const originX = clamp(d.x, 0, width) + slide * d.dx, originY = clamp(d.screenY, 0, height) + slide * d.dy;
      position(d.el, originX, originY);
      if (!d.fired && d.age >= .5 && d.age < 1.05 && visible) {
        const angle = Math.atan2(y - originY, x - originX);
        const shot = { el: add("descent-shot"), x: originX, y: originY,
          dx: Math.cos(angle), dy: Math.sin(angle), speed: INITIAL_SPEED };
        shot.el.style.width = SHOT_RADIUS * 2 + "px";
        position(shot.el, shot.x, shot.y);
        shots.push(shot);
        d.fired = true;
      }
    }
    return false;
  }

  return { tick, reset };
}
