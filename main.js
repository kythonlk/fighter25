// Minimal top-down flight shooter
// Controls: WASD/Arrows to move, Space/Click to shoot, P pause, R restart

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const hudScore = document.getElementById('score');
const hudCombo = document.getElementById('combo');
const hudHP = document.getElementById('hp');
const hudShield = document.getElementById('shield');
const hudWeapon = document.getElementById('weapon');
const hudStatus = document.getElementById('status');
const overlay = document.getElementById('overlay');
const final = document.getElementById('final');
const btnRestart = document.getElementById('btn-restart');
const btnSurvival = document.getElementById('btn-survival');
const btnDogfight = document.getElementById('btn-dogfight');

// Assets
const assets = {
  player: new Image(),
  enemy: new Image(),
  loaded: 0,
  total: 2,
  playerOffset: Math.PI / 2, // SVG faces up; game angle 0 is right
  enemyOffset: Math.PI / 2,
};
assets.player.onload = () => assets.loaded++;
assets.enemy.onload = () => assets.loaded++;
assets.player.src = './su57.svg';
assets.enemy.src = './f35.svg';

let devicePixelRatioCached = 1;
function resize() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  devicePixelRatioCached = dpr;
  const w = Math.floor(window.innerWidth);
  const h = Math.floor(window.innerHeight);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Game state
const state = {
  running: false,
  paused: false,
  time: 0,
  dt: 0,
  last: performance.now(),
  score: 0,
  player: null,
  bullets: [],
  enemies: [],
  particles: [],
  input: { up:false, down:false, left:false, right:false, shoot:false, mouseX:0, mouseY:0 },
  combo: 1,
  comboTimer: 0,
  hp: 100,
  shield: 0,
  weapon: 'single',
  weaponTimer: 0,
  missileAmmo: 4,
  missileReload: 0,
  shake: 0,
  gamepadIndex: null,
  stars: [],
  spawnLevel: 0,
  nextSpawnLevelAt: 30,
  mode: 'survival',
  winConfetti: 0,
};

function resetGame() {
  state.running = true;
  state.paused = false;
  state.time = 0;
  state.dt = 0;
  state.last = performance.now();
  state.score = 0;
  state.combo = 1; state.comboTimer = 0;
  state.hp = 100; state.shield = 0; state.weapon = 'single';
  state.weaponTimer = 0;
  state.missileAmmo = 4;
  state.missileReload = 0;
  state.bullets.length = 0;
  state.enemies.length = 0;
  state.particles.length = 0;
  state.stars = createParallaxStars(canvas.clientWidth, canvas.clientHeight);
  state.spawnLevel = 0;
  state.nextSpawnLevelAt = 30;
  state.winConfetti = 0;
  const cx = canvas.clientWidth / 2;
  const cy = canvas.clientHeight * 0.75;
  state.player = {
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    angle: -Math.PI/2,
    speed: 380,
    radius: 14,
    fireCooldown: 0,
  };
  overlay.classList.add('hidden');
  hudStatus.textContent = 'Good luck!';
  updateHud();

  if (state.mode === 'dogfight') {
    for (let i = 0; i < 2; i++) {
      const side = Math.floor(Math.random() * 4);
      const w = canvas.clientWidth, h = canvas.clientHeight, m = 40;
      let x=0,y=0; if(side===0){x=Math.random()*w;y=-m;}else if(side===1){x=w+m;y=Math.random()*h;}else if(side===2){x=Math.random()*w;y=h+m;}else{x=-m;y=Math.random()*h;}
      const a = Math.atan2(state.player.y - y, state.player.x - x);
      const s = 260 + Math.random()*100;
      state.enemies.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, r: 16, hp: 3, type: 'dogfighter', angle: a, aiFire: 0 });
    }
  }
}

function endGame() {
  state.running = false;
  final.textContent = 'Score: ' + state.score;
  overlay.classList.remove('hidden');
  hudStatus.textContent = 'Game over';
}

