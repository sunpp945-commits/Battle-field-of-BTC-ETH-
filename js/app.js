import {
  RULES,
  aggressorSide,
  barCaption,
  basisRate,
  createBattleEnergy,
  armyCount,
  customMarket,
  depthBands,
  describeCoin,
  describeLink,
  eventTitle,
  fallbackMarkets,
  filterMarkets,
  formatClock,
  formatCompactUsd,
  formatCountdown,
  formatFunding,
  formatPrice,
  formatQty,
  formatSignedPct,
  legendLines,
  isStockId,
  parseCoin,
  scaledFireRules,
  shouldSampleDust,
  streakCopy,
  sumNotional,
  usdNotional,
  moonPhaseForVix,
  wickOutlook,
  takerFlow,
  estimateLiqCapital,
  LIQ_BUCKETS,
  bucketDistance,
  bookCreatures,
  unitThresholds,
} from "./math.js";
import { createFeed, fetchMarketList, fetchSnapshot } from "./binance.js";
import { fetchVix } from "./vix.js";
import { mountField } from "./field.js?v=13";

const $ = (id) => document.getElementById(id);

const field = mountField($("battle"));
const energy = createBattleEnergy();

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let motionOverride = null;
try {
  motionOverride = localStorage.getItem("vinebone-motion");
} catch {
  motionOverride = null;
}
let coinId = parseCoin(location.search);
let markets = fallbackMarkets();
let marketNote = "正在读取币安永续列表…";
let quoteVolume = 0;
let equityMode = false;
let latestMark = NaN;
let restGen = 0;
let feed = null;
let restAbort = null;
let restTimer = 0;
let bannerTimer = 0;
let market = "connecting";
let rest = "unknown";
let failCount = 0;
let openedAt = 0;
let lastTradeAt = 0;
let nextFunding = null;
let shownStreak = "";
let heldVix = null;
let lastEstimate = null;
let vixGen = 0;
let vixAbort = null;
let vixTimer = 0;
const WICK_NOTE = "近 60 根 1 分钟 K 线里，影线至少占振幅 55%，且不短于另一侧的 1.8 倍，振幅还要超过 0.08% 和这批振幅中位数的 35%。概率就是这类 K 线的占比。近 15 根如果改向，概率改按这 15 根重算。不是预测，也不是币安指标。";
const LIQ_NOTE = liqNote();

const els = {
  coinOpen: $("coin-open"),
  coinDialog: $("coin-dialog"),
  coinSearch: $("coin-search"),
  coinList: $("coin-list"),
  coinSource: $("coin-source"),
  coinClose: $("coin-close"),
  motion: $("motion"),
  status: $("status"),
  statusDetail: $("status-detail"),
  symbol: $("symbol-label"),
  last: $("last"),
  chg: $("chg"),
  vol: $("vol"),
  mark: $("mark"),
  basis: $("basis"),
  funding: $("funding"),
  fundTime: $("fund-time"),
  oi: $("oi"),
  oiUsd: $("oi-usd"),
  acct: $("acct"),
  acctSub: $("acct-sub"),
  taker: $("taker"),
  takerSub: $("taker-sub"),
  streakTitle: $("streak-title"),
  streakSub: $("streak-sub"),
  meter: $("hold-meter"),
  meterFill: $("hold-fill"),
  barBuy: $("bar-buy"),
  barSell: $("bar-sell"),
  sums: $("energy-sums"),
  note: $("energy-note"),
  book: $("book-line"),
  flow10: $("flow-10"),
  flow60: $("flow-60"),
  flow300: $("flow-300"),
  wallMid: $("wall-mid"),
  wallBid: $("wall-bid"),
  wallAsk: $("wall-ask"),
  contractNote: $("contract-note"),
  tierNote: $("tier-note"),
  victory: $("victory"),
  victoryKicker: $("victory-kicker"),
  victorySub: $("victory-sub"),
  lastEvent: $("last-event"),
  tape: $("tape"),
  rules: $("rules"),
  chips: $("chips"),
  energy: $("energy"),
  omenName: $("omen-name"),
  omenValue: $("omen-value"),
  omenTone: $("omen-tone"),
  omenScale: $("omen-scale"),
  omenSource: $("omen-source"),
  wickCard: $("wick-card"),
  wickKicker: $("wick-kicker"),
  wickProb: $("wick-prob"),
  wickSplit: $("wick-split"),
  wickNote: $("wick-note"),
  liqUp: $("liq-up"),
  liqUpSub: $("liq-up-sub"),
  liqDown: $("liq-down"),
  liqDownSub: $("liq-down-sub"),
  liqNote: $("liq-note"),
  unitLegend: $("unit-legend"),
};

