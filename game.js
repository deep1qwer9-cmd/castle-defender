/* Castle Defender — Tower Defense engine (v2) */
(function () {
'use strict';

const $ = (id) => document.getElementById(id);

// ============ DOM ============
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d');
const livesEl = $('lives');
const goldEl = $('gold');
const waveEl = $('wave');
const scoreEl = $('score');
const gemsDisplayEl = $('gems-display');
const towerSelectEl = $('tower-select');
const btnStartWave = $('btn-start-wave');
const btnSpeed = $('btn-speed');
const btnSound = $('btn-sound');
const btnPause = $('btn-pause');
const towerInfoEl = $('tower-info');
const comboDisplay = $('combo-display');
const overlayScreen = $('screen-overlay');
const overlayContent = $('overlay-content');

// ============ META (persistent) ============
const meta = {
  gems: 0,
  totalGoldEarned: 0,
  lifetimeGold: 0,
  totalGoldSpent: 0,
  totalKills: 0,
  gamesWon: 0,
  gamesPlayed: 0,
  shopLevels: {},
  unlockedSkins: ['default'],
  activeSkin: 'default',
  achievements: {},
  dailyDay: 1,
  dailyStreakStart: 0,
  dailyClaimed: false,
  maxCombo: 0,
  maxTowerLevel: 1,
  perfectWaves: 0,
  maxWaveReached: 0,
  highScore: 0,
  lang: 'ru',
  doubleScore: false,
  worldBossDamage: 0,
  worldBossHp: -1,
  worldBossDate: '',
  lastDailyRun: 0,
  dailyBestScore: 0,
  soundOff: false,
};

let saveFailed = false;

// Every call writes to localStorage immediately (cheap, tiny payload) so an
// instant refresh can never lose coins; the cloud write is debounced in the SDK.
function persist(immediate) {
  try {
    YandexSDK.saveLocal(meta);
    if (immediate) YandexSDK.flushCloud();
    else YandexSDK.saveCloud(meta);
    saveFailed = false;
  } catch (e) { saveFailed = true; }
}

// localStorage is blocked on some file:// and private-mode setups — detect it early
// so we can warn the player instead of silently losing their progress.
function storageAvailable() {
  try {
    const k = '__cd_probe__';
    localStorage.setItem(k, '1');
    const ok = localStorage.getItem(k) === '1';
    localStorage.removeItem(k);
    return ok;
  } catch (e) { return false; }
}

function loadMeta() {
  try {
    const d = YandexSDK.getSavedData() || {};
    Object.keys(meta).forEach((k) => {
      if (d[k] !== undefined && d[k] !== null) {
        if (k === 'shopLevels' || k === 'achievements') meta[k] = Object.assign({}, d[k]);
        else if (k === 'unlockedSkins') meta[k] = Array.isArray(d[k]) ? d[k] : ['default'];
        else meta[k] = d[k];
      }
    });
  } catch (e) {}
  if (!Array.isArray(meta.unlockedSkins) || !meta.unlockedSkins.includes('default')) meta.unlockedSkins = ['default'];
}

// ============ RUNTIME STATE ============
const S = {
  screen: 'main-menu',
  mode: 'normal',           // normal | daily | worldboss
  paused: false,
  running: false,
  finished: false,

  cellSize: 36, cols: GameContent.GRID_COLS, rows: GameContent.GRID_ROWS,
  offX: 0, offY: 0, pathSet: null,

  gold: 0, lives: 0, maxLives: 20, score: 0, wave: 0, waveActive: false,
  waveStartLives: 0, perfectWaves: 0,

  towers: [], enemies: [], projectiles: [], particles: [], texts: [], effects: [],

  selType: null, selTower: null, hover: null,

  combo: 0, comboTimer: 0, maxCombo: 0, maxTowerLevel: 1,

  spawnQueue: [], spawnTimer: 0, enemiesAlive: 0,

  shake: 0, shakeX: 0, shakeY: 0,

  speed: 1, lastTime: 0, dt: 0, time: 0,

  tutorialShown: false, tutorialTimer: 0,

  lastInterstitial: 0, interstitialCd: 60000,
  runGoldEarned: 0, runKills: 0, bossDamage: 0,
  wonThisRun: false,

  dailySeed: 0, dailyMods: [], dailyRewardGiven: false,
};

// ============ SCREEN MANAGEMENT ============
function showScreen(name) {
  S.screen = name;
  $('screen-main-menu').classList.toggle('hidden', name !== 'main-menu');
  $('screen-game').classList.toggle('hidden', name !== 'game');
  $('screen-pause').classList.toggle('hidden', name !== 'pause');
  overlayScreen.classList.toggle('hidden', name !== 'overlay');
  if (name === 'game') { resizeCanvas(); }
}

function openOverlay(html) {
  overlayContent.innerHTML = html;
  showScreen('overlay');
}
function closeOverlay() {
  overlayScreen.classList.add('hidden');
  if (S.running && !S.finished) showScreen(S.paused ? 'pause' : 'game');
  else showScreen('main-menu');
}

// ============ CANVAS ============
function resizeCanvas() {
  const W = window.innerWidth, H = window.innerHeight;

  const oldCell = S.cellSize, oldOffX = S.offX, oldOffY = S.offY;
  const hadLayout = oldCell > 0;

  const cs = Math.min((W * 0.94) / S.cols, (H - 190) / S.rows, 56);
  const newCell = Math.max(18, Math.floor(cs));
  const gw = newCell * S.cols, gh = newCell * S.rows;
  const newOffX = Math.floor((W - gw) / 2);
  const newOffY = Math.floor(60 + Math.max(0, (H - 190 - gh) / 2));

  canvas.width = W; canvas.height = H;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';

  S.cellSize = newCell; S.offX = newOffX; S.offY = newOffY;

  // Window <-> fullscreen changes the grid scale: everything placed on the board
  // must be re-anchored, otherwise towers drift off their cells and enemies
  // leave the path.
  if (hadLayout && (oldCell !== newCell || oldOffX !== newOffX || oldOffY !== newOffY)) {
    remapBoard(oldCell, oldOffX, oldOffY);
  }
}

// Re-anchor all board entities after the grid geometry changed.
function remapBoard(oldCell, oldOffX, oldOffY) {
  const WP = GameContent.PATH_WAYPOINTS;
  const S2 = S;

  // Towers are anchored to their cell
  S2.towers.forEach((t) => {
    t.x = S2.offX + t.col * S2.cellSize + S2.cellSize / 2;
    t.y = S2.offY + t.row * S2.cellSize + S2.cellSize / 2;
  });

  // Enemies keep the exact path progress: distance still to walk, in cell units
  S2.enemies.forEach((e) => {
    if (!e.alive) return;
    if (e.wp >= WP.length - 1) return;
    const nw = WP[e.wp + 1];
    const pw = WP[e.wp];

    const oldNx = oldOffX + nw.col * oldCell + oldCell / 2;
    const oldNy = oldOffY + nw.row * oldCell + oldCell / 2;
    let remainingCells = Math.hypot(oldNx - e.x, oldNy - e.y) / oldCell;
    if (!isFinite(remainingCells)) remainingCells = 0;
    remainingCells = Math.max(0, Math.min(1, remainingCells));

    const newNx = S2.offX + nw.col * S2.cellSize + S2.cellSize / 2;
    const newNy = S2.offY + nw.row * S2.cellSize + S2.cellSize / 2;

    const dirX = Math.sign(nw.col - pw.col);
    const dirY = Math.sign(nw.row - pw.row);

    e.x = newNx - dirX * remainingCells * S2.cellSize;
    e.y = newNy - dirY * remainingCells * S2.cellSize;
  });

  // In-flight projectiles and cosmetic particles would need pointless rescaling
  S2.projectiles.length = 0;
  S2.particles.length = 0;
  S2.texts.length = 0;
  S2.effects.length = 0;

  // The selection ring follows its tower automatically; nothing else to update
}

// Coin is drawn by CSS (.coin-icon) so it works in static HTML and dynamic markup alike
const COIN = '<span class="coin-icon" aria-hidden="true"></span>';

// Rewarded-ad crystal faucet settings
const FREE_GEMS_AMOUNT = 15;
const FREE_GEMS_COOLDOWN = 5 * 60 * 1000; // 5 minutes between free-gem ads

// VK catalog requires a support channel: a community, an in-game page or an author page
const SUPPORT_URL = 'https://vk.ru/id200010866059';

// Fills every static <span class="ico" data-svg="name"> placeholder with inline SVG
function hydrateIcons() {
  const nodes = document.querySelectorAll('[data-svg]');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const name = el.getAttribute('data-svg');
    if (!name || !GameContent.ICONS[name]) continue;
    el.innerHTML = GameContent.ICONS[name];
  }
}

function setLabel(id, text) {
  const el = $(id);
  if (!el) return;
  const l = el.querySelector('.label');
  if (l) l.textContent = text;
  else el.textContent = text;
}

// Inline SVG icon helper — never depends on emoji fonts
function ic(name, cls) {
  const svg = (GameContent.ICONS && GameContent.ICONS[name]) || '';
  if (!svg) return '';
  return '<span class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + svg + '</span>';
}

// ============ TOWER BAR ============
function buildTowerBar() {
  towerSelectEl.innerHTML = '';
  Object.values(GameContent.TOWERS).forEach((def) => {
    const b = document.createElement('button');
    b.className = 'tower-btn';
    b.dataset.type = def.id;
    b.title = YandexSDK.nm('tower', def.id, def.id) + ' — ' + def.cost;
    b.innerHTML = '<span class="tower-icon" style="color:' + def.levels[0].color + '">' +
        (def.iconSvg || '') + '</span>' +
      '<span class="tower-cost">' + COIN + def.cost + '</span>';
    b.addEventListener('click', () => {
      S.selType = (S.selType === def.id) ? null : def.id;
      S.selTower = null; towerInfoEl.classList.add('hidden');
      AudioEngine.sfxClick(); refreshTowerBar();
    });
    towerSelectEl.appendChild(b);
  });
  refreshTowerBar();
}

function refreshTowerBar() {
  Array.from(towerSelectEl.children).forEach((b) => {
    const def = GameContent.TOWERS[b.dataset.type];
    b.classList.toggle('selected', S.selType === b.dataset.type);
    b.classList.toggle('disabled', S.gold < def.cost);
  });
}

// ============ INPUT ============
function cellFromEvent(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const x = clientX - r.left, y = clientY - r.top;
  const col = Math.floor((x - S.offX) / S.cellSize);
  const row = Math.floor((y - S.offY) / S.cellSize);
  if (col >= 0 && col < S.cols && row >= 0 && row < S.rows) return { col, row };
  return null;
}

function onTap(clientX, clientY) {
  if (S.screen !== 'game' || S.paused || S.finished) return;
  if (!S.tutorialShown) { S.tutorialShown = true; }

  const cell = cellFromEvent(clientX, clientY);
  if (!cell) { hideTowerPanel(); return; }

  const existing = S.towers.find((t) => t.col === cell.col && t.row === cell.row);
  if (existing) { showTowerPanel(existing); return; }

  if (S.pathSet.has(cell.col + ',' + cell.row)) { hideTowerPanel(); return; }
  if (S.selType) placeTower(cell.col, cell.row, S.selType);
  else hideTowerPanel();
}

let touchHandledAt = 0;

canvas.addEventListener('click', (e) => {
  // Ignore the synthetic click that mobile browsers fire right after a touch
  if (Date.now() - touchHandledAt < 700) return;
  onTap(e.clientX, e.clientY);
});
canvas.addEventListener('mousemove', (e) => {
  if (S.screen === 'game') S.hover = cellFromEvent(e.clientX, e.clientY);
});
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  touchHandledAt = Date.now();
  const t = e.touches[0];
  if (!t) return;
  S.hover = cellFromEvent(t.clientX, t.clientY);
  onTap(t.clientX, t.clientY);
}, { passive: false });
canvas.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ============ TOWERS ============
function placeTower(col, row, type) {
  const def = GameContent.TOWERS[type];
  if (!def || S.gold < def.cost) {
    floatText('Need gold', col, row, '#ff5555'); return;
  }
  S.gold -= def.cost;
  meta.totalGoldSpent += def.cost;
  const t = {
    id: Date.now() + Math.random(), type, col, row, level: 0, timer: 0,
    angle: -Math.PI / 2,
    x: S.offX + col * S.cellSize + S.cellSize / 2,
    y: S.offY + row * S.cellSize + S.cellSize / 2,
  };
  S.towers.push(t);
  AudioEngine.sfxPlace();
  burst(t.x, t.y, def.levels[0].color, 10);
  refreshTowerBar(); updateHUD();
}

function shopBonus(id) {
  const item = GameContent.SHOP_ITEMS.find((s) => s.id === id);
  if (!item) return 0;
  return item.effect(meta.shopLevels[id] || 0);
}

