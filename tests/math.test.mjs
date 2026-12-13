import assert from "node:assert/strict";
import test from "node:test";
import {
  RULES,
  advantageSide,
  aggressorSide,
  barCaption,
  createBattleEnergy,
  describeLink,
  formatCompactUsd,
  formatCountdown,
  formatFunding,
  legendLines,
  logShare,
  attachVolumes,
  armyCount,
  customMarket,
  depthBands,
  describeCoin,
  fallbackMarkets,
  filterMarkets,
  marketsFromExchangeInfo,
  marketsFromTickers,
  scaledFireRules,
  wallStrength,
  bookCreatures,
  unitThresholds,
  UNIT_RULES,
  parseCoin,
  sharePair,
  shouldSampleDust,
  streakCopy,
  sumNotional,
  usdNotional,
  visualsForPrint,
  moonPhaseForVix,
  wickOutlook,
  takerFlow,
  estimateLiqCapital,
  cheaperLiqSide,
  bucketDistance,
  LIQ_BUCKETS,
} from "../js/math.js";
import { depthStreamUrls, marketSplitUrls, marketStreamUrl, restUrls } from "../js/binance.js";
import { fetchVix, parseCboeVix, parseYahooVix } from "../js/vix.js";

test("notional and aggressor side", () => {
  assert.equal(usdNotional("100", "2.5"), 250);
  assert.equal(usdNotional(0, 10), 0);
  assert.equal(usdNotional("nope", 1), 0);
  assert.equal(aggressorSide(false), "buy");
  assert.equal(aggressorSide(true), "sell");
});

test("coin query accepts short names and typed symbols", () => {
  assert.equal(parseCoin(""), "btc");
  assert.equal(parseCoin("?coin=btc"), "btc");
  assert.equal(parseCoin("?coin=ETH"), "eth");
  assert.equal(parseCoin("?coin=ethusdt"), "eth");
  assert.equal(parseCoin("?coin=doge"), "doge");
  assert.equal(parseCoin("?coin=SOLUSDT"), "sol");
  assert.equal(parseCoin("?coin=1000pepe"), "1000pepe");
  assert.equal(parseCoin("?coin=!!!"), "btc");
  assert.equal(describeCoin("solusdt").symbol, "SOLUSDT");
});

