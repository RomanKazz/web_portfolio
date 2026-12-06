// Each star follows a real ledge when the page wraps or the viewport changes.
const spots = [
  ['[data-ledge="name"]', .86],
  ['[data-ledge="about"]', .5],
  [".game-preview", .7],
  [".game-notes .project-chips li", .5],
  [".nullwise-video-galton", .5],
  ['[data-star="subscribers"]', .5],
  ['[data-ledge="gym"]', .45],
  [".powerlifting-total strong", .5, true],
  ['[data-ledge="contacts"]', .6],
  [".contact-telegram", .7],
];

export function createStars(root, world) {
  const stars = spots.map(([selector, fraction, secret]) => {
    const element = document.createElement("span");
    element.className = "descent-star";
    element.textContent = "✦";
    world.append(element);
    return { anchor: root.querySelector(selector), fraction, secret, element };
  });
  function place(star) {
    const s = star.surface;
    star.x = s.x + s.width * star.fraction;
    star.y = s.y + s.width * star.fraction * s.slope - (star.secret ? 58 : 26);
    star.element.style.left = star.x + "px";
    star.element.style.top = star.y + "px";
  }
  function position(surfaces) {
    for (const star of stars) {
      const s = surfaces.find(s => star.anchor?.contains(s.node));
      star.surface = s;
      if (s) place(star);
      star.element.hidden = !s || star.taken || (star.secret && !star.revealed);
    }
  }
  return {
    total: stars.length,
    position,
    reset(surfaces) {
      for (const star of stars) star.revealed = star.taken = false;
      position(surfaces);
    },
    collect(x, y, onPickup) {
      for (const star of stars) {
        if (star.taken || !star.surface) continue;
        if (star.surface.motion) place(star);
        const distance = Math.hypot(star.x - x, star.y - y);
        if (star.secret && !star.revealed) {
          if (distance > 85) continue;
          star.revealed = true;
          star.element.hidden = false;
        }
        if (distance > 25) continue;
        star.taken = true;
        star.element.hidden = true;
        onPickup(star);
      }
    },
  };
}