function winGame() {
  state.running = false;
  spawnConfetti();
  final.textContent = 'WIN! Score: ' + state.score;
  overlay.classList.remove('hidden');
  hudStatus.textContent = 'Victory';
  state.winConfetti = 6; // seconds of confetti animation
}

// Input
const keyMap = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

document.addEventListener('keydown', (e) => {
  if (e.code in keyMap) { state.input[keyMap[e.code]] = true; e.preventDefault(); }
  if (e.code === 'Space') { state.input.shoot = true; e.preventDefault(); }
  if (e.code === 'KeyP') { togglePause(); }
  if (e.code === 'KeyR') { resetGame(); }
  if (e.code === 'KeyQ') { toggleWeapon(); }
});
document.addEventListener('keyup', (e) => {
  if (e.code in keyMap) { state.input[keyMap[e.code]] = false; e.preventDefault(); }
  if (e.code === 'Space') { state.input.shoot = false; e.preventDefault(); }
});

canvas.addEventListener('mousedown', (e) => {
  if (!state.running) return;
  state.input.shoot = true;
});
canvas.addEventListener('mouseup', () => state.input.shoot = false);
canvas.addEventListener('mouseleave', () => state.input.shoot = false);
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  state.input.mouseX = e.clientX - rect.left;
  state.input.mouseY = e.clientY - rect.top;
});

// Simple touch: left half drag to move directionally, right half tap/hold to shoot
let touchMoveVector = { x:0, y:0 };
canvas.addEventListener('touchstart', (e) => {
  if (!state.running) return;
  for (const t of e.changedTouches) {
    if (t.clientX > window.innerWidth * 0.5) {
      state.input.shoot = true;
    }
  }
});
canvas.addEventListener('touchend', (e) => {
  state.input.shoot = false;
  touchMoveVector.x = 0; touchMoveVector.y = 0;
});
canvas.addEventListener('touchmove', (e) => {
  if (!state.running) return;
  const t = e.touches[0];
  if (!t) return;
  if (t.clientX <= window.innerWidth * 0.5) {
    // Map relative drag to direction
    const centerX = window.innerWidth * 0.25;
    const centerY = window.innerHeight * 0.7;
    touchMoveVector.x = (t.clientX - centerX);
    touchMoveVector.y = (t.clientY - centerY);
  }
});

btnRestart.addEventListener('click', () => resetGame());
if (btnSurvival) btnSurvival.addEventListener('click', () => { state.mode = 'survival'; resetGame(); });
if (btnDogfight) btnDogfight.addEventListener('click', () => { state.mode = 'dogfight'; resetGame(); });

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  hudStatus.textContent = state.paused ? 'Paused' : 'Resumed';
}

// Entities
function spawnEnemy() {
  if (state.mode === 'dogfight') return;
  const side = Math.floor(Math.random() * 4); // 0 top, 1 right, 2 bottom, 3 left
  const margin = 30;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let x=0, y=0;
  if (side === 0) { x = Math.random()*w; y = -margin; }
  else if (side === 1) { x = w+margin; y = Math.random()*h; }
  else if (side === 2) { x = Math.random()*w; y = h+margin; }
  else { x = -margin; y = Math.random()*h; }
  const px = state.player.x, py = state.player.y;
  const angle = Math.atan2(py - y, px - x);
  // Enemy variety based on score progression
  const roll = Math.random();
  let type = 'chaser';
  if (state.score > 150 && roll < 0.25) type = 'dart';
  else if (state.score > 300 && roll < 0.45) type = 'tank';
  let speed = 140;
  let r = 14;
  let hp = 1;
  if (type === 'chaser') { speed = 120 + Math.random()*80; r = 14; hp = 1; }
  if (type === 'dart') { speed = 260 + Math.random()*120; r = 10; hp = 1; }
  if (type === 'tank') { speed = 80 + Math.random()*40; r = 20; hp = 3; }
  const scale = 1 + Math.min(1.2, state.score/1500);
  speed *= scale;
  state.enemies.push({ x, y, vx: Math.cos(angle)*speed, vy: Math.sin(angle)*speed, r, hp, type, angle });
}