boot();

function boot() {
  els.note.textContent = barCaption();
  els.wickNote.textContent = WICK_NOTE;
  els.liqNote.textContent = LIQ_NOTE;
  paintUnitLegend();
  renderLegend();
  renderChips();
  applyMotion();
  els.coinOpen.addEventListener("click", openPicker);
  els.coinClose.addEventListener("click", closePicker);
  els.coinDialog.addEventListener("click", (event) => {
    if (event.target === els.coinDialog) closePicker();
  });
  els.coinSearch.addEventListener("input", renderCoinList);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.coinDialog.hidden) closePicker();
  });
  els.motion.addEventListener("click", () => {
    motionOverride = reducedNow() ? "full" : "reduce";
    try {
      localStorage.setItem("vinebone-motion", motionOverride);
    } catch {
      /* private mode */
    }
    applyMotion();
  });
  motionQuery.addEventListener?.("change", applyMotion);
  window.addEventListener("popstate", () => selectCoin(parseCoin(location.search), { history: "none" }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") paintLink();
  });
  selectCoin(coinId, { history: "replace" });
  loadMarkets();
  pullVix();
  setInterval(heartbeat, 250);
}

function reducedNow() {
  if (motionOverride === "reduce") return true;
  if (motionOverride === "full") return false;
  return motionQuery.matches;
}

function applyMotion() {
  const reduced = reducedNow();
  document.body.classList.toggle("is-reduced", reduced);
  field.setReduced(reduced);
  els.motion.setAttribute("aria-pressed", reduced ? "true" : "false");
  els.motion.textContent = reduced ? "恢复动画" : "减少动画";
}

function selectCoin(nextId, options = {}) {
  const historyMode = options.history || "push";
  const coin = describeCoin(nextId);
  if (historyMode === "push" && coin.id === coinId && feed) return;
  coinId = coin.id;
  const url = new URL(location.href);
  url.searchParams.set("coin", coinId);
  if (historyMode === "push") history.pushState({}, "", url);
  else if (historyMode === "replace") history.replaceState({}, "", url);

  const picked = markets.find((item) => item.id === coin.id);
  equityMode = Boolean(picked?.equity || isStockId(coin.id));
  quoteVolume = Number(picked?.quoteVolume) || 0;
  applyFireRules();
  els.symbol.textContent = `${coin.symbol} 永续`;
  els.coinOpen.textContent = `${coin.label} 永续`;
  document.title = `藤骨战线 · ${coin.label} 永续`;
  els.contractNote.hidden = !equityMode;
  els.contractNote.textContent = equityMode
    ? `${coin.symbol} 是币安 USDT 本位永续，跟踪这只股票或 ETF，不是股票份额，也不是 bStocks 现货代币。`
    : "";
  if (!els.coinDialog.hidden) renderCoinList();

  energy.reset();
  field.clear();
  hideVictory();
  lastTradeAt = 0;
  openedAt = 0;
  nextFunding = null;
  latestMark = NaN;
  market = "connecting";
  rest = "unknown";
  failCount = 0;
  shownStreak = "";
  clearTape();
  resetQuote();
  clearEstimates();
  paintEnergy(energy.snapshot(Date.now()));
  paintLink();

  if (feed) feed.stop();
  feed = createFeed(coin.symbol, {
    onEvent: onStream,
    onDepth: onDepth,
    onLife: onLife,
  });
  pullRest();
}

function resetQuote() {
  setText(els.last, "—");
  setText(els.chg, "24 小时 —");
  setText(els.vol, "");
  setText(els.mark, "—");
  setText(els.basis, "基差 —");
  setText(els.funding, "—");
  setText(els.fundTime, "距结算 —");
  setText(els.oi, "—");
  setText(els.oiUsd, "快照未到");
  delete els.oi.dataset.qty;
  setText(els.acct, "—");
  setText(els.acctSub, "5 分钟 · 币安公开");
  setText(els.taker, "—");
  setText(els.takerSub, "5 分钟 · 币安公开");
  setText(els.book, "盘口还没有到");
  els.chg.className = "sub";
}