function stats(t) {
  const def = GameContent.TOWERS[t.type];
  const lv = def.levels[t.level];
  const dmgMul = 1 + shopBonus('damageBonus') / 100;
  const spdMul = Math.max(0.35, 1 - shopBonus('speedBonus') / 100);
  return {
    damage: lv.damage * dmgMul,
    range: lv.range + shopBonus('rangeBonus'),
    cooldown: lv.attackSpeed * spdMul,
    color: lv.color, name: YandexSDK.nm('tower', t.type, lv.name) + ' ' + (t.level + 1),
    special: def.special, damageType: def.damageType,
    projectileColor: def.projectileColor,
    projectileSpeed: def.projectileSpeed,
    projectileSize: def.projectileSize,
    splashRadius: def.splashRadius || 0,
    aoeRadius: def.aoeRadius || 0,
    slowAmount: def.slowAmount || 0,
    slowDuration: def.slowDuration || 0,
    chainCount: def.chainCount || 0,
    chainRange: def.chainRange || 0,
    poisonDamage: def.poisonDamage || 0,
    poisonDuration: def.poisonDuration || 0,
    critChance: def.critChance || 0,
    critMult: def.critMult || 1,
  };
}

function upgradeTower(t) {
  const def = GameContent.TOWERS[t.type];
  const next = t.level + 1;
  if (next >= def.levels.length) return;
  const cost = def.levels[next].upgradeCost || 0;
  if (S.gold < cost) { floatText('Need ' + cost, t.col, t.row, '#ff5555'); return; }
  S.gold -= cost; meta.totalGoldSpent += cost;
  t.level = next;
  S.maxTowerLevel = Math.max(S.maxTowerLevel, t.level + 1);
  meta.maxTowerLevel = Math.max(meta.maxTowerLevel, t.level + 1);
  AudioEngine.sfxUpgrade();
  burst(t.x, t.y, def.levels[t.level].color, 14);
  showTowerPanel(t); updateHUD(); checkAchievements();
}

function sellTower(t) {
  const def = GameContent.TOWERS[t.type];
  let invested = def.cost;
  for (let i = 1; i <= t.level; i++) invested += (def.levels[i].upgradeCost || 0);
  const val = Math.floor(invested * 0.6);
  S.gold += val;
  S.towers = S.towers.filter((x) => x.id !== t.id);
  burst(t.x, t.y, '#ffd700', 8);
  AudioEngine.sfxCoin();
  hideTowerPanel(); updateHUD(); refreshTowerBar();
}

function showTowerPanel(t) {
  S.selTower = t;
  const st = stats(t);
  const def = GameContent.TOWERS[t.type];
  const T = (k) => YandexSDK.t(k);
  let h = '<div style="font-weight:700;margin-bottom:6px">' + st.name + '</div>';
  h += '<div style="font-size:12px;color:#ccc">' + T('damage') + ': <b>' + Math.round(st.damage) + '</b></div>';
  h += '<div style="font-size:12px;color:#ccc">' + T('range') + ': <b>' + Math.round(st.range) + '</b></div>';
  h += '<div style="font-size:12px;color:#ccc">' + T('speed') + ': <b>' + st.cooldown.toFixed(2) + 's</b></div>';
  h += '<div style="font-size:12px;color:#ccc">' + T('level') + ': <b>' + (t.level + 1) + '/' + def.levels.length + '</b></div>';

  const next = t.level + 1;
  if (next < def.levels.length) {
    const c = def.levels[next].upgradeCost || 0;
    h += '<button id="ti-up" ' + (S.gold < c ? 'disabled style="opacity:.4"' : '') + '>' + ic('up') + ' ' + T('upgrade') + ' <span class="coin-icon"></span>' + c + '</button>';
  }
  h += '<button id="ti-sell">' + ic('money') + ' ' + T('sell') + ' <span class="coin-icon"></span>' + Math.floor((def.cost + (t.level ? def.levels[t.level].upgradeCost : 0)) * 0.6) + '</button>';
  h += '<button id="ti-close">' + ic('close') + '</button>';

  towerInfoEl.innerHTML = h;
  towerInfoEl.classList.remove('hidden');

  const up = $('ti-up');
  if (up && !up.disabled) up.onclick = () => upgradeTower(t);
  $('ti-sell').onclick = () => sellTower(t);
  $('ti-close').onclick = () => hideTowerPanel();
}

function hideTowerPanel() {
  S.selTower = null;
  towerInfoEl.classList.add('hidden');
}

// ============ ENEMIES ============
function spawnEnemy(typeId, hpMult, isMinion) {
  const def = GameContent.ENEMIES[typeId];
  if (!def) return;
  const wp0 = GameContent.PATH_WAYPOINTS[0];
  const hp = Math.floor(def.baseHp * hpMult);
  const e = {
    id: Date.now() + Math.random(), type: typeId, def,
    x: S.offX + wp0.col * S.cellSize + S.cellSize / 2,
    y: S.offY + wp0.row * S.cellSize + S.cellSize / 2,
    hp, maxHp: hp,
    shield: def.hasShield ? Math.floor(def.shieldHp * hpMult) : 0,
    maxShield: def.hasShield ? Math.floor(def.shieldHp * hpMult) : 0,
    baseSpeed: def.speed * (S.mode === 'daily' && S.dailyMods.includes('fast') ? 1.3 : 1),
    speed: 0, size: def.size, color: def.color,
    gold: def.gold, score: def.score,
    wp: 0, alive: true, slowT: 0, enraged: false,
    healT: 0, summonT: 0, poisonT: 0, poisonDps: 0, regen: 0, hitFlash: 0,
    isMinion: !!isMinion,
  };
  e.speed = e.baseSpeed;
  if (def.mega) e.size = def.size;
  S.enemies.push(e);
  S.enemiesAlive++;
}

function damageEnemy(e, amount, dmgType, opts) {
  if (!e.alive) return 0;
  opts = opts || {};
  const res = e.def.resistance[dmgType] || 0;
  let dmg = amount * (1 - res);

  // Ghost dodge
  if (e.def.dodgeChance && !opts.noDodge && Math.random() < e.def.dodgeChance) {
    addText('MISS', e.x, e.y - e.size - 6, '#aaaaaa', 11);
    return 0;
  }

  if (e.shield > 0) {
    if (dmg <= e.shield) { e.shield -= dmg; e.hitFlash = 0.1; return dmg; }
    dmg -= e.shield; e.shield = 0;
  }

  e.hp -= dmg;
  e.hitFlash = 0.12;
  if (S.mode === 'worldboss' && e.isWorldBoss) S.bossDamage += dmg;

  if (e.def.enrageThreshold && !e.enraged && e.hp > 0 && e.hp / e.maxHp <= e.def.enrageThreshold) {
    e.enraged = true;
    e.speed = e.baseSpeed * e.def.enrageSpeed;
    addText('RAGE!', e.x, e.y - e.size - 10, '#ff3030', 13);
  }

  if (!opts.silent) addText(Math.round(dmg), e.x, e.y - e.size - 4, dmgType === 'magic' ? '#d0a0ff' : '#ffe066', 12);

  if (e.hp <= 0) killEnemy(e);
  return dmg;
}

function killEnemy(e) {
  if (!e.alive) return;
  e.alive = false;
  S.enemiesAlive--;

  const goldMul = 1 + shopBonus('goldBonus') / 100;
  const cheap = S.mode === 'daily' && S.dailyMods.includes('poorgold') ? 0.5 : 1;
  const boost = S.goldBoost ? 1.25 : 1;
  const gold = Math.max(1, Math.floor(e.gold * goldMul * cheap * boost));
  S.gold += gold;
  S.runGoldEarned += gold;
  meta.totalGoldEarned += gold;
  meta.lifetimeGold += gold;
  S.score += e.score;
  S.runKills++;
  meta.totalKills++;

  S.combo++;
  S.comboTimer = 1.8 + shopBonus('comboBoost');
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;

  if (e.def.isBoss) {
    S.shake = Math.max(S.shake, 0.7);
    burst(e.x, e.y, '#ffd700', 26);
    AudioEngine.sfxExplosion();
      if (S.mode === 'worldboss' && e.isWorldBoss) {
      S.bossDamage += e.maxHp;
      endWorldBoss(true);
      return;
    }
  } else {
    burst(e.x, e.y, e.color, 6);
    AudioEngine.sfxHit();
  }

  if (S.combo >= 5) AudioEngine.sfxCombo(Math.min(S.combo, 15));
  addText('+' + gold, e.x, e.y - 12, '#ffd700', 12);
  if (S.combo >= 3) flashCombo();

  // Splitter
  if (e.def.splitsInto && !e.isMinion) {
    for (let i = 0; i < e.def.splitCount; i++) {
      const child = createSplitChild(e, e.def.splitsInto);
      if (child) {
        child.x += (Math.random() - 0.5) * 16;
        child.y += (Math.random() - 0.5) * 16;
      }
    }
  }

  updateHUD(); checkAchievements();
  persist(); // debounced — coins earned during a wave must survive a refresh
}

function createSplitChild(parent, typeId) {
  const def = GameContent.ENEMIES[typeId];
  if (!def) return null;
  const hp = Math.floor(def.baseHp);
  const child = {
    id: Date.now() + Math.random(), type: typeId, def,
    x: parent.x, y: parent.y, hp, maxHp: hp, shield: 0, maxShield: 0,
    baseSpeed: def.speed, speed: def.speed, size: def.size, color: def.color,
    gold: def.gold, score: def.score, wp: parent.wp, alive: true,
    slowT: 0, enraged: false, healT: 0, summonT: 0, poisonT: 0, poisonDps: 0,
    regen: 0, hitFlash: 0, isMinion: true,
  };
  S.enemies.push(child); S.enemiesAlive++;
  return child;
}

function slowEnemy(e, amount, dur) {
  if (!e.alive) return;
  e.speed = e.baseSpeed * (1 - amount);
  e.slowT = Math.max(e.slowT, dur);
}

// ============ WAVES ============
function waveDef(n) {
  if (n <= GameContent.PRESET_WAVES.length && S.mode !== 'daily') {
    return GameContent.PRESET_WAVES[n - 1];
  }
  if (n <= GameContent.PRESET_WAVES.length && S.mode === 'daily') {
    return GameContent.PRESET_WAVES[n - 1];
  }
  return GameContent.generateWave(n, S.dailySeed || 12345);
}

function startWave() {
  if (S.waveActive || S.finished || S.mode === 'worldboss') return;
  S.wave++;
  S.waveActive = true;
  S.spawnQueue = [];
  S.spawnTimer = 0;
  S.waveStartLives = S.lives;
  S.combo = 0;

  const def = waveDef(S.wave);
  const diffMul = 1 + (S.wave - 1) * 0.06;
  def.groups.forEach((g) => {
    for (let i = 0; i < g.count; i++) {
      S.spawnQueue.push({
        enemy: g.enemy,
        hpMult: (g.hpMult || 1) * diffMul,
        delay: (g.delay || 0) + i * g.interval,
      });
    }
  });
  S.spawnQueue.sort((a, b) => a.delay - b.delay);

  // World boss: extra colossal boss
  if (S.mode === 'worldboss') {
    S.spawnQueue.push({
      enemy: 'mega_boss',
      hpMult: (2 + S.wave * 0.8),
      delay: 4,
    });
  }

  btnStartWave.disabled = true;
  AudioEngine.sfxWaveStart();
  updateWavePreview();
  updateHUD();
}

function updateSpawns(dt) {
  if (!S.waveActive) return;
  S.spawnTimer += dt;
  while (S.spawnQueue.length && S.spawnQueue[0].delay <= S.spawnTimer) {
    const s = S.spawnQueue.shift();
    spawnEnemy(s.enemy, s.hpMult, false);
  }
  if (!S.spawnQueue.length && S.enemiesAlive <= 0) endWave();
}

function endWave() {
  S.waveActive = false;
  S.comboTimer = 0;

  if (S.lives === S.waveStartLives && S.wave > 0) {
    S.perfectWaves++; meta.perfectWaves++;
    const bonus = 60 + S.wave * 12;
    S.gold += bonus;
    meta.totalGoldEarned += bonus;
    meta.lifetimeGold += bonus;
    addText('PERFECT +' + bonus, canvas.width / 2, S.offY + S.cellSize * 6, '#ffd700', 18, 1.6);
  }

  const interest = shopBonus('interestGold');
  if (interest > 0) {
    const i = Math.floor(S.gold * interest / 100);
    if (i > 0) { S.gold += i; meta.totalGoldEarned += i; meta.lifetimeGold += i; }
  }

  if (S.wave > meta.maxWaveReached) meta.maxWaveReached = S.wave;

  // Milestone: clearing all 15 designed waves counts as a victory (endless continues after)
  if (S.wave === GameContent.PRESET_WAVES.length && !S.wonThisRun) {
    S.wonThisRun = true;
    meta.gamesWon++;
    toast(ic('trophy') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Победа! Волны пройдены, дальше — бесконечность!' : 'Victory! Campaign cleared, endless unlocked!'));
    YandexSDK.submitScore('castleDefenderScores', S.score);
    AudioEngine.sfxUpgrade();
  }

  persist(true);
  checkAchievements();

  if (S.wave % 5 === 0 && S.mode === 'normal') maybeInterstitial();

  btnStartWave.disabled = false;
  updateWavePreview();
  updateHUD();
}

// ============ COMBAT ============
function updateTowers(dt) {
  S.towers.forEach((t) => {
    const st = stats(t);
    t.timer += dt * S.speed;
    if (!t.target || !t.target.alive) t.target = pickTarget(t, st.range);
    if (t.target) {
      const dx = t.target.x - t.x, dy = t.target.y - t.y;
      if (Math.hypot(dx, dy) > st.range + 12) t.target = pickTarget(t, st.range);
    }
    if (t.target && t.timer >= st.cooldown) {
      t.timer = 0;
      t.angle = Math.atan2(t.target.y - t.y, t.target.x - t.x);
      fire(t, t.target, st);
    }
  });
}

function pickTarget(t, range) {
  let best = null, bestP = -1;
  for (const e of S.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - t.x, e.y - t.y);
    if (d > range) continue;
    let p = e.wp;
    if (e.wp < GameContent.PATH_WAYPOINTS.length - 1) {
      const nw = GameContent.PATH_WAYPOINTS[e.wp + 1];
      const nx = S.offX + nw.col * S.cellSize + S.cellSize / 2;
      const ny = S.offY + nw.row * S.cellSize + S.cellSize / 2;
      p += 1 - Math.min(1, Math.hypot(nx - e.x, ny - e.y) / Math.max(1, S.cellSize));
    }
    if (p > bestP) { bestP = p; best = e; }
  }
  return best;
}