function shoot() {
  const p = state.player;
  const bulletSpeed = 700;
  const addBullet = (ang, speedMul=1) => {
    state.bullets.push({
      x: p.x + Math.cos(ang)*18,
      y: p.y + Math.sin(ang)*18,
      vx: Math.cos(ang)*bulletSpeed*speedMul,
      vy: Math.sin(ang)*bulletSpeed*speedMul,
      r: 3,
      life: 1.2,
      kind: 'bullet',
    });
  };
  if (state.weapon === 'single') {
    addBullet(p.angle);
  } else if (state.weapon === 'rapid') {
    addBullet(p.angle, 1.1);
  } else if (state.weapon === 'spread') {
    addBullet(p.angle - 0.12);
    addBullet(p.angle);
    addBullet(p.angle + 0.12);
  } else if (state.weapon === 'minigun') {
    addBullet(p.angle, 1.2);
  } else if (state.weapon === 'missile') {
    if (state.missileAmmo <= 0 || state.missileReload > 0) {
      return; // cannot fire
    }
    const speed = 520;
    state.bullets.push({ x: p.x + Math.cos(p.angle)*18, y: p.y + Math.sin(p.angle)*18, vx: Math.cos(p.angle)*speed, vy: Math.sin(p.angle)*speed, r: 6, life: 2.0, kind: 'missile' });
    state.missileAmmo -= 1;
    state.missileReload = 2.0; // 2s between missile shots
  }
  spawnThruster(p.x - Math.cos(p.angle)*10, p.y - Math.sin(p.angle)*10, p.angle);
}

