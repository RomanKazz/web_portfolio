const INITIAL_SPEED = 294, TOP_SPEED = 690.2, SHOT_RADIUS = 8.25;
const SPEED_RAMP_SECONDS = 30;
const PLAYER_HIT_RADIUS = 7.5;
const edges = ["right", "bottom", "left", "top"];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function createDrones(add, reduced) {
  let delay = 1.25, nextEdge = 0;
  const drones = [], shots = [];
  let fatalShot = null, impactSpeed = 0;

  function reset() {
    for (const drone of drones) drone.el.remove();
    for (const shot of shots) shot.el.remove();
    drones.length = shots.length = 0;
    delay = 1.25;
    nextEdge = 0;
    fatalShot = null;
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
    const el = add("descent-drone");
    const emitter = document.createElement("i");
    emitter.className = "drone-emitter";
    el.append(emitter);
    drones.push({ el, age: 0, fired: false,
      x: left ? 20 : right ? width - 20 : across,
      screenY: left || right ? down : top ? 24 : height - 24,
      dx: left ? -1 : right ? 1 : 0, dy: left || right ? 0 : top ? -1 : 1 });
  }

  function drawTrail(shot) {
    let index = 0;
    // Draw the last part of the actual flight, including any nearby ricochet.
    let end = shot, remaining = 68;
    for (let i = shot.turns.length - 1; i >= 0 && remaining > 0; i--) {
      const turn = shot.turns[i];
      const dx = turn.x - end.x, dy = turn.y - end.y;
      const length = Math.min(remaining, Math.hypot(dx, dy));
      if (length > 0) {
        const segment = shot.el.children[index++] || document.createElement("i");
        segment.className = "descent-hit-trail";
        segment.style.left = `calc(50% + ${end.x - shot.x}px)`;
        segment.style.top = `calc(50% + ${end.y - shot.y}px)`;
        segment.style.width = length + "px";
        segment.style.rotate = Math.atan2(dy, dx) + "rad";
        segment.style.setProperty("--trail-start", remaining / 68);
        segment.style.setProperty("--trail-end", (remaining - length) / 68);
        if (!segment.parentNode) shot.el.append(segment);
        remaining -= length;
      }
      end = turn;
    }
    while (shot.el.children.length > index) shot.el.lastElementChild.remove();
  }

  function advance(shot, distance, width, height, x, y, protectedPlayer) {
    // Move in screen space so scrolling the portfolio never sweeps a wall through a shot.
    const right = width - SHOT_RADIUS, bottom = height - SHOT_RADIUS;
    shot.x = clamp(shot.x, SHOT_RADIUS, right);
    shot.y = clamp(shot.y, SHOT_RADIUS, bottom);
    let remaining = distance;
    while (remaining > 0) {
      const wallX = shot.dx ? ((shot.dx > 0 ? right : SHOT_RADIUS) - shot.x) / shot.dx : Infinity;
      const wallY = shot.dy ? ((shot.dy > 0 ? bottom : SHOT_RADIUS) - shot.y) / shot.dy : Infinity;
      const step = Math.min(remaining, wallX, wallY);
      const along = (x - shot.x) * shot.dx + (y - shot.y) * shot.dy;
      const nearest = clamp(along, 0, step);
      const radius = PLAYER_HIT_RADIUS + SHOT_RADIUS;
      if (!protectedPlayer && Math.hypot(shot.x + nearest * shot.dx - x, shot.y + nearest * shot.dy - y) < radius) {
        const across = (x - shot.x) * shot.dy - (y - shot.y) * shot.dx;
        const contact = clamp(along - Math.sqrt(Math.max(0, radius ** 2 - across ** 2)), 0, step);
        shot.x += contact * shot.dx;
        shot.y += contact * shot.dy;
        return true;
      }
      shot.x += step * shot.dx; shot.y += step * shot.dy;
      if (wallX <= step) { shot.x = shot.dx > 0 ? right : SHOT_RADIUS; shot.dx *= -1; }
      if (wallY <= step) { shot.y = shot.dy > 0 ? bottom : SHOT_RADIUS; shot.dy *= -1; }
      if (wallX <= step || wallY <= step) {
        shot.el.style.setProperty("--flight-angle", Math.atan2(shot.dy, shot.dx) + "rad");
        shot.turns.push({ x: shot.x, y: shot.y });
        if (shot.turns.length > 4) shot.turns.shift();
      }
      remaining -= step;
    }
    return false;
  }

  function tick(dt, elapsed, x, y, width, height, protectedPlayer) {
    if (width <= SHOT_RADIUS * 2 || height <= SHOT_RADIUS * 2) return false;
    const progress = Math.min(1, elapsed / SPEED_RAMP_SECONDS);
    const eased = progress * progress * (3 - 2 * progress);
    const speed = INITIAL_SPEED + (TOP_SPEED - INITIAL_SPEED) * eased;
    for (const shot of shots) {
      if (advance(shot, speed * dt, width, height, x, y, protectedPlayer)) {
        fatalShot = shot;
        impactSpeed = speed * .24;
        shot.el.classList.add("is-fatal");
        drawTrail(shot);
        return true;
      }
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
      const entry = Math.max(0, 1 - d.age / .32);
      const exit = Math.max(0, (d.age - 1.05) / .30);
      const slide = reduced ? 0 : 44 * (entry ** 3 + exit ** 2);
      const originX = clamp(d.x, 0, width) + slide * d.dx, originY = clamp(d.screenY, 0, height) + slide * d.dy;
      d.drawX = originX; d.drawY = originY;
      if (!d.fired && d.age >= .5 && d.age < 1.05 && visible) {
        const angle = Math.atan2(y - originY, x - originX);
        const shot = { el: add("descent-shot"), x: originX, y: originY,
          turns: [{ x: originX, y: originY }], dx: Math.cos(angle), dy: Math.sin(angle) };
        shot.el.style.width = SHOT_RADIUS * 2 + "px";
        shot.el.style.setProperty("--flight-angle", angle + "rad");
        d.el.style.setProperty("--recoil-x", -shot.dx * 5 + "px");
        d.el.style.setProperty("--recoil-y", -shot.dy * 5 + "px");
        d.el.classList.add("has-fired");
        shots.push(shot);
        d.fired = true;
      }
    }
    return false;
  }

  function paint() {
    for (const d of drones) position(d.el, d.drawX, d.drawY);
    for (const shot of shots) position(shot.el, shot.x, shot.y);
  }

  function playImpact(dt, width, height) {
    if (!fatalShot || width <= SHOT_RADIUS * 2 || height <= SHOT_RADIUS * 2) return;
    advance(fatalShot, impactSpeed * dt, width, height, 0, 0, true);
    position(fatalShot.el, fatalShot.x, fatalShot.y);
    drawTrail(fatalShot);
  }
  return { tick, paint, reset, playImpact };
}