function fire(t, target, st) {
  AudioEngine.sfxShoot();
  S.projectiles.push({
    x: t.x, y: t.y, target,
    speed: st.projectileSpeed * 70,
    damage: st.damage,
    color: st.projectileColor,
    size: st.projectileSize,
    st, towerType: t.type,
  });
}

function updateProjectiles(dt) {
  for (let i = S.projectiles.length - 1; i >= 0; i--) {
    const p = S.projectiles[i];
    if (!p.target || !p.target.alive) {
      p.target = S.enemies.find((e) => e.alive);
      if (!p.target) { S.projectiles.splice(i, 1); continue; }
    }
    const dx = p.target.x - p.x, dy = p.target.y - p.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt * S.speed;
    if (d <= step) {
      p.x = p.target.x; p.y = p.target.y;
      impact(p);
      S.projectiles.splice(i, 1);
    } else {
      p.x += dx / d * step; p.y += dy / d * step;
    }
  }
}

function impact(p) {
  const st = p.st;
  const type = st.damageType;

  if (st.special === 'aoe' || st.special === 'splash') {
    const r = st.special === 'aoe' ? st.aoeRadius : st.splashRadius;
    for (const e of S.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= r) {
        const fall = st.special === 'splash' ? Math.max(0.45, 1 - d / r) : 1;
        damageEnemy(e, p.damage * fall, type);
      }
    }
    burst(p.x, p.y, '#ffaa33', 8);
    if (st.special === 'aoe') AudioEngine.sfxExplosion();
  } else if (st.special === 'slow') {
    damageEnemy(p.target, p.damage, 'ice');
    slowEnemy(p.target, st.slowAmount, st.slowDuration);
    burst(p.x, p.y, '#88ddff', 4);
    AudioEngine.sfxIce();
  } else if (st.special === 'chain') {
    const hitSet = new Set();
    let cur = p.target;
    let dmg = p.damage;
    for (let i = 0; i < st.chainCount && cur; i++) {
      damageEnemy(cur, dmg, type);
      hitSet.add(cur.id);
      addEffect('chain', p.x, p.y, cur.x, cur.y);
      dmg *= 0.7;
      let next = null, nd = 1e9;
      for (const e of S.enemies) {
        if (!e.alive || hitSet.has(e.id)) continue;
        const d = Math.hypot(e.x - cur.x, e.y - cur.y);
        if (d < st.chainRange && d < nd) { nd = d; next = e; }
      }
      cur = next;
    }
  } else if (st.special === 'poison') {
    damageEnemy(p.target, p.damage, type);
    p.target.poisonT = st.poisonDuration;
    p.target.poisonDps = p.damage * st.poisonDamage;
    burst(p.x, p.y, '#88ff44', 5);
  } else if (st.special === 'crit') {
    const crit = Math.random() < st.critChance;
    const dmg = crit ? p.damage * st.critMult : p.damage;
    damageEnemy(p.target, dmg, type);
    if (crit) { addText('CRIT!', p.target.x, p.target.y - p.target.size - 14, '#ff4444', 13); S.shake = Math.max(S.shake, 0.18); }
  } else {
    damageEnemy(p.target, p.damage, type);
  }
}

// ============ ENEMY UPDATE ============
function updateEnemies(dt) {
  const WP = GameContent.PATH_WAYPOINTS;
  for (const e of S.enemies) {
    if (!e.alive) continue;

    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.speed = e.baseSpeed; }
    if (e.hitFlash > 0) e.hitFlash -= dt;

    if (e.poisonT > 0) {
      e.poisonT -= dt;
      e.hp -= e.poisonDps * dt;
      if (e.poisonT <= 0) e.poisonDps = 0;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }

    if (e.def.regen) {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * dt);
    }

    if (e.def.heals) {
      e.healT += dt;
      if (e.healT >= e.def.healInterval) {
        e.healT = 0;
        let did = false;
        for (const o of S.enemies) {
          if (!o.alive || o === e || o.hp >= o.maxHp) continue;
          if (Math.hypot(o.x - e.x, o.y - e.y) <= e.def.healRange) {
            o.hp = Math.min(o.maxHp, o.hp + e.def.healAmount); did = true;
          }
        }
        if (did) AudioEngine.sfxHeal();
      }
    }

    if (e.def.summons) {
      e.summonT += dt;
      if (e.summonT >= e.def.summonInterval) {
        e.summonT = 0;
        for (let i = 0; i < e.def.summonCount; i++) {
          const c = createSplitChild(e, e.def.summonType);
          if (c) { c.x += (Math.random() - 0.5) * 24; c.y += (Math.random() - 0.5) * 24; }
        }
      }
    }

    // Move
    if (e.wp < WP.length - 1) {
      const nw = WP[e.wp + 1];
      const tx = S.offX + nw.col * S.cellSize + S.cellSize / 2;
      const ty = S.offY + nw.row * S.cellSize + S.cellSize / 2;
      const dx = tx - e.x, dy = ty - e.y;
      const d = Math.hypot(dx, dy);
      const mv = e.speed * S.cellSize * 1.35 * dt * S.speed;
      if (d <= mv) { e.x = tx; e.y = ty; e.wp++; }
      else { e.x += dx / d * mv; e.y += dy / d * mv; }
    } else {
      reachEnd(e);
    }
  }
  S.enemies = S.enemies.filter((e) => e.alive);
}

function reachEnd(e) {
  e.alive = false;
  S.enemiesAlive--;
  S.combo = 0; S.comboTimer = 0;
  S.shake = Math.max(S.shake, 0.25);

  // World boss: the moment it walks past the castle the attempt is over
  if (e.isWorldBoss) {
    endWorldBoss(false);
    return;
  }

  S.lives--;
  if (S.lives <= 0) { S.lives = 0; gameOver(); }
  updateHUD();
}

// ============ VFX ============
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 110;
    S.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.3 + Math.random() * 0.45, max: 0.75, color,
      size: 1 + Math.random() * 2.6,
    });
  }
}

function addText(text, x, y, color, size, life) {
  S.texts.push({ text: String(text), x, y, color, size: size || 12, life: life || 0.9, max: life || 0.9 });
}

function floatText(text, col, row, color) {
  addText(text, S.offX + col * S.cellSize + S.cellSize / 2, S.offY + row * S.cellSize, color, 12);
}

function addEffect(kind, x1, y1, x2, y2) {
  S.effects.push({ kind, x1, y1, x2, y2, life: 0.18, max: 0.18 });
}

function updateVFX(dt) {
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const p = S.particles[i];
    p.x += p.vx * dt * S.speed; p.y += p.vy * dt * S.speed;
    p.vy += 120 * dt; p.life -= dt;
    if (p.life <= 0) S.particles.splice(i, 1);
  }
  for (let i = S.texts.length - 1; i >= 0; i--) {
    const t = S.texts[i];
    t.y -= 34 * dt; t.life -= dt;
    if (t.life <= 0) S.texts.splice(i, 1);
  }
  for (let i = S.effects.length - 1; i >= 0; i--) {
    S.effects[i].life -= dt;
    if (S.effects[i].life <= 0) S.effects.splice(i, 1);
  }
  if (S.shake > 0) {
    S.shakeX = (Math.random() - 0.5) * S.shake * 14;
    S.shakeY = (Math.random() - 0.5) * S.shake * 14;
    S.shake -= dt * 2.2;
  } else { S.shakeX = S.shakeY = 0; }
}

function flashCombo() {
  comboDisplay.textContent = S.combo + 'x COMBO!';
  comboDisplay.classList.remove('hidden');
  comboDisplay.style.animation = 'none';
  void comboDisplay.offsetHeight;
  comboDisplay.style.animation = 'combo-pop 0.6s ease-out forwards';
  clearTimeout(flashCombo._t);
  flashCombo._t = setTimeout(() => comboDisplay.classList.add('hidden'), 600);
}

// ============ RENDER ============
function render() {
  if (S.screen !== 'game') return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const skin = GameContent.SKINS.find((s) => s.id === meta.activeSkin) || GameContent.SKINS[0];
  const C = skin.colors;

  ctx.save();
  ctx.translate(S.shakeX, S.shakeY);

  const gw = S.cellSize * S.cols, gh = S.cellSize * S.rows;

  // soft light pool behind the board, cached per size
  const key = gw + 'x' + gh;
  if (!render._bg || render._bgKey !== key) {
    const g = ctx.createRadialGradient(
      canvas.width / 2, S.offY + gh / 2, Math.min(gw, gh) * 0.15,
      canvas.width / 2, S.offY + gh / 2, Math.max(gw, gh) * 0.85
    );
    g.addColorStop(0, 'rgba(255,255,255,0.055)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.015)');
    g.addColorStop(1, 'rgba(0,0,0,0.30)');
    render._bg = g;
    render._bgKey = key;
  }
  ctx.fillStyle = render._bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = C.bg;
  ctx.fillRect(S.offX - 4, S.offY - 4, gw + 8, gh + 8);

  for (let row = 0; row < S.rows; row++) {
    for (let col = 0; col < S.cols; col++) {
      const x = S.offX + col * S.cellSize, y = S.offY + row * S.cellSize;
      const isPath = S.pathSet.has(col + ',' + row);
      ctx.fillStyle = isPath ? C.path : C.grass;
      ctx.fillRect(x + 1, y + 1, S.cellSize - 2, S.cellSize - 2);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 0.6;
      ctx.strokeRect(x, y, S.cellSize, S.cellSize);
      if (isPath && S.cellSize > 22) drawArrow(col, row, x, y);
    }
  }

  // Hover
  if (S.hover) {
    const hx = S.offX + S.hover.col * S.cellSize;
    const hy = S.offY + S.hover.row * S.cellSize;
    const isPath = S.pathSet.has(S.hover.col + ',' + S.hover.row);
    const hasTower = S.towers.some((t) => t.col === S.hover.col && t.row === S.hover.row);
    if (!isPath) {
      ctx.fillStyle = hasTower ? 'rgba(255,255,120,.3)' : 'rgba(255,255,255,.16)';
      ctx.fillRect(hx + 1, hy + 1, S.cellSize - 2, S.cellSize - 2);
      if (S.selType && !hasTower) {
        const st = stats({ type: S.selType, level: 0 });
        ctx.beginPath();
        ctx.arc(hx + S.cellSize / 2, hy + S.cellSize / 2, st.range, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }

  if (S.selTower) {
    const st = stats(S.selTower);
    ctx.beginPath();
    ctx.arc(S.selTower.x, S.selTower.y, st.range, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  }

  S.towers.forEach(drawTower);
  S.enemies.forEach((e) => { if (e.alive) drawEnemy(e); });
  S.projectiles.forEach(drawProjectile);

  // effects
  S.effects.forEach((ef) => {
    if (ef.kind === 'chain') {
      ctx.strokeStyle = 'rgba(255,255,120,' + (ef.life / ef.max) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ef.x1, ef.y1); ctx.lineTo(ef.x2, ef.y2); ctx.stroke();
    }
  });

  S.particles.forEach((p) => {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;

  S.texts.forEach((t) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life / t.max));
    ctx.fillStyle = t.color;
    ctx.font = 'bold ' + t.size + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.text, t.x, t.y);
  });
  ctx.globalAlpha = 1;

  if (!S.tutorialShown) drawTutorial();

  ctx.restore();

  // World boss health bar — drawn outside the shake transform so it stays readable
  if (S.mode === 'worldboss' && S.worldBoss && S.worldBoss.alive && S.bossMaxHp > 0) {
    drawWorldBossBar();
  }
}

function drawWorldBossBar() {
  const ru = YandexSDK.getLang() === 'ru';
  const boss = S.worldBoss;
  const ratio = Math.max(0, Math.min(1, boss.hp / S.bossMaxHp));
  const w = Math.min(canvas.width * 0.86, 620);
  const x = (canvas.width - w) / 2;
  const y = 44;
  const h = 16;

  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(x, y, w, h);

  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#ff5252');
  grad.addColorStop(1, '#b71c1c');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * ratio, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    (ru ? 'МИРОВОЙ БОСС' : 'WORLD BOSS') + '  ' + Math.floor(boss.hp) + ' / ' + S.bossMaxHp,
    canvas.width / 2, y - 6
  );

  const dmg = Math.floor(S.bossDamage);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd54a';
  ctx.font = 'bold 12px system-ui,sans-serif';
  ctx.fillText((ru ? 'Урон: ' : 'Damage: ') + dmg, x + w, y + h + 14);
}

