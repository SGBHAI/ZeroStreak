(() => {
  const STORAGE_KEY = "zerostreak_state_v8";
  const BTN_SIZE = 156;
  const MIN_GAP = 16;
  const IDLE_LEVEL_RESET_MS = 600000;
  const MAX_DECOYS = 15;

  const DIALOGUE = {
    1: [
      "All quiet so far. Try not to press the big red button.",
      "A new streak. Let’s see how long this one lasts.",
      "I’m keeping an eye on the timer. You keep your hands to yourself.",
    ],
    2: [
      "Those extra buttons aren’t decoration. Pick carefully.",
      "The copies dodge when you get close. Rude, really.",
      "Press the wrong one and this run is over. Just so you know.",
    ],
    3: [
      "Lockdown’s up. Clear the locks in order, and watch out for the copies.",
      "One lock at a time: start with 01. A wrong turn sends you back to the start.",
      "Lock 04 is on the move. You’ll have to catch it.",
    ],
    4: [
      "Okay, this is getting out of hand. Five locks, and more copies than before.",
      "Lock 04 drifts. Lock 05 dodges. Same rule: clear them in order.",
      "No pressure. Well, a little pressure.",
    ],
  };

  const DEFAULT_LOGS = [
    { user: "User #40912", duration: "04:18.4" },
    { user: "User #88210", duration: "01:52.9" },
    { user: "User #19403", duration: "09:04.1" },
    { user: "User #63771", duration: "00:44.7" },
    { user: "User #52019", duration: "02:31.0" },
  ];

  const state = loadState();
  let streakStart = Date.now();
  let lastInteractionTime = Date.now();
  let dodgesRemaining = 0;
  let expectedLockOrder = 1;
  let totalLockCount = 0;
  let locksActive = false;
  let lastDodgeTime = 0;
  let decoyCount = 0;
  let decoyEntities = [];
  let lockEntities = [];
  let lastFrameTime = performance.now();

  const timerEl = document.getElementById("streak-timer");
  const bestEl = document.getElementById("best-streak");
  const resetCountEl = document.getElementById("reset-count");
  const badgeEl = document.getElementById("threat-badge");
  const idleTimerEl = document.getElementById("idle-reset-timer");
  const aiEl = document.getElementById("ai-dialogue");
  const arenaEl = document.getElementById("arena");
  const rigEl = document.getElementById("button-rig");
  const btnEl = document.getElementById("big-red-button");
  const shieldLayerEl = document.getElementById("shield-layer");
  const decoyLayerEl = document.getElementById("decoy-layer");
  const inputEl = document.getElementById("callsign-input");
  const soundToggleEl = document.getElementById("sound-toggle");
  const logListEl = document.getElementById("log-list");

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          levelProgress: Number(parsed.levelProgress) || 0,
          totalResets: Number(parsed.totalResets) || 0,
          bestMs: Number(parsed.bestMs) || 0,
          savedName: typeof parsed.savedName === "string" ? parsed.savedName : "",
          logs: Array.isArray(parsed.logs) && parsed.logs.length ? parsed.logs : DEFAULT_LOGS,
        };
      }
    } catch (_) {}
    return {
      levelProgress: 0,
      totalResets: 0,
      bestMs: 0,
      savedName: "",
      logs: [...DEFAULT_LOGS],
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function formatDuration(ms) {
    const totalTenths = Math.floor(ms / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
  }

  function formatIdleCountdown(remainingMs) {
    const clamped = Math.max(0, remainingMs);
    const totalSeconds = Math.ceil(clamped / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `LEVEL 1 IN ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} OF INACTIVITY`;
  }

  function getThreatLevel() {
    if (state.levelProgress >= 7) return 4;
    if (state.levelProgress >= 4) return 3;
    if (state.levelProgress >= 2) return 2;
    return 1;
  }

  function getSafeBounds(itemW = BTN_SIZE, itemH = BTN_SIZE) {
    const rect = arenaEl.getBoundingClientRect();
    const minX = 28;
    const minY = 148;
    const maxX = Math.max(minX + 40, rect.width - itemW - 28);
    const maxY = Math.max(minY + 40, rect.height - itemH - 170);
    return { minX, minY, maxX, maxY };
  }

  function overlapsAny(x, y, rects, minDist = BTN_SIZE + MIN_GAP) {
    return rects.some((r) => Math.hypot(x - r.x, y - r.y) < minDist);
  }

  function findNonOverlappingPos(existingRects, itemW = BTN_SIZE, itemH = BTN_SIZE) {
    const { minX, minY, maxX, maxY } = getSafeBounds(itemW, itemH);
    const minDist = Math.max(itemW, itemH) + MIN_GAP;
    for (let i = 0; i < 180; i++) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);
      if (!overlapsAny(x, y, existingRects, minDist)) {
        return { x, y };
      }
    }
    return {
      x: minX + Math.random() * (maxX - minX),
      y: minY + Math.random() * (maxY - minY),
    };
  }

  function placeRigCenter() {
    const { minX, minY, maxX, maxY } = getSafeBounds();
    const cx = Math.min(maxX, Math.max(minX, (minX + maxX) / 2));
    const cy = Math.min(maxY, Math.max(minY, (minY + maxY) / 2));
    rigEl.style.left = `${cx}px`;
    rigEl.style.top = `${cy}px`;
  }

  function generateNumericCallsign() {
    const id = Math.floor(10000 + Math.random() * 90000);
    return `User #${id}`;
  }

  function resolveOperatorName() {
    const raw = inputEl.value.trim().replace(/[<>]/g, "");
    if (raw.length > 0) {
      state.savedName = raw;
      return raw;
    }
    state.savedName = "";
    return generateNumericCallsign();
  }

  function renderLogs() {
    logListEl.innerHTML = "";
    state.logs.slice(0, 5).forEach((entry) => {
      const li = document.createElement("li");

      const userSpan = document.createElement("span");
      userSpan.className = "log-user";
      userSpan.textContent = entry.user;

      const metaSpan = document.createElement("span");
      metaSpan.className = "log-meta";
      metaSpan.textContent = `broke ${entry.duration} streak`;

      li.appendChild(userSpan);
      li.appendChild(metaSpan);
      logListEl.appendChild(li);
    });
  }

  function updateHUD() {
    const level = getThreatLevel();
    resetCountEl.textContent = state.totalResets;
    bestEl.textContent = formatDuration(state.bestMs);

    badgeEl.className = "status-badge";
    if (level === 1) {
      badgeEl.textContent = "THREAT 1 // CALM";
    } else if (level === 2) {
      badgeEl.textContent = "THREAT 2 // PARANOID";
      badgeEl.classList.add("warn");
    } else if (level === 3) {
      badgeEl.textContent = "THREAT 3 // HOSTILE";
      badgeEl.classList.add("danger");
    } else {
      badgeEl.textContent = "THREAT 4 // MELTDOWN";
      badgeEl.classList.add("danger");
    }

    const lines = DIALOGUE[level];
    aiEl.textContent = lines[state.totalResets % lines.length];
  }

  function triggerHarshPenalty(message) {
    window.soundEngine.playAlarm();
    streakStart = Date.now();
    document.body.classList.remove("shake");
    void document.body.offsetWidth;
    document.body.classList.add("shake");
    aiEl.textContent = message;
  }

  function clearDefenses() {
    placeRigCenter();
    decoyLayerEl.innerHTML = "";
    decoyEntities = [];
    decoyCount = 0;
    shieldLayerEl.innerHTML = "";
    shieldLayerEl.classList.add("hidden");
    lockEntities = [];
    btnEl.classList.remove("locked");
    document.body.classList.remove("meltdown");
    locksActive = false;
    expectedLockOrder = 1;
    totalLockCount = 0;
    dodgesRemaining = 0;
  }

  function resetLevelToOneOnIdle() {
    state.levelProgress = 0;
    clearDefenses();
    saveState();
    updateHUD();
    aiEl.textContent = "You’ve been away for 10 minutes. I’ve cooled things down to level 1.";
  }

  function getOccupiedButtonRects(excludeDecoy = null) {
    const rigRect = {
      x: parseFloat(rigEl.style.left) || 0,
      y: parseFloat(rigEl.style.top) || 0,
    };
    const otherDecoys = decoyEntities
      .filter((d) => d !== excludeDecoy)
      .map((d) => ({ x: d.x, y: d.y }));
    return [rigRect, ...otherDecoys];
  }

  function dodgeDecoy(decoyObj, force = false) {
    if (!force && decoyObj.dodgesLeft <= 0) return;

    const now = Date.now();
    if (!force && now - decoyObj.lastDodge < 55) return;
    decoyObj.lastDodge = now;

    if (!force) {
      decoyObj.dodgesLeft--;
    }
    window.soundEngine.playDodge();

    const pos = findNonOverlappingPos(getOccupiedButtonRects(decoyObj));
    decoyObj.x = pos.x;
    decoyObj.y = pos.y;
    decoyObj.el.style.left = `${decoyObj.x.toFixed(0)}px`;
    decoyObj.el.style.top = `${decoyObj.y.toFixed(0)}px`;
  }

  function createSingleDecoy(dodgesPerDecoy = 4) {
    if (decoyEntities.length >= MAX_DECOYS) return;

    const lockRects = lockEntities
      .filter((e) => !e.disarmed)
      .map((e) => ({ x: e.x, y: e.y }));
    const pos = findNonOverlappingPos([...getOccupiedButtonRects(), ...lockRects]);

    const decoyEl = document.createElement("button");
    decoyEl.type = "button";
    decoyEl.className = "decoy-btn";
    decoyEl.innerHTML = '<span class="btn-top">RESET</span><span class="btn-sub">DO NOT PRESS</span>';
    decoyEl.style.left = `${pos.x.toFixed(0)}px`;
    decoyEl.style.top = `${pos.y.toFixed(0)}px`;

    const decoyObj = {
      el: decoyEl,
      x: pos.x,
      y: pos.y,
      dodgesLeft: dodgesPerDecoy,
      lastDodge: 0,
    };

    decoyEl.addEventListener("mouseenter", () => dodgeDecoy(decoyObj, false));
    decoyEl.addEventListener("pointermove", () => dodgeDecoy(decoyObj, false));
    decoyEl.addEventListener("click", () => {
      lastInteractionTime = Date.now();
      triggerHarshPenalty("Wrong button. That streak’s gone—and this copy is staying put.");
      decoyObj.dodgesLeft = Math.max(decoyObj.dodgesLeft, dodgesRemaining || 4);
      dodgeDecoy(decoyObj, true);
      if (decoyEntities.length < MAX_DECOYS) {
        createSingleDecoy(dodgesRemaining || 4);
      }
      dodgeButton(true);
    });

    decoyLayerEl.appendChild(decoyEl);
    decoyEntities.push(decoyObj);
    decoyCount = decoyEntities.length;
  }

  function spawnDecoys(count, dodgesPerDecoy = 4) {
    decoyLayerEl.innerHTML = "";
    decoyEntities = [];
    decoyCount = 0;

    const target = Math.min(MAX_DECOYS, Math.max(0, count));
    for (let i = 0; i < target; i++) {
      createSingleDecoy(dodgesPerDecoy);
    }
  }

  function moveLockEntity(entity, force = false) {
    if (entity.disarmed) return;
    if (entity.mode === "evasive" && !force) {
      if (entity.dodgesLeft <= 0) return;
      const now = Date.now();
      if (now - entity.lastDodge < 55) return;
      entity.lastDodge = now;
      entity.dodgesLeft--;
      window.soundEngine.playDodge();
    }

    const others = lockEntities
      .filter((other) => other !== entity && !other.disarmed)
      .map((other) => ({ x: other.x, y: other.y }));
    const decoys = decoyEntities.map((d) => ({ x: d.x, y: d.y }));

    const pos = findNonOverlappingPos([...decoys, ...others], 100, 46);
    entity.x = pos.x;
    entity.y = pos.y;
    entity.el.style.left = `${entity.x.toFixed(0)}px`;
    entity.el.style.top = `${entity.y.toFixed(0)}px`;
  }

  function armShieldLocks(count) {
    locksActive = true;
    expectedLockOrder = 1;
    totalLockCount = count;
    btnEl.classList.add("locked");
    shieldLayerEl.classList.remove("hidden");
    shieldLayerEl.innerHTML = "";
    lockEntities = [];

    const placed = [
      {
        x: parseFloat(rigEl.style.left) || 0,
        y: parseFloat(rigEl.style.top) || 0,
      },
      ...decoyEntities.map((d) => ({ x: d.x, y: d.y })),
    ];

    for (let id = 1; id <= count; id++) {
      const pos = findNonOverlappingPos(placed, 100, 46);
      placed.push(pos);

      const node = document.createElement("button");
      node.type = "button";
      node.className = "shield-node";
      node.dataset.id = String(id);
      node.textContent = `LOCK 0${id}`;
      node.style.left = `${pos.x.toFixed(0)}px`;
      node.style.top = `${pos.y.toFixed(0)}px`;

      const isRoaming = id === 4;
      const isEvasive = id === 5;
      const angle = Math.random() * Math.PI * 2;
      const speed = 140;

      const entity = {
        id,
        el: node,
        x: pos.x,
        y: pos.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        mode: isEvasive ? "evasive" : isRoaming ? "roaming" : "static",
        dodgesLeft: isEvasive ? 4 : 0,
        lastDodge: 0,
        disarmed: false,
      };

      if (isRoaming) {
        node.classList.add("roaming");
      }
      if (isEvasive) {
        node.classList.add("evasive");
        node.addEventListener("mouseenter", () => moveLockEntity(entity, false));
        node.addEventListener("pointermove", () => moveLockEntity(entity, false));
      }

      node.addEventListener("click", () => {
        if (!locksActive || entity.disarmed) return;
        lastInteractionTime = Date.now();

        if (id !== expectedLockOrder) {
          expectedLockOrder = 1;
          lockEntities.forEach((e) => {
            e.disarmed = false;
            e.el.classList.remove("disarmed");
            if (e.mode === "evasive") e.dodgesLeft = 4;
          });
          triggerHarshPenalty("Not quite. Start again at lock 01; the others have reset too.");
          return;
        }

        entity.disarmed = true;
        node.classList.add("disarmed");
        window.soundEngine.playLockClick();
        createSingleDecoy(dodgesRemaining || 4);
        expectedLockOrder++;

        if (expectedLockOrder > totalLockCount) {
          locksActive = false;
          shieldLayerEl.classList.add("hidden");
          btnEl.classList.remove("locked");
          aiEl.textContent = `That’s all the locks. ${decoyCount} copies are still out there—find the real button.`;
        } else {
          aiEl.textContent = `Lock 0${id} cleared. Next up: lock 0${expectedLockOrder}. Keep an eye out for another copy.`;
        }
      });

      shieldLayerEl.appendChild(node);
      lockEntities.push(entity);
    }
  }

  function prepareNextDefense() {
    clearDefenses();
    const level = getThreatLevel();

    if (level === 2) {
      dodgesRemaining = 4;
      spawnDecoys(2, 4);
    } else if (level === 3) {
      dodgesRemaining = 5;
      spawnDecoys(2, 5);
      armShieldLocks(4);
    } else if (level === 4) {
      dodgesRemaining = 7;
      spawnDecoys(3, 7);
      armShieldLocks(5);
      document.body.classList.add("meltdown");
    }
  }

  function dodgeButton(force = false) {
    if (locksActive) return;
    if (!force && dodgesRemaining <= 0) return;

    const now = Date.now();
    if (!force && now - lastDodgeTime < 55) return;
    lastDodgeTime = now;

    if (!force) {
      dodgesRemaining--;
    }
    window.soundEngine.playDodge();

    const decoyRects = decoyEntities.map((d) => ({ x: d.x, y: d.y }));
    const pos = findNonOverlappingPos(decoyRects);
    rigEl.style.left = `${pos.x.toFixed(0)}px`;
    rigEl.style.top = `${pos.y.toFixed(0)}px`;

    if (dodgesRemaining <= 0 && !force) {
      aiEl.textContent = "That was the last dodge. The real button is staying still for now.";
    }
  }

  function updateRoamingLocks(dt) {
    if (!locksActive || lockEntities.length === 0) return;
    const { minX, minY, maxX, maxY } = getSafeBounds(100, 46);

    lockEntities.forEach((entity) => {
      if (entity.disarmed || entity.mode !== "roaming") return;
      entity.x += entity.vx * dt;
      entity.y += entity.vy * dt;

      if (entity.x <= minX) {
        entity.x = minX;
        entity.vx = Math.abs(entity.vx);
      } else if (entity.x >= maxX) {
        entity.x = maxX;
        entity.vx = -Math.abs(entity.vx);
      }

      if (entity.y <= minY) {
        entity.y = minY;
        entity.vy = Math.abs(entity.vy);
      } else if (entity.y >= maxY) {
        entity.y = maxY;
        entity.vy = -Math.abs(entity.vy);
      }

      entity.el.style.left = `${entity.x.toFixed(0)}px`;
      entity.el.style.top = `${entity.y.toFixed(0)}px`;
    });
  }

  btnEl.addEventListener("mouseenter", () => dodgeButton(false));
  btnEl.addEventListener("pointermove", () => {
    if (dodgesRemaining > 0 && !locksActive) {
      dodgeButton(false);
    }
  });

  btnEl.addEventListener("click", () => {
    const now = Date.now();
    lastInteractionTime = now;

    if (locksActive) {
      triggerHarshPenalty("Still locked. That ends this run—try the locks first next time.");
      return;
    }

    const elapsed = now - streakStart;
    const level = getThreatLevel();

    window.soundEngine.playPress(level);
    document.body.classList.remove("shake");
    void document.body.offsetWidth;
    document.body.classList.add("shake");

    if (elapsed > state.bestMs) {
      state.bestMs = elapsed;
    }

    const operator = resolveOperatorName();
    state.logs.unshift({
      user: operator,
      duration: formatDuration(elapsed),
    });
    state.logs = state.logs.slice(0, 5);

    state.levelProgress += 1;
    state.totalResets += 1;
    streakStart = now;

    saveState();
    renderLogs();
    updateHUD();
    prepareNextDefense();
  });

  inputEl.value = state.savedName;
  inputEl.addEventListener("input", () => {
    lastInteractionTime = Date.now();
    state.savedName = inputEl.value.trim().replace(/[<>]/g, "");
    saveState();
  });

  soundToggleEl.addEventListener("click", () => {
    lastInteractionTime = Date.now();
    const on = window.soundEngine.toggle();
    soundToggleEl.textContent = on ? "SFX: ON" : "SFX: OFF";
  });

  window.addEventListener("resize", () => {
    placeRigCenter();
  });

  function tick(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    const currentTime = Date.now();
    const elapsedIdle = currentTime - lastInteractionTime;

    if (getThreatLevel() > 1 && elapsedIdle >= IDLE_LEVEL_RESET_MS) {
      resetLevelToOneOnIdle();
      lastInteractionTime = currentTime;
      idleTimerEl.textContent = formatIdleCountdown(IDLE_LEVEL_RESET_MS);
    } else if (getThreatLevel() > 1) {
      idleTimerEl.textContent = formatIdleCountdown(IDLE_LEVEL_RESET_MS - elapsedIdle);
    } else {
      lastInteractionTime = currentTime;
      idleTimerEl.textContent = "LEVEL 1 IN 10:00 OF INACTIVITY";
    }

    updateRoamingLocks(dt);
    const elapsed = currentTime - streakStart;
    timerEl.textContent = formatDuration(elapsed);
    requestAnimationFrame(tick);
  }

  placeRigCenter();
  renderLogs();
  updateHUD();
  requestAnimationFrame(tick);
})();