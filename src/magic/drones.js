const SPEED = 810;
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

  function tick(dt, x, y, width, viewTop, height, time) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      shot.x += shot.vx * dt; shot.y += shot.vy * dt;
      if (Math.hypot(shot.x - x, shot.y - y) < 13) return true;
      if (shot.x < -12 || shot.x > width + 12 || shot.y < viewTop - 12 || shot.y > viewTop + height + 12) {
        shot.el.remove(); shots.splice(i, 1);
      } else position(shot.el, shot.x, shot.y);
    }

    const pressure = Math.min(1, time / 80);
    const speed = SPEED + 300 * pressure;
    const visible = y >= viewTop && y <= viewTop + height;
    delay -= dt;
    if (visible && delay <= 0) {
      spawn(x, y - viewTop, width, height);
      delay = 1.4 - .85 * pressure;
    }
    for (let i = drones.length - 1; i >= 0; i--) {
      const d = drones[i];
      d.age += dt;
      if (d.age >= 1.35) {
        d.el.remove(); drones.splice(i, 1); continue;
      }
      const slide = reduced ? 0 : 44 * Math.max(0, 1 - d.age / .32, (d.age - 1.05) / .30);
      const originX = d.x + slide * d.dx, originY = viewTop + d.screenY + slide * d.dy;
      position(d.el, originX, originY);
      if (!d.fired && d.age >= .5 && d.age < 1.05 && visible) {
        const angle = Math.atan2(y - originY, x - originX);
        const shot = { el: add("descent-shot"), x: originX, y: originY,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
        position(shot.el, shot.x, shot.y);
        shots.push(shot);
        d.fired = true;
      }
    }
    return false;
  }

  return { tick, reset };
}