function update(dt) {
  // Keep particles (confetti) animating during win state
  if (!state.running || state.paused) {
    if (state.winConfetti > 0) {
      // Update particles only
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pr = state.particles[i];
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;
        if (pr.life <= 0) state.particles.splice(i, 1);
      }
      state.winConfetti -= dt;
    }
    return;
  }
  state.time += dt;

  // Player input
  const p = state.player;
  const dir = { x:0, y:0 };
  if (state.input.up) dir.y -= 1;
  if (state.input.down) dir.y += 1;
  if (state.input.left) dir.x -= 1;
  if (state.input.right) dir.x += 1;

  // touch vector
  if (Math.hypot(touchMoveVector.x, touchMoveVector.y) > 8) {
    dir.x += Math.sign(touchMoveVector.x);
    dir.y += Math.sign(touchMoveVector.y);
  }

  // Gamepad
  pollGamepad();
  if (state.gamepad) {
    const ax = applyDeadzone(state.gamepad.axes[0]);
    const ay = applyDeadzone(state.gamepad.axes[1]);
    const rx = applyDeadzone(state.gamepad.axes[2]);
    const ry = applyDeadzone(state.gamepad.axes[3]);
    dir.x += ax; dir.y += ay;
    if (Math.hypot(rx, ry) > 0.2) {
      state.input.mouseX = p.x + rx * 1000;
      state.input.mouseY = p.y + ry * 1000;
    }
    // A or Right Trigger to shoot
    const shootPressed = state.gamepad.buttons[0]?.pressed || state.gamepad.buttons[7]?.value > 0.3;
    state.input.shoot = shootPressed;
  }

  const len = Math.hypot(dir.x, dir.y) || 1;
  const nx = dir.x/len, ny = dir.y/len;
  p.vx = nx * p.speed;
  p.vy = ny * p.speed;

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // Aim towards mouse pointer or right-stick
  const mx = state.input.mouseX, my = state.input.mouseY;
  if (mx || my) {
    p.angle = Math.atan2(my - p.y, mx - p.x);
  } else if (Math.abs(nx) + Math.abs(ny) > 0.01) {
    p.angle = Math.atan2(ny, nx);
  }

  // clamp to screen
  const w = canvas.clientWidth, h = canvas.clientHeight;
  p.x = Math.max(p.radius, Math.min(w - p.radius, p.x));
  p.y = Math.max(p.radius, Math.min(h - p.radius, p.y));

  // Shooting
  p.fireCooldown -= dt;
  let fireRate = 0.12;
  if (state.weapon === 'rapid') fireRate = 0.06;
  if (state.weapon === 'minigun') fireRate = 0.06;
  if (state.input.shoot && p.fireCooldown <= 0) {
    shoot();
    p.fireCooldown = fireRate;
  }

  // Thruster trail when moving
  if (Math.abs(nx) + Math.abs(ny) > 0.01) {
    spawnThruster(p.x - Math.cos(p.angle)*12, p.y - Math.sin(p.angle)*12, p.angle);
  }

  // Bullets
  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const b = state.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -10 || b.x > w+10 || b.y < -10 || b.y > h+10) {
      state.bullets.splice(i, 1);
    }
  }

  // Combo decay
  state.comboTimer -= dt;
  if (state.comboTimer <= 0 && state.combo > 1) {
    state.combo = Math.max(1, state.combo - 0.1);
  }

  // Weapon timer decay
  if (state.weapon !== 'single') {
    state.weaponTimer -= dt;
    if (state.weaponTimer <= 0) {
      state.weapon = 'single';
      state.weaponTimer = 0;
    }
  }

  // Missile reload cooldown
  if (state.missileReload > 0) state.missileReload -= dt;

  // Timed spawn scaling every 30s
  if (state.time >= state.nextSpawnLevelAt) {
    state.spawnLevel += 1;
    state.nextSpawnLevelAt += 30;
  }

  // Enemies spawn (starts sparse, speeds up by time-based spawnLevel)
  const spawnInterval = Math.max(0.35, 1.6 - 0.15*state.spawnLevel);
  if (!update.nextSpawn) update.nextSpawn = 0;
  update.nextSpawn -= dt;
  if (update.nextSpawn <= 0 && state.mode === 'survival') {
    // Spawn 1, sometimes 2 at higher levels
    spawnEnemy();
    if (state.spawnLevel >= 4 && Math.random() < 0.35) spawnEnemy();
    update.nextSpawn = spawnInterval;
  }

  // Enemies move
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.angle = Math.atan2(e.vy, e.vx);
    // remove if way off screen
    if (e.x < -50 || e.x > w+50 || e.y < -50 || e.y > h+50) {
      state.enemies.splice(i, 1);
    }
  }

  // Dogfight AI
  if (state.mode === 'dogfight') {
    for (const e of state.enemies) {
      const dx = state.player.x - e.x, dy = state.player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);
      const speed = 260;
      e.vx = Math.cos(ang)*speed;
      e.vy = Math.sin(ang)*speed;
      e.angle = ang;
      e.aiFire = (e.aiFire || 0) - dt;
      if (e.aiFire <= 0 && dist < 700) {
        enemyShoot(e);
        e.aiFire = 0.25 + Math.random()*0.25;
      }
    }
  }

  // Collisions: bullet vs enemy
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    for (let j = state.bullets.length - 1; j >= 0; j--) {
      const b = state.bullets[j];
      if (b.enemy) continue;
      const dx = e.x - b.x, dy = e.y - b.y;
      if (dx*dx + dy*dy <= (e.r + b.r)*(e.r + b.r)) {
        state.bullets.splice(j, 1);
        if (b.kind === 'missile') e.hp = 0; else e.hp = (e.hp || 1) - 1;
        spawnHitSpark(b.x, b.y);
        if (e.hp <= 0) {
          state.enemies.splice(i, 1);
          const gain = Math.round(10 * state.combo * (e.type === 'tank' ? 2 : 1));
          state.score += gain;
          state.combo = Math.min(5, state.combo + 0.2);
          state.comboTimer = 2.2;
          spawnBurst(e.x, e.y, '#ffce6b');
          popupText(e.x, e.y, '+' + gain);
          maybeDropPowerup(e.x, e.y);
          if (state.mode === 'dogfight' && state.enemies.length === 0 && state.hp > 0) {
            winGame();
          }
        }
        break;
      }
    }
  }

  // Collisions: enemy vs player
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    const dx = e.x - p.x, dy = e.y - p.y;
    if (dx*dx + dy*dy <= (e.r + p.radius)*(e.r + p.radius)) {
      const damage = 30;
      takeDamage(damage);
      spawnBurst(p.x, p.y, '#ff7aa2');
      state.shake = Math.min(1, state.shake + 0.5);
      state.enemies.splice(i, 1);
      if (state.hp <= 0) endGame();
      break;
    }
  }

  // Collisions: enemy bullets vs player
  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const b = state.bullets[i];
    if (!b.enemy) continue;
    const dx = b.x - p.x, dy = b.y - p.y;
    if (dx*dx + dy*dy <= (p.radius + (b.r||3))*(p.radius + (b.r||3))) {
      state.bullets.splice(i, 1);
      takeDamage(12);
      spawnHitSpark(p.x, p.y);
      state.shake = Math.min(1, state.shake + 0.3);
      if (state.hp <= 0) { endGame(); break; }
    }
  }

  // Dogfight victory check (in case enemies go out another way)
  if (state.mode === 'dogfight' && state.running && state.enemies.length === 0 && state.hp > 0) {
    winGame();
  }

  // Power-ups pickup and particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pr = state.particles[i];
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.powerup) {
      // Stay within screen and float
      pr.vx = 0; pr.vy = 18;
      // Pickup check
      const dx = pr.x - p.x, dy = pr.y - p.y;
      if (dx*dx + dy*dy <= (p.radius + (pr.r||10))*(p.radius + (pr.r||10))) {
        applyPowerup(pr.powerup);
        popupText(p.x, p.y - 18, pr.powerup.toUpperCase());
        state.particles.splice(i, 1);
        continue;
      }
    }
    if (pr.life <= 0) state.particles.splice(i, 1);
  }

  // Screen shake decay
  state.shake *= 0.9;

  updateHud();
}