function onLife(info) {
  market = info.market === "open" ? "open" : info.market === "down" ? "down" : "connecting";
  failCount = info.failCount || 0;
  if (info.openedAt) openedAt = info.openedAt;
  paintLink();
}

function currentSymbol() {
  return describeCoin(coinId).symbol;
}

function openPicker() {
  els.coinDialog.hidden = false;
  els.coinOpen.setAttribute("aria-expanded", "true");
  renderCoinList();
  els.coinSearch.focus();
}

function closePicker() {
  els.coinDialog.hidden = true;
  els.coinOpen.setAttribute("aria-expanded", "false");
  els.coinOpen.focus();
}

function renderCoinList() {
  const query = els.coinSearch.value.trim();
  const shown = filterMarkets(markets, query);
  const extra = customMarket(query, markets);
  els.coinSource.textContent = marketNote;
  els.coinList.replaceChildren();
  if (!shown.length && !extra) {
    const empty = document.createElement("li");
    empty.className = "coin-empty";
    empty.textContent = "没有匹配的合约。可以输入 TSLAUSDT 这类名字直接切换。";
    els.coinList.append(empty);
    return;
  }
  if (extra) appendCoinRow(extra);
  if (!query) {
    appendGroup("加密货币", shown.filter((market) => !market.equity));
    appendGroup("股票/ETF 永续", shown.filter((market) => market.equity));
    return;
  }
  for (const market of shown) appendCoinRow(market);
}

function appendGroup(title, rows) {
  if (!rows.length) return;
  const head = document.createElement("li");
  head.className = "coin-group";
  head.textContent = title;
  els.coinList.append(head);
  for (const market of rows) appendCoinRow(market);
}

function appendCoinRow(market) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = market.id === coinId ? "is-on" : "";
  button.setAttribute("aria-pressed", market.id === coinId ? "true" : "false");
  const name = document.createElement("span");
  const tag = market.equity ? "股票" : "加密";
  name.textContent = market.custom ? `使用 ${market.symbol}` : `${market.symbol} · ${tag}`;
  const meta = document.createElement("span");
  meta.textContent = market.quoteVolume > 0 ? formatCompactUsd(market.quoteVolume) : market.custom ? "手输" : "";
  button.append(name, meta);
  button.addEventListener("click", () => {
    closePicker();
    selectCoin(market.id);
  });
  item.append(button);
  els.coinList.append(item);
}

function applyFireRules() {
  const fire = scaledFireRules(quoteVolume, equityMode);
  energy.setRules(fire.overrides);
  if (!equityMode) {
    els.tierNote.textContent = "加密货币用固定分档：炮弹 1.5万，炸弹 25万，空投 100万。占优仍是 58%、合计至少 50万、满 20 秒。";
    paintUnitLegend();
    return;
  }
  const known = quoteVolume > 0 ? `按 24 小时成交额 ${formatCompactUsd(quoteVolume)} 缩小` : "24 小时成交额还没到，先用较小分档";
  els.tierNote.textContent = `股票/ETF 永续的炮弹、炸弹、空投已${known}。当前炸弹约 ${formatCompactUsd(fire.bombUsd)}，空投约 ${formatCompactUsd(fire.airdropUsd)}。这不是 BTC 的 25万 / 100万。占优比例仍是 58%，满 20 秒。`;
  paintUnitLegend();
}

async function loadMarkets() {
  try {
    const result = await fetchMarketList();
    if (!result.live) throw new Error("empty");
    markets = result.markets;
    const stocks = markets.filter((item) => item.equity).length;
    marketNote = `币安合约列表 · 加密 ${markets.length - stocks} · 股票/ETF ${stocks}，按 24 小时成交额排序。`;
  } catch {
    markets = fallbackMarkets();
    marketNote = "连不上 fapi.binance.com（常见是 451 或网络限制）。下面是内置常用永续，也可以直接输入合约名。";
  }
  renderCoinList();
}

