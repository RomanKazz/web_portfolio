// A drone commits to the marked position before it fires. The projectile keeps
// that direction even if the player jumps or the camera scrolls.
export function createDrones(add, reduced) {
  let drone = null, delay = 1.6, side = 1;
  const shots = [];
  const marker = add("descent-target");
  marker.hidden = true;

  function removeDrone() {
    drone?.el.remove();
    drone = null;
    marker.hidden = true;
  }
  function reset() {
    removeDrone();
    for (const shot of shots) shot.el.remove();
    shots.length = 0;
    delay = 1.6;
  }
  function position(el, x, y) {
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  function tick(dt, x, y, width, viewTop, height) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt;
      if (Math.hypot(shot.x - x, shot.y - y) < 13) return true;
      if (shot.life <= 0 || shot.x < -10 || shot.x > width + 10 ||
          shot.y < viewTop - 32 || shot.y > viewTop + height + 32) {
        shot.el.remove(); shots.splice(i, 1);
      } else position(shot.el, shot.x, shot.y);
    }
    if (y < viewTop || y > viewTop + height) {
      removeDrone(); delay = .65;
      return false;
    }
    if (!drone) {
      delay -= dt;
      if (delay > 0) return false;
      if ((side > 0 ? width - x : x) < 120) side = -side;
      const endX = Math.max(22, Math.min(width - 22, x + side * Math.min(260, width * .46)));
      drone = { el: add("descent-drone"), x: endX, y: Math.max(viewTop + 68, y - 54),
        age: 0, rounds: 0, direction: side, phase: "enter" };
      side = -side;
    }
    const d = drone;
    d.age += dt;
    if (Math.abs(d.y - y) > height * .64 || d.y < viewTop + 18 || d.y > viewTop + height - 16) {
      removeDrone(); delay = .6;
      return false;
    }
    const entrance = !reduced && d.phase === "enter" ? Math.max(0, 1 - d.age / .48) : 0;
    position(d.el, d.x + d.direction * 65 * entrance * entrance, d.y - 12 * entrance);
    if (d.phase === "aim") {
      if (d.age < .72) return false;
      const angle = Math.atan2(d.targetY - d.y, d.targetX - d.x);
      const speed = Math.min(285, Math.max(195, width * .3));
      const shot = { el: add("descent-shot"), x: d.x, y: d.y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 2.8 };
      shots.push(shot);
      position(shot.el, shot.x, shot.y);
      marker.hidden = true;
      d.el.classList.remove("is-aiming");
      d.phase = "cooldown"; d.age = 0; d.rounds++;
    } else if (d.age >= (d.phase === "enter" ? .5 : .9)) {
      if (d.rounds >= 2) {
        removeDrone(); delay = .95;
      } else {
        d.phase = "aim"; d.age = 0; d.targetX = x; d.targetY = y;
        marker.hidden = false;
        position(marker, x, y);
        d.el.classList.add("is-aiming");
      }
    }
    return false;
  }
  return { tick, reset };
}
