const WIDTH = 620, SIZE = 24, STEP = 1 / 120;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const keyMap = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Space: "jump", ArrowUp: "jump", KeyW: "jump" };

export function startDescent(course, { onStatus, onWin, onExit }) {
  const root = document.getElementById("root");
  const tiles = course.map(data => {
    const el = root.querySelector('[data-ledge="' + data.id + '"]');
    if (!el) throw Error("Missing portfolio platform: " + data.id);
    return { ...data, el, original: el.getBoundingClientRect(), left: data.x, sink: 0, spring: 0, worn: 0 };
  });
  const last = tiles.length - 1;
  const previousScroll = scrollY;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const branches = new Set();
  for (const tile of tiles) {
    for (let node = tile.el.parentElement; node && node !== root; node = node.parentElement) branches.add(node);
  }
  const layer = document.createElement("div");
  layer.className = "descent-layer";
  layer.ariaHidden = "true";
  root.append(layer);
  function add(className) {
    const el = document.createElement("div");
    el.className = className;
    layer.append(el);
    return el;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", WIDTH);
  svg.setAttribute("height", tiles[last].y + 90);
  const trail = document.createElementNS(svg.namespaceURI, "path");
  trail.setAttribute("d", tiles.map((t, i) => {
    const x = t.x + t.w/2;
    if (!i) return 'M ' + x + ' ' + t.y;
    const prev = tiles[i-1], mid = (prev.y + t.y)/2;
    return 'C ' + (prev.x+prev.w/2) + ' ' + mid + ', ' + x + ' ' + mid + ', ' + x + ' ' + t.y;
  }).join(" "));
  svg.append(trail);
  layer.append(svg);
  const player = add("descent-dot");
  const animations = [];
  let scale, frameId, prevTime, accumulator = 0, age = 0, time = 0, intro = reduced ? 0 : .58;
  let index = 0, checkpoint = 0, falls = 0, ground = 0, grace = 0, buffer = 0;
  let x = tiles[0].x + 24, y = tiles[0].y - SIZE, vx = 0, vy = 0, facing = 1;
  let squash = 0, squashSpeed = 0, running = false, won = false;
  const keys = new Map(), controller = new AbortController();
  const options = { signal: controller.signal };
  const held = action => [...keys.values()].includes(action);
  const css = (el, key, value) => el.style.setProperty("--" + key, value);

  document.documentElement.classList.add("descent-active");
  root.inert = true;
  for (const branch of branches) branch.setAttribute("data-route-branch", "");
  for (const tile of tiles) {
    // All layout changes are scoped to CSS variables so the portfolio can be restored.
    css(tile.el,"ledge-x",tile.x+"px"); css(tile.el,"ledge-y",tile.y+"px");
    css(tile.el,"ledge-w",tile.w+"px"); css(tile.el,"ledge-h",tile.h+"px");
    const rail = add("descent-rail");
    if (tile.fragile) rail.classList.add("fragile");
    if (tile.travel) rail.classList.add("moving");
    rail.style.left = tile.x + "px"; rail.style.top = tile.y + "px";
    rail.style.width = tile.w + "px";
    tile.rail = rail;
  }
  function resize() {
    scale = Math.min(1.38, (document.documentElement.clientWidth - 16)/WIDTH, Math.max(.60, innerHeight/610));
    const html = document.documentElement;
    css(html,"route-scale",scale);
    css(html,"route-left",(html.clientWidth-WIDTH*scale)/2+"px");
    css(html,"route-height",Math.ceil((tiles[last].y+100)*scale + innerHeight*.63)+"px");
  }
  resize();
  window.scrollTo({top:0, behavior:"instant"});
  if (!reduced) for (const tile of tiles) {
    const dest = tile.el.getBoundingClientRect(), src = tile.original;
    const near = src.top < innerHeight && src.bottom > 0;
    const dx = near ? (src.left-dest.left)/scale : 0;
    const dy = near ? (src.top-dest.top)/scale : 32;
    const zoom = near ? clamp(src.width/dest.width,.5,2) : 1;
    animations.push(tile.el.animate([
      {transform:'translate('+dx+'px,'+dy+'px) scale('+zoom+')',opacity:near?1:0},
      {transform:'none',opacity:1}
    ], {duration:540,easing:"cubic-bezier(.22,1,.36,1)"}));
  }

  function publish(note) {
    for (let i=0;i<tiles.length;i++) tiles[i].rail.classList.toggle("next",i === index+1);
    const next = tiles[index+1];
    let hint = "Приземляйся на отмеченный край";
    if (next?.travel) hint = "Подвижная опора · поймай момент";
    if (next?.fragile) hint = "Хрупкая опора · прыгай сразу";
    if (tiles[index].fragile) hint = "Опора осыпается!";
    if (index === last-1) hint = "Последний прыжок до выхода";
    onStatus({ index, chapter: tiles[checkpoint].chapter, note: note || hint });
  }
  function controlsHint() {
    return matchMedia("(pointer: coarse)").matches ? "Стрелки для движения, ↑ для прыжка" : "← → или A/D · пробел для прыжка";
  }
  publish(controlsHint());

  function press(id, action) {
    if (won || keys.has(id)) return;
    if (action === "jump" && !held("jump")) buffer = .14;
    keys.set(id,action);
    running = true;
  }
  function release(id) { keys.delete(id); }
  function clearInput() { keys.clear(); buffer = 0; }
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && !won) { e.preventDefault(); onExit(); return; }
    if (!keyMap[e.code] || won || e.metaKey || e.ctrlKey || e.altKey || (e.code === "Space" && e.target.closest("button"))) return;
    e.preventDefault(); press(e.code,keyMap[e.code]);
  },options);
  window.addEventListener("keyup", e => release(e.code),options);
  window.addEventListener("blur",clearInput,options);
  document.addEventListener("visibilitychange",() => {clearInput(); prevTime = undefined;},options);
  window.addEventListener("resize",resize,options);
  window.addEventListener("wheel", e => {if (!won) e.preventDefault();}, { ...options, passive:false });

  function particles(force) {
    if (reduced) return;
    for (let i=0;i<5;i++) {
      const el = add("descent-dust");
      el.style.left = (x+SIZE/2)+"px"; el.style.top = (y+SIZE)+"px";
      const dx = (i-2)*(9+force*12);
      const anim = el.animate([{ transform:"translate(0,0)",opacity:.9 },
        { transform:'translate('+dx+'px,'+(-4-Math.random()*12)+'px)',opacity:0 }],{duration:280,easing:"ease-out"});
      anim.onfinish = () => el.remove();
    }
  }
  function placeAtCheckpoint() {
    index = ground = checkpoint;
    const t = tiles[index];
    x = t.x + t.w*.32; y = t.y - SIZE;
    vx = vy = squash = squashSpeed = buffer = 0; grace = .1;
    for (const t of tiles) {
      t.sink = t.spring = t.worn = 0;
      t.el.style.removeProperty("--wear"); t.rail.style.removeProperty("--wear");
    }
  }
  function land(i) {
    const t = tiles[i], impact = clamp(vy/670,.12,1);
    ground = i; y = t.y+t.sink-SIZE; vy = 0;
    t.spring = impact*110; squashSpeed = 7*impact;
    particles(impact);
    if (i !== index+1) return;
    index = i;
    if (t.chapter) checkpoint = i;
    publish();
    if (i === last) {
      won = true;
      clearInput();
      onWin({seconds:time.toFixed(1).replace(".",","),falls});
    }
  }
  function tick(dt) {
    age += dt;
    if (intro > 0) { intro -= dt; return; }
    if (won) return;
    if (running) time += dt;
    for (const [i,t] of tiles.entries()) {
      const prev = t.left;
      t.left = t.x + (t.travel || 0)*Math.sin(age*1.65 + i);
      if (i === ground) x += t.left-prev;
      const rest = ground === i ? 2 : 0;
      t.spring += ((rest-t.sink)*295-t.spring*16)*dt;
      t.sink += t.spring*dt;
      if (t.fragile && (ground === i || t.worn > 0)) {
        t.worn = Math.min(1,t.worn+dt/t.fragile);
        if (ground === i && t.worn === 1) { ground = -1; grace = 0; }
      }
    }
    if (ground >= 0) {
      y = tiles[ground].y+tiles[ground].sink-SIZE;
      grace = .105;
    } else grace = Math.max(0,grace-dt);
    if (grace > 0 && buffer > 0) {
      if (ground >= 0) tiles[ground].spring += 28;
      vy = held("jump") ? -490 : -325;
      ground = -1; buffer = grace = 0; squash = -.17;
    }
    buffer = Math.max(0,buffer-dt);
    const dir = Number(held("right")) - Number(held("left"));
    if (dir) facing = dir;
    const accel = ground >= 0 ? 3000 : 2100;
    vx += clamp(dir*385-vx,-accel*dt,accel*dt);
    x = clamp(x+vx*dt,0,WIDTH-SIZE);
    const above = t => x+SIZE-2 > t.left && x+2 < t.left+t.w;
    if (ground >= 0 && !above(tiles[ground])) ground = -1;
    if (ground < 0) {
      const bottom = y+SIZE;
      vy += (vy < 0 && !held("jump") ? 2530 : 1470)*dt;
      y += vy*dt;
      // One-way ledges let the player jump up from underneath without catching on text.
      if (vy >= 0) for (let i=0;i<=Math.min(last,index+1);i++) {
        const t = tiles[i], top = t.y+t.sink;
        if (t.worn < 1 && above(t) && bottom <= top+1 && y+SIZE >= top) { land(i); break; }
      }
      if (!won && y > tiles[index+1].y+70) {
        falls++; clearInput(); placeAtCheckpoint(); publish("Промах. Ещё попытка от контрольной точки.");
      }
    }
    squashSpeed += (-260*squash-17*squashSpeed)*dt; squash += squashSpeed*dt;
  }
  function render() {
    for (const t of tiles) {
      const dx = t.left-t.x, compressed = 1-t.sink/t.h;
      t.el.style.transform = 'translateX('+dx+'px) scaleY('+compressed+')';
      t.rail.style.transform = 'translate('+dx+'px,'+t.sink+'px)';
      if (t.fragile) {
        css(t.el,"wear",t.worn); css(t.rail,"wear",t.worn);
      }
    }
    const s = reduced ? 0 : clamp(squash,-.2,.26);
    player.style.transform = 'translate('+x+'px,'+y+'px) scale('+facing*(1+s)+','+(1-s)+')';
  }
  let camera = 0;
  function frame(now) {
    const dt = Math.min((now-(prevTime ?? now))/1000,.05);
    prevTime = now;
    accumulator += dt;
    while (accumulator >= STEP) { tick(STEP); accumulator -= STEP; }
    render();
    const target = Math.max(0,(y+SIZE)*scale-innerHeight*.36);
    camera += (target-camera)*(1-Math.exp(-7*dt));
    window.scrollTo({top:camera,behavior:"instant"});
    frameId = requestAnimationFrame(frame);
  }
  render();
  frameId = requestAnimationFrame(frame);
  return { press, release,
    restart() {
      won = running = false; checkpoint = falls = time = 0;
      clearInput(); placeAtCheckpoint(); publish(controlsHint());
    },
    stop() {
      cancelAnimationFrame(frameId); controller.abort();
      for (const anim of animations) anim.cancel();
      for (const t of tiles) {
        for (const key of ["--ledge-x","--ledge-y","--ledge-w","--ledge-h","--wear","transform"]) t.el.style.removeProperty(key);
      }
      layer.remove(); root.inert = false;
      for (const el of branches) el.removeAttribute("data-route-branch");
      document.documentElement.classList.remove("descent-active");
      for (const key of ["--route-left","--route-height","--route-scale"]) document.documentElement.style.removeProperty(key);
      window.scrollTo({top:previousScroll,behavior:"instant"});
    }
  };
}