function spawnBurst(x, y, color) {
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 260;
    state.particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, r: 2 + Math.random()*2, life: 0.6 + Math.random()*0.6, color });
  }
}

function spawnThruster(x, y, angle) {
  for (let i = 0; i < 3; i++) {
    const a = angle + Math.PI + (Math.random()-0.5)*0.5;
    const s = 120 + Math.random()*80;
    state.particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, r: 1 + Math.random()*2, life: 0.2 + Math.random()*0.2, color: '#58c4ff' });
  }
}

function spawnHitSpark(x, y) {
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 80 + Math.random() * 120;
    state.particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, r: 1.2, life: 0.25, color: '#ffffff' });
  }
}

function spawnConfetti() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const colors = ['#ff7675','#74b9ff','#55efc4','#ffeaa7','#a29bfe','#fd79a8'];
  for (let i = 0; i < 200; i++) {
    const x = Math.random()*w;
    const y = -10 - Math.random()*200;
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random()*240;
    const color = colors[Math.floor(Math.random()*colors.length)];
    state.particles.push({ x, y, vx: Math.cos(a)*s*0.2, vy: Math.abs(Math.sin(a))*s*0.6 + 60, r: 2 + Math.random()*2.5, life: 2.5 + Math.random()*1.5, color });
  }
}

function popupText(x, y, text) {
  state.particles.push({ x, y, vx: 0, vy: -20, r: 0, life: 1.0, text, color: '#ffffff' });
}

function takeDamage(amount) {
  const absorbed = Math.min(state.shield, amount);
  state.shield -= absorbed;
  state.hp -= (amount - absorbed);
  state.hp = Math.max(0, state.hp);
}

function maybeDropPowerup(x, y) {
  if (Math.random() < 0.15) {
    const kinds = ['rapid','spread','shield'];
    const kind = kinds[Math.floor(Math.random()*kinds.length)];
    // Represent powerups as particles with text, life used as timer
    state.particles.push({ x, y, vx: 0, vy: 18, r: 10, life: 8, powerup: kind, color: '#7dffa6' });
  }
}

