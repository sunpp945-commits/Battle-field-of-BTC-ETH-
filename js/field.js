// Original battlefield. Taoists and hopping dead are painted once into
// offscreen sprites, then stamped into the melee. No portraits, game sprites,
// or official names.

const LANES = [0.4, 0.52, 0.64, 0.76];

export function mountField(canvas) {
  const ctx = canvas.getContext("2d");
  const effects = [];
  const impacts = [];
  let confetti = [];
  let shakeUntil = 0;
  let bids = [];
  let asks = [];
  let buyShare = 0.5;
  let walls = { bid: 0.34, ask: 0.34 };
  let army = { buy: 6, sell: 6 };
  let beasts = emptyBeasts();
  let reduced = false;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let running = true;
  let celebrateUntil = 0;
  let celebrateSide = null;
  let omen = { illum: 0.5, fear: 0.15, ready: false };

  const resizeObserver = new ResizeObserver(() => resize());
  if (canvas.parentElement) resizeObserver.observe(canvas.parentElement);
  resize();
  requestAnimationFrame(frame);

  function resize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const nextW = Math.max(1, Math.floor(rect.width));
    const nextH = Math.max(1, Math.floor(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextW === width && nextH === height && nextDpr === dpr) return;
    width = nextW;
    height = nextH;
    dpr = nextDpr;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }

  function frame(now) {
    if (!running) return;
    if (width > 2 && height > 2) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(now);
    }
    requestAnimationFrame(frame);
  }

  function draw(now) {
    const w = width;
    const h = height;
    const scale = clamp(h / 480, 0.82, 1.4);
    const front = w * (0.4 + 0.2 * clamp(buyShare, 0, 1));
    const scene = {
      w,
      h,
      scale,
      front,
      now,
      reduced,
      effects,
      celebrate: celebrateSide && now < celebrateUntil ? celebrateSide : null,
      impacts,
      walls,
      army,
      beasts,
      omen,
    };
    const heavy = effects.some((effect) => effect.type === "bomb" || effect.type === "liq" || effect.type === "airdrop");
    const shake = !reduced && (now < shakeUntil || (scene.celebrate && heavy)) ? 5 * scale : 0;
    ctx.save();
    if (shake) ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
    ctx.clearRect(-20, -20, w + 40, h + 40);
    drawBackdrop(ctx, scene);
    drawDepthWash(ctx, scene, bids, asks);
    drawPalisade(ctx, scene);
    drawCastle(ctx, scene, "buy");
    drawCastle(ctx, scene, "sell");
    drawSiege(ctx, scene);
    drawTracks(ctx, scene);
    drawFront(ctx, scene);
    drawCrowd(ctx, scene);
    drawEffects(ctx, scene);
    if (!reduced) drawConfetti(ctx, scene, confetti);
    if (scene.celebrate) {
      const left = Math.max(0, (celebrateUntil - now) / 6000);
      ctx.save();
      ctx.globalAlpha = (reduced ? 0.12 : 0.28) * left;
      ctx.fillStyle = scene.celebrate === "buy" ? "#d6ff8a" : "#ffb088";
      ctx.fillRect(0, h * 0.34, w, h);
      if (!reduced) {
        ctx.globalAlpha = 0.55 * left;
        ctx.strokeStyle = scene.celebrate === "buy" ? "#f4ffb0" : "#ffe0c8";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(front, h * 0.62, (1 - left) * w * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (now >= celebrateUntil) {
      celebrateSide = null;
    }
    drawAtmosphere(ctx, scene);
    ctx.restore();
    drawCaptions(ctx, w);
  }

  return {
    setBook(nextBids, nextAsks) {
      bids = Array.isArray(nextBids) ? nextBids : [];
      asks = Array.isArray(nextAsks) ? nextAsks : [];
    },
    setShare(share) {
      if (Number.isFinite(share)) buyShare = share;
    },
    setWalls(next) {
      if (!next) return;
      walls = {
        bid: clamp(Number(next.bid) || 0.12, 0.12, 1),
        ask: clamp(Number(next.ask) || 0.12, 0.12, 1),
      };
    },
    setArmy(next) {
      if (!next) return;
      army = {
        buy: clamp(Math.round(Number(next.buy) || 4), 4, 46),
        sell: clamp(Math.round(Number(next.sell) || 4), 4, 46),
      };
    },
    setBeasts(next) {
      beasts = {
        buy: normalizeBeasts(next?.buy),
        sell: normalizeBeasts(next?.sell),
      };
    },
    setReduced(next) {
      reduced = Boolean(next);
      if (reduced) confetti = [];
    },
    setOmen(next) {
      if (!next || !next.ready) {
        omen = { illum: 0.5, fear: 0.15, ready: false };
        return;
      }
      omen = {
        illum: clamp(Number(next.illum) || 0, 0, 1),
        fear: clamp(Number(next.fear) || 0, 0, 1),
        ready: true,
      };
    },
    spawn(event) {
      const born = performance.now();
      const life =
        event.type === "airdrop" ? 1900 : event.type === "bomb" ? 1700 : event.type === "liq" ? 1600 : event.tier === "volley" ? 900 : 640;
      const lane = 0.12 + Math.random() * 0.76;
      effects.push({ ...event, born, life, lane });
      if (event.type === "bomb" || event.type === "liq" || event.type === "airdrop") {
        if (!reduced) shakeUntil = born + (event.type === "bomb" ? 520 : 280);
      } else {
        impacts.push({
          side: event.side === "buy" ? "sell" : "buy",
          lane,
          born,
          life: 520,
        });
      }
      const shotCount = effects.reduce((n, item) => n + (item.type === "bomb" || item.type === "airdrop" || item.type === "liq" ? 0 : 1), 0);
      if (shotCount > 70) {
        const oldest = effects.findIndex((item) => item.type !== "bomb" && item.type !== "airdrop" && item.type !== "liq");
        if (oldest >= 0) effects.splice(oldest, 1);
      }
      if (effects.length > 110) effects.splice(0, effects.length - 110);
      if (impacts.length > 40) impacts.splice(0, impacts.length - 40);
    },
    celebrate(side) {
      celebrateSide = side;
      celebrateUntil = performance.now() + 6000;
      if (!reduced) shakeUntil = performance.now() + 700;
      const now = performance.now();
      const burst = reduced ? 8 : 36;
      for (let i = 0; i < burst; i += 1) {
        confetti.push({
          side,
          born: now + i * 12,
          life: 1100 + Math.random() * 700,
          x: side === "buy" ? 0.28 + Math.random() * 0.4 : 0.32 + Math.random() * 0.4,
          drift: (Math.random() - 0.5) * 0.16,
        });
      }
    },
    clear() {
      effects.length = 0;
      impacts.length = 0;
      confetti = [];
      shakeUntil = 0;
      bids = [];
      asks = [];
      buyShare = 0.5;
      walls = { bid: 0.34, ask: 0.34 };
      army = { buy: 6, sell: 6 };
      beasts = emptyBeasts();
      celebrateSide = null;
      celebrateUntil = 0;
    },
    destroy() {
      running = false;
      resizeObserver.disconnect();
    },
  };
}

function drawBackdrop(ctx, scene) {
  const { w, h, front, omen, now, reduced } = scene;
  const fear = omen?.ready ? omen.fear : 0.15;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
  sky.addColorStop(0, mixHex("#2a3f68", "#4a2848", fear * 0.55));
  sky.addColorStop(0.48, mixHex("#d4895a", "#b85a48", fear * 0.45));
  sky.addColorStop(1, mixHex("#f2c48a", "#e08a62", fear * 0.25));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  drawStars(ctx, scene);
  drawClouds(ctx, scene);
  drawMoonDisc(ctx, scene);
  drawRidge(ctx, 0, w * 0.52, h * 0.34, h * 0.27, "#3e7a52", "#24563a");
  drawRidge(ctx, w * 0.46, w, h * 0.35, h * 0.28, "#a24a40", "#6a2e2c");
  drawRidge(ctx, 0, w * 0.58, h * 0.4, h * 0.33, "#4e8a58", "#2d6244");
  drawRidge(ctx, w * 0.42, w, h * 0.41, h * 0.33, "#c45a48", "#7a342e");
  drawDistantHost(ctx, scene);
  const dirt = ctx.createLinearGradient(0, h * 0.36, 0, h);
  dirt.addColorStop(0, "#8ea35a");
  dirt.addColorStop(0.28, "#c4a06a");
  dirt.addColorStop(0.62, "#8a6244");
  dirt.addColorStop(1, "#3a2c22");
  ctx.fillStyle = dirt;
  ctx.fillRect(0, h * 0.36, w, h);
  ctx.fillStyle = "rgba(64, 190, 110, 0.2)";
  ctx.fillRect(0, h * 0.36, front, h);
  ctx.fillStyle = "rgba(220, 72, 52, 0.16)";
  ctx.fillRect(front, h * 0.36, w - front, h);
  drawFurrows(ctx, scene);
  ctx.fillStyle = "rgba(90, 48, 28, 0.28)";
  ctx.beginPath();
  ctx.ellipse(front, h * 0.74, w * 0.1, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 220, 150, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.365);
  ctx.quadraticCurveTo(w * 0.5, h * 0.33, w, h * 0.37);
  ctx.stroke();
  void now;
  void reduced;
}

function drawStars(ctx, scene) {
  const { w, h, omen } = scene;
  const fear = omen?.ready ? omen.fear : 0.15;
  ctx.fillStyle = `rgba(255, 236, 210, ${0.25 + fear * 0.45})`;
  for (let i = 0; i < 28; i += 1) {
    const x = hash(i * 3.1) * w;
    const y = hash(i * 5.7) * h * 0.28;
    const size = 1 + hash(i * 9.2) * 1.6;
    ctx.fillRect(x, y, size, size);
  }
}

function drawClouds(ctx, scene) {
  const { w, h, now, reduced } = scene;
  const drift = reduced ? 20 : (now / 90) % (w + 260);
  ctx.fillStyle = "rgba(255, 236, 210, 0.16)";
  for (let i = 0; i < 5; i += 1) {
    const x = ((i * 240 + 40 - drift) % (w + 280) + (w + 280)) % (w + 280) - 140;
    const y = h * (0.05 + (i % 3) * 0.045);
    ctx.beginPath();
    ctx.ellipse(x, y, 78 + i * 10, 11 + (i % 2) * 3, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 36, y + 3, 48, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMoonDisc(ctx, scene) {
  const { w, h, scale, omen } = scene;
  const illum = omen?.ready ? clamp(omen.illum, 0, 1) : 0.5;
  const fear = omen?.ready ? clamp(omen.fear, 0, 1) : 0.15;
  const r = 34 * scale;
  const x = w * 0.5;
  const y = h * 0.13;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = omen?.ready ? 1 : 0.4;
  const warm = fear > 0.72 ? "176, 64, 42" : "255, 228, 180";
  const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 3.1);
  glow.addColorStop(0, `rgba(${warm}, ${0.12 + illum * 0.28})`);
  glow.addColorStop(1, `rgba(${warm}, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = fear > 0.8 ? "#160e10" : "#141820";
  ctx.fill();
  if (illum > 0.03) {
    ctx.fillStyle = fear > 0.72 ? "#d2b0a0" : "#f4efe2";
    ctx.beginPath();
    if (illum >= 0.98) {
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    } else {
      ctx.arc(0, 0, r * 0.96, -Math.PI / 2, Math.PI / 2, false);
      const sweep = illum * 2 - 1;
      const rx = Math.max(r * 0.04, Math.abs(sweep) * r * 0.96);
      ctx.ellipse(0, 0, rx, r * 0.96, 0, Math.PI / 2, -Math.PI / 2, sweep < 0);
    }
    ctx.fill();
  }
  ctx.globalAlpha *= 0.22;
  ctx.fillStyle = "#b7aa90";
  ctx.beginPath();
  ctx.ellipse(r * 0.12, -r * 0.08, r * 0.14, r * 0.1, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = omen?.ready ? 0.85 : 0.35;
  ctx.strokeStyle = fear > 0.72 ? "rgba(176, 48, 36, 0.9)" : "rgba(255, 244, 220, 0.45)";
  ctx.lineWidth = fear > 0.72 ? Math.max(2, r * 0.07) : 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawRidge(ctx, x0, x1, crest, dip, light, shade) {
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(x0, crest + 28);
  ctx.quadraticCurveTo((x0 + x1) / 2, dip, x1, crest + 18);
  ctx.lineTo(x1, crest + 70);
  ctx.lineTo(x0, crest + 70);
  ctx.fill();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(x0, crest + 18);
  ctx.quadraticCurveTo((x0 + x1) / 2, dip + 16, x1, crest + 8);
  ctx.lineTo(x1, crest + 36);
  ctx.lineTo(x0, crest + 36);
  ctx.fill();
}

function drawDistantHost(ctx, scene) {
  const { w, h, scale } = scene;
  for (const side of ["buy", "sell"]) {
    const buy = side === "buy";
    const troops = buy ? scene.army?.buy ?? 4 : scene.army?.sell ?? 4;
    const count = clamp(4 + Math.round(troops / 3), 4, 18);
    for (let i = 0; i < count; i += 1) {
      const col = i % 9;
      const row = Math.floor(i / 9);
      const x = buy ? w * (0.02 + col * 0.026) : w * (0.98 - col * 0.026);
      const y = h * (0.29 + row * 0.02) + hash(i + (buy ? 4 : 80)) * 6;
      const spear = (16 + row * 6 + hash(i + 2) * 10) * scale;
      ctx.strokeStyle = buy ? "rgba(186, 214, 170, 0.55)" : "rgba(214, 160, 140, 0.5)";
      ctx.lineWidth = Math.max(1, scale);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (buy ? 7 : -7) * scale, y - spear);
      ctx.stroke();
      ctx.fillStyle = buy ? "rgba(28, 58, 40, 0.9)" : "rgba(74, 28, 24, 0.9)";
      ctx.fillRect(x - 2 * scale, y - 7 * scale, 4 * scale, 8 * scale);
      if (i % 7 === 0) {
        ctx.fillStyle = buy ? "#2f8f4e" : "#a33b32";
        ctx.beginPath();
        ctx.moveTo(x, y - spear);
        ctx.lineTo(x + (buy ? 8 : -8) * scale, y - spear + 4 * scale);
        ctx.lineTo(x, y - spear + 7 * scale);
        ctx.fill();
      }
    }
  }
}

function drawFurrows(ctx, scene) {
  const { w, h } = scene;
  ctx.strokeStyle = "rgba(24, 18, 12, 0.22)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i += 1) {
    const y = h * (0.55 + hash(i + 20) * 0.3);
    const x = w * (0.28 + hash(i + 23) * 0.44);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 28 + hash(i + 24) * 40, y + (hash(i + 25) - 0.5) * 6);
    ctx.stroke();
  }
  for (let i = 0; i < 18; i += 1) {
    const x = hash(i + 40) * w;
    const y = h * (0.5 + hash(i + 41) * 0.42);
    ctx.fillStyle = "rgba(28, 22, 16, 0.45)";
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + hash(i + 42) * 7, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPalisade(ctx, scene) {
  const { w, h, scale } = scene;
  for (const side of ["buy", "sell"]) {
    const buy = side === "buy";
    for (let i = 0; i < 4; i += 1) {
      const x = buy ? w * (0.03 + i * 0.035) : w * (0.97 - i * 0.035);
      const foot = h * (0.7 + (i % 2) * 0.06);
      ctx.fillStyle = "#6b5438";
      ctx.fillRect(x - 1.2 * scale, foot - 26 * scale, 2.4 * scale, 26 * scale);
      ctx.fillStyle = buy ? "#f6e27a" : "#f4f1e6";
      ctx.beginPath();
      ctx.moveTo(x, foot - 26 * scale);
      ctx.lineTo(x + (buy ? 10 : -10) * scale, foot - 20 * scale);
      ctx.lineTo(x, foot - 16 * scale);
      ctx.fill();
    }
  }
}

function drawSiege(ctx, scene) {
  drawBrazier(ctx, scene.w * 0.2, scene.h * 0.8, scene, "#ffb15a");
  drawBrazier(ctx, scene.w * 0.8, scene.h * 0.8, scene, "#ff7a42");
}

function drawBrazier(ctx, x, y, scene, color) {
  const { scale, now, reduced } = scene;
  const s = scale;
  const flicker = reduced ? 0.7 : 0.45 + Math.abs(Math.sin(now / 140 + x)) * 0.55;
  ctx.save();
  ctx.fillStyle = "#2a2118";
  ctx.fillRect(x - 7 * s, y, 14 * s, 5 * s);
  ctx.fillStyle = "#5a4030";
  ctx.fillRect(x - 5 * s, y - 4 * s, 10 * s, 5 * s);
  ctx.globalAlpha = 0.35 + flicker * 0.4;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y - (8 + flicker * 6) * s, 4.5 * s, (7 + flicker * 5) * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = "#fff1c4";
  ctx.beginPath();
  ctx.ellipse(x, y - 6 * s, 2 * s, 3 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAtmosphere(ctx, scene) {
  const { w, h, omen, front } = scene;
  const illum = omen?.ready ? omen.illum : 0.4;
  const fear = omen?.ready ? omen.fear : 0.15;
  const moon = ctx.createRadialGradient(w * 0.5, h * 0.12, 10, w * 0.5, h * 0.2, w * 0.48);
  moon.addColorStop(0, `rgba(255, 236, 200, ${0.04 + illum * 0.08})`);
  moon.addColorStop(1, "rgba(255, 236, 200, 0)");
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, w, h);
  const left = ctx.createRadialGradient(w * 0.12, h * 0.72, 8, w * 0.12, h * 0.72, w * 0.28);
  left.addColorStop(0, "rgba(120, 230, 150, 0.22)");
  left.addColorStop(1, "rgba(120, 190, 110, 0)");
  ctx.fillStyle = left;
  ctx.fillRect(0, h * 0.4, front, h);
  const right = ctx.createRadialGradient(w * 0.88, h * 0.72, 8, w * 0.88, h * 0.72, w * 0.28);
  right.addColorStop(0, `rgba(255, 90, 60, ${0.14 + fear * 0.06})`);
  right.addColorStop(1, "rgba(190, 70, 40, 0)");
  ctx.fillStyle = right;
  ctx.fillRect(front, h * 0.4, w, h);
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.2, w * 0.5, h * 0.6, w * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(20, 16, 28, 0.16)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function mixHex(a, b, t) {
  const amount = clamp(t, 0, 1);
  const left = hexToRgb(a);
  const right = hexToRgb(b);
  const mix = left.map((channel, index) => Math.round(channel + (right[index] - channel) * amount));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawDepthWash(ctx, scene, bids, asks) {
  const bid = bookSum(bids);
  const ask = bookSum(asks);
  const max = Math.max(bid, ask, 1);
  const { w, h } = scene;
  const y = h * 0.9;
  ctx.fillStyle = `rgba(170, 245, 210, ${0.35 + 0.4 * (bid / max)})`;
  ctx.fillRect(w * 0.04, y, w * 0.22 * (0.45 + bid / max), 6);
  ctx.fillStyle = `rgba(255, 150, 110, ${0.35 + 0.4 * (ask / max)})`;
  const askW = w * 0.22 * (0.45 + ask / max);
  ctx.fillRect(w * 0.96 - askW, y, askW, 6);
}

function drawTracks(ctx, scene) {
  const { w, h, front, scale } = scene;
  ctx.strokeStyle = "rgba(18, 14, 10, 0.4)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = 0; i < 10; i += 1) {
    const y = h * (0.5 + hash(i + 70) * 0.38);
    const x = i % 2 === 0 ? front - w * (0.08 + hash(i + 71) * 0.18) : front + w * (0.08 + hash(i + 72) * 0.18);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (i % 2 ? 18 : -18) * scale, y + 3);
    ctx.stroke();
  }
}

function drawCastle(ctx, scene, side) {
  const buy = side === "buy";
  const { w, h, scale, now, reduced } = scene;
  const s = scale;
  const x = buy ? Math.max(78 * s, w * 0.1) : Math.min(w - 78 * s, w * 0.9);
  const foot = h * 0.9;
  const wall = buy ? "#f4ead2" : "#6a463c";
  const wallDeep = buy ? "#e2d2a8" : "#3e2a26";
  const roof = buy ? "#1f8a52" : "#241816";
  const roofLite = buy ? "#8ee0c0" : "#a33b32";
  const pulse = reduced ? 0.75 : 0.55 + Math.abs(Math.sin(now / 380)) * 0.45;
  ctx.save();
  ctx.translate(x, foot);
  ctx.fillStyle = "rgba(40, 24, 12, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 4 * s, 70 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = wallDeep;
  ctx.fillRect(-70 * s, -28 * s, 140 * s, 32 * s);
  ctx.fillStyle = wall;
  ctx.fillRect(-62 * s, -78 * s, 124 * s, 54 * s);
  ctx.fillStyle = wallDeep;
  ctx.fillRect(-74 * s, -118 * s, 34 * s, 118 * s);
  ctx.fillRect(40 * s, -118 * s, 34 * s, 118 * s);
  ctx.fillStyle = wall;
  ctx.fillRect(-28 * s, -156 * s, 56 * s, 156 * s);
  ctx.fillStyle = buy ? "#6b3a28" : "#1a120e";
  roundRect(ctx, -14 * s, -46 * s, 28 * s, 46 * s, 12 * s);
  ctx.fill();
  if (!buy) {
    ctx.fillStyle = "#f6e27a";
    ctx.fillRect(-6 * s, -34 * s, 12 * s, 16 * s);
    ctx.fillStyle = "#c44738";
    ctx.fillRect(-4 * s, -31 * s, 8 * s, 2 * s);
  } else {
    ctx.strokeStyle = "#1a120e";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -28 * s, 7 * s, 0, Math.PI * 2);
    ctx.moveTo(0, -35 * s);
    ctx.lineTo(0, -21 * s);
    ctx.moveTo(-7 * s, -28 * s);
    ctx.lineTo(7 * s, -28 * s);
    ctx.stroke();
  }
  function eave(cx, cy, hw, rise, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy);
    ctx.quadraticCurveTo(cx - hw * 1.08, cy - rise * 0.2, cx - hw * 0.15, cy - rise);
    ctx.quadraticCurveTo(cx + hw * 1.08, cy - rise * 0.2, cx + hw, cy);
    ctx.lineTo(cx + hw * 0.72, cy + rise * 0.28);
    ctx.lineTo(cx - hw * 0.72, cy + rise * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 236, 180, 0.35)";
    ctx.fillRect(cx - hw * 0.7, cy + rise * 0.05, hw * 1.4, 2);
    ctx.strokeStyle = "rgba(20, 16, 10, 0.28)";
    ctx.lineWidth = 1;
    for (let tile = -3; tile <= 3; tile += 1) {
      ctx.beginPath();
      ctx.moveTo(cx + tile * hw * 0.22, cy - rise * 0.15);
      ctx.lineTo(cx + tile * hw * 0.16, cy + rise * 0.2);
      ctx.stroke();
    }
  }
  eave(-57 * s, -118 * s, 26 * s, 18 * s, roof);
  eave(57 * s, -118 * s, 26 * s, 18 * s, roof);
  eave(0, -156 * s, 40 * s, 26 * s, roof);
  eave(0, -178 * s, 24 * s, 18 * s, roofLite);
  ctx.fillStyle = roofLite;
  ctx.beginPath();
  ctx.moveTo(0, -196 * s);
  ctx.lineTo(6 * s, -178 * s);
  ctx.lineTo(-6 * s, -178 * s);
  ctx.fill();
  ctx.fillStyle = buy ? "#f6e27a" : "#f4f1e6";
  ctx.fillRect(-16 * s, -168 * s, 32 * s, 10 * s);
  ctx.fillStyle = "#1a120e";
  ctx.font = `${Math.max(9, 8 * s)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(buy ? "道观" : "义庄", 0, -160 * s);
  if (!buy) {
    ctx.fillStyle = "#c44738";
    ctx.beginPath();
    ctx.ellipse(-48 * s, -96 * s, 5 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(48 * s, -96 * s, 5 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#ffb15a";
    ctx.beginPath();
    ctx.ellipse(-48 * s, -98 * s, 2 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(48 * s, -98 * s, 2 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#4a342c";
    ctx.fillRect(36 * s, -22 * s, 22 * s, 12 * s);
    ctx.fillStyle = "#2a1c18";
    ctx.beginPath();
    ctx.moveTo(34 * s, -22 * s);
    ctx.lineTo(60 * s, -22 * s);
    ctx.lineTo(47 * s, -30 * s);
    ctx.fill();
  } else {
    ctx.globalAlpha = pulse * 0.45;
    ctx.fillStyle = "#fff6c8";
    ctx.beginPath();
    ctx.arc(0, -92 * s, 10 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawFront(ctx, scene) {
  const { h, w, front, now, reduced } = scene;
  ctx.strokeStyle = "rgba(90, 70, 48, 0.9)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  let y = h * 0.38;
  ctx.moveTo(front - 6, y);
  while (y < h * 0.9) {
    y += 16;
    ctx.lineTo(front + (Math.floor(y / 16) % 2 ? 8 : -8), y);
  }
  ctx.stroke();
  ctx.strokeStyle = "#cbb892";
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const sy = h * (0.42 + i * 0.09);
    ctx.beginPath();
    ctx.moveTo(front - 10, sy);
    ctx.lineTo(front + 4, sy - 12);
    ctx.moveTo(front + 10, sy);
    ctx.lineTo(front - 4, sy - 12);
    ctx.stroke();
  }
  const drift = reduced ? 0 : Math.sin(now / 700) * 6;
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = `rgba(62, 56, 50, ${0.22 + i * 0.05})`;
    ctx.beginPath();
    ctx.ellipse(front + drift * (i % 2 ? 1 : -1), h * (0.32 + i * 0.035), 16 + i * 10, 7 + i, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 7; i += 1) {
    const sy = h * (0.5 + i * 0.05);
    ctx.strokeStyle = "rgba(40, 28, 18, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(front - 18, sy);
    ctx.lineTo(front - 4, sy - 16);
    ctx.moveTo(front + 18, sy);
    ctx.lineTo(front + 4, sy - 16);
    ctx.stroke();
  }
  ctx.fillStyle = buyShield(true);
  ctx.beginPath();
  ctx.ellipse(front - 26, h * 0.78, 8, 11, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = buyShield(false);
  ctx.beginPath();
  ctx.ellipse(front + 28, h * 0.8, 8, 11, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d7c49a";
  ctx.beginPath();
  ctx.moveTo(front, h * 0.34);
  ctx.lineTo(front + 18, h * 0.4);
  ctx.lineTo(front, h * 0.46);
  ctx.fill();
  ctx.strokeStyle = "#8a6840";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(front, h * 0.46);
  ctx.lineTo(front, h * 0.62);
  ctx.stroke();
  void w;
}

function buyShield(buy) {
  return buy ? "#245c38" : "#8a342c";
}

function drawWalls(ctx, scene) {
  const { w, h, scale } = scene;
  drawCourse(w * 0.11, true);
  drawCourse(w * 0.89, false);
  function drawCourse(anchor, buy) {
    const thick = 26 * scale;
    const top = h * 0.4;
    const courses = 8;
    const step = (h * 0.46) / courses;
    for (let i = 0; i < courses; i += 1) {
      const inset = (i % 2) * 4 * scale;
      const x = buy ? anchor : anchor - thick + inset;
      const width = Math.max(10, thick - inset);
      const y = top + i * step;
      const brick = Math.max(8, 12 * scale);
      const count = Math.max(1, Math.floor(width / brick));
      for (let b = 0; b < count; b += 1) {
        const shift = i % 2 ? brick * 0.45 : 0;
        const bx = x + b * brick + shift;
        if (bx > x + width - 4) continue;
        const shade = (b + i) % 2;
        ctx.fillStyle = buy ? (shade ? "#1f6a40" : "#3f8f55") : (shade ? "#8d342c" : "#c85a42");
        ctx.fillRect(bx, y + 1, Math.min(brick - 2, x + width - bx), step - 3);
      }
    }
    const lip = top - 11 * scale;
    const merlons = Math.max(3, Math.round(thick / (12 * scale)));
    for (let i = 0; i < merlons; i += 1) {
      const tooth = buy ? anchor + i * (thick / merlons) : anchor - thick + i * (thick / merlons);
      ctx.fillStyle = buy ? "#163c28" : "#4a201c";
      ctx.fillRect(tooth, lip, Math.max(5, thick / merlons - 3 * scale), 12 * scale);
    }
  }
}

function fightMotion(now, index, reduced) {
  if (reduced) return { surge: 0.42 + (index % 5) * 0.08, strike: index % 3 === 0 ? 0.8 : 0.15, bob: 0 };
  const t = ((now / 980) + index * 0.41) % 1;
  let surge = 0;
  let strike = 0;
  if (t < 0.4) {
    const u = t / 0.4;
    surge = u * u;
  } else if (t < 0.58) {
    surge = 1;
    strike = (t - 0.4) / 0.18;
  } else {
    const u = (t - 0.58) / 0.42;
    surge = 1 - u;
    strike = Math.max(0, 1 - u * 2.2);
  }
  return { surge, strike, bob: Math.sin(t * Math.PI * 2) };
}

function drawCrowd(ctx, scene) {
  const { h, w, now, reduced, scale, front } = scene;
  for (const side of ["buy", "sell"]) drawDragons(ctx, scene, side);
  const fighters = [];
  for (const side of ["buy", "sell"]) {
    const count = side === "buy" ? scene.army?.buy ?? 8 : scene.army?.sell ?? 8;
    const buy = side === "buy";
    const dir = buy ? 1 : -1;
    const bulk = count > 28 ? 0.7 : count > 14 ? 0.86 : 1;
    for (let i = 0; i < count; i += 1) {
      const seed = (buy ? 17 : 91) + i * 13;
      const lane = hash(seed + 1);
      const motion = fightMotion(now, seed, reduced);
      const mix = Math.pow(hash(seed), 0.45);
      const own = buy ? 0.07 : 0.93;
      const melee = 0.36 + hash(seed + 5) * 0.28;
      const home = w * (own * (1 - mix) + melee * mix);
      const reach = (18 + hash(seed + 2) * 54) * scale;
      const celebrate = scene.celebrate === side ? 24 * scale : 0;
      const x = home + dir * (motion.surge * reach + celebrate);
      const clamped = Math.max(w * 0.04, Math.min(w * 0.96, x));
      const foot = h * (0.4 + lane * 0.5) + (hash(seed + 3) - 0.5) * 36 + motion.bob * 4 * scale;
      const crossed = buy ? clamped > front - 10 : clamped < front + 10;
      const poseBase = poseFor(scene, side, Math.floor(lane * 4), "melee", crossed ? 2 : 0);
      const pose = poseBase === "fall" ? "fall" : motion.strike > 0.35 ? "aim" : poseBase === "cheer" ? "cheer" : "idle";
      fighters.push({
        side,
        x: clamped,
        foot,
        pose,
        scale: scale * bulk * (0.82 + hash(seed + 4) * 0.38),
        phase: now / 140 + seed,
        hop: buy || reduced ? 0 : Math.abs(Math.sin(now / 210 + seed)) * 11 * scale,
        order: foot + (crossed ? 40 : 0),
        reduced,
      });
    }
  }
  fighters.sort((a, b) => a.order - b.order);
  for (const fighter of fighters) {
    drawPerson(ctx, fighter.x, fighter.foot, fighter);
  }
  for (const side of ["buy", "sell"]) {
    drawGiants(ctx, scene, side);
    drawCannons(ctx, scene, side);
  }
}

function emptyBeasts() {
  return {
    buy: { giants: [], cannons: [], dragons: [] },
    sell: { giants: [], cannons: [], dragons: [] },
  };
}

function normalizeBeasts(pack) {
  const take = (list, max) => (Array.isArray(list) ? list.filter((n) => n > 0).slice(0, max) : []);
  return {
    giants: take(pack?.giants, 3),
    cannons: take(pack?.cannons, 2),
    dragons: take(pack?.dragons, 1),
  };
}

function drawDragons(ctx, scene, side) {
  const pack = side === "buy" ? scene.beasts?.buy : scene.beasts?.sell;
  if (!pack?.dragons?.length) return;
  const buy = side === "buy";
  const { w, h, scale, now, reduced } = scene;
  const swoop = reduced ? 0 : Math.sin(now / 640) * w * 0.07;
  const x = (buy ? w * 0.28 : w * 0.72) + (buy ? 1 : -1) * swoop;
  const y = h * (0.16 + (reduced ? 0.02 : Math.abs(Math.sin(now / 520)) * 0.06));
  const s = scale;
  const face = buy ? 1 : -1;
  const flap = reduced ? 0 : Math.sin(now / 260) * 8 * s;
  const body = buy ? "#e7c56a" : "#6d8a78";
  const wing = buy ? "#fff1b8" : "#d7e0d4";
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-face * 28 * s, 10 * s);
  ctx.quadraticCurveTo(-face * 8 * s, 16 * s, face * 6 * s, 4 * s);
  ctx.quadraticCurveTo(face * 16 * s, -2 * s, face * 28 * s, -6 * s);
  ctx.quadraticCurveTo(face * 10 * s, 2 * s, -face * 6 * s, 2 * s);
  ctx.quadraticCurveTo(-face * 18 * s, 4 * s, -face * 28 * s, 10 * s);
  ctx.fill();
  ctx.strokeStyle = "#f0d090";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-face * 16 * s, 6 * s);
  ctx.lineTo(-face * 10 * s, 2 * s);
  ctx.moveTo(-face * 4 * s, 4 * s);
  ctx.lineTo(face * 2 * s, 0);
  ctx.moveTo(face * 10 * s, 0);
  ctx.lineTo(face * 16 * s, -4 * s);
  ctx.stroke();
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-face * 4 * s, 0);
  ctx.lineTo(-face * 22 * s, -22 * s + flap);
  ctx.lineTo(face * 4 * s, -4 * s);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(face * 8 * s, -2 * s);
  ctx.lineTo(face * 6 * s, -24 * s - flap);
  ctx.lineTo(face * 24 * s, -6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = body;
  ctx.stroke();
  ctx.fillStyle = "#f6e2b0";
  ctx.beginPath();
  ctx.moveTo(face * 26 * s, -8 * s);
  ctx.lineTo(face * 40 * s, -12 * s);
  ctx.lineTo(face * 34 * s, -2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = buy ? "#7dffc3" : "#ff8f78";
  ctx.beginPath();
  ctx.moveTo(face * 32 * s, -14 * s);
  ctx.lineTo(face * 36 * s, -24 * s);
  ctx.lineTo(face * 30 * s, -12 * s);
  ctx.fill();
  ctx.fillStyle = "#1a140c";
  ctx.fillRect(face * 33 * s, -10 * s, 2 * s, 2 * s);
  ctx.fillStyle = buy ? "rgba(255, 236, 140, 0.92)" : "rgba(120, 255, 170, 0.75)";
  ctx.beginPath();
  ctx.moveTo(face * 40 * s, -8 * s);
  ctx.lineTo(face * 62 * s, -16 * s);
  ctx.lineTo(face * 54 * s, -4 * s);
  ctx.lineTo(face * 40 * s, -2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  paintLabel(ctx, "火龙", x, y - 30 * s);
}

function drawGiants(ctx, scene, side) {
  const pack = side === "buy" ? scene.beasts?.buy : scene.beasts?.sell;
  const list = pack?.giants || [];
  if (!list.length) return;
  const buy = side === "buy";
  const { w, h, scale, now, reduced } = scene;
  list.forEach((usd, index) => {
    const motion = fightMotion(now, 40 + index * 9, reduced);
    const dir = buy ? 1 : -1;
    const home = buy ? w * (0.16 + index * 0.06) : w * (0.84 - index * 0.06);
    const x = home + dir * motion.surge * w * (0.18 + index * 0.04);
    const foot = h * (0.46 + hash(index + 8) * 0.36) + motion.bob * 4 * scale;
    drawPerson(ctx, x, foot, {
      side,
      kind: "shield",
      scale: scale * (1.85 + index * 0.12),
      phase: now / 180 + index,
      pose: motion.strike > 0.3 ? "aim" : "idle",
      hop: buy || reduced ? 0 : Math.abs(Math.sin(now / 210 + index)) * 12 * scale,
      crest: 1.45,
      reduced,
    });
    if (buy) {
      ctx.save();
      ctx.globalAlpha = reduced ? 0.45 : 0.35 + Math.abs(Math.sin(now / 300 + index)) * 0.35;
      ctx.strokeStyle = "#f6e27a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, foot - 36 * scale, 22 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    paintLabel(ctx, "巨人", x, foot - 78 * scale);
    void usd;
  });
}

function drawCannons(ctx, scene, side) {
  const pack = side === "buy" ? scene.beasts?.buy : scene.beasts?.sell;
  const list = pack?.cannons || [];
  if (!list.length) return;
  const buy = side === "buy";
  const { w, h, scale, now, reduced } = scene;
  list.forEach((usd, index) => {
    const x = buy ? w * (0.14 + index * 0.04) : w * (0.86 - index * 0.04);
    const y = h * (0.66 + index * 0.12);
    const s = scale * 1.15;
    const face = buy ? 1 : -1;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(40, 24, 12, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 10 * s, 18 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5a4030";
    ctx.beginPath();
    ctx.arc(-8 * s, 6 * s, 5 * s, 0, Math.PI * 2);
    ctx.arc(10 * s, 6 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    if (buy) {
      ctx.fillStyle = "#c9a15a";
      roundRect(ctx, -6 * s, -8 * s, 30 * s, 10 * s, 3 * s);
      ctx.fill();
      ctx.strokeStyle = "#f6e2b0";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#f6e27a";
      ctx.fillRect(8 * s, -14 * s, 8 * s, 6 * s);
      ctx.fillStyle = "#c44738";
      ctx.fillRect(11 * s, -13 * s, 2 * s, 4 * s);
      ctx.globalAlpha = reduced ? 0.7 : 0.45 + Math.abs(Math.sin(now / 160 + index)) * 0.4;
      ctx.fillStyle = "#fff6c8";
      ctx.beginPath();
      ctx.moveTo(face * 24 * s, -4 * s);
      ctx.lineTo(face * 36 * s, -10 * s);
      ctx.lineTo(face * 30 * s, 2 * s);
      ctx.fill();
    } else {
      ctx.fillStyle = "#4a342c";
      ctx.beginPath();
      ctx.moveTo(-16 * s, -2 * s);
      ctx.lineTo(18 * s, -8 * s);
      ctx.lineTo(22 * s, 4 * s);
      ctx.lineTo(-12 * s, 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#2a1c18";
      ctx.beginPath();
      ctx.moveTo(-16 * s, -2 * s);
      ctx.lineTo(18 * s, -8 * s);
      ctx.lineTo(14 * s, -14 * s);
      ctx.lineTo(-18 * s, -8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f6e27a";
      ctx.fillRect(0, -12 * s, 8 * s, 6 * s);
      ctx.globalAlpha = reduced ? 0.7 : 0.5 + Math.abs(Math.sin(now / 180 + index)) * 0.4;
      ctx.fillStyle = "#7dffc3";
      ctx.beginPath();
      ctx.moveTo(face * 20 * s, -4 * s);
      ctx.lineTo(face * 34 * s, -12 * s);
      ctx.lineTo(face * 28 * s, 2 * s);
      ctx.fill();
    }
    ctx.restore();
    paintLabel(ctx, "火炮", x, y - 26 * s);
    void usd;
  });
}

function clashX(scene, side, rank, ranks) {
  const { w, front, scale } = scene;
  const pad = 10 * scale;
  if (rank === ranks - 1) {
    return side === "buy" ? front - pad : front + pad;
  }
  const t = rank / Math.max(1, ranks - 1);
  if (side === "buy") {
    const a = w * 0.16;
    const b = front - 18 * scale;
    return a + (b - a) * (0.15 + t * 0.8);
  }
  const b = w * 0.84;
  const a = front + 18 * scale;
  return b - (b - a) * (0.15 + t * 0.8);
}

function drawEffects(ctx, scene) {
  const { now, effects, h, w, front, scale, reduced } = scene;
  for (let i = effects.length - 1; i >= 0; i -= 1) {
    const effect = effects[i];
    const raw = (now - effect.born) / effect.life;
    if (raw >= 1) {
      effects.splice(i, 1);
      continue;
    }
    const lane = laneOf(effect.lane);
    const y = h * LANES[lane] - 16 * scale;
    ctx.save();
    ctx.globalAlpha = reduced ? 1 - raw : 1;
    if (effect.type === "bomb") drawBomb(ctx, effect, raw, scene, y);
    else if (effect.type === "airdrop") drawAirdrop(ctx, effect, raw, scene);
    else if (effect.type === "liq") drawLiquidation(ctx, effect, raw, scene, y);
    else drawShot(ctx, effect, raw, w, y, front, scale, reduced);
    ctx.restore();
  }
}

function drawConfetti(ctx, scene, bits) {
  const { now, w, h } = scene;
  for (let i = bits.length - 1; i >= 0; i -= 1) {
    const bit = bits[i];
    const raw = (now - bit.born) / bit.life;
    if (raw >= 1) {
      bits.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = 1 - raw;
    ctx.fillStyle = bit.side === "buy" ? "#d6ff9a" : "#ffd0b8";
    ctx.fillRect(w * (bit.x + bit.drift * raw), h * (0.2 + raw * 0.45), 6, 3);
    ctx.restore();
  }
}

function drawCaptions(ctx, w) {
  ctx.font = '700 13px "WenQuanYi Micro Hei", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText("多军 · 道士", 13, 22);
  ctx.fillText("道观", 13, 40);
  ctx.fillStyle = "#e7ffd2";
  ctx.fillText("多军 · 道士", 12, 21);
  ctx.fillStyle = "#b6e38a";
  ctx.fillText("道观", 12, 39);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText("空军 · 僵尸", w - 11, 22);
  ctx.fillText("义庄", w - 11, 40);
  ctx.fillStyle = "#ffe4d8";
  ctx.fillText("空军 · 僵尸", w - 12, 21);
  ctx.fillStyle = "#ffb199";
  ctx.fillText("义庄", w - 12, 39);
  ctx.textAlign = "left";
}

const SPRITE_W = 120;
const SPRITE_H = 156;
let fighterSheets = null;

function paintSheet(draw) {
  const canvas = document.createElement("canvas");
  const ratio = 2;
  canvas.width = SPRITE_W * ratio;
  canvas.height = SPRITE_H * ratio;
  const pen = canvas.getContext("2d");
  pen.scale(ratio, ratio);
  pen.translate(46, SPRITE_H - 10);
  draw(pen);
  return canvas;
}

function fighterSheetsNow() {
  if (fighterSheets) return fighterSheets;
  fighterSheets = {
    taoist: {
      walk: [0, 1, 2, 3].map((frame) => paintSheet((pen) => paintTaoist(pen, frame, "walk"))),
      strike: paintSheet((pen) => paintTaoist(pen, 1, "strike")),
      fall: paintSheet((pen) => paintTaoist(pen, 0, "fall")),
    },
    zombie: {
      hop: [0, 1].map((frame) => paintSheet((pen) => paintZombie(pen, frame, false))),
      fall: paintSheet((pen) => paintZombie(pen, 0, true)),
    },
  };
  return fighterSheets;
}

function limb(pen, x1, y1, x2, y2, radius, color) {
  pen.strokeStyle = color;
  pen.lineWidth = radius * 2;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.beginPath();
  pen.moveTo(x1, y1);
  pen.lineTo(x2, y2);
  pen.stroke();
}

function shoe(pen, x, y) {
  pen.fillStyle = "#f4f1ea";
  pen.fillRect(x - 3, y - 7, 8, 5);
  pen.fillStyle = "#161616";
  pen.beginPath();
  pen.ellipse(x + 2, y - 2, 7, 3.2, 0, 0, Math.PI * 2);
  pen.fill();
}

function paintTaoist(pen, frame, pose) {
  const swing = [10, 2, -8, 2][frame];
  const lift = pose === "fall" ? 0 : frame % 2 === 0 ? -4 : 0;
  const skin = "#e7b89a";
  limb(pen, 2, -52, 8 + swing, -28 + lift, 4.2, "#c9844a");
  limb(pen, 8 + swing, -28 + lift, 12 + swing, -2, 3.6, "#c9844a");
  shoe(pen, 10 + swing, 0);
  limb(pen, -4, -52, -10 - swing, -26, 4.2, "#b8743e");
  limb(pen, -10 - swing, -26, -14 - swing, -2, 3.6, "#b8743e");
  shoe(pen, -14 - swing, 0);
  pen.fillStyle = "#d7a23a";
  pen.beginPath();
  pen.moveTo(-16, -86);
  pen.lineTo(16, -86);
  pen.quadraticCurveTo(22, -40, 20, -8);
  pen.lineTo(-20, -8);
  pen.quadraticCurveTo(-22, -40, -16, -86);
  pen.closePath();
  pen.fill();
  pen.fillStyle = "#f3d48a";
  pen.beginPath();
  pen.moveTo(-6, -84);
  pen.lineTo(8, -84);
  pen.lineTo(4, -10);
  pen.lineTo(-4, -10);
  pen.closePath();
  pen.fill();
  pen.fillStyle = "#f7f4ee";
  pen.beginPath();
  pen.moveTo(-7, -86);
  pen.lineTo(7, -86);
  pen.lineTo(0, -70);
  pen.closePath();
  pen.fill();
  pen.fillStyle = "#e7b84a";
  pen.beginPath();
  pen.ellipse(-18, -74, 8, 5, -0.5, 0, Math.PI * 2);
  pen.ellipse(18, -72, 8, 5, 0.4, 0, Math.PI * 2);
  pen.fill();
  const thrust = pose === "strike";
  limb(pen, 12, -78, thrust ? 28 : 18, thrust ? -70 : -64 + swing * 0.3, 3.4, skin);
  const hx = thrust ? 30 : 20;
  const hy = thrust ? -68 : -60 + swing * 0.3;
  pen.fillStyle = "#6b3a22";
  pen.save();
  pen.translate(hx, hy);
  pen.rotate(thrust ? -0.15 : -0.9);
  pen.fillRect(0, -3, thrust ? 36 : 28, 6);
  pen.fillStyle = "#f0d090";
  pen.fillRect(-2, -5, 6, 10);
  pen.fillStyle = "#c44738";
  pen.beginPath();
  pen.arc(thrust ? 34 : 26, 0, 3, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
  limb(pen, -12, -76, -20, -62, 3.2, skin);
  pen.fillStyle = "#fff4c2";
  pen.fillRect(-26, -70, 8, 12);
  pen.fillStyle = "#c44738";
  pen.fillRect(-23.5, -67, 3, 7);
  if (thrust) {
    pen.globalAlpha = 0.35;
    pen.fillStyle = "#fff6c8";
    pen.beginPath();
    pen.arc(hx + 16, hy, 12, 0, Math.PI * 2);
    pen.fill();
    pen.globalAlpha = 1;
  }
  pen.fillStyle = skin;
  pen.beginPath();
  pen.ellipse(0, -98, 12, 13, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#5a3a28";
  pen.beginPath();
  pen.ellipse(0, -90, 5, 2.2, 0, 0, Math.PI);
  pen.fill();
  pen.fillStyle = "#2a2118";
  pen.fillRect(-3, -96, 2, 2);
  pen.fillRect(2, -96, 2, 2);
  pen.fillStyle = "#141414";
  pen.fillRect(-13, -124, 26, 18);
  pen.fillStyle = "#f4f4f4";
  for (let stripe = 0; stripe < 4; stripe += 1) pen.fillRect(-9 + stripe * 5.2, -122, 1.7, 14);
  pen.fillStyle = "#141414";
  pen.fillRect(-15, -108, 30, 5);
}

function paintZombie(pen, frame, fallen) {
  const air = frame === 1 && !fallen;
  const lift = air ? -12 : 0;
  const skin = "#d5ddd4";
  pen.save();
  pen.translate(0, lift);
  limb(pen, -3, -50, -2, -24, 4.4, skin);
  limb(pen, -2, -24, air ? 2 : -1, -2, 3.8, skin);
  limb(pen, 4, -50, 3, -24, 4.4, skin);
  limb(pen, 3, -24, air ? 6 : 2, -2, 3.8, skin);
  pen.fillStyle = "#141414";
  pen.beginPath();
  pen.ellipse(-2, -1, 7, 3.2, 0, 0, Math.PI * 2);
  pen.ellipse(4, -1, 7, 3.2, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#1a1a1a";
  pen.beginPath();
  pen.moveTo(-18, -88);
  pen.lineTo(18, -88);
  pen.quadraticCurveTo(24, -46, 18, -8);
  pen.lineTo(-18, -8);
  pen.quadraticCurveTo(-24, -46, -18, -88);
  pen.closePath();
  pen.fill();
  pen.fillStyle = "#c9a15a";
  pen.fillRect(-16, -14, 32, 3);
  pen.fillStyle = "#3a6a48";
  pen.fillRect(-7, -62, 14, 16);
  pen.strokeStyle = "#f0d090";
  pen.lineWidth = 1.2;
  pen.strokeRect(-7, -62, 14, 16);
  pen.fillStyle = "#8a5a32";
  for (let bead = 0; bead < 9; bead += 1) {
    pen.beginPath();
    pen.arc(-4, -78 + bead * 6, 2.5, 0, Math.PI * 2);
    pen.arc(4, -76 + bead * 6, 2.5, 0, Math.PI * 2);
    pen.fill();
  }
  limb(pen, -8, -80, 24, -78, 3.6, skin);
  limb(pen, 8, -74, 28, -72, 3.6, skin);
  pen.fillStyle = skin;
  pen.beginPath();
  pen.arc(26, -78, 3.4, 0, Math.PI * 2);
  pen.arc(30, -72, 3.4, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = skin;
  pen.beginPath();
  pen.ellipse(0, -100, 12, 13, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#111";
  pen.beginPath();
  pen.ellipse(0, -112, 16, 5, 0, 0, Math.PI * 2);
  pen.ellipse(0, -120, 10, 8, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#c44738";
  pen.beginPath();
  pen.arc(0, -128, 3.6, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#f6e27a";
  pen.fillRect(-6, -112, 12, 28);
  pen.strokeStyle = "#c44738";
  pen.lineWidth = 1.3;
  pen.beginPath();
  pen.moveTo(-2, -108);
  pen.lineTo(1, -100);
  pen.moveTo(-1, -96);
  pen.lineTo(2, -88);
  pen.moveTo(0, -108);
  pen.quadraticCurveTo(3, -96, -1, -86);
  pen.stroke();
  pen.restore();
}

function drawPerson(ctx, x, footY, options) {
  const sheets = fighterSheetsNow();
  const buy = options.side === "buy";
  const pose = options.pose || "idle";
  const phase = Math.abs(options.phase || 0);
  const hop = options.hop || 0;
  const pack = buy ? sheets.taoist : sheets.zombie;
  let sheet = pack.fall;
  if (pose !== "fall") {
    sheet = buy
      ? pose === "aim" || pose === "cheer"
        ? pack.strike
        : pack.walk[Math.floor(phase * 1.3) % 4]
      : pack.hop[hop > 5 ? 1 : Math.floor(phase) % 2];
  }
  const height = 62 * options.scale;
  const width = height * (SPRITE_W / SPRITE_H);
  ctx.save();
  ctx.translate(x, footY - (buy ? 0 : hop));
  if (!buy) ctx.scale(-1, 1);
  if (pose === "fall") ctx.rotate(1.05);
  ctx.drawImage(sheet, -width * 0.46, -height, width, height);
  ctx.restore();
}

function drawShot(ctx, effect, raw, w, y, front, scale, reduced) {
  const buy = effect.side === "buy";
  const p = reduced ? 1 : ease(Math.min(1, raw));
  const start = buy ? w * 0.22 : w * 0.78;
  const end = buy ? front - 8 : front + 8;
  const x = start + (end - start) * p;
  const size = effect.tier === "volley" ? 7 : effect.tier === "dust" ? 3.4 : 4.6;
  ctx.strokeStyle = buy ? "#e8ff6a" : "#ffb15a";
  ctx.lineWidth = effect.tier === "volley" ? 5 : 3.5;
  ctx.beginPath();
  ctx.moveTo(x - (buy ? 1 : -1) * (effect.tier === "volley" ? 36 : 18), y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = "#fff8d0";
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fill();
  if (p > 0.72) {
    const hit = (p - 0.72) / 0.28;
    ctx.globalAlpha *= 1 - hit;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(end, y, 6 + hit * (effect.tier === "volley" ? 22 : 12), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(end - 8, y);
    ctx.lineTo(end + 8, y);
    ctx.moveTo(end, y - 8);
    ctx.lineTo(end, y + 8);
    ctx.stroke();
  }
}

function drawBomb(ctx, effect, raw, scene, y) {
  const buy = effect.side === "buy";
  const { w, front, scale, reduced } = scene;
  const p = reduced ? 1 : raw;
  const from = buy ? front - 36 * scale : front + 36 * scale;
  const boom = buy ? front + 28 * scale : front - 28 * scale;
  if (p < 0.38) {
    const x = from + (boom - from) * ease(p / 0.38);
    ctx.fillStyle = buy ? "#e9ff9a" : "#ffd0b0";
    ctx.beginPath();
    ctx.arc(x, y, 8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff6df";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 8 * scale);
    ctx.lineTo(x + (buy ? 5 : -5) * scale, y - 16 * scale);
    ctx.stroke();
    return;
  }
  const blast = (p - 0.38) / 0.62;
  const radius = (18 + blast * 78) * scale;
  ctx.fillStyle = `rgba(40, 24, 16, ${0.35 * (1 - blast)})`;
  ctx.beginPath();
  ctx.ellipse(boom, y + 10 * scale, radius * 0.85, radius * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = buy ? `rgba(230, 255, 120, ${0.55 * (1 - blast)})` : `rgba(255, 120, 40, ${0.62 * (1 - blast)})`;
  ctx.strokeStyle = "#fff6c8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(boom, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha *= 0.9;
  for (let i = 0; i < 7; i += 1) {
    const angle = (Math.PI * 2 * i) / 7 + blast * 0.4;
    const len = radius * (0.55 + (i % 3) * 0.16);
    const spread = 0.22 + (i % 2) * 0.08;
    ctx.beginPath();
    ctx.moveTo(boom, y);
    ctx.lineTo(boom + Math.cos(angle - spread) * len, y + Math.sin(angle - spread) * len * 0.72);
    ctx.lineTo(boom + Math.cos(angle + spread) * len * 0.7, y + Math.sin(angle + spread) * len);
    ctx.fill();
  }
  paintLabel(ctx, "炸弹", boom, y - radius - 4);
}

function drawAirdrop(ctx, effect, raw, scene) {
  const buy = effect.side === "buy";
  const { w, h, scale, reduced } = scene;
  const x = buy ? w * 0.28 : w * 0.72;
  const ground = h * 0.58;
  const p = reduced ? 1 : raw;
  const y = p < 0.62 ? -20 + (ground + 20) * ease(p / 0.62) : ground;
  ctx.strokeStyle = buy ? "#d8ffc0" : "#ffd8c4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y - 22 * scale, 14 * scale, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 14 * scale, y - 22 * scale);
  ctx.lineTo(x, y - 4 * scale);
  ctx.moveTo(x + 14 * scale, y - 22 * scale);
  ctx.lineTo(x, y - 4 * scale);
  ctx.stroke();
  drawCrate(ctx, x, y, buy, scale);
  if (p >= 0.62) {
    ctx.globalAlpha *= 1 - (p - 0.62) / 0.38;
    ctx.beginPath();
    ctx.ellipse(x, ground + 8, 16 + (p - 0.62) * 50, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    paintLabel(ctx, "空投", x, y - 40 * scale);
  }
}

function drawCrate(ctx, x, y, buy, scale) {
  const s = scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = buy ? "#2c6b45" : "#6a4636";
  ctx.strokeStyle = buy ? "#e7ffc4" : "#ffe4d2";
  ctx.lineWidth = 2;
  roundRect(ctx, -9 * s, -8 * s, 18 * s, 14 * s, 2 * s);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9 * s, -1 * s);
  ctx.lineTo(9 * s, -1 * s);
  ctx.moveTo(0, -8 * s);
  ctx.lineTo(0, 6 * s);
  ctx.stroke();
  ctx.restore();
}

function drawLiquidation(ctx, effect, raw, scene, y) {
  const buy = effect.side === "buy";
  const x = buy ? scene.front - 34 * scene.scale : scene.front + 34 * scene.scale;
  const radius = (14 + raw * 36) * scene.scale;
  ctx.strokeStyle = "#fff8ee";
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  paintLabel(ctx, "强平", x, y - radius - 6);
}

function paintLabel(ctx, text, x, y) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.font = '700 13px "WenQuanYi Micro Hei", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = "#fff8ea";
  ctx.fillText(text, x, y);
  ctx.restore();
}

function poseFor(scene, side, lane, kind, rank) {
  if (scene.celebrate === side) return "cheer";
  for (const effect of scene.effects) {
    if (laneOf(effect.lane) !== lane) continue;
    const raw = (scene.now - effect.born) / effect.life;
    if (raw < 0 || raw > 1) continue;
    if ((effect.type === "bomb" && effect.side !== side && raw > 0.3 && rank >= 1) || (effect.type === "liq" && effect.side === side && rank >= 1)) {
      return "fall";
    }
    for (const hit of scene.impacts || []) {
      const age = (scene.now - hit.born) / hit.life;
      if (age < 0 || age > 1) continue;
      if (hit.side === side && laneOf(hit.lane) === lane && rank === 2) return "fall";
    }
    if (effect.type === "airdrop" && effect.side === side && raw > 0.5) return "cheer";
    if ((effect.type === "shot" || effect.type == null) && effect.side === side && kind !== "shield" && raw < 0.45) return "aim";
    if (effect.type === "bomb" && effect.side === side && kind !== "shield" && raw < 0.38) return "aim";
  }
  return "idle";
}

function slotX(scene, side, rank, ranks) {
  const { w, front, scale } = scene;
  const t = ranks <= 1 ? 0.7 : rank / (ranks - 1);
  const pad = 28 * scale;
  if (side === "buy") {
    const a = w * 0.18;
    const b = Math.max(a + 48 * scale, front - pad);
    return a + (b - a) * (0.08 + t * 0.84);
  }
  const b = w * 0.82;
  const a = Math.min(b - 48 * scale, front + pad);
  return b - (b - a) * (0.08 + t * 0.84);
}

function laneOf(lane) {
  const t = clamp((Number(lane) - 0.16) / 0.68, 0, 0.999);
  return Math.min(LANES.length - 1, Math.floor(t * LANES.length));
}

function bookSum(levels) {
  if (!Array.isArray(levels)) return 0;
  let total = 0;
  for (const level of levels) {
    if (!level) continue;
    const price = Number(level[0]);
    const qty = Number(level[1]);
    if (price > 0 && qty > 0) total += price * qty;
  }
  return total;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function ease(t) {
  const p = clamp(t, 0, 1);
  return 1 - (1 - p) * (1 - p);
}
