// Original battlefield for this page. Crested hoplites, capes, round shields,
// and crystal camp spires are drawn in canvas. Fighters are spaced irregularly
// and step through the melee. No game sprites, names, or likenesses.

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
    drawFort(ctx, scene, "buy");
    drawFort(ctx, scene, "sell");
    drawSiege(ctx, scene);
    drawWalls(ctx, scene);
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
    const x0 = buy ? w * 0.03 : w * 0.9;
    ctx.strokeStyle = buy ? "#d7f5c4" : "#ffd0c0";
    ctx.lineWidth = 1.6 * scale;
    for (let i = 0; i < 6; i += 1) {
      const x = x0 + (buy ? 1 : -1) * i * 8 * scale;
      const foot = h * 0.78;
      ctx.beginPath();
      ctx.moveTo(x, foot);
      ctx.lineTo(x + (buy ? 6 : -6) * scale, foot - 28 * scale);
      ctx.stroke();
      ctx.fillStyle = "#f0d090";
      ctx.beginPath();
      ctx.moveTo(x + (buy ? 6 : -6) * scale, foot - 30 * scale);
      ctx.lineTo(x + (buy ? 10 : -10) * scale, foot - 24 * scale);
      ctx.lineTo(x + (buy ? 3 : -3) * scale, foot - 24 * scale);
      ctx.fill();
    }
  }
}

function drawSiege(ctx, scene) {
  drawCrystalSpire(ctx, scene, "buy", 0.18, 0.5, 1);
  drawCrystalSpire(ctx, scene, "sell", 0.82, 0.5, 1);
  drawBrazier(ctx, scene.w * 0.145, scene.h * 0.83, scene, "#ffb15a");
  drawBrazier(ctx, scene.w * 0.855, scene.h * 0.83, scene, "#ff7a42");
}