function onStream(data) {
  const symbol = currentSymbol();
  if (data.s && data.s !== symbol) return;
  if (data.e === "aggTrade") {
    lastTradeAt = Date.now();
    const price = Number(data.p);
    const usd = usdNotional(data.p, data.q);
    if (Number.isFinite(price)) setText(els.last, formatPrice(price));
    if (usd > 0) absorbTrade(aggressorSide(data.m), usd);
    return;
  }
  if (data.e === "markPriceUpdate") {
    latestMark = Number(data.p);
    setText(els.mark, formatPrice(data.p));
    const basis = basisRate(data.p, data.i);
    setText(els.basis, basis == null ? "基差 —" : `基差 ${formatSignedPct(basis * 100)}`);
    setText(els.funding, formatFunding(data.r));
    nextFunding = Number(data.T);
    paintFundingClock();
    if (els.oi.dataset.qty) paintOi(Number(els.oi.dataset.qty), latestMark);
    return;
  }
  if (data.e === "24hrTicker") {
    paintTicker(data.P, data.q, data.c);
    return;
  }
  if (data.e === "forceOrder" && data.o) {
    const order = data.o;
    if (order.s && order.s !== symbol) return;
    const price = Number(order.ap) || Number(order.p);
    const qty = Number(order.z) || Number(order.q);
    const usd = usdNotional(price, qty);
    const longLiq = order.S === "SELL";
    const event = { type: "liq", side: longLiq ? "buy" : "sell", usd, reason: "liq" };
    field.spawn(event);
    pushTape(event, Date.now());
    els.lastEvent.textContent = `最近：${eventTitle(event)}${usd ? " " + formatCompactUsd(usd) : ""}`;
  }
}

function onDepth(data) {
  const bids = data.b || data.bids || [];
  const asks = data.a || data.asks || [];
  field.setBook(bids, asks);
  paintBook(bids, asks);
}

function absorbTrade(side, usd) {
  const now = Date.now();
  const { events, state } = energy.push(now, side, usd);
  if (events.length === 0 && shouldSampleDust(usd, Math.random)) {
    field.spawn({ type: "shot", side, usd, tier: "dust", reason: "sample" });
  }
  for (const event of events) {
    if (event.type === "victory") showVictory(event.side);
    else field.spawn(event);
    if (isTapeWorthy(event)) pushTape(event, now);
    if (event.type === "bomb" || event.type === "airdrop" || event.type === "victory") {
      els.lastEvent.textContent = `最近：${eventTitle(event)} ${formatCompactUsd(event.usd)}`;
    }
  }
  paintEnergy(state);
}

function heartbeat() {
  const now = Date.now();
  const { events, state } = energy.tick(now);
  for (const event of events) {
    if (event.type === "victory") showVictory(event.side);
    if (isTapeWorthy(event)) pushTape(event, now);
    if (event.type === "victory") {
      els.lastEvent.textContent = `最近：${eventTitle(event)}`;
    }
  }
  paintEnergy(state);
  paintFundingClock();
  paintLink();
}

function paintEnergy(state) {
  const has = state.total > 0;
  const buyPct = has ? state.buy * 100 : 50;
  const sellPct = has ? state.sell * 100 : 50;
  els.barBuy.style.width = `${buyPct}%`;
  els.barSell.style.width = `${sellPct}%`;
  els.barBuy.textContent = buyPct >= 16 ? `多军 ${buyPct.toFixed(0)}%` : "";
  els.barSell.textContent = sellPct >= 16 ? `空军 ${sellPct.toFixed(0)}%` : "";
  const copy = streakCopy(state);
  if (copy.title !== shownStreak) {
    shownStreak = copy.title;
    els.streakTitle.textContent = copy.title;
  }
  els.streakSub.textContent = copy.sub;
  els.meterFill.style.width = `${copy.fill * 100}%`;
  els.meter.setAttribute("aria-valuenow", String(Math.min(20, copy.sec)));
  els.meter.setAttribute("aria-valuetext", copy.title);
  els.sums.textContent = has
    ? `多军 ${formatCompactUsd(state.buyUsd)} · 空军 ${formatCompactUsd(state.sellUsd)} · 近 60 秒`
    : "还没有计入的主动成交";
  els.energy.classList.toggle("is-buy", state.leader === "buy");
  els.energy.classList.toggle("is-sell", state.leader === "sell");
  els.energy.classList.toggle("is-even", !state.leader);
  field.setShare(has ? state.buy : 0.5);
  if (state.flow) {
    setText(els.flow10, flowLine("10 秒", state.flow.s10));
    setText(els.flow60, flowLine("1 分", state.flow.m1));
    setText(els.flow300, flowLine("5 分", state.flow.m5));
  }
  field.setArmy({
    buy: armyCount(state.buyUsd, state.sellUsd),
    sell: armyCount(state.sellUsd, state.buyUsd),
  });
}