// ---------- shape helpers ----------
function rr(x, y, w, h, rad) {
  const r2 = Math.min(rad, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r2, y);
  ctx.arcTo(x + w, y, x + w, y + h, r2);
  ctx.arcTo(x + w, y + h, x, y + h, r2);
  ctx.arcTo(x, y + h, x, y, r2);
  ctx.arcTo(x, y, x + w, y, r2);
  ctx.closePath();
}

function poly(points) {
  ctx.beginPath();
  points.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
  ctx.closePath();
}

function starPath(spikes, outer, inner, rot) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i++) {
    const rr2 = i % 2 ? inner : outer;
    const a = (i / (spikes * 2)) * Math.PI * 2 + (rot || 0);
    pts.push([Math.cos(a) * rr2, Math.sin(a) * rr2]);
  }
  poly(pts);
}

// ==================== TOWERS: unique silhouette per type ====================
function towerBase(r, towerColor) {
  ctx.fillStyle = 'rgba(20,24,32,0.92)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.30, r * 0.92, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = towerColor;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function tArcher(r, st, a) {
  towerBase(r, st.color);
  ctx.fillStyle = '#2c4620';
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(ang) * r * 0.5, Math.sin(ang) * r * 0.5, r * 0.12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save(); ctx.rotate(a);
  ctx.strokeStyle = '#e9d9a6'; ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.beginPath(); ctx.arc(r * 0.2, 0, r * 0.44, -1.15, 1.15); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(r * 0.38, -r * 0.4); ctx.lineTo(r * 0.38, r * 0.4); ctx.stroke();
  ctx.restore();
}