// Drawing helpers
function clear() {
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
}

function drawShip(x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawSprite(img, x, y, angle, width, height, offset=0) {
  if (!img || assets.loaded < assets.total) {
    // fallback to vector ship while loading
    return drawShip(x, y, angle, '#58c4ff');
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + offset);
  ctx.drawImage(img, -width/2, -height/2, width, height);
  ctx.restore();
}

function draw() {
  // Screen shake
  const sx = (Math.random()*2-1) * state.shake * 10;
  const sy = (Math.random()*2-1) * state.shake * 10;
  ctx.save();
  ctx.translate(sx, sy);

  // Parallax starfield
  drawParallaxBackground();

  // Particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pr = state.particles[i];
    if (pr.text) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pr.life));
      ctx.fillStyle = pr.color || '#ffffff';
      ctx.font = 'bold 14px Inter, system-ui, Arial';
      ctx.textAlign = 'center';
      ctx.fillText(pr.text, pr.x, pr.y);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = Math.max(0, Math.min(1, pr.life));
      ctx.fillStyle = pr.color || '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI*2);
      ctx.fill();
      // draw powerup outline
      if (pr.powerup) {
        ctx.strokeStyle = '#003b1e';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  // Player
  if (state.player) {
    drawSprite(assets.player, state.player.x, state.player.y, state.player.angle, 44, 44, assets.playerOffset);
  }

  // Bullets
  for (const b of state.bullets) {
    if (b.kind === 'missile') {
      ctx.save();
      ctx.translate(b.x, b.y);
      const a = Math.atan2(b.vy, b.vx);
      ctx.rotate(a);
      ctx.fillStyle = '#ffd36b';
      ctx.fillRect(-10, -2, 20, 4);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.fillStyle = b.enemy ? '#ff9aa9' : '#e7f0ff';
      ctx.arc(b.x, b.y, b.r, 0, Math.PI*2);
      ctx.fill();
    }
  }

  // Enemies
  for (const e of state.enemies) {
    drawSprite(assets.enemy, e.x, e.y, e.angle || 0, 42, 42, assets.enemyOffset);
  }

  // Powerups pick-up detection rendering overlay is done via particles

  ctx.restore();
}

function loop(now) {
  const rawDt = Math.min(0.033, (now - state.last) / 1000);
  state.last = now;
  state.dt = rawDt;
  update(rawDt);
  clear();
  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
overlay.classList.remove('hidden');
hudStatus.textContent = 'Ready';

// Helpers and new systems
function updateHud() {
  hudScore.textContent = state.score.toString();
  hudCombo.textContent = state.combo.toFixed(1);
  hudHP.textContent = Math.max(0, Math.round(state.hp)).toString();
  hudShield.textContent = Math.max(0, Math.round(state.shield)).toString();
  let name = 'Single';
  if (state.weapon === 'rapid') name = 'Rapid';
  else if (state.weapon === 'spread') name = 'Spread';
  else if (state.weapon === 'minigun') name = 'Minigun';
  else if (state.weapon === 'missile') name = 'Missile';
  const suffix = state.weaponTimer > 0 ? ' ' + Math.ceil(state.weaponTimer) + 's' : '';
  const ammo = state.weapon === 'missile' ? ` (${state.missileAmmo}${state.missileReload>0? '…':''})` : '';
  hudWeapon.textContent = name + suffix + ammo;
}

function createParallaxStars(w, h) {
  const layers = [
    { count: 40, speed: 10, size: 1, color: 'rgba(255,255,255,0.25)' },
    { count: 60, speed: 25, size: 2, color: 'rgba(180,200,255,0.3)' },
    { count: 20, speed: 60, size: 2, color: 'rgba(255,220,170,0.35)' },
  ];
  const stars = [];
  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      stars.push({ x: Math.random()*w, y: Math.random()*h, speed: layer.speed, size: layer.size, color: layer.color });
    }
  }
  return stars;
}