function flowLine(label, pair) {
  if (!pair) return `${label} —`;
  return `${label}  多军 ${formatCompactUsd(pair.buyUsd)} · 空军 ${formatCompactUsd(pair.sellUsd)}`;
}

function paintLink() {
  const now = Date.now();
  const view = describeLink({
    market: market === "down" ? "down" : market,
    msSinceTrade: lastTradeAt ? now - lastTradeAt : null,
    msSinceOpen: openedAt ? now - openedAt : null,
    rest,
    failCount,
  });
  els.status.textContent = view.title;
  els.statusDetail.textContent = view.detail;
  els.status.className = `status is-${view.code}`;
}

function paintFundingClock() {
  els.fundTime.textContent = nextFunding
    ? `距结算 ${formatCountdown(nextFunding, Date.now())}`
    : "距结算 —";
}

function paintTicker(percent, quote, last) {
  const pct = Number(percent);
  if (Number.isFinite(pct)) {
    els.chg.textContent = `24 小时 ${formatSignedPct(pct)}`;
    els.chg.className = pct > 0 ? "sub is-up" : pct < 0 ? "sub is-down" : "sub";
  }
  const vol = Number(quote);
  if (Number.isFinite(vol) && vol > 0) {
    els.vol.textContent = `24 小时成交额 ${formatCompactUsd(vol)}`;
    if (equityMode && vol !== quoteVolume) {
      quoteVolume = vol;
      applyFireRules();
    }
  }
  if (!lastTradeAt && last != null) setText(els.last, formatPrice(last));
}

function paintOi(qty, mark) {
  els.oi.textContent = formatQty(qty);
  els.oi.dataset.qty = String(qty);
  const usd = Number(mark) > 0 ? qty * Number(mark) : NaN;
  els.oiUsd.textContent = Number.isFinite(usd) ? `约 ${formatCompactUsd(usd)} 美元` : "张数 / 币数";
}

function paintBook(bids, asks) {
  const bands = depthBands(bids, asks);
  if (!bands) {
    els.book.textContent = "盘口还没有到";
    setText(els.wallMid, "中间价 —");
    setText(els.wallBid, "多军买盘 —");
    setText(els.wallAsk, "空军卖盘 —");
    field.setBeasts(null);
    return;
  }
  const gates = unitThresholds(equityMode ? scaledFireRules(quoteVolume, true).scale : 1);
  field.setBeasts({
    buy: bookCreatures(bids, gates),
    sell: bookCreatures(asks, gates),
  });
  setText(els.wallMid, `中间价 ${formatPrice(bands.mid)}`);
  setText(els.wallBid, `多军买盘 ±0.5% ${formatCompactUsd(bands.bid.half)} · ±1% ${formatCompactUsd(bands.bid.one)}`);
  setText(els.wallAsk, `空军卖盘 ±0.5% ${formatCompactUsd(bands.ask.half)} · ±1% ${formatCompactUsd(bands.ask.one)}`);
  els.book.textContent = "人数是近 60 秒主动成交。单档大挂单才画成巨人、火炮或火龙。城墙不再变厚，也不触发炸弹或大获全胜。";
}

function paintUnitLegend() {
  const gates = unitThresholds(equityMode ? scaledFireRules(quoteVolume, true).scale : 1);
  const equity = equityMode ? "股票/ETF 永续按 24 小时成交额缩小这些门槛，和炮弹同一比例。" : "加密货币用固定门槛。";
  els.unitLegend.textContent = `多军是道士，空军是僵尸。兵力是近 60 秒主动成交，人越多这一侧成交越多。城楼只是营地。巨人 ≥ ${formatCompactUsd(gates.giantUsd)}，火炮 ≥ ${formatCompactUsd(gates.cannonUsd)}，火龙 ≥ ${formatCompactUsd(gates.dragonUsd)}。道士画成符阵、法器、符火龙，僵尸画成巨僵、棺材炮、尸火鬼龙。${equity}不是币安官方图。`;
}

function showVictory(side) {
  const buy = side === "buy";
  els.victory.hidden = false;
  els.victory.className = buy ? "victory is-buy" : "victory is-sell";
  els.victoryKicker.textContent = buy ? "多军" : "空军";
  els.victorySub.textContent = `连续占优 ${RULES.victoryHoldMs / 1000} 秒`;
  field.celebrate(side);
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(hideVictory, RULES.victoryBannerMs);
}

