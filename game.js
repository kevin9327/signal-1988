(() => {
  'use strict';

  // ---------- CONSTANTS & LOGICAL SCHEMATIC (1000 x 560) ----------
  const W_LOG = 1000;
  const H_LOG = 560;
  const SHIFT_DURATION = 150.0; // 2m30s: 01:30 -> 04:00 DAWN

  const LINE_COLORS = {
    L1: '#f5b041', // Line 1 Amber
    L2: '#3cd070', // Line 2 Emerald
    L4: '#4da6ff', // Line 4 Cobalt
  };

  // Routes defined as polylines; trains move continuously by arc-length parameter.
  const ROUTES = {
    L1_MAIN: [
      [55, 125], [220, 125], [470, 125], [710, 125], [945, 125]
    ],
    L1_BYPASS: [
      [55, 125], [220, 125], [285, 58], [645, 58], [710, 125], [945, 125]
    ],
    L2_MAIN: [
      [55, 280], [270, 280], [460, 280], [640, 280], [820, 280], [945, 280]
    ],
    L2_XOVER: [
      [55, 280], [270, 280], [335, 342], [575, 342], [640, 280], [820, 280], [945, 280]
    ],
    L2_SIDING: [
      [55, 280], [270, 280], [460, 280], [640, 280], [705, 214], [860, 214], [945, 280]
    ],
    L2_BOTH: [
      [55, 280], [270, 280], [335, 342], [575, 342], [640, 280], [705, 214], [860, 214], [945, 280]
    ],
    L4_MAIN: [
      [55, 435], [235, 435], [470, 435], [695, 435], [755, 435], [945, 435]
    ],
    L4_BYPASS: [
      [55, 435], [235, 435], [300, 508], [630, 508], [695, 435], [755, 435], [945, 435]
    ],
    L4_SPLIT: [
      [55, 435], [235, 435], [470, 435], [695, 435], [755, 435], [825, 376], [945, 376]
    ],
    L4_BYPASS_SPLIT: [
      [55, 435], [235, 435], [300, 508], [630, 508], [695, 435], [755, 435], [825, 376], [945, 376]
    ],
  };

  const STATIONS = [
    { name: 'JONGNO', x: 115, y: 125, line: 'L1' },
    { name: 'CITY HALL', x: 710, y: 125, line: 'L1' },
    { name: 'SEOUL STN', x: 895, y: 125, line: 'L1' },
    { name: 'EULJIRO-3', x: 115, y: 280, line: 'L2' },
    { name: 'CHUNGMURO', x: 460, y: 280, line: 'L2' },
    { name: 'JAMSIL', x: 905, y: 280, line: 'L2' },
    { name: 'SADANG', x: 115, y: 435, line: 'L4' },
    { name: 'DONGJAK', x: 695, y: 435, line: 'L4' },
    { name: 'GANGNAM', x: 905, y: 435, line: 'L4' },
  ];

  const SWITCH_NODES = [
    { id: 0, code: 'SW-01', line: 'L1', x: 220, y: 125, labels: ['MAINLINE', 'VIADUCT'], thresh: 0.16 },
    { id: 1, code: 'SW-02', line: 'L2', x: 270, y: 280, labels: ['THROUGH', 'RELIEF'], thresh: 0.22 },
    { id: 2, code: 'SW-03', line: 'L2', x: 640, y: 280, labels: ['MAINLINE', 'SIDING'], thresh: 0.62 },
    { id: 3, code: 'SW-04', line: 'L4', x: 235, y: 435, labels: ['MAIN TUBE', 'BRIDGE'], thresh: 0.18 },
    { id: 4, code: 'SW-05', line: 'L4', x: 755, y: 435, labels: ['SOUTH MAIN', 'CUTOFF'], thresh: 0.75 },
  ];

  const CCTV_STATES = {
    RAIN: {
      src: 'assets/video/cctv_rain.mp4',
      channel: 'CH-00 PORTAL',
      alert: 'CAM 00 · MONSOON RAIN',
      hint: 'Spot flooding water or arcing sparks on live CRT 6s before the board alarms.',
    },
    FLOOD: {
      src: 'assets/video/cctv_flood.mp4',
      channel: 'CH-04 DONGJAK',
      alert: 'ALERT · FLASH FLOOD SURGE',
      hint: 'WATER RISING IN LINE 4 TUBE — FLIP [4] TO BRIDGE BYPASS BEFORE LOCK!',
    },
    SPARKS: {
      src: 'assets/video/cctv_sparks.mp4',
      channel: 'CH-01 JONGNO',
      alert: 'ALERT · 1500V CATENARY ARC',
      hint: 'THIRD-RAIL SPARKS IN LINE 1 — FLIP [1] TO VIADUCT BYPASS BEFORE LOCK!',
    },
    EXPRESS: {
      src: 'assets/video/cctv_express.mp4',
      channel: 'CH-02 EULJIRO',
      alert: 'EXP-88 · FULL SPEED CORRIDOR',
      hint: 'OLYMPIC EXPRESS 88 INBOUND ON LINE 2 — KEEP CORRIDOR CLEAR FOR GREEN WAVE!',
    },
    DAWN: {
      src: 'assets/video/cctv_dawn.mp4',
      channel: 'CH-09 HAN RIVER',
      alert: '04:00 · DAWN CLEARANCE',
      hint: 'Stormfront clearing east of Han River. All metropolitan lines stabilized.',
    },
  };

  // ---------- POLYLINE HELPERS ----------
  function precomputePath(pts) {
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const len = Math.hypot(dx, dy);
      segs.push({ x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1], len, start: total });
      total += len;
    }
    return { pts, segs, total };
  }

  const COMPUTED_ROUTES = {};
  for (const [k, pts] of Object.entries(ROUTES)) {
    COMPUTED_ROUTES[k] = precomputePath(pts);
  }

  function sampleRoute(routeKey, dist) {
    const r = COMPUTED_ROUTES[routeKey];
    const d = Math.max(0, Math.min(r.total, dist));
    for (const s of r.segs) {
      if (d <= s.start + s.len || s === r.segs[r.segs.length - 1]) {
        const t = s.len > 0 ? (d - s.start) / s.len : 0;
        return {
          x: s.x1 + (s.x2 - s.x1) * t,
          y: s.y1 + (s.y2 - s.y1) * t,
          ang: Math.atan2(s.y2 - s.y1, s.x2 - s.x1),
          total: r.total,
        };
      }
    }
    return { x: 0, y: 0, ang: 0, total: r.total };
  }

  // ---------- DIEGETIC WEB AUDIO ENGINE ----------
  class DispatchAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.bgmEl = null;
      this.bgmFilter = null;
      this.bgmGain = null;
      this.radioAudioCache = {};
      this.activeRadioSrc = null;
      this.radioScopeEnergy = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);

      // Flow Music 132 BPM BGM through live Low-Pass Blackout Filter
      try {
        this.bgmEl = new Audio('assets/audio/bgm_signal1988.mp3');
        this.bgmEl.loop = true;
        this.bgmEl.crossOrigin = 'anonymous';
        const src = this.ctx.createMediaElementSource(this.bgmEl);
        this.bgmFilter = this.ctx.createBiquadFilter();
        this.bgmFilter.type = 'lowpass';
        this.bgmFilter.frequency.value = 18000;
        this.bgmFilter.Q.value = 1.4;
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.34;
        src.connect(this.bgmFilter);
        this.bgmFilter.connect(this.bgmGain);
        this.bgmGain.connect(this.master);
      } catch (e) {
        this.bgmEl = null;
      }

      // UHF Radio DSP Chain (Band-Pass 320Hz - 3kHz + Soft WaveShaper)
      this.radioFilterHP = this.ctx.createBiquadFilter();
      this.radioFilterHP.type = 'highpass';
      this.radioFilterHP.frequency.value = 340;
      this.radioFilterLP = this.ctx.createBiquadFilter();
      this.radioFilterLP.type = 'lowpass';
      this.radioFilterLP.frequency.value = 2850;
      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0.92;
      this.radioFilterHP.connect(this.radioFilterLP);
      this.radioFilterLP.connect(this.radioGain);
      this.radioGain.connect(this.master);

      this.preloadRadio();
    }

    preloadRadio() {
      for (let i = 1; i <= 8; i++) {
        const key = `radio_${String(i).padStart(2, '0')}`;
        fetch(`assets/audio/${key}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
          .then((decoded) => {
            if (decoded) this.radioAudioCache[i] = decoded;
          })
          .catch(() => {});
      }
    }

    startBgm() {
      if (this.bgmEl && !this.muted) {
        this.bgmEl.currentTime = 0;
        this.bgmEl.play().catch(() => {});
      }
    }

    stopBgm() {
      if (this.bgmEl) this.bgmEl.pause();
    }

    setMuted(flag) {
      this.muted = flag;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(flag ? 0 : 0.85, this.ctx.currentTime, 0.04);
      }
      if (flag && this.bgmEl) this.bgmEl.pause();
      if (!flag && this.bgmEl && state.running) this.bgmEl.play().catch(() => {});
    }

    setBlackoutFilter(isBlackout) {
      if (!this.ctx || !this.bgmFilter) return;
      const targetFreq = isBlackout ? 460 : 18000;
      this.bgmFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.25);
    }

    playRelayClunk(diverted) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(diverted ? 240 : 175, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.095);

      // Solenoid crisp transient click
      const snap = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      snap.type = 'square';
      snap.frequency.setValueAtTime(diverted ? 1320 : 980, now);
      sg.gain.setValueAtTime(0.11, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      snap.connect(sg);
      sg.connect(this.master);
      snap.start(now);
      snap.stop(now + 0.032);
    }

    playChime(freq = 660, freq2 = 990) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      [freq, freq2].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.07);
        g.gain.setValueAtTime(0.22, now + idx * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.26);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.28);
      });
    }

    playAlarmBuzz() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(88, now + 0.35);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.4);
    }

    playThunder() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const len = this.ctx.sampleRate * 0.9;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.28));
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.65, now);
      g.gain.exponentialRampToValueAtTime(0.01, now + 0.88);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start(now);
    }

    playRadio(index, transcriptText) {
      const pfx = document.getElementById('radioPrefix');
      if (pfx) pfx.textContent = '[LIVE TX]';
      if (dom.radioText) dom.radioText.textContent = transcriptText;
      this.radioScopeEnergy = 1.0;
      if (!this.ctx || this.muted) return;

      // Subtle Roger Squelch Chirp
      const now = this.ctx.currentTime;
      const sq = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sq.type = 'sine';
      sq.frequency.setValueAtTime(1680, now);
      sg.gain.setValueAtTime(0.09, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      sq.connect(sg);
      sg.connect(this.master);
      sq.start(now);
      sq.stop(now + 0.06);

      const decoded = this.radioAudioCache[index];
      const playBuffer = (buf) => {
        if (!this.ctx || this.muted || !buf) return;
        try {
          if (this.activeRadioSrc) this.activeRadioSrc.stop();
        } catch (e) {}
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.radioFilterHP);
        src.start(this.ctx.currentTime + 0.05);
        this.activeRadioSrc = src;
      };
      if (decoded) {
        playBuffer(decoded);
      } else {
        const key = `radio_${String(index).padStart(2, '0')}`;
        fetch(`assets/audio/${key}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
          .then((buf) => {
            if (buf) {
              this.radioAudioCache[index] = buf;
              playBuffer(buf);
            }
          })
          .catch(() => {});
      }
    }
  }

  const audio = new DispatchAudio();

  // ---------- DOM REFERENCES ----------
  const dom = {
    canvas: document.getElementById('boardCanvas'),
    clockValue: document.getElementById('clockValue'),
    livesValue: document.getElementById('livesValue'),
    waveValue: document.getElementById('waveValue'),
    scoreValue: document.getElementById('scoreValue'),
    fuseRack: document.getElementById('fuseRack'),
    powerLed: document.getElementById('powerLed'),
    muteBtn: document.getElementById('muteBtn'),
    modeBadge: document.getElementById('modeBadge'),
    eventBanner: document.getElementById('eventBanner'),
    blackoutCallout: document.getElementById('blackoutCallout'),
    lightningOverlay: document.getElementById('lightningOverlay'),
    holdBtn: document.getElementById('holdBtn'),
    holdLabel: document.getElementById('holdLabel'),
    holdProgress: document.getElementById('holdProgress'),
    crtBezel: document.getElementById('crtBezel'),
    cctvVideo: document.getElementById('cctvVideo'),
    cctvChannel: document.getElementById('cctvChannel'),
    cctvAlertText: document.getElementById('cctvAlertText'),
    cctvTimer: document.getElementById('cctvTimer'),
    cctvHint: document.getElementById('cctvHint'),
    radioText: document.getElementById('radioText'),
    radioScope: document.getElementById('radioScope'),
    breakerLoad: document.getElementById('breakerLoad'),
    startModal: document.getElementById('startModal'),
    endModal: document.getElementById('endModal'),
    endEyebrow: document.getElementById('endEyebrow'),
    endTitle: document.getElementById('endTitle'),
    rankStamp: document.getElementById('rankStamp'),
    statScore: document.getElementById('statScore'),
    statLives: document.getElementById('statLives'),
    statIntercepts: document.getElementById('statIntercepts'),
    statWave: document.getElementById('statWave'),
    plateLightbox: document.getElementById('plateLightbox'),
    lightboxImg: document.getElementById('lightboxImg'),
    lightboxCap: document.getElementById('lightboxCap'),
  };
  const ctx = dom.canvas.getContext('2d');
  const scopeCtx = dom.radioScope.getContext('2d');

  // ---------- GAME STATE ----------
  const state = {
    running: false,
    endless: false,
    elapsed: 0,
    score: 0,
    livesSafe: 0,
    fuses: 3,
    fuseGrace: 0,
    greenWave: 1,
    peakWave: 1,
    intercepts: 0,
    blindRoutes: 0,
    switches: [1, 0, 0, 0, 0], // Start SW-01 at 1 so player sees immediate 1-key onboarding flip to Mainline!
    onboardingDone: false,
    breakers: ['signals', 'pumps'], // max 2 active
    blackoutTimer: 0,
    blackoutIndex: 0,
    holdTimer: 0,
    holdCooldown: 0,
    hazard: null, // { type:'FLOOD'|'SPARKS', phase:'WARN'|'ACTIVE', timer, intercepted }
    hazardCooldown: 14,
    cctvMode: 'RAIN',
    trains: [],
    popups: [], // floating +500 text
    spawnTimer: 1.0,
    trainCounter: 0,
    nextExpressAt: 16,
  };

  // ---------- HELPERS ----------
  function routeForTrain(train) {
    if (train.line === 'L1') {
      return train.s1 ? 'L1_BYPASS' : 'L1_MAIN';
    }
    if (train.line === 'L2') {
      if (train.s2 && train.s3) return 'L2_BOTH';
      if (train.s2) return 'L2_XOVER';
      if (train.s3) return 'L2_SIDING';
      return 'L2_MAIN';
    }
    if (train.s4 && train.s5) return 'L4_BYPASS_SPLIT';
    if (train.s4) return 'L4_BYPASS';
    if (train.s5) return 'L4_SPLIT';
    return 'L4_MAIN';
  }

  function setCCTV(modeKey, timerStr = '--') {
    const info = CCTV_STATES[modeKey];
    if (!info) return;
    if (state.cctvMode !== modeKey) {
      state.cctvMode = modeKey;
      const source = dom.cctvVideo.querySelector('source');
      if (source && !source.src.endsWith(info.src)) {
        source.src = info.src;
        dom.cctvVideo.load();
        dom.cctvVideo.play().catch(() => {});
      }
      dom.cctvChannel.textContent = info.channel;
      dom.cctvAlertText.textContent = info.alert;
      dom.cctvHint.textContent = info.hint;
    }
    dom.cctvTimer.textContent = timerStr;
    dom.crtBezel.classList.toggle('warning', state.hazard?.phase === 'WARN');
    dom.crtBezel.classList.toggle('hazard', state.hazard?.phase === 'ACTIVE');
  }

  function addPopup(x, y, text, color = '#f5b041') {
    state.popups.push({ x, y, text, color, life: 1.6 });
  }

  function updateSwitchButtons() {
    SWITCH_NODES.forEach((sw, i) => {
      const btn = document.querySelector(`.relay-btn[data-sw="${i}"]`);
      const stEl = document.getElementById(`swState${i}`);
      const onBypass = Boolean(state.switches[i]);
      if (btn) btn.classList.toggle('divert', onBypass);
      if (stEl) stEl.textContent = sw.labels[onBypass ? 1 : 0];
      const needsFlip =
        state.hazard &&
        ((state.hazard.type === 'SPARKS' && i === 0 && !onBypass) ||
         (state.hazard.type === 'FLOOD' && i === 3 && !onBypass));
      if (btn) btn.classList.toggle('urgent', Boolean(needsFlip));
    });
  }

  function updateBreakerButtons() {
    document.querySelectorAll('.breaker-btn').forEach((btn) => {
      const k = btn.dataset.brk;
      const active = state.breakers.includes(k);
      btn.classList.toggle('active', active);
      const pill = btn.querySelector('.brk-pill');
      if (pill) pill.textContent = active ? 'ONLINE' : 'STANDBY';
    });
    dom.breakerLoad.textContent = `${state.breakers.length} / 3 MAX LOAD`;
  }

  function updateHud() {
    // 01:30 -> 04:00 across 150s (1 real sec = 1 game min)
    const totalMinutes = 90 + Math.floor(state.elapsed);
    const hrs = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    dom.clockValue.textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    dom.livesValue.textContent = String(state.livesSafe);
    dom.waveValue.textContent = `${state.greenWave}x`;
    dom.scoreValue.textContent = String(Math.floor(state.score)).padStart(5, '0');

    const fuseEls = dom.fuseRack.querySelectorAll('.fuse');
    fuseEls.forEach((el, idx) => el.classList.toggle('on', idx < state.fuses));

    const isBlackout = state.blackoutTimer > 0;
    dom.powerLed.classList.toggle('blackout', isBlackout);
    dom.blackoutCallout.hidden = !isBlackout;
    dom.modeBadge.classList.toggle('alert', isBlackout || Boolean(state.hazard));
    if (isBlackout) {
      dom.modeBadge.textContent = `BLACKOUT ACTIVE (${state.blackoutTimer.toFixed(0)}s)`;
    } else if (state.hazard) {
      dom.modeBadge.textContent = `${state.hazard.type} ${state.hazard.phase}`;
    } else {
      dom.modeBadge.textContent = state.endless ? 'ENDLESS MONSOON · LIVE' : 'MONSOON SHIFT · GRID NORMAL';
    }

    if (state.holdTimer > 0) {
      dom.holdBtn.classList.add('active');
      dom.holdBtn.classList.remove('cooldown');
      dom.holdLabel.textContent = `HOLDING (${state.holdTimer.toFixed(1)}s)`;
      dom.holdProgress.style.width = `${(state.holdTimer / 3.5) * 100}%`;
    } else if (state.holdCooldown > 0) {
      dom.holdBtn.classList.remove('active');
      dom.holdBtn.classList.add('cooldown');
      dom.holdLabel.textContent = `RECHARGING ${Math.ceil(state.holdCooldown)}s`;
      dom.holdProgress.style.width = `${100 - (state.holdCooldown / 12) * 100}%`;
    } else {
      dom.holdBtn.classList.remove('active', 'cooldown');
      dom.holdLabel.textContent = 'ALL-STOP BRAKE';
      dom.holdProgress.style.width = '100%';
    }
  }

  // ---------- PLAYER ACTIONS ----------
  function toggleSwitch(idx) {
    if (!state.running || idx < 0 || idx > 4) return;
    state.switches[idx] = state.switches[idx] ? 0 : 1;
    state.onboardingDone = true;
    audio.playRelayClunk(Boolean(state.switches[idx]));
    updateSwitchButtons();

    // Early Intercept Reward if flipped BEFORE hazard locks active!
    if (state.hazard && state.hazard.phase === 'WARN' && !state.hazard.intercepted) {
      const rightSwitch =
        (state.hazard.type === 'SPARKS' && idx === 0 && state.switches[0] === 1) ||
        (state.hazard.type === 'FLOOD' && idx === 3 && state.switches[3] === 1);
      if (rightSwitch) {
        state.hazard.intercepted = true;
        state.intercepts += 1;
        state.score += 500;
        const sw = SWITCH_NODES[idx];
        addPopup(sw.x, sw.y - 26, '+500 EARLY INTERCEPT', '#3cd070');
        audio.playChime(740, 1110);
        dom.eventBanner.textContent = 'EARLY CCTV INTERCEPT LOCKED (+500) · TRAFFIC DIVERTED';
      }
    }
  }

  function toggleBreaker(key) {
    if (!state.running) return;
    const pos = state.breakers.indexOf(key);
    if (pos !== -1) {
      if (state.breakers.length <= 1) return; // keep at least 1 active
      state.breakers.splice(pos, 1);
    } else {
      if (state.breakers.length >= 2) {
        state.breakers.shift(); // trip oldest active breaker
      }
      state.breakers.push(key);
    }
    audio.playRelayClunk(true);
    updateBreakerButtons();
  }

  function triggerHold() {
    if (!state.running || state.holdTimer > 0 || state.holdCooldown > 0) return;
    state.holdTimer = 3.5;
    audio.playRelayClunk(false);
    dom.eventBanner.textContent = 'EMERGENCY ALL-STOP ENGAGED (3.5s)';
  }

  // ---------- SIMULATION LOOP ----------
  function spawnTrain(forceExpress = false) {
    state.trainCounter += 1;
    const express = forceExpress || state.elapsed >= state.nextExpressAt;
    let line = 'L1';
    if (express) {
      line = 'L2';
      state.nextExpressAt = state.elapsed + 24;
      setCCTV('EXPRESS', 'EXP-88');
      audio.playRadio(4, '[CH-02] PRIORITY EXPRESS 88 DEPARTING EULJIRO! CLEAR GREEN WAVE ACROSS LINE 2!');
      dom.eventBanner.textContent = 'PRIORITY EXPRESS 88 INBOUND ON LINE 2 — KEEP PATH CLEAR!';
    } else {
      const pool = ['L1', 'L2', 'L4'];
      line = pool[(state.trainCounter + Math.floor(Math.random() * 2)) % pool.length];
    }

    const tooClose = state.trains.some((t) => t.line === line && t.dist < 185);
    if (tooClose) {
      if (express) state.nextExpressAt = state.elapsed + 2.0; // delay briefly until portal clears
      return;
    }

    // Prevent immediate overlap at spawn portal
    const trainObj = {
      id: state.trainCounter,
      line,
      s1: state.switches[0],
      s2: state.switches[1],
      s3: state.switches[2],
      s4: state.switches[3],
      s5: state.switches[4],
      route: '',
      dist: 0,
      speed: express ? 136 : 78 + Math.min(28, state.elapsed * 0.18),
      express,
      stoppedTicks: 0,
      passedHazard: false,
    };
    trainObj.route = routeForTrain(trainObj);

    state.trains.push(trainObj);
  }

  function triggerHazard() {
    const type = Math.random() < 0.52 ? 'FLOOD' : 'SPARKS';
    state.hazard = {
      type,
      phase: 'WARN',
      timer: 6.0, // 6-second Early Warning via Live Grok Imagine CCTV!
      intercepted: false,
    };
    if (type === 'FLOOD') {
      setCCTV('FLOOD', 'LOCK 6.0s');
      audio.playRadio(2, '[CH-04] ALERT! FLASH FLOOD RISING IN LINE 4 TUNNEL! REROUTE VIA SW-04 BRIDGE!');
      dom.eventBanner.textContent = 'CCTV CH-04 WARNING: FLOOD SURGING IN LINE 4 — THROW SW-04 [KEY 4]!';
    } else {
      setCCTV('SPARKS', 'LOCK 6.0s');
      audio.playRadio(3, '[CH-01] WARNING! THIRD-RAIL ARCING SPARKS ON LINE 1! DIVERT VIA SW-01 NOW!');
      dom.eventBanner.textContent = 'CCTV CH-01 WARNING: CATENARY ARCING ON LINE 1 — THROW SW-01 [KEY 1]!';
    }
    updateSwitchButtons();
  }

  function triggerBlackout() {
    state.blackoutTimer = 13.0;
    audio.setBlackoutFilter(true);
    audio.playThunder();
    audio.playRadio(5, '[GRID] LIGHTNING STRIKE! MAIN GRID DOWN! ALLOCATE BREAKERS — HOLD THE LINE!');
    dom.eventBanner.textContent = 'LIGHTNING BLACKOUT — TRIAGE BREAKERS OR ROUTE BLIND FOR 3x BONUS!';
    dom.lightningOverlay.style.opacity = '1';
    setTimeout(() => { dom.lightningOverlay.style.opacity = '0'; }, 140);
  }

  function damageFuse(x, y, reason) {
    if (state.fuseGrace > 0) return;
    state.fuseGrace = 2.5;
    state.fuses = Math.max(0, state.fuses - 1);
    state.greenWave = 1;
    audio.playAlarmBuzz();
    addPopup(x, y - 24, `${reason} (-1 FUSE)`, '#e04f4f');
    dom.eventBanner.textContent = `${reason}! FUSE BLOWN — REMAINING INTEGRITY: ${state.fuses}/3`;
    if (state.fuses <= 0) {
      finishGame(false);
    }
  }

  function updateSim(dt) {
    state.elapsed += dt;
    if (state.fuseGrace > 0) state.fuseGrace = Math.max(0, state.fuseGrace - dt);

    // Timed Lightning Blackouts
    if (!state.endless) {
      if (state.blackoutIndex === 0 && state.elapsed >= 48) {
        state.blackoutIndex = 1;
        triggerBlackout();
      } else if (state.blackoutIndex === 1 && state.elapsed >= 102) {
        state.blackoutIndex = 2;
        triggerBlackout();
      }
      if (state.elapsed >= SHIFT_DURATION) {
        finishGame(true);
        return;
      }
    } else if (Math.floor(state.elapsed) > 40 && Math.floor(state.elapsed) % 52 === 0 && state.blackoutTimer <= 0) {
      triggerBlackout();
    }

    if (state.blackoutTimer > 0) {
      state.blackoutTimer -= dt;
      if (state.blackoutTimer <= 0) {
        state.blackoutTimer = 0;
        audio.setBlackoutFilter(false);
        dom.eventBanner.textContent = 'MAIN GRID RESTORED · MAINTAIN DISPATCH FLOW';
      }
    }

    if (state.holdTimer > 0) {
      state.holdTimer -= dt;
      if (state.holdTimer <= 0) {
        state.holdTimer = 0;
        state.holdCooldown = 12.0;
      }
    } else if (state.holdCooldown > 0) {
      state.holdCooldown = Math.max(0, state.holdCooldown - dt);
    }

    // Hazard state machine
    if (state.hazard) {
      state.hazard.timer -= dt;
      if (state.hazard.phase === 'WARN') {
        setCCTV(state.hazard.type, `LOCK ${Math.max(0, state.hazard.timer).toFixed(1)}s`);
        if (state.hazard.timer <= 0) {
          state.hazard.phase = 'ACTIVE';
          const pumpsOn = state.breakers.includes('pumps');
          state.hazard.timer = state.hazard.type === 'FLOOD' && pumpsOn ? 7.5 : 11.5;
          if (state.hazard.type === 'FLOOD') {
            audio.playRadio(7, '[CH-04] SUMP PUMPS CRITICAL! FLOODWATER BREACHING DONGJAK — KEEP TRAINS CLEAR!');
          }
          updateSwitchButtons();
        }
      } else {
        setCCTV(state.hazard.type, `CLR ${Math.max(0, state.hazard.timer).toFixed(1)}s`);
        if (state.hazard.timer <= 0) {
          state.hazard = null;
          state.hazardCooldown = Math.max(10, 17 - state.elapsed * 0.04);
          setCCTV('RAIN', '--');
          updateSwitchButtons();
          dom.eventBanner.textContent = 'HAZARD CLEARED · RETURNING TO PORTAL TELEMETRY';
        }
      }
    } else {
      state.hazardCooldown -= dt;
      if (state.hazardCooldown <= 0) {
        triggerHazard();
      }
    }

    // Spawn trains
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnTrain(false);
      state.spawnTimer = Math.max(2.3, 4.3 - state.elapsed * 0.012);
    }

    // Advance trains
    const speedMult = state.holdTimer > 0 ? 0 : 1;
    const isBlackoutBlind = state.blackoutTimer > 0 && !state.breakers.includes('signals');
    const survivingTrains = [];

    for (const t of state.trains) {
      const curPath = COMPUTED_ROUTES[t.route];
      const normDist = t.dist / curPath.total;

      // Latch switches ONLY while train has not yet reached that junction (prevents mid-branch teleport)
      if (t.line === 'L1' && normDist < 0.17) {
        t.s1 = state.switches[0];
        t.route = routeForTrain(t);
      }
      if (t.line === 'L2') {
        if (normDist < 0.21) t.s2 = state.switches[1];
        if (normDist < 0.58) t.s3 = state.switches[2];
        t.route = routeForTrain(t);
      }
      if (t.line === 'L4') {
        if (normDist < 0.18) t.s4 = state.switches[3];
        if (normDist < 0.72) t.s5 = state.switches[4];
        t.route = routeForTrain(t);
      }

      t.dist += t.speed * speedMult * dt;
      const info = sampleRoute(t.route, t.dist);

      // Active hazard hit check (only if train stays on main tube inside central zone)
      if (state.hazard && state.hazard.phase === 'ACTIVE') {
        const hitSparks = state.hazard.type === 'SPARKS' && t.route === 'L1_MAIN' && info.x > 330 && info.x < 610;
        const hitFlood = state.hazard.type === 'FLOOD' && (t.route === 'L4_MAIN' || t.route === 'L4_SPLIT') && info.x > 340 && info.x < 600;
        if (hitSparks || hitFlood) {
          damageFuse(info.x, info.y, state.hazard.type === 'FLOOD' ? 'FLOOD IMPACT' : 'ARC SHORT');
          continue;
        }
      }

      if (t.dist >= info.total) {
        // Safe arrival!
        const pax = t.express ? 180 : 95;
        state.livesSafe += pax;
        let pts = t.express ? 250 * state.greenWave : 100 * state.greenWave;
        if (t.express) {
          state.greenWave = Math.min(4, state.greenWave + 1);
          state.peakWave = Math.max(state.peakWave, state.greenWave);
          if (state.breakers.includes('boost')) pts *= 2;
          audio.playRadio(6, `[GREEN WAVE ${state.greenWave}x] EXPRESS 88 CLEARED AT FULL SPEED!`);
          audio.playChime(587, 880);
        } else {
          audio.playChime(440, 587);
        }
        if (isBlackoutBlind) {
          pts = Math.round(pts * 3);
          state.blindRoutes += 1;
          addPopup(900, info.y - 16, `+${pts} BLIND 3x`, '#4da6ff');
        } else {
          addPopup(900, info.y - 16, `+${pts}`, t.express ? '#f5b041' : '#3cd070');
        }
        state.score += pts;
        continue;
      }

      survivingTrains.push(t);
    }

    // Same-line close proximity collision check (encourages using Relief / Siding / Cutoff switches!)
    const removed = new Set();
    for (let i = 0; i < survivingTrains.length; i++) {
      for (let j = i + 1; j < survivingTrains.length; j++) {
        const a = survivingTrains[i];
        const b = survivingTrains[j];
        if (a.dist < 170 || b.dist < 170) continue;
        if (removed.has(a.id) || removed.has(b.id)) continue;
        const pa = sampleRoute(a.route, a.dist);
        const pb = sampleRoute(b.route, b.dist);
        if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < 20) {
          removed.add(a.id);
          removed.add(b.id);
          damageFuse(pa.x, pa.y, 'JUNCTION COLLISION');
        }
      }
    }
    state.trains = survivingTrains.filter((t) => !removed.has(t.id));

    // Popups decay
    for (const p of state.popups) {
      p.y -= 18 * dt;
      p.life -= dt;
    }
    state.popups = state.popups.filter((p) => p.life > 0);
  }

  // ---------- CANVAS RENDERER ----------
  function drawSchematic(nowSec) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = dom.canvas.getBoundingClientRect();
    const targetW = Math.max(300, Math.round(rect.width * dpr));
    const targetH = Math.max(200, Math.round(rect.height * dpr));
    if (dom.canvas.width !== targetW || dom.canvas.height !== targetH) {
      dom.canvas.width = targetW;
      dom.canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, targetW, targetH);

    // Maintain 1000x560 aspect centered cleanly
    const scale = Math.min(targetW / W_LOG, targetH / H_LOG);
    const offX = (targetW - W_LOG * scale) * 0.5;
    const offY = (targetH - H_LOG * scale) * 0.5;
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);

    const signalsOff = state.blackoutTimer > 0 && !state.breakers.includes('signals');
    const gridAlpha = signalsOff ? 0.22 + 0.14 * Math.sin(nowSec * 6) : 1.0;

    // Subtle recessed engineering grid
    ctx.strokeStyle = `rgba(255,255,255,${signalsOff ? 0.025 : 0.045})`;
    ctx.lineWidth = 1;
    for (let x = 50; x < W_LOG; x += 50) {
      ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x, H_LOG - 18); ctx.stroke();
    }
    for (let y = 50; y < H_LOG; y += 50) {
      ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(W_LOG - 24, y); ctx.stroke();
    }

    // Track drawing helper
    function drawPoly(pts, color, width = 7, alpha = 1, dashed = false) {
      ctx.save();
      ctx.globalAlpha = alpha * gridAlpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.restore();
    }

    // Draw inactive bypasses dimly, active paths brightly
    drawPoly(ROUTES.L1_MAIN, LINE_COLORS.L1, 8, state.switches[0] ? 0.26 : 0.95);
    drawPoly(ROUTES.L1_BYPASS, LINE_COLORS.L1, 6, state.switches[0] ? 0.95 : 0.22, !state.switches[0]);

    drawPoly(ROUTES.L2_MAIN, LINE_COLORS.L2, 8, 0.9);
    drawPoly([[270,280],[335,342],[575,342],[640,280]], LINE_COLORS.L2, 6, state.switches[1] ? 0.95 : 0.22, !state.switches[1]);
    drawPoly([[640,280],[705,214],[860,214],[945,280]], LINE_COLORS.L2, 6, state.switches[2] ? 0.95 : 0.22, !state.switches[2]);

    drawPoly(ROUTES.L4_MAIN, LINE_COLORS.L4, 8, state.switches[3] ? 0.26 : 0.95);
    drawPoly([[235,435],[300,508],[630,508],[695,435]], LINE_COLORS.L4, 6, state.switches[3] ? 0.95 : 0.22, !state.switches[3]);
    drawPoly([[755,435],[825,376],[945,376]], LINE_COLORS.L4, 6, state.switches[4] ? 0.95 : 0.22, !state.switches[4]);

    // Hazard Zone highlight (always visible even during blackout for dramatic readability!)
    if (state.hazard) {
      const blink = 0.55 + 0.45 * Math.sin(nowSec * 11);
      const zy = state.hazard.type === 'SPARKS' ? 125 : 435;
      const isAct = state.hazard.phase === 'ACTIVE';
      ctx.save();
      ctx.strokeStyle = isAct ? `rgba(224,79,79,${0.75 + 0.25 * blink})` : `rgba(245,176,65,${blink})`;
      ctx.lineWidth = isAct ? 14 : 10;
      ctx.beginPath();
      ctx.moveTo(335, zy);
      ctx.lineTo(605, zy);
      ctx.stroke();

      ctx.fillStyle = isAct ? '#ff7676' : '#f5b041';
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      const label = state.hazard.type === 'FLOOD'
        ? (isAct ? 'FLOODED TUBE // AVOID' : `FLOOD SURGE IN ${state.hazard.timer.toFixed(1)}s`)
        : (isAct ? '1500V ARC FAULT // AVOID' : `CATENARY FAULT IN ${state.hazard.timer.toFixed(1)}s`);
      ctx.fillText(label, 470, zy - 16);
      ctx.restore();
    }

    // Stations
    STATIONS.forEach((st) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0.25, gridAlpha);
      ctx.fillStyle = '#090b0f';
      ctx.strokeStyle = LINE_COLORS[st.line];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d8d3c8';
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(st.name, st.x, st.y + 22);
      ctx.restore();
    });

    // Interactive Switch Nodes on Canvas
    SWITCH_NODES.forEach((sw, idx) => {
      const div = Boolean(state.switches[idx]);
      ctx.save();
      ctx.fillStyle = div ? '#2b200e' : '#12161d';
      ctx.strokeStyle = div ? '#f5b041' : LINE_COLORS[sw.line];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Onboarding cue for first switch
      if (!state.onboardingDone && idx === 0 && state.running) {
        const pulse = 22 + Math.sin(nowSec * 8) * 4;
        ctx.strokeStyle = '#f5b041';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#f5b041';
        ctx.font = '700 11px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CLICK [1]', sw.x, sw.y - 26);
      }

      ctx.fillStyle = '#f5f2eb';
      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), sw.x, sw.y);
      ctx.restore();
    });

    // Trains
    state.trains.forEach((t) => {
      const p = sampleRoute(t.route, t.dist);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);

      // Headlight cone
      const grad = ctx.createLinearGradient(12, 0, 58, 0);
      grad.addColorStop(0, t.express ? 'rgba(255, 224, 130, 0.55)' : 'rgba(255, 244, 210, 0.34)');
      grad.addColorStop(1, 'rgba(255, 244, 210, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(12, -4);
      ctx.lineTo(58, -16);
      ctx.lineTo(58, 16);
      ctx.lineTo(12, 4);
      ctx.closePath();
      ctx.fill();

      // Train body
      const w = t.express ? 36 : 26;
      const h = t.express ? 14 : 11;
      ctx.fillStyle = t.express ? '#f8d26a' : LINE_COLORS[t.line];
      ctx.strokeStyle = '#07090c';
      ctx.lineWidth = 2;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);

      if (t.express) {
        ctx.fillStyle = '#07090c';
        ctx.font = '700 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('88', 0, 0.5);
      }
      ctx.restore();
    });

    // Floating score popups
    state.popups.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    });

    ctx.restore();
  }

  function drawRadioScope(nowSec) {
    const w = dom.radioScope.width;
    const h = dom.radioScope.height;
    scopeCtx.clearRect(0, 0, w, h);
    scopeCtx.strokeStyle = audio.radioScopeEnergy > 0.08 ? '#3cd070' : 'rgba(60, 208, 112, 0.35)';
    scopeCtx.lineWidth = 1.6;
    scopeCtx.beginPath();
    const amp = 1.5 + audio.radioScopeEnergy * 7.5;
    for (let x = 0; x <= w; x += 3) {
      const y = h * 0.5 + Math.sin(x * 0.24 + nowSec * 18) * Math.sin(x * 0.07) * amp;
      if (x === 0) scopeCtx.moveTo(x, y);
      else scopeCtx.lineTo(x, y);
    }
    scopeCtx.stroke();
    audio.radioScopeEnergy = Math.max(0, audio.radioScopeEnergy - 0.012);
  }

  // ---------- LIFECYCLE ----------
  function startGame(endlessMode) {
    audio.init();
    state.running = true;
    state.endless = endlessMode;
    state.elapsed = 0;
    state.score = 0;
    state.livesSafe = 0;
    state.fuses = 3;
    state.fuseGrace = 0;
    state.greenWave = 1;
    state.peakWave = 1;
    state.intercepts = 0;
    state.blindRoutes = 0;
    state.switches = [1, 0, 0, 0, 0];
    state.onboardingDone = false;
    state.breakers = ['signals', 'pumps'];
    state.blackoutTimer = 0;
    state.blackoutIndex = 0;
    state.holdTimer = 0;
    state.holdCooldown = 0;
    state.hazard = null;
    state.hazardCooldown = 11.5;
    state.trains = [];
    state.popups = [];
    state.spawnTimer = 0.6;
    state.trainCounter = 0;
    state.nextExpressAt = 15;

    dom.startModal.hidden = true;
    dom.endModal.hidden = true;
    audio.setBlackoutFilter(false);
    audio.startBgm();
    setCCTV('RAIN', '--');
    audio.playRadio(1, '[CH-01] CONTROL ONLINE. MONSOON SURGE AT JONGNO. THROW [SW-01] & WATCH CCTV.');
    dom.eventBanner.textContent = 'SECTOR ENERGIZED · CLICK SW-01 [KEY 1] TO CLEAR LINE 1';
    updateSwitchButtons();
    updateBreakerButtons();
    updateHud();
  }

  function finishGame(victory) {
    state.running = false;
    audio.setBlackoutFilter(false);
    audio.stopBgm();

    let rank = 'C';
    if (!victory) rank = 'F';
    else if (state.fuses === 3 && state.score >= 3500) rank = 'S';
    else if (state.fuses >= 2 && state.score >= 2200) rank = 'A';
    else rank = 'B';

    if (victory) {
      setCCTV('DAWN', '04:00');
      audio.playRadio(8, '[DAWN] ZERO FOUR HUNDRED. MONSOON BREAKING OVER HAN RIVER. ALL TRAINS SAFE.');
      audio.playChime(523.25, 783.99);
      dom.endEyebrow.textContent = '04:00 DAWN · HAN RIVER CLEARANCE';
      dom.endTitle.textContent = 'NIGHT SHIFT COMPLETE';
    } else {
      dom.endEyebrow.textContent = 'GRID FAILURE · FUSES EXHAUSTED';
      dom.endTitle.textContent = 'SHIFT ABORTED';
    }

    dom.rankStamp.textContent = rank;
    dom.statScore.textContent = String(Math.floor(state.score));
    dom.statLives.textContent = String(state.livesSafe);
    dom.statIntercepts.textContent = String(state.intercepts);
    dom.statWave.textContent = `${state.peakWave}x`;
    dom.endModal.hidden = false;
    updateHud();
  }

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (state.running) {
      updateSim(dt);
      updateHud();
    }
    drawSchematic(ts / 1000);
    drawRadioScope(ts / 1000);
    requestAnimationFrame(frame);
  }

  // ---------- EVENTS & INPUTS ----------
  document.getElementById('startShiftBtn').addEventListener('click', () => startGame(false));
  document.getElementById('startEndlessBtn').addEventListener('click', () => startGame(true));
  document.getElementById('replayShiftBtn').addEventListener('click', () => startGame(false));
  document.getElementById('replayEndlessBtn').addEventListener('click', () => startGame(true));

  dom.muteBtn.addEventListener('click', () => {
    audio.init();
    const next = !audio.muted;
    audio.setMuted(next);
    dom.muteBtn.textContent = next ? 'MUTED' : 'AUDIO ON';
  });

  document.querySelectorAll('.relay-btn').forEach((btn) => {
    btn.addEventListener('click', () => toggleSwitch(Number(btn.dataset.sw)));
  });

  document.querySelectorAll('.breaker-btn').forEach((btn) => {
    btn.addEventListener('click', () => toggleBreaker(btn.dataset.brk));
  });

  dom.holdBtn.addEventListener('click', triggerHold);

  dom.canvas.addEventListener('click', (e) => {
    if (!state.running) return;
    const rect = dom.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = (e.clientX - rect.left) * dpr;
    const py = (e.clientY - rect.top) * dpr;
    const targetW = dom.canvas.width;
    const targetH = dom.canvas.height;
    const scale = Math.min(targetW / W_LOG, targetH / H_LOG);
    const offX = (targetW - W_LOG * scale) * 0.5;
    const offY = (targetH - H_LOG * scale) * 0.5;
    const lx = (px - offX) / scale;
    const ly = (py - offY) / scale;

    let best = -1;
    let bestDist = 42;
    SWITCH_NODES.forEach((sw, idx) => {
      const d = Math.hypot(lx - sw.x, ly - sw.y);
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    });
    if (best !== -1) toggleSwitch(best);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !dom.plateLightbox.hidden) {
      dom.plateLightbox.hidden = true;
      return;
    }
    if (!state.running) return;
    if (e.key >= '1' && e.key <= '5') {
      toggleSwitch(Number(e.key) - 1);
    } else if (e.code === 'Space') {
      e.preventDefault();
      triggerHold();
    }
  });

  document.querySelectorAll('.archive-thumb').forEach((btn) => {
    btn.addEventListener('click', () => {
      dom.lightboxImg.src = btn.dataset.img;
      dom.lightboxCap.textContent = btn.dataset.cap;
      dom.plateLightbox.hidden = false;
    });
  });
  document.getElementById('lightboxClose').addEventListener('click', () => {
    dom.plateLightbox.hidden = true;
  });

  // Expose tiny read-only state hook for automated QA verification
  window.__SIGNAL1988__ = state;
  updateSwitchButtons();
  updateBreakerButtons();
  updateHud();
  requestAnimationFrame(frame);
})();