function tMage(r, st, a) {
  towerBase(r, '#33244d');
  ctx.save(); ctx.globalAlpha = 0.32; ctx.fillStyle = st.color;
  ctx.beginPath(); ctx.arc(0, -r * 0.14, r * 0.64, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.fillStyle = st.color;
  poly([[0, -r * 0.88], [r * 0.33, -r * 0.16], [0, r * 0.4], [-r * 0.33, -r * 0.16]]); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  const ph = (S.time * 1.7) % (Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(Math.cos(ph) * r * 0.52, -r * 0.14 + Math.sin(ph) * r * 0.2, Math.max(1.4, r * 0.08), 0, Math.PI * 2); ctx.fill();
}

function tCannon(r, st, a) {
  ctx.fillStyle = '#34343d';
  ctx.beginPath(); ctx.arc(0, r * 0.1, r * 0.62, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(-r * 0.62, r * 0.1, r * 1.24, r * 0.3);
  ctx.fillStyle = st.color;
  ctx.beginPath(); ctx.arc(0, r * 0.1, r * 0.44, Math.PI, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.rotate(a);
  ctx.fillStyle = '#20222a';
  rr(-r * 0.05, -r * 0.21, r * 1.0, r * 0.42, r * 0.16); ctx.fill();
  ctx.fillStyle = st.color;
  rr(-r * 0.05, -r * 0.13, r * 0.86, r * 0.26, r * 0.1); ctx.fill();
  ctx.fillStyle = '#0d0f14';
  ctx.beginPath(); ctx.arc(r * 0.95, 0, r * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function tIce(r, st, a) {
  towerBase(r, '#123642');
  const shards = [[0, -0.38, 1.0], [-0.4, -0.02, 0.62], [0.4, 0.0, 0.66]];
  shards.forEach(([dx, dy, sc]) => {
    const cx = dx * r, cy = dy * r, s2 = r * sc * 0.46;
    ctx.fillStyle = st.color;
    poly([[cx, cy - s2 * 1.55], [cx + s2 * 0.66, cy - s2 * 0.1], [cx, cy + s2 * 1.15], [cx - s2 * 0.66, cy - s2 * 0.1]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235,255,255,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.strokeStyle = 'rgba(160,240,255,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.62, 0, Math.PI * 2); ctx.stroke();
}

function tTesla(r, st, a) {
  towerBase(r, '#26262c');
  ctx.fillStyle = '#4c4c56';
  ctx.fillRect(-r * 0.09, -r * 0.42, r * 0.18, r * 0.72);
  ctx.strokeStyle = st.color; ctx.lineWidth = Math.max(1.6, r * 0.085);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.42 - i * r * 0.13, r * 0.33 - i * r * 0.05, r * 0.1, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffeaa0';
  ctx.beginPath(); ctx.arc(0, -r * 0.8, r * 0.15, 0, Math.PI * 2); ctx.fill();
  const ph = (S.time * 6) % 1;
  ctx.strokeStyle = 'rgba(255,240,150,' + (0.85 - ph * 0.85).toFixed(2) + ')';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const ang = (S.time * 3 + i * 2.1) % (Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.8);
    ctx.lineTo(Math.cos(ang) * r * 0.5, -r * 0.8 + Math.sin(ang) * r * 0.3);
    ctx.stroke();
  }
}

function tPoison(r, st, a) {
  ctx.fillStyle = '#2b2f22';
  ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a5140'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = st.color;
  ctx.beginPath(); ctx.ellipse(0, r * 0.02, r * 0.5, r * 0.21, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const ph = (S.time * 0.9 + i * 0.33) % 1;
    ctx.globalAlpha = Math.max(0, 0.9 - ph);
    ctx.fillStyle = '#d6ff8a';
    const bx = Math.sin((S.time + i * 1.7) * 2.2) * r * 0.28;
    ctx.beginPath(); ctx.arc(bx, r * 0.02 - ph * r * 0.55, r * 0.075, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function tSniper(r, st, a) {
  towerBase(r, '#2f353b');
  ctx.fillStyle = st.color;
  rr(-r * 0.25, -r * 0.78, r * 0.5, r * 0.95, r * 0.1); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#20262b';
  ctx.beginPath(); ctx.arc(0, -r * 0.36, r * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,220,255,0.8)';
  ctx.beginPath(); ctx.arc(0, -r * 0.36, r * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.rotate(a);
  ctx.fillStyle = '#2a3036';
  ctx.fillRect(0, -r * 0.055, r * 1.18, r * 0.11);
  ctx.restore();
}

const TOWER_PAINTERS = {
  archer: tArcher, mage: tMage, cannon: tCannon,
  ice: tIce, tesla: tTesla, poison: tPoison, sniper: tSniper,
};

function drawTower(t) {
  const st = stats(t);
  const r = S.cellSize * 0.36;
  const a = (typeof t.angle === 'number') ? t.angle : -Math.PI / 2;

  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(t.x, t.y + r * 0.5, r * 0.95, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(t.x, t.y);
  const painter = TOWER_PAINTERS[t.type];
  if (painter) painter(r, st, a);
  else towerBase(r, st.color);
  ctx.restore();

  // level pips
  for (let i = 0; i <= t.level; i++) {
    const ang = (i / (t.level + 1)) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(t.x + Math.cos(ang) * r * 1.22, t.y + Math.sin(ang) * r * 1.22,
      Math.max(1.4, S.cellSize * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ==================== ENEMIES: shape per archetype ====================
function eBlob(s, col) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.arc(-s * 0.32, -s * 0.12, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.32, -s * 0.12, s * 0.17, 0, Math.PI * 2); ctx.fill();
}

function eSpiky(s, col) {
  const spin = S.time * 4;
  ctx.fillStyle = col;
  starPath(7, s * 1.18, s * 0.62, spin);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#2a0f00';
  ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2); ctx.fill();
}

function eSquare(s, col) {
  ctx.fillStyle = col;
  rr(-s * 0.9, -s * 0.9, s * 1.8, s * 1.8, s * 0.28); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(-s * 0.55, -s * 0.55, s * 1.1, s * 0.3, s * 0.12); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.arc(-s * 0.3, s * 0.1, s * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.3, s * 0.1, s * 0.14, 0, Math.PI * 2); ctx.fill();
}

function eGhost(s, col) {
  const wob = Math.sin(S.time * 5) * s * 0.14;
  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(0, -s * 0.15, s * 0.85, Math.PI, 0);
  ctx.lineTo(s * 0.85, s * 0.55 + wob);
  for (let i = 0; i < 3; i++) {
    ctx.quadraticCurveTo(s * (0.5 - i * 0.56), s * 0.95 - wob, s * (0.28 - i * 0.56), s * 0.55 + wob);
  }
  ctx.lineTo(-s * 0.85, s * 0.55 + wob);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(20,30,40,0.85)';
  ctx.beginPath(); ctx.arc(-s * 0.26, -s * 0.2, s * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.26, -s * 0.2, s * 0.16, 0, Math.PI * 2); ctx.fill();
}

function ePentagon(s, col) {
  ctx.fillStyle = col;
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    pts.push([Math.cos(ang) * s, Math.sin(ang) * s]);
  }
  poly(pts); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  const ph = S.time * 2.4;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 3; i++) {
    const ang = ph + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * s * 1.35, Math.sin(ang) * s * 1.35, Math.max(1, s * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }
}

function eBat(s, col) {
  const flap = Math.sin(S.time * 9) * s * 0.22;
  ctx.fillStyle = col;
  poly([[-s * 1.5, -s * 0.55 + flap], [-s * 0.45, -s * 0.15], [-s * 0.45, s * 0.55], [-s * 1.5, s * 0.15]]);
  ctx.fill();
  poly([[s * 1.5, -s * 0.55 + flap], [s * 0.45, -s * 0.15], [s * 0.45, s * 0.55], [s * 1.5, s * 0.15]]);
  ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, s * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#ff5252';
  ctx.beginPath(); ctx.arc(-s * 0.22, -s * 0.05, s * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.22, -s * 0.05, s * 0.12, 0, Math.PI * 2); ctx.fill();
}

function eCrown(s, col) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(0, s * 0.15, s * 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd54a';
  poly([[-s * 0.7, -s * 0.3], [-s * 0.7, -s * 0.95], [-s * 0.2, -s * 0.5], [0, -s * 1.15],
        [s * 0.2, -s * 0.5], [s * 0.7, -s * 0.95], [s * 0.7, -s * 0.3]]);
  ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(-s * 0.28, s * 0.15, s * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.28, s * 0.15, s * 0.14, 0, Math.PI * 2); ctx.fill();
}

function eBolt(s, col) {
  ctx.fillStyle = col;
  poly([[s * 0.25, -s * 1.15], [-s * 0.75, s * 0.1], [-s * 0.05, s * 0.1],
        [-s * 0.3, s * 1.15], [s * 0.8, -s * 0.15], [s * 0.05, -s * 0.15]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
}

function eSkull(s, col) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(0, -s * 0.1, s * 0.9, 0, Math.PI * 2); ctx.fill();
  rr(-s * 0.42, s * 0.45, s * 0.84, s * 0.5, s * 0.14); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#12060a';
  ctx.beginPath(); ctx.arc(-s * 0.34, -s * 0.15, s * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.34, -s * 0.15, s * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-s * 0.1, s * 0.1, s * 0.2, s * 0.2);
  ctx.fillStyle = '#ffd54a';
  poly([[-s * 0.8, -s * 0.75], [-s * 0.45, -s * 0.95], [-s * 0.3, -s * 0.55]]); ctx.fill();
  poly([[s * 0.8, -s * 0.75], [s * 0.45, -s * 0.95], [s * 0.3, -s * 0.55]]); ctx.fill();
}

function drawEnemy(e) {
  const s = e.size;
  const flash = e.hitFlash > 0;
  const col = flash ? '#ffffff' : e.color;

  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(e.x, e.y + s * 0.75, s * 0.9, s * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(e.x, e.y);

  const t = e.type;
  if (t === 'grunt' || t === 'healer' || t === 'splitter' || t === 'mini_splitter') eBlob(s, col);
  else if (t === 'runner' || t === 'imp' || t === 'berserker') eSpiky(s, col);
  else if (t === 'tank' || t === 'shielded') eSquare(s, col);
  else if (t === 'ghost') eGhost(s, col);
  else if (t === 'summoner') ePentagon(s, col);
  else if (t === 'vampire') eBat(s, col);
  else if (t === 'boss') eCrown(s, col);
  else if (t === 'fast_boss') eBolt(s, col);
  else if (t === 'mega_boss') eSkull(s, col);
  else eBlob(s, col);

  ctx.restore();

  if (e.def.isBoss) {
    ctx.save();
    ctx.shadowColor = e.color; ctx.shadowBlur = 16;
    ctx.strokeStyle = e.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, s + 3, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (e.shield > 0) {
    ctx.strokeStyle = '#88ccff'; ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(e.x, e.y, s + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (e.slowT > 0) {
    ctx.strokeStyle = 'rgba(120,220,255,.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, s + 6, 0, Math.PI * 2); ctx.stroke();
  }
  if (e.poisonT > 0) {
    ctx.fillStyle = 'rgba(120,255,80,.28)';
    ctx.beginPath(); ctx.arc(e.x, e.y, s + 2, 0, Math.PI * 2); ctx.fill();
  }
  if (e.enraged) {
    ctx.strokeStyle = '#ff2020'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, s + 8, 0, Math.PI * 2); ctx.stroke();
  }

  if (e.hp < e.maxHp || e.def.isBoss) {
    const bw = Math.max(18, s * 2.2), bh = 4, by = e.y - s - 10;
    const r2 = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(e.x - bw / 2, by, bw, bh);
    ctx.fillStyle = r2 > 0.5 ? '#4CAF50' : r2 > 0.25 ? '#FFC107' : '#F44336';
    ctx.fillRect(e.x - bw / 2, by, bw * r2, bh);
    if (e.maxShield > 0 && e.shield > 0) {
      ctx.fillStyle = '#88ccff';
      ctx.fillRect(e.x - bw / 2, by - 3, bw * (e.shield / e.maxShield), 3);
    }
    if (e.def.isBoss) {
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(YandexSDK.nm('enemy', e.type, e.def.name), e.x, by - 10);
    }
  }
}

function drawProjectile(p) {
  ctx.save();
  ctx.shadowColor = p.color; ctx.shadowBlur = 6;
  ctx.fillStyle = p.color;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawArrow(col, row, x, y) {
  const idx = GameContent.PATH_WAYPOINTS.findIndex((w) => w.col === col && w.row === row);
  if (idx < 0 || idx >= GameContent.PATH_WAYPOINTS.length - 1) return;
  const n = GameContent.PATH_WAYPOINTS[idx + 1];
  const a = Math.atan2(n.row - row, n.col - col);
  const cx = x + S.cellSize / 2, cy = y + S.cellSize / 2, sz = S.cellSize * 0.17;
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(a) * sz, cy + Math.sin(a) * sz);
  ctx.lineTo(cx + Math.cos(a + 2.5) * sz * 0.75, cy + Math.sin(a + 2.5) * sz * 0.75);
  ctx.lineTo(cx + Math.cos(a - 2.5) * sz * 0.75, cy + Math.sin(a - 2.5) * sz * 0.75);
  ctx.fill();
}

function drawTutorial() {
  S.tutorialTimer += S.dt;
  const step = Math.floor(S.tutorialTimer / 2.6) % 3;
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = 'bold 16px system-ui,sans-serif';
  const msg = YandexSDK.getLang() === 'ru'
    ? ['Выберите башню снизу', 'Нажмите на зелёную клетку', 'Нажмите «Старт»']
    : ['Pick a tower below', 'Tap a green cell', 'Press "Start"'];
  ctx.fillText(msg[step], canvas.width / 2, canvas.height * 0.28);
  ctx.font = '12px system-ui,sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  ctx.fillText(YandexSDK.getLang() === 'ru' ? 'Нажмите, чтобы пропустить' : 'Tap to skip', canvas.width / 2, canvas.height * 0.36);
}

// Shows what the next wave is made of, so the player can plan towers
function updateWavePreview() {
  const el = document.getElementById('wave-preview');
  if (!el) return;

  const ru = YandexSDK.getLang() === 'ru';
  if (S.finished) { el.innerHTML = ''; return; }

  const next = S.waveActive ? S.wave : S.wave + 1;
  const def = waveDef(next);
  if (!def || !def.groups) { el.innerHTML = ''; return; }

  const counts = {};
  def.groups.forEach((g) => { counts[g.enemy] = (counts[g.enemy] || 0) + g.count; });

  let html = '<span class="wp-label">' + (S.waveActive
    ? (ru ? 'идёт волна' : 'wave in progress')
    : (ru ? 'следующая' : 'next')) + ' ' + next + '</span>';

  const entries = Object.keys(counts).slice(0, 5);
  entries.forEach((id) => {
    const e = GameContent.ENEMIES[id];
    if (!e) return;
    const boss = !!e.isBoss;
    html += '<span class="wp-item' + (boss ? ' wp-boss' : '') + '">' +
      '<span class="wp-dot" style="background:' + e.color + '"></span>' +
      counts[id] + '</span>';
  });
  if (Object.keys(counts).length > entries.length) html += '<span>+</span>';

  el.innerHTML = html;
}

// ============ HUD ============
function updateHUD() {
  livesEl.textContent = S.lives;
  goldEl.textContent = S.gold;
  waveEl.textContent = S.wave + (S.wave >= 1000 ? '' : '');
  scoreEl.textContent = S.score;
  gemsDisplayEl.textContent = meta.gems;
  refreshTowerBar();
}

// ============ RUN SNAPSHOT (continue after leaving) ============
const RUN_KEY = 'cd_run';

function saveRunSnapshot() {
  if (!S.running || S.finished) return;
  if (S.mode === 'worldboss') return; // short attempt, nothing to resume
  try {
    const snap = {
      v: 1,
      mode: S.mode,
      wave: S.wave,
      gold: S.gold,
      lives: S.lives,
      maxLives: S.maxLives,
      score: S.score,
      runKills: S.runKills,
      runGoldEarned: S.runGoldEarned,
      maxCombo: S.maxCombo,
      bossDamage: S.bossDamage,
      dailySeed: S.dailySeed,
      towers: S.towers.map((t) => ({ type: t.type, col: t.col, row: t.row, level: t.level })),
      ts: Date.now(),
    };
    localStorage.setItem(RUN_KEY, JSON.stringify(snap));
  } catch (e) {}
}

function loadRunSnapshot() {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw);
    if (!snap || snap.v !== 1 || !Array.isArray(snap.towers)) return null;
    if (Date.now() - (snap.ts || 0) > 7 * 86400000) { localStorage.removeItem(RUN_KEY); return null; }
    return snap;
  } catch (e) { return null; }
}

function clearRunSnapshot() {
  try { localStorage.removeItem(RUN_KEY); } catch (e) {}
}

function hasSavedRun() { return !!loadRunSnapshot(); }

function restoreRun() {
  const snap = loadRunSnapshot();
  if (!snap) { toast(ic('close') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Сохранение не найдено' : 'No saved run')); return; }

  startRun(snap.mode, true);
  S.wave = snap.wave;
  S.gold = snap.gold;
  S.lives = snap.lives;
  S.maxLives = snap.maxLives || snap.lives;
  S.score = snap.score;
  S.runKills = snap.runKills || 0;
  S.runGoldEarned = snap.runGoldEarned || 0;
  S.maxCombo = snap.maxCombo || 0;
  S.bossDamage = snap.bossDamage || 0;

  S.towers = snap.towers.map((t2) => ({
    id: Date.now() + Math.random(),
    type: t2.type, col: t2.col, row: t2.row, level: t2.level || 0,
    timer: 0, angle: -Math.PI / 2, target: null,
    x: S.offX + t2.col * S.cellSize + S.cellSize / 2,
    y: S.offY + t2.row * S.cellSize + S.cellSize / 2,
  }));

  clearRunSnapshot();
  updateHUD();
  updateWavePreview();
  toast(ic('play') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Забег восстановлен' : 'Run restored'));
}

function lockMsg() {
  return YandexSDK.getLang() === 'ru'
    ? 'Покупки недоступны, пока идёт забег'
    : 'Purchases are locked while a run is active';
}

// purchases are locked while a run is in progress or can be resumed
function purchasesLocked() {
  return (S.running && !S.finished) || hasSavedRun();
}

// ============ GAME FLOW ============
function startRun(mode, isRestore) {
  const seed = mode === 'daily' ? dailySeedForToday() : Math.floor(Math.random() * 1e9);
  S.mode = mode || 'normal';
  S.dailySeed = seed;
  S.gold = 250 + shopBonus('startGold');
  if (S.mode === 'worldboss') S.gold = 700 + shopBonus('startGold');
  S.lives = 20 + shopBonus('startLives') + (meta.pendingLives || 0);
  if (meta.pendingLives) { meta.pendingLives = 0; }
  S.goldBoost = !!meta.goldBoostRun;
  if (meta.goldBoostRun) meta.goldBoostRun = false;
  S.maxLives = S.lives;
  S.score = 0;
  S.wave = 0;
  S.waveActive = false;
  S.towers = []; S.enemies = []; S.projectiles = [];
  S.particles = []; S.texts = []; S.effects = [];
  S.spawnQueue = []; S.spawnTimer = 0; S.enemiesAlive = 0;
  S.combo = 0; S.comboTimer = 0; S.maxCombo = 0;
  S.selType = null; S.selTower = null; S.hover = null;
  S.speed = 1; S.paused = false; S.running = true; S.finished = false;
  S.perfectWaves = 0; S.maxTowerLevel = 1;
  S.shake = 0; S.shakeX = 0; S.shakeY = 0;
  S.runGoldEarned = 0; S.runKills = 0; S.bossDamage = 0;
  S.wonThisRun = false;
  S.worldBoss = null;
  S.bossMaxHp = 0;
  S.bossSpawnTimer = 0;
  S.lastTime = 0;
  S.tutorialShown = false; S.tutorialTimer = 0;
  S.dailyMods = mode === 'daily' ? dailyModsForToday() : [];

  btnStartWave.disabled = false;
  var sl = $('speed-label'); if (sl) sl.textContent = 'x1';
  hideTowerPanel();
  showScreen('game');
  resizeCanvas();
  updateHUD();
  updateWavePreview();
  buildTowerBar();
  AudioEngine.resume();
  if (!meta.soundOff) AudioEngine.startMusic();
  YandexSDK.gameplayStart();

  if (mode === 'daily') {
    toast(ic('calendar') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Ежедневный забег' : 'Daily Challenge') + ': ' + dailyModText());
  }
  if (mode === 'worldboss') {
    toast(ic('boss') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Мировой босс!' : 'World Boss!'));
  }

  if (S.mode === 'worldboss') startWorldBoss();
}

// ============ WORLD BOSS ============
// One colossal boss walks the path. He cannot be stopped by lives: the moment he
// reaches the castle the attempt ends, and the only metric that matters is damage.
function startWorldBoss() {
  const mult = 2 + Math.min(6, Math.floor(meta.maxWaveReached / 6));
  spawnEnemy('mega_boss', mult, false);
  const boss = S.enemies[S.enemies.length - 1];
  if (!boss) return;

  boss.isWorldBoss = true;
  boss.speed = boss.baseSpeed * 1.15;      // ~70 seconds to cross the map
  boss.gold = 0;
  S.worldBoss = boss;
  S.bossMaxHp = boss.maxHp;
  S.bossSpawnTimer = 6;
  S.waveActive = false;

  addText(YandexSDK.getLang() === 'ru' ? 'МИРОВОЙ БОСС' : 'WORLD BOSS',
    canvas.width / 2, S.offY + S.cellSize * 5, '#ff5252', 22, 2.2);
}

// adds keep the pressure on while the boss walks
function updateWorldBoss(dt) {
  if (S.mode !== 'worldboss' || !S.worldBoss || !S.worldBoss.alive) return;

  S.bossSpawnTimer -= dt * S.speed;
  if (S.bossSpawnTimer <= 0) {
    S.bossSpawnTimer = 5;
    const k = Math.min(6, 3 + Math.floor(S.bossDamage / 4000));
    for (let i = 0; i < k; i++) {
      spawnEnemy(i % 2 ? 'runner' : 'imp', 1 + S.bossDamage / 8000, true);
    }
    for (let i = S.enemies.length - k; i < S.enemies.length; i++) {
      if (S.enemies[i]) S.enemies[i].gold = 14;
    }
    addText('+' + k, S.worldBoss.x, S.worldBoss.y - S.worldBoss.size - 18, '#ff8a80', 12);
  }
}

// ends the attempt and reports the damage dealt
function endWorldBoss(killed) {
  if (S.finished) return;
  clearRunSnapshot();
  S.worldBoss = null;
  S.enemies = [];
  S.enemiesAlive = 0;
  S.waveActive = false;

  const dmg = Math.floor(S.bossDamage);
  meta.worldBossDamage += dmg;
  if (dmg > (meta.worldBossBest || 0)) meta.worldBossBest = dmg;
  applyWorldBossDamage(dmg);
  YandexSDK.submitScore('castleDefenderWorldBoss', dmg);
  persist(true);

  S.finished = true;
  S.running = false;
  AudioEngine.sfxGameOver();
  AudioEngine.stopMusic();
  YandexSDK.gameplayStop();

  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  openOverlay(
    '<h1>' + (killed ? ic('crown') : ic('skull')) + ' ' +
      (killed ? L('Босс повержен!', 'Boss slain!') : L('Босс дошёл до замка', 'Boss reached the castle')) + '</h1>' +
    '<p style="font-size:30px;color:#ffd54a;margin:10px 0"><b>' + dmg + '</b></p>' +
    '<p>' + L('Урона нанесено', 'Damage dealt') + '</p>' +
    '<p style="color:#aaa;margin-top:8px">' + L('Личный рекорд', 'Personal best') + ': <b>' + (meta.worldBossBest || dmg) + '</b></p>' +
    '<p style="color:#aaa">' + L('Всего по боссу', 'Total damage') + ': <b>' + meta.worldBossDamage + '</b></p>' +
    '<div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">' +
    '<button id="wb-again" class="menu-btn primary">' + ic('restart') + ' ' + L('Ещё раз', 'Again') + '</button>' +
    '<button id="wb-menu" class="menu-btn">' + ic('exit') + ' ' + L('В меню', 'Menu') + '</button>' +
    '</div>'
  );
  $('wb-again').onclick = () => startRun('worldboss');
  $('wb-menu').onclick = () => { closeOverlay(); showMenu(); };
}

function dailySeedForToday() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function dailyModsForToday() {
  const seed = dailySeedForToday();
  const all = [
    ['fast', 'Enemies +30% speed', 'Враги +30% скорости'],
    ['poorgold', 'Gold income -50%', 'Золото -50%'],
    ['tough', 'Enemy HP +35%', 'HP врагов +35%'],
    ['rich', 'Starting gold +500', 'Старт: +500 золота'],
    ['glass', 'Lives reduced to 10', 'Жизней всего 10'],
  ];
  const r = seed % all.length;
  return [all[r][0]];
}

function dailyModText() {
  const map = {
    fast: ['Враги +30% скорости', 'Enemies +30% speed'],
    poorgold: ['Золото -50%', 'Gold -50%'],
    tough: ['HP врагов +35%', 'Enemy HP +35%'],
    rich: ['+500 золота на старте', '+500 starting gold'],
    glass: ['Всего 10 жизней', 'Only 10 lives'],
  };
  const idx = YandexSDK.getLang() === 'ru' ? 0 : 1;
  return (map[S.dailyMods[0]] || ['', ''])[idx];
}

function gameOver() {
  if (S.finished) return;
  clearRunSnapshot();
  S.finished = true;
  S.running = false;
  S.waveActive = false;
  meta.gamesPlayed++;
  if (meta.doubleScore) {
    S.score *= 2;
    meta.doubleScore = false;
  }
  if (S.score > meta.highScore) meta.highScore = S.score;
  if (S.maxCombo > meta.maxCombo) meta.maxCombo = S.maxCombo;
  if (S.maxTowerLevel > meta.maxTowerLevel) meta.maxTowerLevel = S.maxTowerLevel;
  if (S.wave > meta.maxWaveReached) meta.maxWaveReached = S.wave;

  if (S.mode === 'worldboss') {
    meta.worldBossDamage += S.bossDamage;
    applyWorldBossDamage(S.bossDamage);
    YandexSDK.submitScore('castleDefenderWorldBoss', meta.worldBossDamage);
  }
  if (S.mode === 'daily') {
    meta.lastDailyRun = dailySeedForToday();
    if (S.score > meta.dailyBestScore) meta.dailyBestScore = S.score;
    YandexSDK.submitScore('castleDefenderDaily', S.score);
  }
  if (S.mode === 'normal') YandexSDK.submitScore('castleDefenderScores', S.score);

  persist(true);
  checkAchievements();
  AudioEngine.sfxGameOver();
  AudioEngine.stopMusic();
  YandexSDK.gameplayStop();

  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  openOverlay(
    '<h1>' + ic('skull') + ' ' + T('gameOver') + '</h1>' +
    '<p>' + L('Волна', 'Wave') + ': <b>' + S.wave + '</b></p>' +
    '<p>' + T('score') + ': <b>' + S.score + '</b></p>' +
    '<p>' + L('Заработано за забег', 'Earned this run') + ': <b><span class="coin-icon"></span>' + S.runGoldEarned + '</b></p>' +
    '<p>' + L('Всего сохранено', 'Total saved') + ': <b><span class="coin-icon"></span>' + Math.floor(meta.totalGoldEarned) + '</b></p>' +
    '<p>' + L('Убийств', 'Kills') + ': <b>' + S.runKills + '</b></p>' +
    '<p>' + L('Макс. комбо', 'Max combo') + ': <b>' + S.maxCombo + 'x</b></p>' +
    '<p>' + L('Лучший результат', 'High score') + ': <b>' + meta.highScore + '</b></p>' +
    '<div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">' +
    '<button id="go-revive" class="menu-btn gem-btn">' + ic('gems') + ' ' + T('revive') + '</button>' +
    '<button id="go-restart" class="menu-btn primary">' + ic('restart') + ' ' + T('restart') + '</button>' +
    '<button id="go-menu" class="menu-btn">' + ic('exit') + ' ' + T('exitMenu') + '</button>' +
    '</div>'
  );
  const rev = $('go-revive');
  rev.onclick = async () => {
    const ok = await YandexSDK.showRewarded();
    if (ok) reviveRun();
  };
  $('go-restart').onclick = () => startRun(S.mode);
  $('go-menu').onclick = () => { closeOverlay(); showMenu(); };
  maybeInterstitial();
}

function reviveRun() {
  S.finished = false;
  S.running = true;
  S.lives = Math.max(5, Math.floor(S.maxLives * 0.5));
  S.enemies = []; S.enemiesAlive = 0; S.spawnQueue = [];
  S.waveActive = false;
  S.lastTime = 0;
  btnStartWave.disabled = false;
  closeOverlay();
  showScreen('game');
  updateHUD();
  if (!meta.soundOff) AudioEngine.startMusic();
  toast(ic('star') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Вы воскресли!' : 'Revived!'));
}

// ============ PAUSE ============
function pauseGame() {
  if (!S.running || S.finished) return;
  S.paused = true;
  saveRunSnapshot();
  persist(true);            // flush before the player can walk away
  AudioEngine.stopMusic();
  YandexSDK.gameplayStop();

  // Make the two currencies explicit: run gold vs saved meta gold
  const ru = YandexSDK.getLang() === 'ru';
  const ps = $('pause-stats');
  if (ps) {
    ps.innerHTML =
      '<span>' + (ru ? 'В забеге' : 'This run') + ': <b><span class="coin-icon"></span>' + S.gold + '</b></span>' +
      '<span>' + (ru ? 'Сохранено' : 'Saved') + ': <b><span class="coin-icon"></span>' + Math.floor(meta.totalGoldEarned) + '</b></span>' +
      '<span>' + (ru ? 'Волна' : 'Wave') + ': <b>' + S.wave + '</b></span>';
  }

  showScreen('pause');
}

function resumeGame() {
  S.paused = false;
  S.lastTime = 0;
  showScreen('game');
  if (!meta.soundOff) AudioEngine.startMusic();
  YandexSDK.gameplayStart();
}

// ============ MAIN MENU ============
function showMenu() {
  if (S.running && !S.finished) saveRunSnapshot();
  S.running = false;
  S.paused = false;
  S.finished = false;
  persist(true);            // never lose progress when leaving a run
  YandexSDK.gameplayStop();
  showScreen('main-menu');
  updateMenuStats();
  AudioEngine.stopMusic();
  if (!meta.soundOff) AudioEngine.startMusic();
}

function updateMenuStats() {
  const ru = YandexSDK.getLang() === 'ru';
  const T = (k) => YandexSDK.t(k);

  $('menu-gems').textContent = String(meta.gems);
  $('menu-gold').innerHTML = '<span class="coin-icon"></span> ' + Math.floor(meta.totalGoldEarned);
  $('menu-highscore').textContent = String(meta.highScore);
  $('cap-gems').textContent = ru ? 'кристаллы' : 'crystals';
  $('cap-gold').textContent = ru ? 'золото' : 'gold';
  $('cap-score').textContent = ru ? 'рекорд' : 'best';

  setLabel('btn-play', T('play'));
  setLabel('btn-continue', ru ? 'Продолжить' : 'Continue');
  const canContinue = hasSavedRun();
  $('btn-continue').classList.toggle('hidden', !canContinue);
  $('btn-continue').classList.toggle('primary', canContinue);
  $('btn-play').classList.toggle('primary', !canContinue);
  setLabel('btn-daily-challenge', T('dailyChallenge'));
  setLabel('btn-world-boss', T('worldBoss'));
  setLabel('btn-shop', T('shop'));
  setLabel('btn-skins', T('skins'));
  setLabel('btn-achievements', T('achievements'));
  setLabel('btn-daily-reward', T('daily'));
  setLabel('btn-leaderboard', T('leaderboard'));
  setLabel('btn-settings', T('settings'));
  setLabel('btn-iap-store', T('iapStore'));

  // The crystal screen stays reachable everywhere: it also hosts the rewarded
  // "free crystals" offer. Real-money packs inside are shown only when the
  // platform actually supports payments.

  setLabel('btn-resume', T('resume'));
  setLabel('btn-restart', T('restart'));
  setLabel('btn-exit-menu', T('exitMenu'));
  setLabel('btn-start-wave', ru ? 'Старт' : 'Start');
  $('pause-title').textContent = T('pause');

  // Real-money purchases only exist where the platform provides a payments API (Yandex).
  // store button is always available (free-crystal offer lives there too)
}

function updateSoundIcon() {
  const el = $('sound-ico');
  if (el) el.innerHTML = (GameContent.ICONS[meta.soundOff ? 'mute' : 'sound'] || '');
}

function spendGems(n) {
  if (meta.gems < n) return false;
  meta.gems -= n;
  persist(true);
  return true;
}

function applyPurchase(prod) {
  if (!prod) return;
  const gained = [];
  if (prod.gems) { meta.gems += prod.gems; gained.push('+' + prod.gems + ' gems'); }
  if (prod.bonusGold) { meta.totalGoldEarned += prod.bonusGold; gained.push('+' + prod.bonusGold + ' gold'); }
  const skins = []
    .concat(prod.bonusSkin ? [prod.bonusSkin] : [])
    .concat(Array.isArray(prod.bonusSkins) ? prod.bonusSkins : []);
  skins.forEach((id) => {
    if (id && !meta.unlockedSkins.includes(id)) {
      meta.unlockedSkins.push(id);
      const sk = GameContent.SKINS.find((s) => s.id === id);
      gained.push(sk ? sk.name : id);
    }
  });
  persist(true);
  AudioEngine.sfxCoin();
  return gained;
}

// ============ SHOP ============
function showShop() {
  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  let h = '<h2>' + ic('cart') + ' ' + T('shop') + '</h2>';
  h += '<p style="color:#ffd700">' + COIN + ' ' + Math.floor(meta.totalGoldEarned) + '</p>';
  GameContent.SHOP_ITEMS.forEach((it) => {
    const lv = meta.shopLevels[it.id] || 0;
    const cost = Math.floor(it.baseCost * Math.pow(it.costMult, lv));
    const maxed = lv >= it.maxLevel;
    h += '<div class="shop-item"><span class="ico-wrap">' + ic(GameContent.ICON_FOR.shop[it.id] || 'coin') + '</span>';
    h += '<div class="info"><div style="font-weight:600;font-size:13px">' + YandexSDK.nm('s', it.id, it.name) + ' <span style="color:#888">Lv.' + lv + '/' + it.maxLevel + '</span></div>';
    h += '<div style="font-size:11px;color:#999">' + it.desc + '</div>';
    if (!maxed) h += '<div class="cost">' + cost + ' gold</div>';
    h += '</div>';
    if (!maxed) h += '<button class="buy-btn" data-shop="' + it.id + '">' + T('buy') + '</button>';
    else h += '<span style="color:#4CAF50;font-size:11px">MAX</span>';
    h += '</div>';
  });
  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;
  overlayContent.querySelectorAll('[data-shop]').forEach((b) => {
    b.onclick = () => buyShop(b.dataset.shop);
  });
}

function buyShop(id) {
  if (purchasesLocked()) { toast(ic('lock') + ' ' + lockMsg()); return; }
  const it = GameContent.SHOP_ITEMS.find((s) => s.id === id);
  const lv = meta.shopLevels[id] || 0;
  if (!it || lv >= it.maxLevel) return;
  const cost = Math.floor(it.baseCost * Math.pow(it.costMult, lv));
  if (meta.totalGoldEarned < cost) { toast(ic('close') + ' ' + YandexSDK.t('notEnoughGold')); return; }
  meta.totalGoldEarned -= cost;
  meta.shopLevels[id] = lv + 1;
  AudioEngine.sfxUpgrade();
  persist(true);
  showShop();
}

// ============ SKINS ============
function showSkins() {
  const T = (k) => YandexSDK.t(k);
  let h = '<h2>' + ic('palette') + ' ' + T('skins') + '</h2>';
  h += '<p style="color:#ffd700">' + COIN + ' ' + Math.floor(meta.totalGoldEarned) + '</p>';
  GameContent.SKINS.forEach((sk) => {
    const owned = meta.unlockedSkins.includes(sk.id);
    const active = meta.activeSkin === sk.id;
    h += '<div class="shop-item"><span class="ico-wrap">' + ic(GameContent.ICON_FOR.skin[sk.id] || 'leaf') + '</span>';
    h += '<div class="info"><div style="font-weight:600;font-size:13px">' + YandexSDK.nm('k', sk.id, sk.name) + '</div>';
    h += '<div style="font-size:11px;color:#999">' + sk.desc + '</div>';
    if (!owned) h += '<div class="cost">' + (sk.premium ? ic('gems') + ' ' + sk.cost : COIN + ' ' + sk.cost) + '</div>';
    h += '</div>';
    if (active) h += '<span style="color:#4CAF50;font-size:12px">' + ic('check') + '</span>';
    else if (owned) h += '<button class="buy-btn" data-skin-use="' + sk.id + '">OK</button>';
    else h += '<button class="buy-btn" data-skin-buy="' + sk.id + '">' + T('buy') + '</button>';
    h += '</div>';
  });
  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;
  overlayContent.querySelectorAll('[data-skin-use]').forEach((b) => {
    b.onclick = () => { meta.activeSkin = b.dataset.skinUse; persist(true); showSkins(); };
  });
  overlayContent.querySelectorAll('[data-skin-buy]').forEach((b) => {
    b.onclick = () => {
      if (purchasesLocked()) { toast(ic('lock') + ' ' + lockMsg()); return; }
      const sk = GameContent.SKINS.find((s) => s.id === b.dataset.skinBuy);
      if (!sk) return;
      if (sk.premium) {
        if (spendGems(sk.cost)) { meta.unlockedSkins.push(sk.id); meta.activeSkin = sk.id; persist(true); showSkins(); }
        else toast(ic('close') + ' Not enough gems');
      } else {
        if (meta.totalGoldEarned >= sk.cost) {
          meta.totalGoldEarned -= sk.cost;
          meta.unlockedSkins.push(sk.id); meta.activeSkin = sk.id;
          AudioEngine.sfxUpgrade(); persist(true); showSkins();
        } else toast(ic('close') + ' ' + YandexSDK.t('notEnoughGold'));
      }
    };
  });
}

// ============ ACHIEVEMENTS ============
function checkAchievements() {
  const st = {
    totalKills: meta.totalKills, gamesWon: meta.gamesWon,
    totalGoldEarned: meta.lifetimeGold, lifetimeGold: meta.lifetimeGold,
    maxTowerLevel: meta.maxTowerLevel,
    maxCombo: meta.maxCombo, perfectWaves: meta.perfectWaves,
    maxWaveReached: meta.maxWaveReached,
  };
  GameContent.ACHIEVEMENTS.forEach((a) => {
    if (!meta.achievements[a.id] && a.cond(st)) {
      meta.achievements[a.id] = true;
      meta.totalGoldEarned += (a.reward || 0);
      persist(true);
      toast(a.icon + ' ' + YandexSDK.nm('a', a.id, a.name) + '! +' + (a.reward || 0));
      AudioEngine.sfxUpgrade();
    }
  });
}

function showAchievements() {
  const T = (k) => YandexSDK.t(k);
  let h = '<h2>' + ic('trophy') + ' ' + T('achievements') + '</h2>';
  const done = Object.keys(meta.achievements).length;
  h += '<p style="color:#aaa">' + done + '/' + GameContent.ACHIEVEMENTS.length + '</p>';
  GameContent.ACHIEVEMENTS.forEach((a) => {
    const got = !!meta.achievements[a.id];
    h += '<div class="shop-item" style="opacity:' + (got ? 1 : 0.5) + '">';
    h += '<span class="ico-wrap">' + (got ? ic(GameContent.ICON_FOR.ach[a.id] || 'star') : ic('lock')) + '</span>';
    h += '<div class="info"><div style="font-weight:600;font-size:13px">' + YandexSDK.nm('a', a.id, a.name) + '</div>';
    h += '<div style="font-size:11px;color:#999">' + a.desc + '</div></div>';
    h += '<span class="cost">' + (got ? ic('check') : '+' + a.reward) + '</span></div>';
  });
  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;
}

// ============ LEADERBOARD ============
async function showLeaderboard() {
  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;

  let h = '<h2>' + ic('chart') + ' ' + T('leaderboard') + '</h2>';
  h += '<p style="font-size:12px;color:#aaa">' + L('Личный рекорд', 'Personal best') + ': <b>' + meta.highScore + '</b></p>';
  h += '<div id="lb-body" style="margin-top:6px"><p style="color:#888;font-size:12px">' + L('Загрузка...', 'Loading...') + '</p></div>';
  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;

  const renderSection = (title, res, emptyText) => {
    let s = '<h3 style="margin-top:10px;font-size:14px">' + title + '</h3>';
    if (!res || !res.entries || !res.entries.length) {
      s += '<p style="color:#777;font-size:12px">' + emptyText + '</p>';
    } else {
      res.entries.slice(0, 10).forEach((en, i) => {
        const name = (en.player && (en.player.publicName || en.player.name)) || 'Player';
        s += '<div style="display:flex;justify-content:space-between;font-size:13px;padding:5px 2px;border-bottom:1px solid rgba(255,255,255,.07)">' +
          '<span>' + (i + 1) + '. ' + name + '</span>' +
          '<span style="color:#ffd700">' + (en.score || 0) + '</span></div>';
      });
      if (res.userRank) {
        s += '<p style="font-size:11px;color:#aaa;margin-top:4px">' + L('Ваше место', 'Your rank') + ': #' + res.userRank + '</p>';
      }
    }
    if (res && res.local) {
      s += '<p style="font-size:10px;color:#666;margin-top:2px">' +
        L('Личный рекорд на этом устройстве', 'Personal best on this device') + '</p>';
    }
    return s;
  };

  let mainRes = null, dailyRes = null, wbRes = null;
  try { mainRes = await YandexSDK.getLeaderboard('castleDefenderScores', 10); } catch (e) {}
  try { dailyRes = await YandexSDK.getLeaderboard('castleDefenderDaily', 10); } catch (e) {}
  try { wbRes = await YandexSDK.getLeaderboard('castleDefenderWorldBoss', 10); } catch (e) {}

  const body = $('lb-body');
  if (!body) return;
  let html = '';
  html += renderSection(ic('crown') + ' ' + L('Бесконечный режим', 'Endless mode'), mainRes,
    L('Пока нет результатов — сыграйте!', 'No scores yet — go play!'));
  html += renderSection(ic('calendar') + ' ' + T('dailyChallenge'), dailyRes,
    L('Ежедневный рейтинг пуст', 'Daily leaderboard is empty'));
  html += renderSection(ic('boss') + ' ' + T('worldBoss'), wbRes,
    L('Урон по боссу не отправлен', 'No world boss damage yet'));
  body.innerHTML = html;
}

// ============ DAILY REWARD ============
function showDaily() {
  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  const now = Date.now();
  const dayMs = 86400000;
  let day = meta.dailyDay || 1;
  if (meta.dailyStreakStart && now - meta.dailyStreakStart > dayMs * 2) day = 1;
  const rw = GameContent.DAILY_REWARDS[(day - 1) % 7];

  let h = '<h2>' + ic('calendar') + ' ' + T('daily') + '</h2>';
  h += '<p>' + L('День', 'Day') + ' ' + day + '</p>';
  const dayIcon = GameContent.ICON_FOR.daily[(day - 1) % 7] || 'gift';
  h += '<p style="font-size:20px;display:flex;align-items:center;justify-content:center;gap:6px">' +
       ic(dayIcon) + ' ' + rw.gold + ' ' + COIN + (rw.gems ? ' + ' + rw.gems + ' ' + ic('gems') : '') + '</p>';
  if (meta.dailyClaimed) h += '<p style="color:#4CAF50">' + ic('check') + ' ' + T('claimed') + '</p>';
  else h += '<button id="claim-daily" class="menu-btn primary">' + T('dailyClaim') + '</button>';
  if (!meta.dailyClaimed) {
    h += '<button id="claim-daily-x2" class="menu-btn gem-btn">' + ic('play') + ' ' +
         L('Забрать x2 за рекламу', 'Claim x2 for an ad') + '</button>';
  }

  h += '<div style="display:flex;gap:4px;justify-content:center;margin-top:12px;flex-wrap:wrap">';
  GameContent.DAILY_REWARDS.forEach((r, i) => {
    const claimed = i + 1 < day;
    const today = i + 1 === day;
    const bg = claimed ? '#4CAF50' : (today ? '#ffd700' : '#333');
    const col = claimed || today ? '#1a1a1a' : '#888';
    h += '<div style="width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:' + bg + ';color:' + col + '">' +
         ic(GameContent.ICON_FOR.daily[i] || 'gift') + '</div>';
  });
  h += '</div>';
  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;

  const grantDaily = (mult) => {
    meta.totalGoldEarned += rw.gold * mult;
    if (rw.gems) meta.gems += rw.gems * mult;
    meta.dailyClaimed = true;
    meta.dailyDay = day;
    meta.dailyStreakStart = now;
    persist(true);
    AudioEngine.sfxCoin();
    showDaily(); updateMenuStats();
  };

  const cl = $('claim-daily');
  if (cl) cl.onclick = () => grantDaily(1);

  const clx = $('claim-daily-x2');
  if (clx) clx.onclick = async () => {
    clx.disabled = true;
    const ok = await YandexSDK.showRewarded();
    if (ok) {
      meta.adsWatched = (meta.adsWatched || 0) + 1;
      grantDaily(2);
    } else {
      clx.disabled = false;
      toast(ic('close') + ' ' + L('Реклама недоступна', 'Ad unavailable'));
    }
  };
}

// ============ SETTINGS ============
function showSettings() {
  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  const lang = YandexSDK.getLang();
  let h = '<h2>' + ic('gear') + ' ' + T('settings') + '</h2>';
  h += '<div class="shop-item"><span class="ico-wrap">' + ic('gear') + '</span>';
  h += '<div class="info"><div style="font-weight:600;font-size:13px">' + T('langSetting') + '</div></div>';
  h += '<button class="buy-btn" id="set-lang">' + (lang === 'ru' ? 'RU -> EN' : 'EN -> RU') + '</button></div>';

  h += '<div class="shop-item"><span class="ico-wrap">' + ic(meta.soundOff ? 'mute' : 'sound') + '</span>';
  h += '<div class="info"><div style="font-weight:600;font-size:13px">' + L('Звук', 'Sound') + '</div></div>';
  h += '<button class="buy-btn" id="set-sound">' + (meta.soundOff ? 'ON' : 'OFF') + '</button></div>';

  // VK catalog requirement: the game must expose a support channel
  h += '<div class="shop-item"><span class="ico-wrap">' + ic('exit') + '</span>';
  h += '<div class="info"><div style="font-weight:600;font-size:13px">' + L('Поддержка', 'Support') + '</div>';
  h += '<div style="font-size:11px;color:#999">' + SUPPORT_URL + '</div></div>';
  h += '<button class="buy-btn" id="open-support">' + L('Открыть', 'Open') + '</button></div>';

  h += '<div style="font-size:11px;color:#666;margin-top:14px">Castle Defender v2.1</div>';
  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;

  $('open-support').onclick = () => {
    try {
      const w = window.open(SUPPORT_URL, '_blank', 'noopener');
      if (!w) window.location.href = SUPPORT_URL;
    } catch (e) {
      try { window.location.href = SUPPORT_URL; } catch (e2) {}
    }
  };

  $('set-lang').onclick = () => {
    const nl = YandexSDK.getLang() === 'ru' ? 'en' : 'ru';
    YandexSDK.setLang(nl);
    meta.lang = nl;
    persist(true);
    document.documentElement.lang = nl;
    updateMenuStats();
    showSettings();
  };
  $('set-sound').onclick = () => {
    meta.soundOff = !meta.soundOff;
    AudioEngine.setEnabled(!meta.soundOff);
    if (meta.soundOff) AudioEngine.stopMusic(); else AudioEngine.startMusic();
    updateSoundIcon();
    persist(true);
    showSettings();
  };
}

// ============ IAP STORE ============
function showIAPStore() {
  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  let h = '<h2>' + ic('gems') + ' ' + T('iapStore') + '</h2>';
  h += '<p style="font-size:12px;color:#aaa">' + L('Кристаллы', 'Crystals') + ': <b>' + meta.gems + '</b></p>';

  if (purchasesLocked()) {
    h += '<div class="save-warning" style="margin:10px 0">' +
      L('Покупки недоступны, пока идёт забег. Завершите его или начните новый.',
        'Purchases are locked while a run is active. Finish it or start a new one.') + '</div>';
    h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
    openOverlay(h);
    $('close-ov').onclick = closeOverlay;
    return;
  }

  // Rewarded-ad crystal faucet: free gems on a cooldown
  const nowTs = Date.now();
  const freeWait = Math.max(0, (meta.lastFreeGems || 0) + FREE_GEMS_COOLDOWN - nowTs);
  h += '<div class="shop-item" style="border:1px solid rgba(156,39,176,.45);background:rgba(156,39,176,.10)">';
  h += '<span class="ico-wrap">' + ic('gems') + '</span>';
  h += '<div class="info"><div style="font-weight:600;font-size:13px">' +
       L('Бесплатные кристаллы', 'Free crystals') + '</div>';
  h += '<div style="font-size:11px;color:#999">' +
       (freeWait > 0
         ? L('Следующие через ', 'Next in ') + Math.ceil(freeWait / 1000) + L(' с', 's')
         : L('Посмотрите рекламу и получите ', 'Watch an ad and get ') + FREE_GEMS_AMOUNT) + '</div></div>';
  h += freeWait > 0
    ? '<span style="color:#888;font-size:11px">' + Math.ceil(freeWait / 1000) + 's</span>'
    : '<button class="buy-btn" id="free-gems">' + L('Смотреть', 'Watch') + '</button>';
  h += '</div>';

  if (YandexSDK.canPurchase()) {
    h += '<h3>' + L('Наборы', 'Packs') + '</h3>';
    GameContent.IAP_PRODUCTS.forEach((p) => {
      h += '<div class="shop-item"><span class="ico-wrap">' + ic(GameContent.ICON_FOR.iap[p.id] || 'gift') + '</span>';
      h += '<div class="info"><div style="font-weight:600;font-size:13px">' + p.name + '</div>';
      h += '<div style="font-size:11px;color:#999">' + p.desc + '</div></div>';
      h += '<button class="buy-btn" data-iap="' + p.id + '">' + p.price + '</button></div>';
    });
  }

  h += '<h3 style="margin-top:12px">' + T('gemShop') + '</h3>';
  GameContent.GEM_ITEMS.forEach((g) => {
    h += '<div class="shop-item"><span class="ico-wrap">' + ic(GameContent.ICON_FOR.gem[g.id] || 'star') + '</span>';
    h += '<div class="info"><div style="font-weight:600;font-size:13px">' + g.name + '</div>';
    h += '<div style="font-size:11px;color:#999">' + g.desc + '</div></div>';
    h += '<button class="buy-btn" data-gem="' + g.id + '">' + ic('gems') + ' ' + g.cost + '</button></div>';
  });

  h += '<button id="close-ov" class="menu-btn" style="margin-top:12px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;

  const freeBtn = $('free-gems');
  if (freeBtn) freeBtn.onclick = async () => {
    freeBtn.disabled = true;
    const ok = await YandexSDK.showRewarded();
    if (ok) {
      meta.gems += FREE_GEMS_AMOUNT;
      meta.lastFreeGems = Date.now();
      meta.adsWatched = (meta.adsWatched || 0) + 1;
      persist(true);
      AudioEngine.sfxCoin();
      toast(ic('gems') + ' +' + FREE_GEMS_AMOUNT);
      updateMenuStats();
      showIAPStore();
    } else {
      freeBtn.disabled = false;
      toast(ic('close') + ' ' + L('Реклама недоступна', 'Ad unavailable'));
    }
  };

  overlayContent.querySelectorAll('[data-iap]').forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      const r = await YandexSDK.purchaseProduct(b.dataset.iap);
      b.disabled = false;
      if (r && r.success) {
        const gained = applyPurchase(r.product);
        toast(ic('check') + ' ' + (r.product ? r.product.name : 'OK') +
              (gained && gained.length ? ' — ' + gained.join(', ') : ''));
        updateMenuStats();
        showIAPStore();
      } else {
        toast(ic('close') + ' ' + L('Покупка отменена', 'Purchase cancelled'));
      }
    };
  });

  overlayContent.querySelectorAll('[data-gem]').forEach((b) => {
    b.onclick = () => {
      const item = GameContent.GEM_ITEMS.find((g) => g.id === b.dataset.gem);
      if (!item) return;
      if (!spendGems(item.cost)) { toast(ic('close') + ' Not enough gems'); return; }
      applyGemItem(item);
      updateMenuStats();
      showIAPStore();
    };
  });
}

function applyGemItem(item) {
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  if (item.action === 'addGold') {
    meta.totalGoldEarned += item.amount;
    toast(ic('money') + ' +' + item.amount + ' ' + L('золота', 'gold'));
  } else if (item.action === 'addLives') {
    if (S.running) { S.lives += item.amount; updateHUD(); }
    meta.pendingLives = (meta.pendingLives || 0) + (S.running ? 0 : item.amount);
    toast(ic('heart') + ' +' + item.amount + ' ' + L('жизней', 'lives'));
  } else if (item.action === 'unlockSkin') {
    if (!meta.unlockedSkins.includes(item.skin)) meta.unlockedSkins.push(item.skin);
    meta.activeSkin = item.skin;
    toast(ic('check') + ' ' + item.name);
  } else if (item.action === 'doubleScore') {
    meta.doubleScore = true;
    toast(ic('star') + ' ' + L('x2 очки в следующем забеге', 'x2 score next run'));
  } else if (item.action === 'boostGold') {
    meta.goldBoostRun = true;
    toast(ic('chart') + ' ' + L('+25% золота в следующем забеге', '+25% gold next run'));
  }
  persist(true);
  AudioEngine.sfxCoin();
}

// ============ WORLD BOSS ============
const WORLD_BOSS_MAX = 500000;
function todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

function ensureWorldBoss() {
  const key = todayKey();
  if (meta.worldBossDate !== key || meta.worldBossHp < 0) {
    meta.worldBossDate = key;
    meta.worldBossHp = WORLD_BOSS_MAX;
    persist(true);
  }
}
function applyWorldBossDamage(dmg) {
  ensureWorldBoss();
  meta.worldBossHp = Math.max(0, meta.worldBossHp - dmg);
  persist(true);
  if (meta.worldBossHp <= 0) {
    meta.gems += 50;
    toast(ic('crown') + ' ' + (YandexSDK.getLang() === 'ru' ? 'Мировой босс побеждён! +50 crystals' : 'World Boss defeated! +50 gems'));
    persist(true);
  }
}

function showWorldBoss() {
  ensureWorldBoss();
  const T = (k) => YandexSDK.t(k);
  const L = (ru, en) => YandexSDK.getLang() === 'ru' ? ru : en;
  const pct = Math.max(0, meta.worldBossHp / WORLD_BOSS_MAX) * 100;
  let h = '<h2>' + ic('boss') + ' ' + T('worldBoss') + '</h2>';
  h += '<p style="font-size:12px;color:#aaa">' + L('Общий босс дня', 'Global boss of the day') + '</p>';
  h += '<div style="height:18px;background:#222;border-radius:9px;overflow:hidden;margin:10px 0;border:1px solid #444">';
  h += '<div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,#c62828,#ff5252);transition:width .3s"></div></div>';
  h += '<p style="font-size:12px">HP: <b>' + Math.floor(meta.worldBossHp) + '</b> / ' + WORLD_BOSS_MAX + '</p>';
  h += '<p style="font-size:12px;color:#aaa">' + L('Ваш вклад', 'Your damage') + ': <b>' + meta.worldBossDamage + '</b></p>';
  h += '<button id="wb-fight" class="menu-btn primary" style="margin-top:10px">' + ic('sword') + ' ' + L('Сразиться', 'Fight') + '</button>';
  h += '<button id="close-ov" class="menu-btn" style="margin-top:8px">' + T('back') + '</button>';
  openOverlay(h);
  $('close-ov').onclick = closeOverlay;
  $('wb-fight').onclick = () => { closeOverlay(); startRun('worldboss'); };
}

// ============ ADS ============
function maybeInterstitial() {
  const now = Date.now();
  if (now - S.lastInterstitial < S.interstitialCd) return;
  S.lastInterstitial = now;
  YandexSDK.showInterstitial();
}

// ============ TOAST ============
function toast(msg) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);background:#151530;border:2px solid #ffd700;' +
    'border-radius:12px;padding:10px 18px;color:#fff;font-size:13px;z-index:400;pointer-events:none;' +
    'animation:fadeInOut 2.6s forwards;max-width:86vw;text-align:center';
  el.innerHTML = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

// ============ LOOP ============
function loop(ts) {
  requestAnimationFrame(loop);
  if (S.screen !== 'game' || S.paused || S.finished || !S.running) {
    S.lastTime = ts;
    return;
  }
  if (!S.lastTime) S.lastTime = ts;
  S.dt = Math.min((ts - S.lastTime) / 1000, 0.08);
  S.lastTime = ts;
  S.time += S.dt;

  if (S.comboTimer > 0) { S.comboTimer -= S.dt; if (S.comboTimer <= 0) S.combo = 0; }

  // Safety net: autosave every 5 seconds of play
  S.autosaveT = (S.autosaveT || 0) + S.dt;
  if (S.autosaveT >= 5) { S.autosaveT = 0; persist(); saveRunSnapshot(); }

  updateSpawns(S.dt);
  updateWorldBoss(S.dt);
  updateTowers(S.dt);
  updateProjectiles(S.dt);
  updateEnemies(S.dt);
  updateVFX(S.dt);

  render();
  updateHUD();
}

// ============ BOOT ============
function bindUI() {
  $('btn-play').onclick = () => { AudioEngine.sfxClick(); startRun('normal'); };
  $('btn-continue').onclick = () => { AudioEngine.sfxClick(); restoreRun(); };
  $('btn-daily-challenge').onclick = () => { AudioEngine.sfxClick(); startRun('daily'); };
  $('btn-world-boss').onclick = () => { AudioEngine.sfxClick(); showWorldBoss(); };
  $('btn-shop').onclick = () => { AudioEngine.sfxClick(); showShop(); };
  $('btn-skins').onclick = () => { AudioEngine.sfxClick(); showSkins(); };
  $('btn-achievements').onclick = () => { AudioEngine.sfxClick(); showAchievements(); };
  $('btn-daily-reward').onclick = () => { AudioEngine.sfxClick(); showDaily(); };
  $('btn-leaderboard').onclick = () => { AudioEngine.sfxClick(); showLeaderboard(); };
  $('btn-settings').onclick = () => { AudioEngine.sfxClick(); showSettings(); };
  $('btn-iap-store').onclick = () => { AudioEngine.sfxClick(); showIAPStore(); };

  $('btn-resume').onclick = () => { AudioEngine.sfxClick(); resumeGame(); };
  $('btn-restart').onclick = () => { AudioEngine.sfxClick(); startRun(S.mode); };
  $('btn-exit-menu').onclick = () => { AudioEngine.sfxClick(); showMenu(); };

  btnPause.addEventListener('click', pauseGame);
  btnStartWave.addEventListener('click', () => { if (!S.waveActive) startWave(); });
  btnSpeed.addEventListener('click', () => {
    S.speed = S.speed >= 3 ? 1 : S.speed + 1;
    var sl2 = $('speed-label'); if (sl2) sl2.textContent = 'x' + S.speed;
    AudioEngine.sfxClick();
  });
  btnSound.addEventListener('click', () => {
    meta.soundOff = !meta.soundOff;
    AudioEngine.setEnabled(!meta.soundOff);
    updateSoundIcon();
    if (meta.soundOff) AudioEngine.stopMusic(); else AudioEngine.startMusic();
    persist();
  });

  window.addEventListener('resize', () => { if (S.screen === 'game') resizeCanvas(); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (S.screen === 'game' && S.running && !S.finished) pauseGame();
      if (S.running && !S.finished) saveRunSnapshot();
      persist(true);              // flush pending save before the tab may be frozen
      AudioEngine.stopMusic();
    } else if (!meta.soundOff && S.screen !== 'pause') {
      AudioEngine.startMusic();
    }
  });

  // Guarantee the last action is written even if the page is closed instantly
  window.addEventListener('pagehide', () => persist(true));
  window.addEventListener('beforeunload', () => persist(true));

  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // Desktop convenience: Esc toggles pause
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    if (S.screen === 'game' && S.running && !S.finished) { e.preventDefault(); pauseGame(); }
    else if (S.screen === 'pause') { e.preventDefault(); resumeGame(); }
    else if (S.screen === 'overlay') { e.preventDefault(); closeOverlay(); }
  });

  // Prevent double-tap zoom on mobile (without breaking button taps)
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      const t = e.target;
      const isCanvas = t && t.tagName === 'CANVAS';
      if (isCanvas) e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });
}

async function boot() {
  try { await YandexSDK.init(); } catch (e) {}
  loadMeta();
  S.pathSet = GameContent.getPathSet();
  YandexSDK.setLang(meta.lang === 'en' ? 'en' : 'ru');
  document.documentElement.lang = YandexSDK.getLang();

  // Warn if this environment cannot persist anything at all
  const canStore = storageAvailable();
  const hasPlatformSave = !YandexSDK.isMockMode();
  const warnEl = document.getElementById('save-warning');
  if (warnEl && !canStore && !hasPlatformSave) {
    warnEl.classList.remove('hidden');
    warnEl.textContent = YandexSDK.getLang() === 'ru'
      ? 'Браузер блокирует сохранение в этом режиме (обычно при открытии файла напрямую). Прогресс не сохранится после перезагрузки. Открой игру через локальный сервер.'
      : 'This browser blocks storage in this mode (usually when opening the file directly). Progress will not persist after reload. Open the game via a local server.';
  }

  AudioEngine.init();
  AudioEngine.setEnabled(!meta.soundOff);
  hydrateIcons();
  updateSoundIcon();

  ensureWorldBoss();
  bindUI();
  buildTowerBar();
  updateMenuStats();
  resizeCanvas();
  showMenu();

  // Platform-driven pause/resume (ads, focus loss, Yandex Game API)
  YandexSDK.bindSystemEvents(
    () => { if (S.screen === 'game' && S.running && !S.finished) pauseGame(); AudioEngine.stopMusic(); },
    () => { if (!meta.soundOff) AudioEngine.startMusic(); }
  );

  // Daily reset check
  const now = Date.now();
  if (meta.dailyStreakStart && now - meta.dailyStreakStart >= 86400000) meta.dailyClaimed = false;

  requestAnimationFrame(loop);

  // Exposed for debugging / QA tooling (single-player game, no cheating risk)
  try { window.CastleDefender = { state: S, meta, content: GameContent, platform: YandexSDK }; } catch (e) {}

  // Show daily reward on first open of the day
  if (!meta.dailyClaimed && meta.dailyStreakStart && now - meta.dailyStreakStart >= 86400000) {
    setTimeout(showDaily, 400);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

})();