function drawCrystalSpire(ctx, scene, side, xFrac, yFrac, size) {
  const buy = side === "buy";
  const { w, h, scale, now, reduced } = scene;
  const s = scale * size;
  const x = w * xFrac;
  const foot = h * yFrac;
  const glow = buy ? "rgba(140, 255, 196, 0.85)" : "rgba(255, 150, 120, 0.9)";
  const crystal = buy ? "#7dffc3" : "#ff8f78";
  const deep = buy ? "#1c6b52" : "#8a342c";
  const pulse = reduced ? 0.7 : 0.55 + Math.abs(Math.sin(now / 420 + xFrac)) * 0.45;
  ctx.save();
  ctx.translate(x, foot);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 6 * s, 26 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c9a15a";
  ctx.beginPath();
  ctx.moveTo(-18 * s, 4 * s);
  ctx.lineTo(18 * s, 4 * s);
  ctx.lineTo(12 * s, -6 * s);
  ctx.lineTo(-12 * s, -6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f6e2b0";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  function shard(ox, tip, half, rise) {
    ctx.beginPath();
    ctx.moveTo(ox, -6 * s);
    ctx.lineTo(ox + half, -6 * s - rise * 0.45);
    ctx.lineTo(ox, -6 * s - rise);
    ctx.lineTo(ox - half, -6 * s - rise * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = deep;
  ctx.strokeStyle = crystal;
  shard(-16 * s, -34 * s, 7 * s, 28 * s);
  shard(16 * s, -34 * s, 7 * s, 28 * s);
  ctx.fillStyle = crystal;
  shard(0, -8 * s, 11 * s, 78 * s);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(0, -28 * s);
  ctx.lineTo(4 * s, -48 * s);
  ctx.lineTo(0, -70 * s);
  ctx.lineTo(-4 * s, -48 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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

function drawFort(ctx, scene, side) {
  const buy = side === "buy";
  const { w, h, scale, now, reduced, celebrate } = scene;
  const x = buy ? w * 0.08 : w * 0.92;
  const foot = h * 0.84;
  const s = scale;
  ctx.save();
  ctx.translate(x, foot);
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.beginPath();
  ctx.ellipse(0, 8 * s, 48 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawCrystalSpire(ctx, scene, side, buy ? 0.08 : 0.92, 0.84, 0.72);
  const wave = reduced ? 0 : Math.sin(now / 480 + (buy ? 0 : 1)) * 3 * s;
  ctx.save();
  ctx.translate(x, foot);
  const pole = buy ? -34 * s : 34 * s;
  ctx.strokeStyle = "#f0d090";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pole, -8 * s);
  ctx.lineTo(pole, -70 * s);
  ctx.stroke();
  ctx.fillStyle = buy ? "#7dffc3" : "#ff8f78";
  ctx.beginPath();
  ctx.moveTo(pole, -70 * s + wave);
  ctx.lineTo(pole + (buy ? 18 : -18) * s, -60 * s);
  ctx.lineTo(pole, -56 * s);
  ctx.fill();
  ctx.restore();
  drawPerson(ctx, x + (buy ? 10 : -10) * s, foot - 8 * s, {
    side,
    kind: "shield",
    scale: s * 0.78,
    phase: now / 280,
    pose: celebrate === side ? "cheer" : "idle",
    reduced,
  });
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
  const body = buy ? "#1f8f5a" : "#c44738";
  const wing = buy ? "#b6f5a4" : "#ffb0a0";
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
  ctx.fillStyle = buy ? "rgba(255, 220, 120, 0.9)" : "rgba(255, 120, 60, 0.92)";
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
      crest: 1.45,
      reduced,
    });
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
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, 8 * s, 16 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f0d090";
    ctx.lineWidth = 2;
    ctx.fillStyle = "#6b5438";
    ctx.beginPath();
    ctx.arc(-10 * s, 4 * s, 6 * s, 0, Math.PI * 2);
    ctx.arc(8 * s, 4 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10 * s, 4 * s);
    ctx.lineTo(-10 * s, -1 * s);
    ctx.moveTo(8 * s, 4 * s);
    ctx.lineTo(8 * s, -1 * s);
    ctx.moveTo(-10 * s, 4 * s);
    ctx.lineTo(-4 * s, 4 * s);
    ctx.moveTo(8 * s, 4 * s);
    ctx.lineTo(14 * s, 4 * s);
    ctx.stroke();
    ctx.save();
    ctx.rotate(face * -0.42);
    ctx.fillStyle = "#c9a15a";
    roundRect(ctx, -2 * s, -5 * s, 28 * s, 8 * s, 3 * s);
    ctx.fill();
    ctx.strokeStyle = "#f6e2b0";
    ctx.stroke();
    ctx.fillStyle = buy ? "#7dffc3" : "#ff8f78";
    ctx.globalAlpha = reduced ? 0.8 : 0.55 + Math.abs(Math.sin(now / 160 + index)) * 0.4;
    ctx.beginPath();
    ctx.moveTo(22 * s, -1 * s);
    ctx.lineTo(30 * s, -6 * s);
    ctx.lineTo(24 * s, 3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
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
  ctx.fillText("多军", 13, 22);
  ctx.fillText("多军营地", 13, 40);
  ctx.fillStyle = "#e7ffd2";
  ctx.fillText("多军", 12, 21);
  ctx.fillStyle = "#b6e38a";
  ctx.fillText("多军营地", 12, 39);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText("空军", w - 11, 22);
  ctx.fillText("空军营地", w - 11, 40);
  ctx.fillStyle = "#ffe4d8";
  ctx.fillText("空军", w - 12, 21);
  ctx.fillStyle = "#ffb199";
  ctx.fillText("空军营地", w - 12, 39);
  ctx.textAlign = "left";
}

function drawPerson(ctx, x, footY, options) {
  const s = options.scale;
  const buy = options.side === "buy";
  const face = buy ? 1 : -1;
  const phase = options.reduced ? 0.2 : options.phase || 0;
  const pose = options.pose || "idle";
  const crest = options.crest || 1;
  const cloth = buy ? "#178a52" : "#d24a38";
  const clothLite = buy ? "#d8ffc4" : "#ffe0d4";
  const bronze = "#f0d090";
  const bronzeDeep = "#8d6230";
  ctx.save();
  ctx.translate(x, footY);
  if (pose === "fall") ctx.rotate(face * 1.15);
  else if (pose === "cheer" && !options.reduced) ctx.translate(0, -Math.abs(Math.sin(phase * 2)) * 3 * s);
  else ctx.rotate(face * 0.1);
  ctx.fillStyle = "rgba(40, 24, 12, 0.28)";
  ctx.beginPath();
  ctx.ellipse(face * 2 * s, 2, 9 * s, 2.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-face * 1 * s, -20 * s);
  ctx.quadraticCurveTo(-face * 16 * s, -14 * s, -face * 13 * s, -1 * s);
  ctx.lineTo(-face * 5 * s, -8 * s);
  ctx.closePath();
  ctx.fill();
  const step = pose === "fall" || options.reduced ? 0.2 : 0.35 + Math.sin(phase) * 0.55;
  const hip = -18 * s;
  ctx.strokeStyle = bronzeDeep;
  ctx.lineWidth = 2.7 * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-1 * s, hip);
  ctx.lineTo(face * (1 + step * 3) * s, hip + 9 * s);
  ctx.lineTo(face * (5 + step * 7) * s, 0);
  ctx.moveTo(1.4 * s, hip);
  ctx.lineTo(-face * (2 + step * 2) * s, hip + 8 * s);
  ctx.lineTo(-face * (4 + step * 4) * s, 0);
  ctx.stroke();
  ctx.strokeStyle = bronze;
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(face * (1 + step * 3) * s, hip + 9 * s);
  ctx.lineTo(face * (5 + step * 7) * s, -1 * s);
  ctx.stroke();
  ctx.fillStyle = bronze;
  ctx.beginPath();
  ctx.moveTo(-6.2 * s, -26 * s);
  ctx.lineTo(6.2 * s, -26 * s);
  ctx.lineTo(4.2 * s, hip);
  ctx.lineTo(-4.2 * s, hip);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cloth;
  ctx.fillRect(-2.2 * s, -24 * s, 4.4 * s, 6 * s);
  ctx.strokeStyle = cloth;
  ctx.lineWidth = 2.1 * s;
  ctx.beginPath();
  ctx.moveTo(face * 4 * s, -24 * s);
  ctx.lineTo(face * (6 + (pose === "aim" ? 4 : 1)) * s, -16 * s);
  ctx.stroke();
  ctx.fillStyle = bronzeDeep;
  ctx.beginPath();
  ctx.arc(-6 * s, -25 * s, 2.8 * s, 0, Math.PI * 2);
  ctx.arc(6 * s, -25 * s, 2.8 * s, 0, Math.PI * 2);
  ctx.fill();
  if (pose !== "fall") {
    const sx = face * 9 * s;
    const sy = -16 * s;
    ctx.fillStyle = bronzeDeep;
    ctx.beginPath();
    ctx.arc(sx, sy, 8.4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.arc(sx, sy, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bronze;
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4 * s);
    ctx.lineTo(sx - face * 3.2 * s, sy + 3 * s);
    ctx.lineTo(sx + face * 3.2 * s, sy + 3 * s);
    ctx.closePath();
    ctx.stroke();
    const reach = pose === "aim" ? 24 : pose === "cheer" ? 0 : 16;
    ctx.strokeStyle = "#f7f1e4";
    ctx.lineWidth = 1.7 * s;
    ctx.beginPath();
    if (pose === "cheer") {
      ctx.moveTo(0, -18 * s);
      ctx.lineTo(0, -40 * s);
    } else {
      ctx.moveTo(face * 3 * s, -15 * s);
      ctx.lineTo(face * reach * s, -23 * s);
    }
    ctx.stroke();
    ctx.fillStyle = bronze;
    ctx.beginPath();
    if (pose === "cheer") {
      ctx.moveTo(0, -43 * s);
      ctx.lineTo(3 * s, -36 * s);
      ctx.lineTo(-3 * s, -36 * s);
    } else {
      ctx.moveTo(face * (reach + 4) * s, -24 * s);
      ctx.lineTo(face * (reach - 1) * s, -21 * s);
      ctx.lineTo(face * (reach - 1) * s, -26 * s);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = bronze;
  ctx.beginPath();
  ctx.arc(0, -29 * s, 6.4 * s, Math.PI * 1.02, Math.PI * 1.98);
  ctx.lineTo(5.2 * s, -24 * s);
  ctx.lineTo(-5.2 * s, -24 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-5.6 * s, -27 * s, 2.1 * s, 5.2 * s);
  ctx.fillRect(3.5 * s, -27 * s, 2.1 * s, 5.2 * s);
  ctx.fillStyle = "#1a140c";
  ctx.fillRect(-3.1 * s, -28.4 * s, 6.2 * s, 1.35 * s);
  const wave = options.reduced ? 0 : Math.sin(phase * 2) * 1.6 * s;
  ctx.fillStyle = clothLite;
  ctx.beginPath();
  ctx.moveTo(-1.2 * s, -34 * s);
  ctx.quadraticCurveTo(face * 3 * s, (-40 - 6 * crest) * s, wave, (-44 - 8 * crest) * s);
  ctx.quadraticCurveTo(-face * 4 * s, -40 * s, 1.2 * s, -34 * s);
  ctx.fill();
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
