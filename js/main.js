(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const hudEl = document.getElementById("hud");
  const hudLapEl = document.getElementById("hudLap");
  const hudTimeEl = document.getElementById("hudTime");
  const hudSpeedEl = document.getElementById("hudSpeed");
  const hudContactBar = document.getElementById("hudContactBar");
  const hudChargeBar = document.getElementById("hudChargeBar");

  const titleOverlay = document.getElementById("titleOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const finishOverlay = document.getElementById("finishOverlay");
  const finalTimeEl = document.getElementById("finalTime");
  const finalContactEl = document.getElementById("finalContact");

  const startBtn = document.getElementById("startBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartBtn = document.getElementById("restartBtn");
  const menuBtn = document.getElementById("menuBtn");
  const raceAgainBtn = document.getElementById("raceAgainBtn");
  const finishMenuBtn = document.getElementById("finishMenuBtn");
  const trackChips = Array.from(document.querySelectorAll(".track-chip"));

  // Track presets
  const TRACKS = {
    garden: {
      name: "Garden Loop",
      laps: 3,
      length: 3600,
      hillAmp: 46,
      hillFreq: 2,
      wireBase: 112,
      wireAmp: 22,
      wireFreq: 3.5,
      trees: 14,
      accent: "#4f6d45",
    },
    cedar: {
      name: "Cedar Ridge",
      laps: 3,
      length: 4200,
      hillAmp: 74,
      hillFreq: 3,
      wireBase: 116,
      wireAmp: 30,
      wireFreq: 4.5,
      trees: 18,
      accent: "#2c4228",
    },
    bamboo: {
      name: "Bamboo Rush",
      laps: 4,
      length: 3900,
      hillAmp: 58,
      hillFreq: 4,
      wireBase: 108,
      wireAmp: 36,
      wireFreq: 6,
      trees: 22,
      accent: "#5b7d42",
    },
  };

  let state = "title"; // "title" | "playing" | "paused" | "finished"
  let selectedTrackKey = "garden";
  let width = 1280;
  let height = 720;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Input state
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    space: false,
  };

  // Game variables
  let worldTime = 0;
  let raceTime = 0;
  let lap = 1;
  let distance = 0;
  let speed = 0;
  let armTrim = 0; // player adjusts pantograph reach offset
  let armHeight = 112;
  let charge = 0.55;
  let contactQuality = 1;
  let contactSamples = 0;
  let contactSum = 0;
  let surgeTimer = 0;
  let cameraX = 0;

  // Ambient particles
  const petals = [];
  const sparks = [];
  const trees = [];

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedScene() {
    const track = TRACKS[selectedTrackKey];
    trees.length = 0;
    for (let i = 0; i < track.trees; i++) {
      trees.push({
        x: (i / track.trees) * track.length + (Math.random() * 140 - 70),
        scale: 0.72 + Math.random() * 0.55,
        layer: Math.random() > 0.45 ? "back" : "mid",
        lean: (Math.random() - 0.5) * 0.35,
        canopy: 2 + Math.floor(Math.random() * 2),
      });
    }

    petals.length = 0;
    for (let i = 0; i < 28; i++) {
      petals.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -18 - Math.random() * 28,
        vy: 14 + Math.random() * 22,
        size: 3 + Math.random() * 3.5,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2.2,
        color: Math.random() > 0.3 ? "rgba(232, 166, 158, 0.75)" : "rgba(181, 201, 158, 0.7)",
      });
    }
  }

  function trackGroundY(worldX) {
    const t = TRACKS[selectedTrackKey];
    const phase = (worldX / t.length) * Math.PI * 2;
    const base = height * 0.72;
    return (
      base -
      Math.sin(phase * t.hillFreq) * t.hillAmp -
      Math.cos(phase * (t.hillFreq + 1)) * (t.hillAmp * 0.28)
    );
  }

  function trackSlopeAngle(worldX) {
    const dx = 8;
    const dy = trackGroundY(worldX + dx) - trackGroundY(worldX - dx);
    return Math.atan2(dy, dx * 2);
  }

  function wireHeightAboveGround(worldX) {
    const t = TRACKS[selectedTrackKey];
    const phase = (worldX / t.length) * Math.PI * 2;
    const sway = Math.sin(worldTime * 1.4 + phase * 3) * 4;
    return t.wireBase + Math.sin(phase * t.wireFreq + 0.6) * t.wireAmp + sway;
  }

  function resetRace() {
    raceTime = 0;
    lap = 1;
    distance = 0;
    speed = 0;
    armTrim = 0;
    armHeight = wireHeightAboveGround(0);
    charge = 0.6;
    contactQuality = 1;
    contactSamples = 0;
    contactSum = 0;
    surgeTimer = 0;
    sparks.length = 0;
    cameraX = 0;
    seedScene();
    updateHUD();
  }

  function setState(nextState) {
    state = nextState;
    titleOverlay.classList.toggle("hidden", state !== "title");
    pauseOverlay.classList.toggle("hidden", state !== "paused");
    finishOverlay.classList.toggle("hidden", state !== "finished");
    hudEl.classList.toggle("hidden", state === "title");
  }

  function formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const whole = Math.floor(rem);
    const tenths = Math.floor((rem - whole) * 10);
    return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenths}`;
  }

  function updateHUD() {
    const track = TRACKS[selectedTrackKey];
    hudLapEl.textContent = `${Math.min(lap, track.laps)} / ${track.laps}`;
    hudTimeEl.textContent = formatTime(raceTime);
    hudSpeedEl.innerHTML = `${Math.round(speed * 0.19)} <small>km/h</small>`;
    hudContactBar.style.width = `${Math.round(contactQuality * 100)}%`;
    hudChargeBar.style.width = `${Math.round(charge * 100)}%`;
  }

  function spawnSpark(x, y, intensity) {
    if (sparks.length > 60) return;
    const count = intensity > 0.7 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      sparks.push({
        x,
        y,
        vx: -80 - Math.random() * 110,
        vy: -40 + Math.random() * 80,
        life: 0.22 + Math.random() * 0.24,
        maxLife: 0.46,
      });
    }
  }

  function update(dt) {
    worldTime += dt;
    const track = TRACKS[selectedTrackKey];

    // Update drifting petals in all states
    for (const p of petals) {
      p.x += (p.vx - speed * 0.18) * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      if (p.x < -20) p.x = width + 20;
      if (p.y > height + 20) {
        p.y = -15;
        p.x = Math.random() * (width + 120);
      }
    }

    if (state === "title") {
      // Gentle living diorama preview on the initial game screen
      const previewSpeed = 165;
      distance += previewSpeed * dt;
      const targetWire = wireHeightAboveGround(distance);
      armHeight += (targetWire - armHeight) * Math.min(1, dt * 8);
      speed = previewSpeed;
      cameraX = distance - width * 0.56;
      return;
    }

    if (state !== "playing") return;

    raceTime += dt;

    // Player pantograph trim adjustment
    const trimSpeed = 95;
    if (keys.left) armTrim -= trimSpeed * dt;
    if (keys.right) armTrim += trimSpeed * dt;
    armTrim = Math.max(-44, Math.min(44, armTrim));

    // Surge boost
    if (keys.space && charge > 0.28 && surgeTimer <= 0) {
      surgeTimer = 0.85;
      charge = Math.max(0, charge - 0.35);
    }
    if (surgeTimer > 0) surgeTimer = Math.max(0, surgeTimer - dt);

    // Wire contact calculation
    const targetWire = wireHeightAboveGround(distance);
    const desiredArm = targetWire + armTrim;
    armHeight += (desiredArm - armHeight) * Math.min(1, dt * 11);

    const error = Math.abs(armHeight - targetWire);
    contactQuality = Math.max(0, Math.min(1, 1 - error / 42));
    contactSamples++;
    contactSum += contactQuality;

    // Charge builds smoothly while connected
    if (contactQuality > 0.65) {
      charge = Math.min(1, charge + dt * 0.24 * contactQuality);
    } else {
      charge = Math.max(0, charge - dt * 0.08);
    }

    // Tram longitudinal physics
    const slope = Math.sin(trackSlopeAngle(distance));
    const maxSpeed = surgeTimer > 0 ? 540 : 410;
    const accel = keys.up ? (260 + 210 * contactQuality + (surgeTimer > 0 ? 220 : 0)) : 0;
    const brake = keys.down ? 360 : 0;

    speed += (accel - brake - slope * 135) * dt;
    speed *= Math.pow(0.84, dt);
    speed = Math.max(0, Math.min(maxSpeed, speed));

    distance += speed * dt;

    // Sparks at contact shoe when moving fast
    if (speed > 120 && contactQuality > 0.72 && Math.random() < 0.38) {
      const screenX = distance - cameraX;
      const groundY = trackGroundY(distance);
      spawnSpark(screenX, groundY - 26 - armHeight, contactQuality);
    }

    // Update sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // Lap tracking
    const currentLap = Math.floor(distance / track.length) + 1;
    if (currentLap > lap) {
      lap = currentLap;
      if (lap > track.laps) {
        finalTimeEl.textContent = formatTime(raceTime);
        const avgContact = contactSamples > 0 ? Math.round((contactSum / contactSamples) * 100) : 100;
        finalContactEl.textContent = `${avgContact}%`;
        setState("finished");
      }
    }

    cameraX = distance - width * 0.34;
    updateHUD();
  }

  function drawSunAndHills() {
    // Soft sun disc
    const sunX = width * 0.78;
    const sunY = height * 0.22;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 110);
    sunGrad.addColorStop(0, "rgba(218, 178, 105, 0.42)");
    sunGrad.addColorStop(0.5, "rgba(218, 178, 105, 0.14)");
    sunGrad.addColorStop(1, "rgba(218, 178, 105, 0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 110, 0, Math.PI * 2);
    ctx.fill();

    // Distant ink-wash mountains
    const layers = [
      { color: "rgba(79, 109, 69, 0.11)", offset: height * 0.56, amp: 52, freq: 0.0022, speed: 0.1 },
      { color: "rgba(44, 66, 40, 0.14)", offset: height * 0.62, amp: 40, freq: 0.0031, speed: 0.2 },
    ];

    for (const l of layers) {
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 24) {
        const wx = x + cameraX * l.speed;
        const y = l.offset - Math.sin(wx * l.freq) * l.amp - Math.cos(wx * l.freq * 2.1) * (l.amp * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawBonsaiTree(x, y, scale, lean) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Trunk
    ctx.strokeStyle = "#4d3d2f";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(lean * 40, -28, lean * 60, -56);
    ctx.stroke();

    // Branch
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lean * 28, -28);
    ctx.lineTo(lean * 28 - 22, -44);
    ctx.stroke();

    // Bonsai foliage pads
    const pads = [
      { px: lean * 60, py: -58, rx: 32, ry: 12, color: "#3d5935" },
      { px: lean * 60 + 18, py: -48, rx: 22, ry: 9, color: "#4f6d45" },
      { px: lean * 28 - 24, py: -46, rx: 20, ry: 8, color: "#58784b" },
    ];

    for (const pad of pads) {
      ctx.fillStyle = pad.color;
      ctx.beginPath();
      ctx.ellipse(pad.px, pad.py, pad.rx, pad.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawTrackAndWire() {
    const track = TRACKS[selectedTrackKey];

    // Background bonsai trees
    for (const tree of trees) {
      let wx = tree.x;
      while (wx - cameraX < -120) wx += track.length;
      while (wx - cameraX > width + 120) wx -= track.length;
      const sx = wx - cameraX;
      const sy = trackGroundY(wx);
      drawBonsaiTree(sx, sy + 6, tree.scale, tree.lean);
    }

    // Ground fill
    ctx.fillStyle = "#dfd5bf";
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 16) {
      const wx = x + cameraX;
      ctx.lineTo(x, trackGroundY(wx));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Moss ridge line
    ctx.strokeStyle = track.accent;
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 14) {
      const wx = x + cameraX;
      const y = trackGroundY(wx);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Inked rail sleepers
    ctx.strokeStyle = "rgba(35, 32, 27, 0.38)";
    ctx.lineWidth = 2;
    const poleSpacing = 280;
    const firstPole = Math.floor((cameraX - 80) / poleSpacing) * poleSpacing;

    for (let wx = firstPole; wx < cameraX + width + poleSpacing; wx += poleSpacing) {
      const sx = wx - cameraX;
      const gy = trackGroundY(wx);
      const wy = gy - wireHeightAboveGround(wx) - 24;

      // Brass/bamboo pole
      ctx.strokeStyle = "#6e5a3a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx, gy + 4);
      ctx.lineTo(sx, wy - 10);
      ctx.stroke();

      // Cross arm
      ctx.strokeStyle = "#b89146";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx - 10, wy);
      ctx.lineTo(sx + 10, wy);
      ctx.stroke();
    }

    // Overhead catenary wire
    ctx.strokeStyle = "#23201b";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 12) {
      const wx = x + cameraX;
      const y = trackGroundY(wx) - wireHeightAboveGround(wx) - 24;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function drawTramAndPantograph() {
    const sx = distance - cameraX;
    const gy = trackGroundY(distance);
    const angle = trackSlopeAngle(distance);

    ctx.save();
    ctx.translate(sx, gy);
    ctx.rotate(angle);

    // Shadow
    ctx.fillStyle = "rgba(35, 32, 27, 0.16)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 44, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wheels
    ctx.fillStyle = "#23201b";
    for (const wx of [-24, 24]) {
      ctx.beginPath();
      ctx.arc(wx, -6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b89146";
      ctx.beginPath();
      ctx.arc(wx, -6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#23201b";
    }

    // Tram body (vermilion & cream miniature car)
    ctx.fillStyle = "#c8553d";
    roundRect(ctx, -40, -30, 80, 22, 8);
    ctx.fill();

    ctx.fillStyle = "#f6f1e6";
    roundRect(ctx, -38, -28, 76, 11, 5);
    ctx.fill();

    // Windows
    ctx.fillStyle = "#2c4228";
    for (let i = -28; i <= 14; i += 20) {
      roundRect(ctx, i, -26, 14, 7, 2);
      ctx.fill();
    }

    // Brass trim stripe
    ctx.strokeStyle = "#b89146";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-38, -16);
    ctx.lineTo(38, -16);
    ctx.stroke();

    // Roof mount
    ctx.fillStyle = "#23201b";
    roundRect(ctx, -12, -34, 24, 4, 2);
    ctx.fill();

    // Articulated Diamond Brass Pantograph
    const roofY = -32;
    const h = Math.max(24, armHeight);
    const halfH = h * 0.5;
    const spread = Math.max(12, Math.min(34, 42 - h * 0.18));

    ctx.strokeStyle = "#b89146";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Left arm
    ctx.beginPath();
    ctx.moveTo(-6, roofY);
    ctx.lineTo(-spread, roofY - halfH);
    ctx.lineTo(-4, roofY - h);
    ctx.stroke();

    // Right arm
    ctx.beginPath();
    ctx.moveTo(6, roofY);
    ctx.lineTo(spread, roofY - halfH);
    ctx.lineTo(4, roofY - h);
    ctx.stroke();

    // Joints
    ctx.fillStyle = "#23201b";
    for (const [jx, jy] of [
      [-spread, roofY - halfH],
      [spread, roofY - halfH],
    ]) {
      ctx.beginPath();
      ctx.arc(jx, jy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Collector shoe
    const shoeColor = contactQuality > 0.72 ? "#d4b062" : "#c8553d";
    ctx.strokeStyle = shoeColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-16, roofY - h);
    ctx.lineTo(16, roofY - h);
    ctx.stroke();

    // Surge aura
    if (surgeTimer > 0) {
      ctx.strokeStyle = "rgba(212, 176, 98, 0.75)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, roofY - h, 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSparksAndPetals() {
    // Sparks
    for (const s of sparks) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = `rgba(255, 214, 102, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.5 * alpha + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Petals
    for (const p of petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + w - r, y);
    context.quadraticCurveTo(x + w, y, x + w, y + r);
    context.lineTo(x + w, y + h - r);
    context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    context.lineTo(x + r, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    drawSunAndHills();
    drawTrackAndWire();
    drawTramAndPantograph();
    drawSparksAndPetals();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event listeners
  window.addEventListener("resize", resize);

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyW" || e.code === "ArrowUp") keys.up = true;
    if (e.code === "KeyS" || e.code === "ArrowDown") keys.down = true;
    if (e.code === "KeyA" || e.code === "ArrowLeft") keys.left = true;
    if (e.code === "KeyD" || e.code === "ArrowRight") keys.right = true;
    if (e.code === "Space") keys.space = true;
    if (e.code === "Escape" && (state === "playing" || state === "paused")) {
      setState(state === "playing" ? "paused" : "playing");
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "KeyW" || e.code === "ArrowUp") keys.up = false;
    if (e.code === "KeyS" || e.code === "ArrowDown") keys.down = false;
    if (e.code === "KeyA" || e.code === "ArrowLeft") keys.left = false;
    if (e.code === "KeyD" || e.code === "ArrowRight") keys.right = false;
    if (e.code === "Space") keys.space = false;
  });

  trackChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      trackChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      selectedTrackKey = chip.dataset.track;
      seedScene();
    });
  });

  startBtn.addEventListener("click", () => {
    resetRace();
    setState("playing");
  });

  pauseBtn.addEventListener("click", () => setState("paused"));
  resumeBtn.addEventListener("click", () => setState("playing"));
  restartBtn.addEventListener("click", () => {
    resetRace();
    setState("playing");
  });
  menuBtn.addEventListener("click", () => {
    resetRace();
    setState("title");
  });
  raceAgainBtn.addEventListener("click", () => {
    resetRace();
    setState("playing");
  });
  finishMenuBtn.addEventListener("click", () => {
    resetRace();
    setState("title");
  });

  // Boot
  resize();
  seedScene();
  setState("title");
  requestAnimationFrame(loop);
})();