function hideVictory() {
  els.victory.hidden = true;
  clearTimeout(bannerTimer);
}

function isTapeWorthy(event) {
  return (
    event.type === "bomb" ||
    event.type === "airdrop" ||
    event.type === "victory" ||
    event.type === "liq" ||
    event.tier === "volley"
  );
}

function pushTape(event, now) {
  const empty = els.tape.querySelector(".empty");
  if (empty) empty.remove();
  const item = document.createElement("li");
  const amount = event.usd ? ` ${formatCompactUsd(event.usd)}` : "";
  item.textContent = `${formatClock(now)}  ${eventTitle(event)}${amount}`;
  els.tape.prepend(item);
  while (els.tape.children.length > 8) els.tape.lastElementChild.remove();
}

function clearTape() {
  els.tape.replaceChildren();
  const item = document.createElement("li");
  item.className = "empty";
  item.textContent = "齐射以上的成交、炸弹、空投和强平会列在这里。";
  els.tape.append(item);
  els.lastEvent.textContent = "最近重击：还没有炸弹、空投或强平";
}

function renderLegend() {
  els.rules.replaceChildren();
  for (const line of legendLines()) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = line.title;
    item.append(title, document.createTextNode(line.text));
    els.rules.append(item);
  }
}

function renderChips() {
  const chips = [
    `弹丸 ${formatCompactUsd(RULES.shotMinUsd)}`,
    `齐射 ${formatCompactUsd(RULES.volleyUsd)}`,
    `炸弹 ${formatCompactUsd(RULES.bombUsd)}`,
    `空投 ${formatCompactUsd(RULES.airdropUsd)}`,
    `占优 ${RULES.victoryHoldMs / 1000} 秒`,
  ];
  els.chips.replaceChildren();
  for (const text of chips) {
    const chip = document.createElement("span");
    chip.textContent = text;
    els.chips.append(chip);
  }
}

async function pullRest() {
  const gen = ++restGen;
  if (restAbort) restAbort.abort();
  const ac = new AbortController();
  restAbort = ac;
  clearTimeout(restTimer);
  const symbol = currentSymbol();
  let delay = 60_000;
  try {
    const snap = await fetchSnapshot(symbol, ac.signal);
    if (gen !== restGen || ac.signal.aborted) return;
    rest = snap.anyOk ? "ok" : "fail";
    if (snap.anyOk) delay = 20_000;
    applyRest(snap);
  } catch (error) {
    if (gen !== restGen || error?.name === "AbortError") return;
    rest = "fail";
  }
  if (gen !== restGen) return;
  paintLink();
  restTimer = setTimeout(pullRest, delay);
}