function drawParallaxBackground() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  ctx.fillStyle = 'rgba(10, 16, 28, 0.9)';
  ctx.fillRect(0, 0, w, h);
  for (const s of state.stars) {
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, s.size, s.size);
    s.y += s.speed * state.dt * 0.6;
    if (s.y > h) { s.y = -2; s.x = Math.random()*w; }
  }
}

function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = pads && pads[0];
  state.gamepad = pad || null;
}

function applyDeadzone(v, dz=0.18) {
  return Math.abs(v) < dz ? 0 : v;
}

function applyPowerup(kind) {
  if (kind === 'shield') {
    state.shield = Math.min(100, state.shield + 60);
  } else if (kind === 'rapid') {
    state.weapon = 'rapid';
    state.weaponTimer = 8;
  } else if (kind === 'spread') {
    state.weapon = 'spread';
    state.weaponTimer = 10;
  }
}

function toggleWeapon() {
  if (state.weapon === 'missile') state.weapon = 'minigun';
  else state.weapon = 'missile';
}

function enemyShoot(e) {
  const ang = Math.atan2(state.player.y - e.y, state.player.x - e.x);
  const speed = 520;
  state.bullets.push({ x: e.x + Math.cos(ang)*18, y: e.y + Math.sin(ang)*18, vx: Math.cos(ang)*speed, vy: Math.sin(ang)*speed, r: 3, life: 2.0, enemy: true, kind: 'bullet' });
}

// WebAudio SFX (layered synth)
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }
}

function createNoiseBuffer() {
  const len = 0.5 * 44100;
  const buffer = audioCtx.createBuffer(1, len, 44100);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random()*2-1;
  return buffer;
}
let noiseBuffer = null;

function playShoot() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const master = audioCtx.createGain();
  master.gain.value = 0.06;
  master.connect(audioCtx.destination);

  // Square blip with quick pitch drop
  const osc = audioCtx.createOscillator();
  const env = audioCtx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1800, t);
  osc.frequency.exponentialRampToValueAtTime(900, t + 0.09);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(1, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + 0.12);

  // Noise click through bandpass
  noiseBuffer = noiseBuffer || createNoiseBuffer();
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2500, t);
  bp.Q.value = 6;
  const nenv = audioCtx.createGain();
  nenv.gain.setValueAtTime(0.4, t);
  nenv.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  src.connect(bp).connect(nenv).connect(master);
  src.start(t);
  src.stop(t + 0.08);
}

function playHit() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const master = audioCtx.createGain();
  master.gain.value = 0.09;
  master.connect(audioCtx.destination);

  // Noise burst with lowpass sweep down
  noiseBuffer = noiseBuffer || createNoiseBuffer();
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(4000, t);
  lp.frequency.exponentialRampToValueAtTime(800, t + 0.25);
  const nenv = audioCtx.createGain();
  nenv.gain.setValueAtTime(0.7, t);
  nenv.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
  src.connect(lp).connect(nenv).connect(master);
  src.start(t);
  src.stop(t + 0.3);

  // Body thump
  const osc = audioCtx.createOscillator();
  const env = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(90, t + 0.22);
  env.gain.setValueAtTime(0.7, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + 0.25);
}

function playPowerup() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const master = audioCtx.createGain();
  master.gain.value = 0.06;
  master.connect(audioCtx.destination);

  const osc = audioCtx.createOscillator();
  const env = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.exponentialRampToValueAtTime(1200, t + 0.22);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(1, t + 0.02);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + 0.26);
}

document.addEventListener('mousedown', ensureAudio, { once: true });
document.addEventListener('keydown', ensureAudio, { once: true });

// Hook sounds into events by wrapping existing functions
const _shoot = shoot;
shoot = function() { _shoot(); playShoot(); };
const _spawnBurst = spawnBurst;
spawnBurst = function(x, y, color) { _spawnBurst(x, y, color); playHit(); };
const _applyPowerup = applyPowerup;
applyPowerup = function(kind) { ensureAudio(); playPowerup(); _applyPowerup(kind); };