test("perpetual universe keeps USDT perps and can be searched", () => {
  const parsed = marketsFromExchangeInfo({
    symbols: [
      { symbol: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT", contractType: "PERPETUAL", status: "TRADING", marginAsset: "USDT" },
      { symbol: "BTCUSDT_240329", baseAsset: "BTC", quoteAsset: "USDT", contractType: "CURRENT_QUARTER", status: "TRADING" },
      { symbol: "ETHUSD_PERP", baseAsset: "ETH", quoteAsset: "USD", contractType: "PERPETUAL", status: "TRADING" },
      { symbol: "XRPUSDT", baseAsset: "XRP", quoteAsset: "USDT", contractType: "PERPETUAL", status: "BREAK" },
    ],
  });
  assert.deepEqual(parsed.map((market) => market.symbol), ["SOLUSDT"]);
  const ranked = attachVolumes(parsed, [{ symbol: "SOLUSDT", quoteVolume: "2500000" }]);
  assert.equal(ranked[0].quoteVolume, 2500000);
  const fromTickers = marketsFromTickers([
    { symbol: "DOGEUSDT", quoteVolume: "10" },
    { symbol: "BTCUSDT_240329", quoteVolume: "99" },
  ]);
  assert.deepEqual(fromTickers.map((market) => market.id), ["doge"]);
  const fallback = fallbackMarkets();
  assert.ok(fallback.some((market) => market.symbol === "BTCUSDT"));
  assert.ok(fallback.some((market) => market.symbol === "1000PEPEUSDT"));
  assert.equal(filterMarkets(fallback, "sol").some((market) => market.id === "sol"), true);
  assert.equal(customMarket("sol", fallback), null);
  assert.equal(customMarket("notalist", fallback).symbol, "NOTALISTUSDT");
  assert.equal(fallback.some((market) => market.symbol === "TSLAUSDT" && market.equity), true);
  assert.equal(fallback.some((market) => market.symbol === "BTCUSDT" && market.equity), false);
  const tagged = marketsFromExchangeInfo({
    symbols: [
      { symbol: "NVDAUSDT", baseAsset: "NVDA", quoteAsset: "USDT", contractType: "PERPETUAL", status: "TRADING", underlyingSubType: ["TradFi"] },
    ],
  });
  assert.equal(tagged[0].equity, true);
  assert.equal(customMarket("??", fallback), null);
});

test("compact usd and countdown use synthetic values", () => {
  assert.equal(formatCompactUsd(15_000), "1.5万");
  assert.equal(formatCompactUsd(50_000), "5万");
  assert.equal(formatCompactUsd(250_000), "25万");
  assert.equal(formatCompactUsd(500_000), "50万");
  assert.equal(formatCompactUsd(700_000), "70万");
  assert.equal(formatCompactUsd(1_000_000), "100万");
  assert.equal(formatCompactUsd(1_500_000), "150万");
  assert.equal(formatFunding(0.0001), "+0.0100%");
  assert.equal(formatFunding(-0.00025), "-0.0250%");
  assert.equal(formatCountdown(3_661_000, 0), "01:01:01");
  assert.equal(formatCountdown(0, 5_000), "00:00:00");
  assert.equal(formatCountdown("nope", 0), "—");
});

test("advantage boundaries", () => {
  assert.equal(advantageSide({ buy: 0.58, sell: 0.42, total: 500_000 }), "buy");
  assert.equal(advantageSide({ buy: 0.42, sell: 0.58, total: 500_000 }), "sell");
  assert.equal(advantageSide({ buy: 0.579, sell: 0.421, total: 500_000 }), null);
  assert.equal(advantageSide({ buy: 1, sell: 0, total: 499_999 }), null);
  assert.equal(sharePair(0, 0).buy, 0.5);
});

test("book notional and log width stay inside 0..1", () => {
  assert.equal(sumNotional([["100", "2"], ["50", "1"]]), 250);
  assert.equal(sumNotional(null), 0);
  assert.equal(logShare(0, 10), 0);
  assert.ok(logShare(10, 10) <= 1);
  assert.ok(logShare(10, 100) > 0);
});

test("print tiers at the futures thresholds", () => {
  const base = {
    prevSpike: 0,
    nextSpike: 0,
    prevSurge: 0,
    nextSurge: 0,
    underPressure: false,
    spikeReady: true,
    surgeReady: true,
  };
  assert.deepEqual(visualsForPrint({ ...base, side: "buy", usd: 14_999 }), []);
  assert.equal(visualsForPrint({ ...base, side: "buy", usd: 15_000 })[0].tier, "spark");
  assert.equal(visualsForPrint({ ...base, side: "sell", usd: 50_000 })[0].tier, "volley");
  assert.equal(visualsForPrint({ ...base, side: "sell", usd: 249_999 })[0].type, "shot");
  const bomb = visualsForPrint({ ...base, side: "buy", usd: 250_000 })[0];
  assert.equal(bomb.type, "bomb");
  assert.equal(bomb.reason, "print");
  assert.equal(visualsForPrint({ ...base, side: "buy", usd: 999_999 })[0].type, "bomb");
  const drop = visualsForPrint({ ...base, side: "sell", usd: 1_000_000 })[0];
  assert.equal(drop.type, "airdrop");
  assert.equal(drop.reason, "print");
});

test("a 3 second spike becomes one bomb, not another shot", () => {
  const event = visualsForPrint({
    side: "sell",
    usd: 200_000,
    prevSpike: 600_000,
    nextSpike: 800_000,
    prevSurge: 0,
    nextSurge: 200_000,
    underPressure: false,
    spikeReady: true,
    surgeReady: true,
  })[0];
  assert.equal(event.type, "bomb");
  assert.equal(event.reason, "spike");
  assert.equal(event.usd, 800_000);
});

test("support airdrop only while that side is under pressure", () => {
  const surge = visualsForPrint({
    side: "buy",
    usd: 200_000,
    prevSpike: 0,
    nextSpike: 200_000,
    prevSurge: 1_400_000,
    nextSurge: 1_600_000,
    underPressure: true,
    spikeReady: true,
    surgeReady: true,
  })[0];
  assert.equal(surge.type, "airdrop");
  assert.equal(surge.reason, "surge");
  const ignored = visualsForPrint({
    side: "buy",
    usd: 200_000,
    prevSpike: 0,
    nextSpike: 200_000,
    prevSurge: 1_400_000,
    nextSurge: 1_600_000,
    underPressure: false,
    spikeReady: true,
    surgeReady: true,
  });
  assert.equal(ignored[0].type, "shot");
});

test("whale print is an airdrop and does not also become a bomb", () => {
  const events = visualsForPrint({
    side: "buy",
    usd: 2_000_000,
    prevSpike: 0,
    nextSpike: 2_000_000,
    prevSurge: 0,
    nextSurge: 2_000_000,
    underPressure: true,
    spikeReady: true,
    surgeReady: true,
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].reason, "print");
});

test("battle energy: spike, surge, and print paths", () => {
  const battle = createBattleEnergy();
  const seen = [];
  for (let i = 0; i < 4; i += 1) {
    const result = battle.push(i * 100, "buy", 200_000);
    seen.push(result.events.map((event) => `${event.type}:${event.reason}`).join("|"));
  }
  assert.deepEqual(seen, ["shot:print", "shot:print", "shot:print", "bomb:spike"]);

  const calm = createBattleEnergy();
  calm.push(0, "buy", 5_000_000);
  calm.push(0, "sell", 200_000);
  const drops = [];
  for (let i = 1; i <= 8; i += 1) {
    drops.push(...calm.push(i * 400, "sell", 200_000).events.filter((event) => event.type === "airdrop"));
  }
  assert.equal(drops.length, 1);
  assert.equal(drops[0].reason, "surge");

  const leading = createBattleEnergy();
  const leadingDrops = [];
  for (let i = 0; i < 8; i += 1) {
    leadingDrops.push(
      ...leading.push(i * 400, "sell", 200_000).events.filter((event) => event.type === "airdrop"),
    );
  }
  assert.equal(leadingDrops.length, 0);
});

test("spike bomb respects cooldown until the burst is rebuilt", () => {
  const battle = createBattleEnergy({ bombSpikeCooldownMs: 10_000 });
  battle.push(0, "buy", 200_000);
  battle.push(100, "buy", 200_000);
  battle.push(200, "buy", 200_000);
  const first = battle.push(300, "buy", 200_000);
  assert.equal(first.events.some((event) => event.reason === "spike"), true);

  battle.push(4_000, "buy", 200_000);
  battle.push(4_100, "buy", 200_000);
  battle.push(4_200, "buy", 200_000);
  const cooled = battle.push(4_300, "buy", 200_000);
  assert.equal(cooled.events.some((event) => event.reason === "spike"), false);

  battle.push(12_000, "buy", 200_000);
  battle.push(12_100, "buy", 200_000);
  battle.push(12_200, "buy", 200_000);
  const again = battle.push(12_300, "buy", 200_000);
  assert.equal(again.events.some((event) => event.reason === "spike"), true);
});

test("victory needs 20 continuous seconds and does not repeat until the lead drops", () => {
  const battle = createBattleEnergy();
  battle.push(0, "buy", 600_000);
  battle.push(0, "sell", 100_000);
  assert.equal(battle.snapshot(0).leader, "buy");
  assert.equal(battle.tick(19_999).events.some((event) => event.type === "victory"), false);

  const won = battle.tick(20_000);
  assert.equal(won.events.filter((event) => event.type === "victory").length, 1);
  assert.equal(won.events[0].side, "buy");
  assert.equal(battle.tick(21_000).events.some((event) => event.type === "victory"), false);
  assert.equal(battle.tick(40_000).events.some((event) => event.type === "victory"), false);
  assert.equal(streakCopy(battle.snapshot(8_000)).title, "多军占优 8 秒");

  const dropped = battle.push(21_000, "sell", 400_000);
  assert.equal(dropped.state.leader, null);
  battle.push(22_000, "buy", 1_000_000);
  assert.equal(battle.snapshot(22_000).leader, "buy");
  assert.equal(battle.tick(41_999).events.some((event) => event.type === "victory"), false);
  const second = battle.tick(42_000);
  assert.equal(second.events.filter((event) => event.type === "victory").length, 1);
  assert.equal(second.events[0].side, "buy");
});

test("the other side taking the lead resets the 20 second clock", () => {
  const battle = createBattleEnergy();
  battle.push(0, "buy", 600_000);
  battle.push(0, "sell", 100_000);
  battle.push(10_000, "sell", 2_000_000);
  assert.equal(battle.snapshot(10_000).leader, "sell");
  assert.equal(battle.tick(20_000).events.some((event) => event.type === "victory"), false);
  const won = battle.tick(30_000);
  assert.equal(won.events.filter((event) => event.type === "victory").length, 1);
  assert.equal(won.events[0].side, "sell");
});

test("thin volume never starts the victory clock", () => {
  const battle = createBattleEnergy();
  battle.push(0, "buy", 100);
  battle.push(0, "sell", 10);
  assert.equal(battle.snapshot(0).leader, null);
  assert.equal(battle.tick(30_000).events.length, 0);
  assert.equal(streakCopy(battle.snapshot(30_000)).title, "胶着");
});

test("legend and link copy stay tied to the rules", () => {
  const text = legendLines().map((line) => `${line.title} ${line.text}`).join("\n");
  assert.match(text, /20 秒/);
  assert.match(text, /25万/);
  assert.match(text, /100万/);
  assert.match(text, /70万/);
  assert.match(text, /150万/);
  assert.match(text, /58%/);
  assert.match(text, /50万/);
  assert.match(text, /不是币安官方指标/);
  assert.match(barCaption(), /不是币安官方指标/);
  assert.equal(describeLink({ market: "open", msSinceTrade: 1000, rest: "ok" }).code, "live");
  assert.equal(describeLink({ market: "open", msSinceTrade: 9000, rest: "ok" }).code, "lagging");
  assert.equal(describeLink({ market: "open", msSinceTrade: 1000, rest: "fail" }).code, "degraded");
  assert.equal(describeLink({ market: "connecting", rest: "fail", failCount: 2 }).code, "blocked");
  assert.equal(describeLink({ market: "down", rest: "ok", failCount: 3 }).code, "snapshot");
});

test("walls follow depth and armies follow energy", () => {
  const book = depthBands(
    [["100", "10"], ["99.2", "10"], ["98", "10"]],
    [["100.2", "2"], ["101", "2"]],
  );
  assert.ok(book.mid > 100 && book.mid < 100.2);
  assert.ok(book.bid.one > book.ask.one);
  assert.ok(book.bid.half > 0);
  assert.ok(wallStrength(book.bid.one, book.ask.one).bid > wallStrength(book.bid.one, book.ask.one).ask);
  assert.equal(armyCount(0, 0), 4);
  assert.ok(armyCount(2_000_000) > armyCount(200_000));
  assert.ok(armyCount(200_000) > armyCount(20_000));
  assert.ok(armyCount(9_000_000, 1_000_000) > armyCount(1_000_000, 9_000_000));
  assert.equal(armyCount(50_000_000), 46);
});

test("stock fire tiers scale and crypto majors stay fixed", () => {
  const crypto = scaledFireRules(20_000_000_000, false);
  assert.equal(crypto.scaled, false);
  assert.equal(crypto.bombUsd, 250_000);
  const thin = scaledFireRules(5_000_000, true);
  assert.equal(thin.scaled, true);
  assert.ok(thin.bombUsd < 250_000);
  assert.ok(thin.airdropUsd > thin.bombUsd);
  assert.equal(thin.overrides.victoryHoldMs, undefined);
});

test("dust sampling never promotes a full shot", () => {
  assert.equal(shouldSampleDust(20_000, () => 0), false);
  assert.equal(shouldSampleDust(3_000, () => 0), true);
  assert.equal(shouldSampleDust(3_000, () => 0.99), false);
  assert.equal(shouldSampleDust(100, () => 0), false);
});

test("stream urls stay on the futures market and public paths", () => {
  assert.match(marketStreamUrl("BTCUSDT"), /^wss:\/\/fstream\.binance\.com\/market\/stream\?streams=btcusdt@aggTrade/);
  assert.match(marketStreamUrl("ETHUSDT"), /ethusdt@forceOrder/);
  for (const url of marketSplitUrls("BTCUSDT")) {
    assert.match(url, /^wss:\/\/fstream\.binance\.com\/market\/ws\//);
  }
  const depth = depthStreamUrls("ETHUSDT");
  assert.match(depth[0], /\/public\/stream\?streams=ethusdt@depth20@100ms/);
  assert.match(depth[1], /\/public\/ws\/ethusdt@depth20@100ms/);
  const rest = restUrls("BTCUSDT");
  assert.match(rest.premium, /^https:\/\/fapi\.binance\.com\/fapi\/v1\/premiumIndex/);
  assert.match(rest.openInterest, /openInterest\?symbol=BTCUSDT/);
  assert.match(rest.accounts, /globalLongShortAccountRatio/);
  assert.match(rest.taker, /takerlongshortRatio/);
  assert.match(rest.klines, /klines\?symbol=BTCUSDT&interval=1m&limit=60/);
  assert.match(rest.book, /depth\?symbol=BTCUSDT&limit=500/);
  assert.equal(RULES.victoryHoldMs, 20_000);
  assert.equal(RULES.bombUsd, 250_000);
  assert.equal(RULES.airdropUsd, 1_000_000);
  assert.equal(RULES.shotMinUsd, 15_000);
});

test("book levels become giants, cannons, and dragons", () => {
  const gates = unitThresholds(1);
  assert.equal(gates.giantUsd, UNIT_RULES.giantUsd);
  assert.equal(gates.cannonUsd, 200_000);
  assert.equal(gates.dragonUsd, 500_000);
  const side = bookCreatures([
    ["100", "800"],
    ["100", "2500"],
    ["100", "7000"],
    ["100", "900"],
    ["100", "100"],
  ], gates);
  assert.deepEqual(side.dragons, [700_000]);
  assert.deepEqual(side.cannons, [250_000]);
  assert.deepEqual(side.giants, [90_000, 80_000]);
  const thin = unitThresholds(0.02);
  assert.ok(thin.giantUsd < gates.giantUsd);
  assert.ok(thin.dragonUsd > thin.cannonUsd);
  const legend = legendLines().map((line) => line.text).join("");
  assert.match(legend, /火龙/);
  assert.match(legend, /不再代表成交或挂单/);
});

test("moon phases follow the fear index from full to dark", () => {
  assert.equal(moonPhaseForVix(14.99).id, "full");
  assert.equal(moonPhaseForVix(15).id, "gibbous");
  assert.equal(moonPhaseForVix(19.99).name, "凸月");
  assert.equal(moonPhaseForVix(20).id, "quarter");
  assert.equal(moonPhaseForVix(25).id, "crescent");
  assert.equal(moonPhaseForVix(30).id, "new");
  assert.equal(moonPhaseForVix(39.99).id, "new");
  assert.equal(moonPhaseForVix(40).id, "dark");
  assert.equal(moonPhaseForVix(80).illum, 0);
  assert.equal(moonPhaseForVix(-1), null);
  assert.equal(moonPhaseForVix("nope"), null);
  assert.ok(moonPhaseForVix(12).illum > moonPhaseForVix(22).illum);
  assert.ok(moonPhaseForVix(22).illum > moonPhaseForVix(33).illum);
});

test("wick share is a count over recent one-minute bars", () => {
  const body = () => [0, 100, 100.3, 99.8, 100.1];
  const upper = () => [0, 100, 102, 99.9, 100.2];
  const lower = () => [0, 100, 100.1, 98, 99.8];
  const rows = [];
  for (let i = 0; i < 45; i += 1) rows.push(i < 12 ? upper() : body());
  for (let i = 0; i < 15; i += 1) rows.push(i < 4 ? lower() : body());
  const flipped = wickOutlook(rows);
  assert.equal(flipped.ok, true);
  assert.equal(flipped.up, 12);
  assert.equal(flipped.down, 4);
  assert.equal(flipped.direction, "down");
  assert.equal(flipped.lean, "recent");
  assert.equal(flipped.probability, 4 / 15);

  const steady = rows.slice(0, 45).concat(Array.from({ length: 15 }, () => body()));
  const hour = wickOutlook(steady);
  assert.equal(hour.direction, "up");
  assert.equal(hour.lean, "hour");
  assert.equal(hour.probability, 12 / 60);
  assert.equal(wickOutlook([upper()]).ok, false);
  const dust = Array.from({ length: 20 }, () => [0, 100, 100.02, 99.99, 100.01]);
  assert.equal(wickOutlook(dust).up, 0);
  assert.equal(wickOutlook(dust).down, 0);
});

test("liquidation capital only spends visible book plus known flow", () => {
  assert.equal(Number(bucketDistance(LIQ_BUCKETS[0]).toFixed(3)), 0.006);
  assert.equal(Number(bucketDistance(LIQ_BUCKETS[1]).toFixed(3)), 0.016);
  assert.equal(Number(bucketDistance(LIQ_BUCKETS[2]).toFixed(3)), 0.036);
  const full = estimateLiqCapital({
    mid: 100,
    asks: [["100.6", "1"], ["101.6", "1"], ["103.6", "1"], ["110", "10"]],
    bids: [["99.4", "1"], ["98.4", "1"], ["96.4", "1"], ["90", "10"]],
    oiUsd: 10_000_000,
    longShare: 0.6,
    flow: { buy: 500, sell: 1000, bars: 15 },
  });
  assert.equal(full.ok, true);
  assert.equal(full.up.complete, true);
  assert.equal(Number(full.up.book.toFixed(1)), 305.8);
  assert.equal(full.up.capital, full.up.book + 1000);
  assert.equal(full.up.buckets.filter((bucket) => bucket.inside).length, 3);
  assert.equal(full.down.oiSide, 6_000_000);
  assert.ok(full.up.capital < full.down.capital || full.down.book !== full.up.book);
  const thin = estimateLiqCapital({
    mid: 100,
    asks: [["100.6", "1"], ["101", "1"]],
    bids: [["99", "2"]],
    oiUsd: 10_000_000,
    longShare: "60",
    flow: { sell: 10, buy: 10, bars: 15 },
  });
  assert.equal(thin.up.complete, false);
  assert.deepEqual(
    thin.up.buckets.filter((bucket) => bucket.inside).map((bucket) => bucket.leverage),
    [100],
  );
  assert.equal(thin.up.book, 100.6 + 101);
  assert.ok(Math.abs(thin.up.taggedOi - 10_000_000 * 0.4 * 0.08) < 1);
  assert.equal(estimateLiqCapital({ mid: 100, bids: [], asks: [["101", "1"]] }).ok, false);
  const kline = [0, 1, 1, 1, 1, 0, 0, 1000, 0, 0, 400, 0];
  assert.deepEqual(takerFlow([kline, kline], 15), { buy: 800, sell: 1200, bars: 2 });
});

test("liquidation comparison requires matching full coverage and flow", () => {
  const input = {
    mid: 100,
    asks: [[103.6, 1]],
    bids: [[96.4, 2]],
    flow: { buy: 500, sell: 100, bars: 15 },
  };
  assert.equal(cheaperLiqSide(estimateLiqCapital(input)), "up");
  assert.equal(cheaperLiqSide(estimateLiqCapital({ ...input, asks: [[100.2, 1]] })), null);
  assert.equal(cheaperLiqSide(estimateLiqCapital({ ...input, asks: [[100.2, 1]], bids: [[99.8, 2]] })), null);
  assert.equal(cheaperLiqSide(estimateLiqCapital({ ...input, flow: { ...input.flow, bars: 14 } })), null);
  const missingFlow = estimateLiqCapital({ ...input, flow: { buy: null, sell: null, bars: 15 } });
  assert.equal(missingFlow.up.flow, null);
  assert.equal(cheaperLiqSide(missingFlow), null);
});

test("missing account ratios do not allocate open interest", () => {
  const input = {
    mid: 100,
    asks: [[103.6, 1]],
    bids: [[96.4, 1]],
    oiUsd: 1_000_000,
  };
  for (const longShare of [null, undefined, "", "  "]) {
    const view = estimateLiqCapital({ ...input, longShare });
    assert.equal(view.longShare, null);
    assert.equal(view.up.taggedOi, null);
    assert.equal(view.down.taggedOi, null);
  }
  const zero = estimateLiqCapital({ ...input, longShare: "0" });
  assert.equal(zero.up.oiSide, 1_000_000);
  assert.equal(zero.down.oiSide, 0);
});

test("vix parsers and relay order", async () => {
  const wrapped = 'Title:\n\nMarkdown Content:\n{"chart":{"result":[{"meta":{"regularMarketPrice":20.71,"regularMarketTime":1796298571}}]}}';
  const yahoo = parseYahooVix(wrapped);
  assert.equal(yahoo.value, 20.71);
  assert.equal(yahoo.source, "yahoo");
  assert.equal(yahoo.asOf, 1796298571000);
  assert.equal(parseYahooVix('{"regularMarketPrice":1}'), null);
  assert.equal(parseYahooVix("no quote"), null);
  const cboe = parseCboeVix("DATE,OPEN,HIGH,LOW,CLOSE\n12/01/2026,21,21,19,19.26\n12/02/2026,19.8,19.9,18.1,18.38\n");
  assert.equal(cboe.value, 18.38);
  assert.equal(cboe.asOf, "12/02/2026");
  assert.equal(parseCboeVix("not a csv"), null);

  const calls = [];
  const reading = await fetchVix(async (url) => {
    calls.push(url);
    if (String(url).includes("chart")) {
      return { ok: true, text: async () => '{"regularMarketPrice":18.5,"regularMarketTime":1700000000}' };
    }
    return { ok: false, text: async () => "" };
  });
  assert.equal(reading.value, 18.5);
  assert.equal(reading.source, "yahoo");
  assert.equal(reading.via, "relay");
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^https:\/\/r\.jina\.ai\/https:\/\/query2\.finance\.yahoo\.com\//);

  const daily = await fetchVix(async (url) => {
    if (String(url).includes("chart")) return { ok: false, text: async () => "" };
    return { ok: true, text: async () => "noise\n12/02/2026,19,20,18,18.38\n" };
  });
  assert.equal(daily.source, "cboe");
  assert.equal(daily.value, 18.38);
});