function applyRest(snap) {
  if (snap.premium) {
    latestMark = Number(snap.premium.markPrice);
    setText(els.mark, formatPrice(snap.premium.markPrice));
    const basis = basisRate(snap.premium.markPrice, snap.premium.indexPrice);
    setText(els.basis, basis == null ? "基差 —" : `基差 ${formatSignedPct(basis * 100)}`);
    setText(els.funding, formatFunding(snap.premium.lastFundingRate));
    nextFunding = Number(snap.premium.nextFundingTime);
    paintFundingClock();
  }
  if (snap.ticker) {
    paintTicker(snap.ticker.priceChangePercent, snap.ticker.quoteVolume, snap.ticker.lastPrice);
  }
  const symbol = currentSymbol();
  if (!lastEstimate || lastEstimate.symbol !== symbol) lastEstimate = { symbol };
  if (snap.klines) lastEstimate.klines = snap.klines;
  if (snap.book && Array.isArray(snap.book.bids) && Array.isArray(snap.book.asks)) lastEstimate.book = snap.book;
  if (snap.openInterest) lastEstimate.openInterest = snap.openInterest;
  if (snap.accounts) lastEstimate.accounts = snap.accounts;
  paintWick(lastEstimate.klines || null);
  paintLiq(lastEstimate.book || lastEstimate.klines ? lastEstimate : null);
  if (snap.openInterest) {
    paintOi(Number(snap.openInterest.openInterest), latestMark);
  }
  if (snap.depth && (snap.depth.bids || snap.depth.asks)) {
    onDepth(snap.depth);
  }
  if (snap.accounts && snap.accounts.longAccount) {
    const long = Number(snap.accounts.longAccount) * 100;
    const short = Number(snap.accounts.shortAccount) * 100;
    els.acct.textContent = `多 ${long.toFixed(1)}% · 空 ${short.toFixed(1)}%`;
    els.acctSub.textContent = "5 分钟 · 币安全网账户多空比";
  } else if (snap.accounts && snap.accounts.longShortRatio) {
    els.acct.textContent = `多空比 ${Number(snap.accounts.longShortRatio).toFixed(2)}`;
    els.acctSub.textContent = "5 分钟 · 币安全网账户多空比";
  }
  if (snap.taker && snap.taker.buySellRatio) {
    els.taker.textContent = `买卖比 ${Number(snap.taker.buySellRatio).toFixed(2)}`;
    els.takerSub.textContent = "5 分钟 · 币安主动买卖量比";
  }
  if (!snap.openInterest) els.oiUsd.textContent = "快照接口失败";
  if (!snap.accounts) els.acctSub.textContent = "5 分钟 · 快照接口失败";
  if (!snap.taker) els.takerSub.textContent = "5 分钟 · 快照接口失败";
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function liqNote() {
  const bands = LIQ_BUCKETS.map((bucket) => {
    const distance = (bucketDistance(bucket) * 100).toFixed(1);
    const share = Math.round(bucket.share * 100);
    return `${bucket.leverage}倍 ${distance}% / ${share}%`;
  }).join("，");
  return `估算，不是币安官方数据。金额 = 可见 500 档盘口里、走到强平距离为止的名义成交，再加上过去最多 15 根 1 分钟 K 线的对面主动成交。杠杆档按 ${bands}（距离是 1/杠杆减 0.4% 维持保证金，占比是假设）。全网账户多空比只用来拆持仓，账户数不等于仓位。盘口外面的价格不编造。`;
}

function clearEstimates() {
  lastEstimate = null;
  paintWick(null);
  paintLiq(null);
}

function paintWick(klines) {
  els.wickNote.textContent = WICK_NOTE;
  if (!klines) {
    els.wickCard.className = "dispatch";
    els.wickKicker.textContent = "K 线没到";
    els.wickProb.textContent = "—";
    els.wickSplit.textContent = "连不上 fapi 的 1 分钟 K 线时，这里先空着。";
    return;
  }
  const view = wickOutlook(klines);
  if (!view.ok) {
    els.wickCard.className = "dispatch";
    els.wickKicker.textContent = "样本还不够";
    els.wickProb.textContent = "—";
    els.wickSplit.textContent = `现在只有 ${view.sample} 根，至少要 8 根才算占比。`;
    return;
  }
  const up = view.direction === "up";
  const down = view.direction === "down";
  els.wickCard.className = up ? "dispatch is-up" : down ? "dispatch is-down" : "dispatch";
  const word = up ? "向上" : down ? "向下" : "没有明显方向";
  els.wickKicker.textContent = view.lean === "recent" && view.direction !== "none" ? `${word} · 近 15 分钟` : word;
  els.wickProb.textContent = `${Math.round(view.probability * 100)}%`;
  const lean = view.lean === "recent" ? `近 15 根改看${word}，概率按这 ${view.windowBars} 根。` : `按这 ${view.windowBars} 根计算。`;
  els.wickSplit.textContent = `上影 ${view.up} · 下影 ${view.down} · 共 ${view.sample} 根。${lean}`;
}

function paintLiq(snap) {
  els.liqNote.textContent = LIQ_NOTE;
  const book = snap?.book;
  const bids = book?.bids;
  const asks = book?.asks;
  const bestBid = Number(bids?.[0]?.[0]);
  const bestAsk = Number(asks?.[0]?.[0]);
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : NaN;
  const flow = takerFlow(snap?.klines, 15);
  const oiQty = Number(snap?.openInterest?.openInterest);
  const oiUsd = oiQty > 0 && latestMark > 0 ? oiQty * latestMark : NaN;
  const longShare = snap?.accounts?.longAccount ?? snap?.accounts?.longShortRatio;
  const share = snap?.accounts?.longAccount != null ? longShare : ratioToShare(snap?.accounts?.longShortRatio);
  const view = estimateLiqCapital({
    mid,
    bids,
    asks,
    oiUsd,
    longShare: share,
    flow,
  });
  if (!view.ok) {
    els.liqUp.textContent = "—";
    els.liqDown.textContent = "—";
    els.liqUpSub.textContent = "深度快照没到。连不上 fapi 时不算这笔钱。";
    els.liqDownSub.textContent = "买盘同样空着。20 档实时盘口太浅，不拿来冒充这笔账。";
    return;
  }
  const sameKind = view.up.complete === view.down.complete && (view.up.flow == null) === (view.down.flow == null);
  const cheaper = !sameKind ? null : view.up.capital === view.down.capital ? null : view.up.capital < view.down.capital ? "up" : "down";
  paintLiqSide(els.liqUp, els.liqUpSub, view.up, "up", cheaper === "up", flow);
  paintLiqSide(els.liqDown, els.liqDownSub, view.down, "down", cheaper === "down", flow);
}

function paintLiqSide(amountNode, subNode, side, direction, cheap, flow) {
  const headline = side.flow == null ? formatCompactUsd(side.book) : formatCompactUsd(side.capital);
  amountNode.textContent = cheap ? `${headline} · 更省` : headline;
  const flowText = side.flow == null
    ? "15 分钟主动成交还没到，上面只是可见盘口"
    : `盘口 ${formatCompactUsd(side.book)} + 近 ${flow?.bars || side.flowBars || 15} 分${direction === "up" ? "卖出" : "买入"} ${formatCompactUsd(side.flow)}`;
  const reached = direction === "up" ? side.reached * 100 : -side.reached * 100;
  const names = side.buckets.filter((bucket) => bucket.inside).map((bucket) => `${bucket.leverage}倍`);
  const reach = side.complete ? `已到 25 倍距离 ${formatSignedPct(reached)}` : `盘口只到 ${formatSignedPct(reached)}`;
  const band = names.length ? `走到 ${names.join("、")}` : "还没走到 100 倍";
  const oi = side.taggedOi > 0 ? ` · 按假设约 ${formatCompactUsd(side.taggedOi)} 仓` : "";
  subNode.textContent = `${flowText}。${reach}，${band}${oi}。`;
}

function ratioToShare(ratio) {
  const n = Number(ratio);
  if (!(n > 0)) return null;
  return n / (1 + n);
}

async function pullVix() {
  const gen = ++vixGen;
  if (vixAbort) vixAbort.abort();
  const ac = new AbortController();
  vixAbort = ac;
  clearTimeout(vixTimer);
  let delay = 60_000;
  try {
    const reading = await fetchVix(fetch, ac.signal);
    if (gen !== vixGen || ac.signal.aborted) return;
    if (!reading) delay = 20_000;
    paintVix(reading);
  } catch (error) {
    if (gen !== vixGen || error?.name === "AbortError") return;
    delay = 20_000;
    paintVix(null);
  }
  if (gen !== vixGen) return;
  vixTimer = setTimeout(pullVix, delay);
}

function paintVix(reading) {
  if (reading) heldVix = reading;
  const shown = reading || heldVix;
  const phase = shown ? moonPhaseForVix(shown.value) : null;
  if (phase) field.setOmen({ illum: phase.illum, fear: phase.fear, ready: true });
  else field.setOmen(null);
  els.omenName.textContent = phase ? phase.name : "月相未至";
  els.omenValue.textContent = shown ? shown.value.toFixed(2) : "—";
  els.omenTone.textContent = phase ? `${phase.tone} · ${phase.hint}` : "月色未定";
  for (const item of els.omenScale.querySelectorAll("[data-phase]")) {
    const on = Boolean(phase && item.dataset.phase === phase.id);
    item.classList.toggle("is-on", on);
    if (on) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  }
  if (!shown) {
    els.omenSource.textContent = "公开报价没读到。雅虎和 Cboe 不给浏览器跨域，r.jina.ai 中转也失败时，月相先空着。";
    return;
  }
  const when = shown.asOf ? ` · ${formatAsOf(shown.asOf)}` : "";
  const stale = reading ? "" : "刚刷新失败，仍是上一笔。";
  if (shown.source === "yahoo") {
    els.omenSource.textContent = `${stale}雅虎公开的 ^VIX ${shown.value.toFixed(2)}${when}。原站跨域读不了，经 r.jina.ai 取回。不是官方图。`;
    return;
  }
  els.omenSource.textContent = `${stale}Cboe 日线收盘 ${shown.value.toFixed(2)}${when}。报价中转失败后改用这份收盘。不是官方图。`;
}

function formatAsOf(asOf) {
  if (typeof asOf === "number") return formatClock(asOf);
  const match = String(asOf).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return String(asOf);
  return `${match[3]}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`;
}
