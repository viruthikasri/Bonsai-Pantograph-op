(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const hudEl = document.getElementById("hud");
  const hudLapEl = document.getElementById("hudLap");
  const hudTimeEl = document.getElementById("hudTime");
  const hudScoreEl = document.getElementById("hudScore");
  const hudSpeedEl = document.getElementById("hudSpeed");
  const hudProgressBar = document.getElementById("hudProgressBar");
  const hudTraceEl = document.getElementById("hudTrace");
  const hudTraceSplitEl = document.getElementById("hudTraceSplit");
  const hudAccuracyEl = document.getElementById("hudAccuracy");
  const hudContactBar = document.getElementById("hudContactBar");
  const hudChargeBar = document.getElementById("hudChargeBar");
  const hudChuteABar = document.getElementById("hudChuteABar");
  const hudChuteBBar = document.getElementById("hudChuteBBar");
  const hudBalanceLabel = document.getElementById("hudBalanceLabel");
  const chuteLeftBtn = document.getElementById("chuteLeftBtn");
  const chuteRightBtn = document.getElementById("chuteRightBtn");
  const muteBtn = document.getElementById("muteBtn");
  const volumeSlider = document.getElementById("volumeSlider");
  const supplyAlertEl = document.getElementById("supplyAlert");
  const tutorialBannerEl = document.getElementById("tutorialBanner");

  const titleOverlay = document.getElementById("titleOverlay");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const finishOverlay = document.getElementById("finishOverlay");
  const finishEyebrowEl = document.getElementById("finishEyebrow");
  const finishTitleEl = document.getElementById("finishTitle");
  const finalTimeEl = document.getElementById("finalTime");
  const finalAccuracyEl = document.getElementById("finalAccuracy");
  const finalContactEl = document.getElementById("finalContact");
  const finalScoreEl = document.getElementById("finalScore");
  const finalObjectivesEl = document.getElementById("finalObjectives");

  const startBtn = document.getElementById("startBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const closeInstructionsBtn = document.getElementById("closeInstructionsBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartBtn = document.getElementById("restartBtn");
  const menuBtn = document.getElementById("menuBtn");
  const raceAgainBtn = document.getElementById("raceAgainBtn");
  const finishMenuBtn = document.getElementById("finishMenuBtn");
  const trackChips = Array.from(document.querySelectorAll(".track-chip"));

  // Web Audio synthesizer for SFX + peaceful pentatonic background music
  let audioCtx = null;
  let masterGain = null;
  let isMuted = false;
  let volumeLevel = 0.5;
  let musicTimer = null;
  let musicStep = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = isMuted ? 0 : volumeLevel;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, duration, type = "sine", gainVal = 0.14) {
    if (!audioCtx || !masterGain || isMuted) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function sfxTrace() {
    playTone(587.33, 0.14, "triangle", 0.12); // D5
  }

  function sfxComplete() {
    playTone(523.25, 0.22, "sine", 0.14); // C5
    setTimeout(() => playTone(659.25, 0.24, "sine", 0.14), 70); // E5
    setTimeout(() => playTone(783.99, 0.36, "triangle", 0.14), 140); // G5
  }

  function sfxCollision() {
    playTone(115, 0.22, "sawtooth", 0.15);
  }

  function sfxSurge() {
    playTone(329.63, 0.18, "triangle", 0.1);
    setTimeout(() => playTone(493.88, 0.22, "sine", 0.1), 60);
  }

  function startMusic() {
    ensureAudio();
    if (musicTimer) return;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    musicTimer = setInterval(() => {
      if (state !== "playing" || isMuted || !audioCtx) return;
      const note = scale[(musicStep * 2 + (musicStep % 3)) % scale.length];
      playTone(note, 0.55, "sine", 0.045);
      musicStep++;
    }, 680);
  }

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
      timeLimit: 120,
      accent: "#4f6d45",
    },
    cedar: {
      name: "Cedar Ridge",
      laps: 3,
      length: 4200,
      hillAmp: 86,
      hillFreq: 3.5,
      wireBase: 116,
      wireAmp: 34,
      wireFreq: 5,
      trees: 20,
      timeLimit: 72,
      accent: "#2c4228",
    },
    bamboo: {
      name: "Bamboo Rush",
      laps: 4,
      length: 3900,
      hillAmp: 64,
      hillFreq: 4,
      wireBase: 108,
      wireAmp: 38,
      wireFreq: 6,
      trees: 22,
      timeLimit: 80,
      accent: "#5b7d42",
    },
  };

  let state = "title"; // "title" | "playing" | "paused" | "finished"
  let selectedTrackKey = "garden";
  let width = 1280;
  let height = 720;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Input state (keyboard + mouse)
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    space: false,
    chuteA: false,
    chuteB: false,
  };
  let mouseActive = false;
  let mouseY = 0;

  // Game variables
  let worldTime = 0;
  let raceTime = 0;
  let lap = 1;
  let distance = 0;
  let speed = 0;
  let armTrim = 0; // player adjusts pantograph reach offset
  let armTrimVel = 0; // smooth vertical arm velocity
  let armHeight = 112;
  let charge = 0.55;
  let chuteA = 0.72; // Competing output chute A (Ink/Brass)
  let chuteB = 0.72; // Competing output chute B (Clay/Moss)
  let chuteBalance = 0.5; // 0 = 100% A, 0.5 = 50/50, 1 = 100% B
  let chutePulse = 0; // visual pulse when a blueprint point is traced
  let contactQuality = 1;
  let contactSamples = 0;
  let contactSum = 0;
  let traceAccuracySamples = 0;
  let traceAccuracySum = 0;
  let traceCompletionPct = 0;
  let traceAPct = 0;
  let traceBPct = 0;
  let traceAccuracyPct = 0;
  let surgeTimer = 0;
  let slowTimer = 0; // temporary movement penalty after hitting a branch knot
  let tutorialStep = 0; // Level 1 tutorial: 0=move, 1=trace, 2=balance, 3=done
  let cameraX = 0;

  const CEDAR_BLUEPRINTS = [
    {
      name: "Cedar Pagoda",
      points: [
        { x: 0.08, y: 0.80 },
        { x: 0.24, y: 0.42 },
        { x: 0.38, y: 0.56 },
        { x: 0.50, y: 0.18 },
        { x: 0.62, y: 0.56 },
        { x: 0.76, y: 0.42 },
        { x: 0.92, y: 0.80 },
      ],
    },
    {
      name: "Split Ridge",
      points: [
        { x: 0.10, y: 0.72 },
        { x: 0.24, y: 0.24 },
        { x: 0.40, y: 0.68 },
        { x: 0.54, y: 0.20 },
        { x: 0.68, y: 0.66 },
        { x: 0.82, y: 0.26 },
        { x: 0.92, y: 0.74 },
      ],
    },
  ];

  // Ambient particles & environment props
  const petals = [];
  const sparks = [];
  const trees = [];
  const platforms = [];
  const decorations = [];
  const blueprintPanels = [];
  const branchKnots = [];

  // Miniature blueprint patterns (normalized x,y in [0..1])
  const BLUEPRINTS = [
    {
      name: "Pine Crest",
      points: [
        { x: 0.12, y: 0.78 },
        { x: 0.34, y: 0.34 },
        { x: 0.54, y: 0.60 },
        { x: 0.74, y: 0.24 },
        { x: 0.90, y: 0.66 },
      ],
    },
    {
      name: "Torii Arch",
      points: [
        { x: 0.14, y: 0.80 },
        { x: 0.22, y: 0.28 },
        { x: 0.50, y: 0.22 },
        { x: 0.78, y: 0.28 },
        { x: 0.86, y: 0.80 },
      ],
    },
    {
      name: "Lantern Peak",
      points: [
        { x: 0.12, y: 0.62 },
        { x: 0.36, y: 0.24 },
        { x: 0.52, y: 0.48 },
        { x: 0.70, y: 0.20 },
        { x: 0.88, y: 0.68 },
      ],
    },
  ];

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
    const speciesList = ["pine", "pine", "sakura", "maple"];
    for (let i = 0; i < track.trees; i++) {
      trees.push({
        x: (i / track.trees) * track.length + (Math.random() * 140 - 70),
        scale: 0.7 + Math.random() * 0.62,
        layer: i % 3 === 0 ? "back" : "mid",
        lean: (Math.random() - 0.5) * 0.38,
        species: speciesList[i % speciesList.length],
        yOffset: i % 3 === 0 ? -42 - Math.random() * 26 : 4,
      });
    }

    // Wooden terrace platforms / cedar bridges along the track
    platforms.length = 0;
    const platformCount = 3;
    for (let i = 0; i < platformCount; i++) {
      const start = ((i + 0.25) / platformCount) * track.length;
      platforms.push({
        start,
        length: 280 + Math.random() * 140,
      });
    }

    // Garden decorations: stone lanterns, mossy boulders, shrubs, bamboo fences
    decorations.length = 0;
    const decoTypes = ["lantern", "rock", "shrub", "fence", "lantern", "rock"];
    const decoCount = Math.floor(track.trees * 1.15);
    for (let i = 0; i < decoCount; i++) {
      decorations.push({
        x: (i / decoCount) * track.length + (Math.random() * 90 - 45),
        type: decoTypes[i % decoTypes.length],
        scale: 0.8 + Math.random() * 0.45,
      });
    }

    // Giant garden wall blueprint panels to trace with the pantograph
    blueprintPanels.length = 0;
    const bpSet = selectedTrackKey === "cedar" ? CEDAR_BLUEPRINTS : BLUEPRINTS;
    const bpCount = selectedTrackKey === "cedar" ? 4 : 3;
    for (let i = 0; i < bpCount; i++) {
      const pattern = bpSet[i % bpSet.length];
      blueprintPanels.push({
        startX: ((i + 0.12) / bpCount) * track.length + 120,
        width: selectedTrackKey === "cedar" ? 290 : 260,
        height: selectedTrackKey === "cedar" ? 124 : 112,
        pattern,
        channel: i % 2 === 0 ? "A" : "B",
        traced: 0, // index of next target point to trace
        completed: false,
      });
    }

    // Overgrowing branch knot obstacles across the track
    branchKnots.length = 0;
    const knotCount = selectedTrackKey === "cedar" ? 13 : 4 + Math.floor(track.trees / 6);
    for (let i = 0; i < knotCount; i++) {
      branchKnots.push({
        x: ((i + 0.55) / knotCount) * track.length,
        radius: 18,
        cooldown: 0,
      });
    }

    petals.length = 0;
    for (let i = 0; i < 34; i++) {
      petals.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -18 - Math.random() * 28,
        vy: 14 + Math.random() * 22,
        size: 3 + Math.random() * 3.5,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2.2,
        color: Math.random() > 0.35 ? "rgba(232, 166, 158, 0.78)" : "rgba(181, 201, 158, 0.72)",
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
    armTrimVel = 0;
    armHeight = wireHeightAboveGround(0);
    charge = 0.6;
    chuteA = 0.75;
    chuteB = 0.75;
    chuteBalance = 0.5;
    contactQuality = 1;
    contactSamples = 0;
    contactSum = 0;
    traceAccuracySamples = 0;
    traceAccuracySum = 0;
    traceCompletionPct = 0;
    traceAPct = 0;
    traceBPct = 0;
    traceAccuracyPct = 0;
    surgeTimer = 0;
    slowTimer = 0;
    tutorialStep = selectedTrackKey === "garden" ? 0 : 3;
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
    const remaining = Math.max(0, track.timeLimit - raceTime);
    hudTimeEl.textContent = formatTime(remaining);
    hudTimeEl.style.color = remaining <= 15 ? "#c8553d" : "#23201b";
    hudSpeedEl.innerHTML = `${Math.round(speed * 0.19)} <small>km/h</small>`;
    if (hudScoreEl) {
      const liveScore = traceCompletionPct * 10 + traceAccuracyPct * 15;
      hudScoreEl.textContent = liveScore.toLocaleString();
    }
    if (hudProgressBar) {
      const totalDist = track.length * track.laps;
      const progPct = Math.max(0, Math.min(100, (distance / totalDist) * 100));
      hudProgressBar.style.width = `${progPct.toFixed(1)}%`;
    }
    if (hudTraceEl) {
      hudTraceEl.innerHTML = `${traceCompletionPct}% <small>ACC ${traceAccuracySamples > 0 ? traceAccuracyPct + "%" : "--"}</small>`;
    }
    if (hudTraceSplitEl) {
      hudTraceSplitEl.textContent = `TARGET A ${traceAPct}% · TARGET B ${traceBPct}%`;
    }
    hudContactBar.style.width = `${Math.round(contactQuality * 100)}%`;
    hudChargeBar.style.width = `${Math.round(charge * 100)}%`;
    if (hudChuteABar) hudChuteABar.style.width = `${Math.round(chuteA * 100)}%`;
    if (hudChuteBBar) hudChuteBBar.style.width = `${Math.round(chuteB * 100)}%`;
    if (hudBalanceLabel) {
      const aPct = Math.round((1 - chuteBalance) * 100);
      const bPct = 100 - aPct;
      hudBalanceLabel.textContent = `${aPct} / ${bPct}`;
    }

    // Supply alert for insufficient (<20%) or excessive (>90%) levels
    if (supplyAlertEl) {
      if (state !== "playing") {
        supplyAlertEl.classList.add("hidden");
      } else if (chuteA < 0.2) {
        supplyAlertEl.textContent = "LOW SUPPLY: CHUTE A — Press Q to rebalance";
        supplyAlertEl.classList.remove("hidden", "excess");
      } else if (chuteB < 0.2) {
        supplyAlertEl.textContent = "LOW SUPPLY: CHUTE B — Press E to rebalance";
        supplyAlertEl.classList.remove("hidden", "excess");
      } else if (chuteA > 0.9) {
        supplyAlertEl.textContent = "EXCESS SUPPLY: CHUTE A — Press E to divert";
        supplyAlertEl.classList.remove("hidden");
        supplyAlertEl.classList.add("excess");
      } else if (chuteB > 0.9) {
        supplyAlertEl.textContent = "EXCESS SUPPLY: CHUTE B — Press Q to divert";
        supplyAlertEl.classList.remove("hidden");
        supplyAlertEl.classList.add("excess");
      } else {
        supplyAlertEl.classList.add("hidden");
      }
    }

    // Level 1 (Garden Loop) interactive tutorial instructions
    if (tutorialBannerEl) {
      if (state !== "playing" || selectedTrackKey !== "garden" || tutorialStep >= 3) {
        tutorialBannerEl.classList.add("hidden");
      } else {
        const messages = [
          "LEVEL 1 · MOVE: Hold W / ↑ to throttle, S / ↓ to brake past branch knots.",
          "LEVEL 1 · TRACE: Move your Mouse or press A / D to guide the pantograph through Blueprint targets.",
          "LEVEL 1 · BALANCE: Keep Chute A & B fed using Q / E or the A / B buttons.",
        ];
        tutorialBannerEl.textContent = messages[tutorialStep];
        tutorialBannerEl.classList.remove("hidden");
      }
    }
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

    // Smooth vertical pantograph trim movement (keyboard + mouse)
    const trimAccel = 460;
    const trimInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (trimInput !== 0) {
      mouseActive = false; // keyboard takes priority when pressed
      armTrimVel += trimInput * trimAccel * dt;
    } else if (mouseActive) {
      // Guide pantograph collector toward mouse Y position
      const groundYForMouse = trackGroundY(distance);
      const wireYNow = wireHeightAboveGround(distance);
      const desiredArmFromMouse = groundYForMouse - 36 - mouseY;
      const targetTrim = Math.max(-44, Math.min(44, desiredArmFromMouse - wireYNow));
      armTrimVel += (targetTrim - armTrim) * 14 * dt;
    }
    armTrimVel *= Math.pow(0.06, dt); // responsive damping
    armTrim += armTrimVel * dt;

    // Boundary collision on pantograph trim (keep collector inside playable envelope)
    const minTrim = -44;
    const maxTrim = 44;
    if (armTrim < minTrim) {
      armTrim = minTrim;
      armTrimVel = Math.max(0, armTrimVel);
    } else if (armTrim > maxTrim) {
      armTrim = maxTrim;
      armTrimVel = Math.min(0, armTrimVel);
    }

    // Surge boost
    if (keys.space && charge > 0.28 && surgeTimer <= 0) {
      surgeTimer = 0.85;
      charge = Math.max(0, charge - 0.35);
      sfxSurge();
    }
    if (surgeTimer > 0) surgeTimer = Math.max(0, surgeTimer - dt);
    if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);
    if (chutePulse > 0) chutePulse = Math.max(0, chutePulse - dt * 2.2);

    // Wire contact calculation + vertical screen boundary clamp
    const targetWire = wireHeightAboveGround(distance);
    const groundYNow = trackGroundY(distance);
    const maxSafeArm = Math.max(36, groundYNow - 56); // keep shoe below top edge
    const desiredArm = Math.max(28, Math.min(maxSafeArm, targetWire + armTrim));
    armHeight += (desiredArm - armHeight) * Math.min(1, dt * 12);
    armHeight = Math.max(28, Math.min(maxSafeArm, armHeight));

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

    // Competing supply chutes: balance distribution with Q/E or buttons
    if (keys.chuteA) chuteBalance = Math.max(0, chuteBalance - dt * 0.9);
    if (keys.chuteB) chuteBalance = Math.min(1, chuteBalance + dt * 0.9);

    const supplyInflow = (0.06 + contactQuality * 0.14) * dt;
    const drainRate = (0.055 + (speed / 410) * 0.06) * dt;
    chuteA = Math.max(0, Math.min(1, chuteA + supplyInflow * (1 - chuteBalance) * 2 - drainRate));
    chuteB = Math.max(0, Math.min(1, chuteB + supplyInflow * chuteBalance * 2 - drainRate));
    const supplyFactor = chuteA < 0.15 || chuteB < 0.15 ? 0.72 : 1;

    // Smooth horizontal movement with responsive acceleration & braking
    const slope = Math.sin(trackSlopeAngle(distance));
    const penaltyFactor = slowTimer > 0 ? 0.55 : 1;
    const maxSpeed = (surgeTimer > 0 ? 540 : 410) * penaltyFactor;
    const accel = keys.up
      ? (290 + 210 * contactQuality + (surgeTimer > 0 ? 220 : 0)) * supplyFactor * penaltyFactor
      : 0;
    const brake = keys.down ? 380 : 0;

    speed += (accel - brake - slope * 135) * dt;
    speed *= Math.pow(0.84, dt);
    speed = Math.max(0, Math.min(maxSpeed, speed));

    distance += speed * dt;

    // Horizontal playable track boundary collision
    const finishDistance = track.length * track.laps;
    if (distance < 0) {
      distance = 0;
      speed = 0;
    } else if (distance > finishDistance) {
      distance = finishDistance;
    }

    // Branch knot obstacle collision detection & temporary movement penalty
    const lapPos = distance % track.length;
    for (const knot of branchKnots) {
      if (knot.cooldown > 0) knot.cooldown = Math.max(0, knot.cooldown - dt);
      let dx = Math.abs(lapPos - knot.x);
      if (dx > track.length * 0.5) dx = track.length - dx;
      if (dx < knot.radius + 26 && knot.cooldown <= 0 && speed > 45) {
        knot.cooldown = 1.8;
        slowTimer = 1.4;
        speed *= 0.52;
        sfxCollision();
        spawnSpark(distance - cameraX + 20, trackGroundY(distance) - 10, 1);
      }
    }

    // Sparks at contact shoe when moving fast
    if (speed > 120 && contactQuality > 0.72 && Math.random() < 0.38) {
      const screenX = distance - cameraX;
      const groundY = trackGroundY(distance);
      spawnSpark(screenX, groundY - 26 - armHeight, contactQuality);
    }

    // Check tracing against active blueprint target points on garden walls
    const shoeWorldX = distance + (Math.sin(distance * 0.03) * 3.5 + armTrim * 0.25);
    const shoeY = trackGroundY(distance) - 36 - armHeight;
    for (const bp of blueprintPanels) {
      if (bp.completed) continue;
      let panelStart = bp.startX;
      while (panelStart + bp.width < distance - track.length * 0.5) panelStart += track.length;
      while (panelStart > distance + track.length * 0.5) panelStart -= track.length;

      const baseY = trackGroundY(panelStart + bp.width * 0.5) - 56 - bp.height;
      const pt = bp.pattern.points[bp.traced];
      if (!pt) continue;
      const tx = panelStart + pt.x * bp.width;
      const ty = baseY + pt.y * bp.height;

      const dx = shoeWorldX - tx;
      const dy = shoeY - ty;
      const dist = Math.hypot(dx, dy);

      // Accumulate real-time tracing accuracy when inside the blueprint panel horizontally
      if (shoeWorldX >= panelStart && shoeWorldX <= panelStart + bp.width) {
        const segAccuracy = Math.max(0, Math.min(1, 1 - Math.abs(dy) / 88));
        traceAccuracySamples++;
        traceAccuracySum += segAccuracy;
      }

      if (dist < 38) {
        bp.traced++;
        charge = Math.min(1, charge + 0.12);
        chutePulse = 1;
        // Connect each blueprint target channel directly to its corresponding output chute
        if (bp.channel === "A") {
          chuteA = Math.min(1, chuteA + 0.14);
        } else {
          chuteB = Math.min(1, chuteB + 0.14);
        }
        spawnSpark(tx - cameraX, ty, 1);
        sfxTrace();
        if (bp.traced >= bp.pattern.points.length) {
          bp.completed = true;
          charge = Math.min(1, charge + 0.25);
          sfxComplete();
        }
      }
    }

    // Update real-time completion & independent Target A / B percentages
    const totalPts = blueprintPanels.reduce((sum, bp) => sum + bp.pattern.points.length, 0);
    const tracedPts = blueprintPanels.reduce((sum, bp) => sum + bp.traced, 0);
    const aPanels = blueprintPanels.filter((bp) => bp.channel === "A");
    const bPanels = blueprintPanels.filter((bp) => bp.channel === "B");
    const aTotal = aPanels.reduce((sum, bp) => sum + bp.pattern.points.length, 0);
    const aTraced = aPanels.reduce((sum, bp) => sum + bp.traced, 0);
    const bTotal = bPanels.reduce((sum, bp) => sum + bp.pattern.points.length, 0);
    const bTraced = bPanels.reduce((sum, bp) => sum + bp.traced, 0);
    traceAPct = aTotal > 0 ? Math.round((aTraced / aTotal) * 100) : 0;
    traceBPct = bTotal > 0 ? Math.round((bTraced / bTotal) * 100) : 0;
    traceCompletionPct = totalPts > 0 ? Math.round((tracedPts / totalPts) * 100) : 0;
    traceAccuracyPct =
      traceAccuracySamples > 0 ? Math.round((traceAccuracySum / traceAccuracySamples) * 100) : 0;

    // Update sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // Countdown warning & strict time limit check (Failure condition)
    const remainingTime = Math.max(0, track.timeLimit - raceTime);
    if (remainingTime <= 0) {
      if (finishEyebrowEl) finishEyebrowEl.textContent = "FAILED";
      if (finishTitleEl) finishTitleEl.textContent = "Time Expired";
      finalTimeEl.textContent = "00:00.0";
      if (finalAccuracyEl) {
        finalAccuracyEl.textContent = `${traceAccuracySamples > 0 ? traceAccuracyPct : 0}%`;
      }
      finalContactEl.textContent = `${traceCompletionPct}%`;
      if (finalScoreEl) {
        const partialScore = traceAccuracyPct * 10 + traceCompletionPct * 8;
        finalScoreEl.textContent = partialScore.toLocaleString();
      }
      if (finalObjectivesEl) {
        finalObjectivesEl.innerHTML =
          `<div style="font-size:0.84rem;margin-bottom:14px;color:#c8553d;font-weight:700;">TIME EXPIRED — Try a faster run!</div>`;
      }
      setState("finished");
      return;
    }

    // Lap tracking & score calculation based on speed + tracing accuracy (Victory condition)
    const currentLap = Math.floor(distance / track.length) + 1;
    if (currentLap > lap) {
      lap = currentLap;
      if (lap > track.laps) {
        const bpOk = traceCompletionPct >= 100;
        const chutesOk = chuteA >= 0.25 && chuteB >= 0.25;
        const isVictory = bpOk || traceCompletionPct >= 60;
        if (finishEyebrowEl) finishEyebrowEl.textContent = isVictory ? "VICTORY" : "FAILED";
        if (finishTitleEl) {
          finishTitleEl.textContent = isVictory
            ? selectedTrackKey === "cedar"
              ? "Cedar Ridge Cleared"
              : "Garden Cleared"
            : "Objectives Incomplete";
        }
        const parTime = (track.length * track.laps) / 260;
        const speedScore = Math.max(0, Math.round((parTime / Math.max(1, raceTime)) * 1200));
        const accuracyScore = traceAccuracyPct * 15;
        const completionScore = traceCompletionPct * 10 + (bpOk ? 500 : 0);
        const totalScore = speedScore + accuracyScore + completionScore;

        finalTimeEl.textContent = formatTime(raceTime);
        if (finalAccuracyEl) {
          finalAccuracyEl.textContent = `${traceAccuracySamples > 0 ? traceAccuracyPct : 0}%`;
        }
        finalContactEl.textContent = `${traceCompletionPct}%`;
        if (finalScoreEl) {
          finalScoreEl.textContent = totalScore.toLocaleString();
        }
        if (finalObjectivesEl) {
          finalObjectivesEl.innerHTML =
            `<div style="font-size:0.82rem;margin-bottom:14px;color:#5c5447;display:flex;flex-direction:column;gap:4px;">` +
            `<span>${bpOk ? "✓" : "○"} Blueprint Tracing (100%)</span>` +
            `<span>${chutesOk ? "✓" : "○"} Balanced Chutes (A &amp; B ≥ 25%)</span>` +
            `</div>`;
        }
        setState("finished");
      }
    }

    // Advance Level 1 tutorial steps as the player learns
    if (selectedTrackKey === "garden" && tutorialStep < 3) {
      if (tutorialStep === 0 && distance > 180) tutorialStep = 1;
      else if (tutorialStep === 1 && traceCompletionPct > 0) tutorialStep = 2;
      else if (tutorialStep === 2 && (Math.abs(chuteBalance - 0.5) > 0.08 || raceTime > 20)) {
        tutorialStep = 3;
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

  function drawBonsaiTree(x, y, scale, lean, species = "pine") {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Subtle root mound
    ctx.fillStyle = "rgba(61, 89, 53, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.strokeStyle = species === "sakura" ? "#4b3832" : "#4d3d2f";
    ctx.lineWidth = 7.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(lean * 40, -28, lean * 60, -58);
    ctx.stroke();

    // Secondary branch
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lean * 28, -28);
    ctx.lineTo(lean * 28 - 22, -44);
    ctx.stroke();

    // Right branch
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(lean * 42, -40);
    ctx.lineTo(lean * 42 + 20, -50);
    ctx.stroke();

    // Species palette
    let palette = ["#3d5935", "#4f6d45", "#5c7e4e"];
    if (species === "sakura") {
      palette = ["#d98f8c", "#e7b0ab", "#f2cbc6"];
    } else if (species === "maple") {
      palette = ["#a84432", "#c8553d", "#d97b59"];
    }

    const pads = [
      { px: lean * 60, py: -60, rx: 32, ry: 12, color: palette[0] },
      { px: lean * 60 + 18, py: -50, rx: 22, ry: 9, color: palette[1] },
      { px: lean * 28 - 24, py: -46, rx: 21, ry: 8.5, color: palette[2] },
      { px: lean * 42 + 22, py: -52, rx: 16, ry: 7, color: palette[1] },
    ];

    for (const pad of pads) {
      ctx.fillStyle = pad.color;
      ctx.beginPath();
      ctx.ellipse(pad.px, pad.py, pad.rx, pad.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawTerraceWalls() {
    // Upper stone-rimmed bonsai terrace behind the track
    const baseOffset = height * 0.64;
    ctx.fillStyle = "#e8dfc9";
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 22) {
      const wx = x + cameraX * 0.55;
      const y = baseOffset - Math.sin(wx * 0.0028) * 32 - Math.cos(wx * 0.0061) * 10;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Stone cap line on upper terrace
    ctx.strokeStyle = "rgba(92, 84, 71, 0.35)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 22) {
      const wx = x + cameraX * 0.55;
      const y = baseOffset - Math.sin(wx * 0.0028) * 32 - Math.cos(wx * 0.0061) * 10;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Subtle stone masonry lines
    ctx.strokeStyle = "rgba(92, 84, 71, 0.14)";
    ctx.lineWidth = 1.5;
    const step = 44;
    const startX = Math.floor((cameraX * 0.55) / step) * step;
    for (let wx = startX; wx < cameraX * 0.55 + width + step; wx += step) {
      const sx = wx - cameraX * 0.55;
      const y = baseOffset - Math.sin(wx * 0.0028) * 32 - Math.cos(wx * 0.0061) * 10;
      ctx.beginPath();
      ctx.moveTo(sx, y + 4);
      ctx.lineTo(sx, y + 28);
      ctx.stroke();
    }
  }

  function drawDecoration(x, y, type, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (type === "lantern") {
      // Soft lantern glow
      const glow = ctx.createRadialGradient(0, -28, 2, 0, -28, 22);
      glow.addColorStop(0, "rgba(244, 206, 120, 0.45)");
      glow.addColorStop(1, "rgba(244, 206, 120, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -28, 22, 0, Math.PI * 2);
      ctx.fill();

      // Base & pillar
      ctx.fillStyle = "#8a8275";
      ctx.fillRect(-9, -6, 18, 6);
      ctx.fillRect(-4, -22, 8, 16);
      // Firebox
      ctx.fillStyle = "#a39a8c";
      ctx.fillRect(-7, -33, 14, 11);
      ctx.fillStyle = "#f4ce78";
      ctx.fillRect(-3.5, -30, 7, 5);
      // Curved stone roof
      ctx.fillStyle = "#766f63";
      ctx.beginPath();
      ctx.moveTo(-13, -33);
      ctx.lineTo(0, -42);
      ctx.lineTo(13, -33);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -43, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "rock") {
      ctx.fillStyle = "#837c70";
      ctx.beginPath();
      ctx.ellipse(-5, -5, 13, 8, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#979083";
      ctx.beginPath();
      ctx.ellipse(8, -4, 9, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
      // Moss cap
      ctx.fillStyle = "#5b7848";
      ctx.beginPath();
      ctx.ellipse(-6, -10, 9, 3.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "shrub") {
      ctx.fillStyle = "#46633d";
      ctx.beginPath();
      ctx.ellipse(-7, -6, 10, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(7, -5, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5c7d4d";
      ctx.beginPath();
      ctx.ellipse(0, -10, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "fence") {
      ctx.strokeStyle = "#7d6142";
      ctx.lineWidth = 3;
      for (const fx of [-16, 0, 16]) {
        ctx.beginPath();
        ctx.moveTo(fx, 0);
        ctx.lineTo(fx, -18);
        ctx.stroke();
      }
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-18, -13);
      ctx.lineTo(18, -13);
      ctx.moveTo(-18, -6);
      ctx.lineTo(18, -6);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPathwaysAndPlatforms() {
    const track = TRACKS[selectedTrackKey];

    // Raised wooden cedar platforms along track segments
    for (const plat of platforms) {
      let wxStart = plat.start;
      while (wxStart + plat.length - cameraX < -60) wxStart += track.length;
      while (wxStart - cameraX > width + 60) wxStart -= track.length;

      // Support pilings
      ctx.strokeStyle = "#694f35";
      ctx.lineWidth = 5;
      for (let wx = wxStart; wx <= wxStart + plat.length; wx += 48) {
        const sx = wx - cameraX;
        const gy = trackGroundY(wx);
        ctx.beginPath();
        ctx.moveTo(sx, gy + 2);
        ctx.lineTo(sx, gy + 44);
        ctx.stroke();
      }

      // Deck beam
      ctx.strokeStyle = "#9c744c";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let wx = wxStart; wx <= wxStart + plat.length; wx += 14) {
        const sx = wx - cameraX;
        const gy = trackGroundY(wx) + 6;
        if (wx === wxStart) ctx.moveTo(sx, gy);
        else ctx.lineTo(sx, gy);
      }
      ctx.stroke();

      // Deck top highlight planks
      ctx.strokeStyle = "#c2996d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let wx = wxStart; wx <= wxStart + plat.length; wx += 14) {
        const sx = wx - cameraX;
        const gy = trackGroundY(wx) + 3;
        if (wx === wxStart) ctx.moveTo(sx, gy);
        else ctx.lineTo(sx, gy);
      }
      ctx.stroke();
    }

    // Stepping-stone pathway just below the track ridge
    const stoneStep = 56;
    const firstStone = Math.floor((cameraX - 60) / stoneStep) * stoneStep;
    for (let wx = firstStone; wx < cameraX + width + stoneStep; wx += stoneStep) {
      const sx = wx - cameraX;
      const gy = trackGroundY(wx) + 26 + Math.sin(wx * 0.03) * 4;
      ctx.fillStyle = "rgba(138, 130, 117, 0.45)";
      ctx.beginPath();
      ctx.ellipse(sx, gy, 15, 5, Math.sin(wx * 0.02) * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBlueprintWalls() {
    const track = TRACKS[selectedTrackKey];

    for (const bp of blueprintPanels) {
      let wx = bp.startX;
      while (wx + bp.width - cameraX < -100) wx += track.length;
      while (wx - cameraX > width + 100) wx -= track.length;

      const sx = wx - cameraX;
      const baseY = trackGroundY(wx + bp.width * 0.5) - 56 - bp.height;

      ctx.save();

      // Giant garden wall blueprint board
      ctx.fillStyle = bp.completed ? "rgba(79, 109, 69, 0.20)" : "rgba(38, 67, 84, 0.16)";
      ctx.strokeStyle = bp.completed ? "rgba(79, 109, 69, 0.65)" : "rgba(44, 82, 102, 0.48)";
      ctx.lineWidth = 2;
      roundRect(ctx, sx, baseY, bp.width, bp.height, 8);
      ctx.fill();
      ctx.stroke();

      // Blueprint reference grid
      ctx.strokeStyle = "rgba(44, 82, 102, 0.16)";
      ctx.lineWidth = 1;
      for (let gx = 26; gx < bp.width; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(sx + gx, baseY + 4);
        ctx.lineTo(sx + gx, baseY + bp.height - 4);
        ctx.stroke();
      }
      for (let gy = 22; gy < bp.height; gy += 22) {
        ctx.beginPath();
        ctx.moveTo(sx + 4, baseY + gy);
        ctx.lineTo(sx + bp.width - 4, baseY + gy);
        ctx.stroke();
      }

      // Pattern label with linked output chute channel [A] or [B]
      ctx.fillStyle = bp.completed ? "#2c4228" : bp.channel === "A" ? "#2c5266" : "#a6402b";
      ctx.font = "bold 9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        `[${bp.channel}] ${bp.pattern.name.toUpperCase()}${bp.completed ? " ✓" : ""}`,
        sx + 10,
        baseY + 13
      );

      // Connecting reference lines (dashed)
      const pts = bp.pattern.points.map((p) => ({
        x: sx + p.x * bp.width,
        y: baseY + p.y * bp.height,
      }));

      ctx.strokeStyle = "rgba(44, 82, 102, 0.62)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Solid traced lines
      if (bp.traced > 1) {
        ctx.strokeStyle = bp.completed ? "#4f6d45" : "#d4b062";
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let i = 0; i < Math.min(bp.traced, pts.length); i++) {
          if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
          else ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();
      }

      // Target points
      pts.forEach((p, idx) => {
        const isDone = idx < bp.traced || bp.completed;
        const isNext = idx === bp.traced && !bp.completed;

        if (isNext) {
          const pulse = 11 + Math.sin(worldTime * 6) * 3;
          ctx.strokeStyle = "rgba(200, 85, 61, 0.65)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = isDone ? "#4f6d45" : isNext ? "#c8553d" : "#f6f1e6";
        ctx.strokeStyle = isDone ? "#2c4228" : "#2c5266";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isDone || isNext ? "#fffaf2" : "#23201b";
        ctx.font = "bold 8px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(isDone ? "✓" : String(idx + 1), p.x, p.y + 0.5);
      });

      ctx.restore();
    }
  }

  function drawBranchKnots() {
    const track = TRACKS[selectedTrackKey];
    for (const knot of branchKnots) {
      let wx = knot.x;
      while (wx - cameraX < -60) wx += track.length;
      while (wx - cameraX > width + 60) wx -= track.length;
      const sx = wx - cameraX;
      const gy = trackGroundY(wx);

      ctx.save();
      ctx.translate(sx, gy);

      // Gnarled branch root / knot body
      ctx.fillStyle = knot.cooldown > 0 ? "rgba(77, 61, 47, 0.55)" : "#4d3d2f";
      ctx.beginPath();
      ctx.ellipse(0, -4, knot.radius, 11, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Bark swirl ring
      ctx.strokeStyle = "#2b2119";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-2, -5, 5.5, 0, Math.PI * 1.6);
      ctx.stroke();

      // Overgrowing moss tuft
      ctx.fillStyle = knot.cooldown > 0 ? "rgba(79, 109, 69, 0.5)" : "#4f6d45";
      ctx.beginPath();
      ctx.ellipse(7, -12, 8, 4, 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawTrackAndWire() {
    const track = TRACKS[selectedTrackKey];

    // Upper terraced garden wall
    drawTerraceWalls();

    // Giant garden wall blueprint panels
    drawBlueprintWalls();

    // Background bonsai trees on the upper terrace
    for (const tree of trees) {
      if (tree.layer !== "back") continue;
      let wx = tree.x;
      while (wx - cameraX < -120) wx += track.length;
      while (wx - cameraX > width + 120) wx -= track.length;
      const sx = wx - cameraX;
      const sy = trackGroundY(wx) + tree.yOffset;
      drawBonsaiTree(sx, sy, tree.scale * 0.85, tree.lean, tree.species);
    }

    // Midground bonsai trees along the main track
    for (const tree of trees) {
      if (tree.layer === "back") continue;
      let wx = tree.x;
      while (wx - cameraX < -120) wx += track.length;
      while (wx - cameraX > width + 120) wx -= track.length;
      const sx = wx - cameraX;
      const sy = trackGroundY(wx);
      drawBonsaiTree(sx, sy + 6, tree.scale, tree.lean, tree.species);
    }

    // Garden decorations (lanterns, rocks, shrubs, bamboo fences)
    for (const deco of decorations) {
      let wx = deco.x;
      while (wx - cameraX < -80) wx += track.length;
      while (wx - cameraX > width + 80) wx -= track.length;
      const sx = wx - cameraX;
      const sy = trackGroundY(wx) + 4;
      drawDecoration(sx, sy, deco.type, deco.scale);
    }

    // Main terrace ground fill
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

    // Wooden platforms & stepping-stone pathways
    drawPathwaysAndPlatforms();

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

    // Level 2 (Cedar Ridge) split elevated racing lane
    if (selectedTrackKey === "cedar") {
      ctx.strokeStyle = "rgba(105, 79, 53, 0.78)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 18) {
        const wx = x + cameraX;
        const y = trackGroundY(wx) - 46 + Math.sin(wx * 0.004) * 6;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Overgrowing branch knot obstacles
    drawBranchKnots();

    // Inked rail sleepers & poles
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
    const wheelAngle = distance / 7;
    const bounce = speed > 10 ? Math.sin(worldTime * 18) * Math.min(1.6, speed / 260) : 0;

    ctx.save();
    ctx.translate(sx, gy + bounce);
    ctx.rotate(angle);

    // Ground contact shadow
    ctx.fillStyle = "rgba(35, 32, 27, 0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 2 - bounce, 48, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Headlamp light cone when racing
    if (state === "playing" || state === "title") {
      const beam = ctx.createLinearGradient(40, -18, 128, -18);
      beam.addColorStop(0, "rgba(244, 214, 128, 0.28)");
      beam.addColorStop(1, "rgba(244, 214, 128, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(41, -22);
      ctx.lineTo(132, -36);
      ctx.lineTo(132, 2);
      ctx.lineTo(41, -12);
      ctx.closePath();
      ctx.fill();
    }

    // Undercarriage / chassis bar
    ctx.fillStyle = "#2b2620";
    roundRect(ctx, -38, -12, 76, 6, 3);
    ctx.fill();

    // Spinning spoked brass-hub wheels
    for (const wx of [-24, 24]) {
      ctx.save();
      ctx.translate(wx, -7);
      ctx.rotate(wheelAngle);

      ctx.fillStyle = "#23201b";
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#b89146";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5.5, 0);
      ctx.lineTo(5.5, 0);
      ctx.moveTo(0, -5.5);
      ctx.lineTo(0, 5.5);
      ctx.stroke();

      ctx.fillStyle = "#d4b062";
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Main racing body (vermilion lacquered shell)
    ctx.fillStyle = "#c8553d";
    ctx.beginPath();
    ctx.moveTo(-42, -10);
    ctx.lineTo(-42, -26);
    ctx.quadraticCurveTo(-42, -34, -32, -34);
    ctx.lineTo(26, -34);
    ctx.quadraticCurveTo(44, -34, 46, -18);
    ctx.lineTo(46, -10);
    ctx.closePath();
    ctx.fill();

    // Cream upper canopy band
    ctx.fillStyle = "#f6f1e6";
    ctx.beginPath();
    ctx.moveTo(-39, -18);
    ctx.lineTo(-39, -25);
    ctx.quadraticCurveTo(-39, -31, -31, -31);
    ctx.lineTo(24, -31);
    ctx.quadraticCurveTo(39, -31, 41, -18);
    ctx.closePath();
    ctx.fill();

    // Canopy windows with subtle specular highlight
    ctx.fillStyle = "#2c4228";
    for (let i = -30; i <= 14; i += 20) {
      roundRect(ctx, i, -28, 15, 8, 2.5);
      ctx.fill();
      ctx.fillStyle = "rgba(246, 241, 230, 0.28)";
      ctx.fillRect(i + 2, -27, 4, 6);
      ctx.fillStyle = "#2c4228";
    }

    // Racing number badge
    ctx.fillStyle = "#f6f1e6";
    ctx.beginPath();
    ctx.arc(-20, -14, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#23201b";
    ctx.font = "bold 7px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("07", -20, -13.5);

    // Brass beltline stripe
    ctx.strokeStyle = "#b89146";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-40, -18);
    ctx.lineTo(43, -18);
    ctx.stroke();

    // Front brass headlamp
    ctx.fillStyle = "#d4b062";
    roundRect(ctx, 41, -21, 5, 7, 2);
    ctx.fill();
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.arc(45.5, -17.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Rear glow / capacitor exhaust
    if (surgeTimer > 0) {
      ctx.fillStyle = "rgba(212, 176, 98, 0.85)";
      ctx.beginPath();
      ctx.moveTo(-42, -16);
      ctx.lineTo(-64 - Math.random() * 14, -13);
      ctx.lineTo(-42, -10);
      ctx.closePath();
      ctx.fill();
    }

    // Roof pantograph turret & insulators
    ctx.fillStyle = "#23201b";
    roundRect(ctx, -14, -38, 28, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = "#b89146";
    ctx.fillRect(-10, -40, 4, 2);
    ctx.fillRect(6, -40, 4, 2);

    // Mechanical Multi-Link Pantograph (demonstrates 2x scaled movement)
    const roofY = -36;
    const h = Math.max(24, armHeight);
    const halfH = h * 0.5;
    const spread = Math.max(14, Math.min(36, 44 - h * 0.18));

    // Subtle mechanical sway/lead tied to horizontal machine movement & armTrim
    const driveShift = Math.sin(distance * 0.03) * 3.5 + armTrim * 0.25;
    const scaleFactor = 2.0; // Upper collector tracks 2x the input mid-joint motion

    // Pivot A (fixed roof anchor) & Pivot B (driven crank pin)
    const ax = 0;
    const ay = roofY;
    const midX = driveShift * 0.5;
    const midY = roofY - halfH;

    // Parallelogram side joints (E left, F right)
    const ex = midX - spread;
    const ey = midY;
    const fx = midX + spread;
    const fy = midY;

    // Scaled output point P (2x displacement from anchor A)
    const px = ax + (midX - ax) * scaleFactor;
    const py = ay + (midY - ay) * scaleFactor;

    // Animated roof servo crank driven by machine movement
    const crankAngle = wheelAngle * 0.6 + armTrim * 0.04;
    ctx.strokeStyle = "#6e5a3a";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, roofY + 2);
    ctx.lineTo(-10 + Math.cos(crankAngle) * 7, roofY + 2 + Math.sin(crankAngle) * 5);
    ctx.stroke();

    // Inner tie-rod / guide crossbar (keeps parallelogram parallel)
    ctx.strokeStyle = "rgba(184, 145, 70, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    // Center scaled push-rod (visualizes 1:2 scaled linkage)
    ctx.strokeStyle = "#8c6d32";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);

    // Main connected brass arms (lower + upper parallelogram)
    ctx.strokeStyle = "#b89146";
    ctx.lineWidth = 3.4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Lower arms A -> E and A -> F
    ctx.beginPath();
    ctx.moveTo(ax - 5, ay);
    ctx.lineTo(ex, ey);
    ctx.lineTo(px - 4, py);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ax + 5, ay);
    ctx.lineTo(fx, fy);
    ctx.lineTo(px + 4, py);
    ctx.stroke();

    // Brass hinge pins (anchor, mid-joints, scaled output pin)
    const joints = [
      { x: ax, y: ay, r: 3.8, fill: "#23201b" },
      { x: ex, y: ey, r: 3.5, fill: "#d4b062" },
      { x: fx, y: fy, r: 3.5, fill: "#d4b062" },
      { x: midX, y: midY, r: 2.8, fill: "#23201b" },
      { x: px, y: py, r: 3.2, fill: "#23201b" },
    ];
    for (const j of joints) {
      ctx.fillStyle = j.fill;
      ctx.beginPath();
      ctx.arc(j.x, j.y, j.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#23201b";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Spring-mounted graphite collector shoe at scaled output P
    const shoeColor = contactQuality > 0.72 ? "#d4b062" : "#c8553d";
    ctx.strokeStyle = shoeColor;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(px - 18, py);
    ctx.lineTo(px + 18, py);
    ctx.stroke();
    ctx.strokeStyle = "#23201b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px - 18, py - 2);
    ctx.lineTo(px + 18, py - 2);
    ctx.stroke();

    // Surge contact aura
    if (surgeTimer > 0) {
      ctx.strokeStyle = "rgba(212, 176, 98, 0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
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

  function drawOutputChutes() {
    if (state === "title") return;
    const bx = 26;
    const by = height - 106;
    const chutes = [
      { label: "A", level: chuteA, flow: 1 - chuteBalance, color: "#4b839e", y: by },
      { label: "B", level: chuteB, flow: chuteBalance, color: "#c8553d", y: by + 44 },
    ];

    ctx.save();
    for (const c of chutes) {
      const warnLow = c.level < 0.2;
      const warnHigh = c.level > 0.9;

      // Chute trough
      ctx.fillStyle = "rgba(35, 32, 27, 0.72)";
      roundRect(ctx, bx, c.y, 172, 28, 8);
      ctx.fill();
      ctx.strokeStyle = warnLow ? "#c8553d" : warnHigh ? "#d4b062" : "rgba(246, 241, 230, 0.25)";
      ctx.lineWidth = warnLow || warnHigh ? 2.4 : 1.2;
      ctx.stroke();

      // Label
      ctx.fillStyle = "#f6f1e6";
      ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`CHUTE ${c.label}`, bx + 10, c.y + 14);

      // Moving material pellets inside the chute
      const trackX = bx + 72;
      const trackW = 88;
      const speedMult = 28 + c.flow * 90 + chutePulse * 70;
      const pelletCount = Math.max(1, Math.round(1 + c.level * 5));
      for (let i = 0; i < pelletCount; i++) {
        const t = ((worldTime * speedMult * 0.012 + i / pelletCount) % 1);
        const px = trackX + t * trackW;
        const py = c.y + 14 + Math.sin(t * Math.PI * 2 + i) * 2;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(px, py, 3.8 + chutePulse * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, width, height);
    if (selectedTrackKey === "cedar") {
      // Cooler twilight cedar-mist atmosphere for Level 2
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#dbe4df");
      sky.addColorStop(1, "#ece7d9");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
    }
    drawSunAndHills();
    drawTrackAndWire();
    drawTramAndPantograph();
    drawSparksAndPetals();
    drawOutputChutes();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event listeners (keyboard + mouse)
  window.addEventListener("resize", resize);

  canvas.addEventListener("pointermove", (e) => {
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    mouseY = e.clientY - rect.top;
    mouseActive = true;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    mouseY = e.clientY - rect.top;
    mouseActive = true;
  });

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyW" || e.code === "ArrowUp") keys.up = true;
    if (e.code === "KeyS" || e.code === "ArrowDown") keys.down = true;
    if (e.code === "KeyA" || e.code === "ArrowLeft") keys.left = true;
    if (e.code === "KeyD" || e.code === "ArrowRight") keys.right = true;
    if (e.code === "KeyQ") keys.chuteA = true;
    if (e.code === "KeyE") keys.chuteB = true;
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
    if (e.code === "KeyQ") keys.chuteA = false;
    if (e.code === "KeyE") keys.chuteB = false;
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
    startMusic();
  });

  if (instructionsBtn && instructionsOverlay) {
    instructionsBtn.addEventListener("click", () => {
      instructionsOverlay.classList.remove("hidden");
    });
  }
  if (closeInstructionsBtn && instructionsOverlay) {
    closeInstructionsBtn.addEventListener("click", () => {
      instructionsOverlay.classList.add("hidden");
    });
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", () => {
      ensureAudio();
      isMuted = !isMuted;
      if (masterGain) masterGain.gain.value = isMuted ? 0 : volumeLevel;
      muteBtn.textContent = isMuted ? "×" : "♪";
    });
  }
  if (volumeSlider) {
    volumeSlider.addEventListener("input", (e) => {
      ensureAudio();
      volumeLevel = parseFloat(e.target.value);
      if (masterGain && !isMuted) masterGain.gain.value = volumeLevel;
    });
  }

  pauseBtn.addEventListener("click", () => setState("paused"));
  if (chuteLeftBtn) {
    chuteLeftBtn.addEventListener("click", () => {
      chuteBalance = Math.max(0, chuteBalance - 0.15);
      updateHUD();
    });
  }
  if (chuteRightBtn) {
    chuteRightBtn.addEventListener("click", () => {
      chuteBalance = Math.min(1, chuteBalance + 0.15);
      updateHUD();
    });
  }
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
