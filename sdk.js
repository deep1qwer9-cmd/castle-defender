// Platform layer: Poki (primary) with Yandex and local fallbacks
const Platform = (() => {
  let platform = 'local';           // 'poki' | 'yandex' | 'local'
  let ysdk = null, player = null, leaderboards = null, payments = null;
  let lang = 'ru', soundPausedByAd = false, callbacks = {};
  let pokiReady = false, vkReady = false, isMock = true;
  let localBoards = {};
  let savedData = { lang: 'ru', gems: 0, shopLevels: {}, unlockedSkins: ['default'], activeSkin: 'default',
    achievements: {}, totalGoldEarned: 0, totalKills: 0, totalGoldSpent: 0, maxCombo: 0,
    gamesWon: 0, gamesPlayed: 0, dailyDay: 1, dailyStreakStart: 0, maxTowerLevel: 1,
    perfectWaves: 0, maxWaveReached: 0, highScore: 0, doubleScore: false,
    lifetimeGold: 0, localBoards: {} };

  const MockSDK = {
    features: {
      LoadingAPI: { ready: () => Promise.resolve() },
      GameplayAPI: { start: () => {}, stop: () => {} },
    },
    getPlayer: () => Promise.resolve({
      getName: () => 'Player', getPhoto: () => '', getUniqueID: () => 'local-player',
      setData: (data, flush) => { Object.assign(savedData, data); try { localStorage.setItem('cd_save', JSON.stringify(savedData)); } catch(e) {} return Promise.resolve(); },
      getData: (keys) => { try { const d=JSON.parse(localStorage.getItem('cd_save')||'{}'); Object.assign(savedData,d); } catch(e){} const r={}; (keys||Object.keys(savedData)).forEach(k=>{if(savedData[k]!==undefined)r[k]=savedData[k];}); return Promise.resolve(r); },
      getStats: () => Promise.resolve([]), setStats: () => Promise.resolve(),
    }),
    getLeaderboards: () => Promise.resolve({
      getLeaderboardEntries: (lb, opts) => Promise.resolve({ entries: [], leaderboard:{name:lb}, userRank:1 }),
      setLeaderboardScore: (lb, score, extra) => Promise.resolve(),
      getLeaderboardPlayerEntry: (lb) => Promise.resolve({ score:0, rank:1, player:{publicName:'Player'} }),
    }),
    getPayments: () => Promise.resolve({
      purchase: (opts) => new Promise((resolve) => {
        console.log('[Mock] IAP purchase:', opts?.id);
        setTimeout(() => resolve({ purchased: true, ...opts }), 500);
      }),
      getCatalog: () => Promise.resolve([]),
      getPurchases: () => Promise.resolve([]),
    }),
    getEnvironment: () => Promise.resolve({ app:{id:'local'}, browser:{lang:'ru'}, i18n:{lang:'ru'} }),
    getScreenAdv: () => Promise.resolve({
      showFullscreenAdv: (opts) => { soundPausedByAd=true; if(opts?.callbacks?.onOpen)opts.callbacks.onOpen();
        setTimeout(()=>{ soundPausedByAd=false; if(opts?.callbacks?.onClose)opts.callbacks.onClose();
          if(opts?.callbacks?.onRewarded)opts.callbacks.onRewarded(); },1500); return Promise.resolve(); },
    }),
    getRewardedAd: () => Promise.resolve({
      showRewardedAd: (opts) => { soundPausedByAd=true;
        setTimeout(()=>{ soundPausedByAd=false; if(opts?.callbacks?.onRewarded)opts.callbacks.onRewarded();
          if(opts?.callbacks?.onClose)opts.callbacks.onClose(); },2000); return Promise.resolve(); },
    }),
    on: () => {}, ui: { on: () => {} },
  };

  function detectPlatform() {
    try {
      if (typeof PokiSDK !== 'undefined' && PokiSDK && typeof PokiSDK.init === 'function') return 'poki';
    } catch (e) {}
    try {
      if (typeof YaGames !== 'undefined') return 'yandex';
    } catch (e) {}
    try {
      if (typeof vkBridge !== 'undefined' && vkBridge && typeof vkBridge.send === 'function') return 'vk';
    } catch (e) {}
    return 'local';
  }

  // ==================== VK (VK Bridge) ====================
  // VK stores values with a per-key size cap, so the save is split into chunks.
  const VK_CHUNK = 3000;
  const VK_COUNT_KEY = 'cd_save_n';

  async function vkSend(method, params) {
    return vkBridge.send(method, params || {});
  }

  async function vkLoadSave() {
    try {
      const head = await vkSend('VKWebAppStorageGet', { keys: [VK_COUNT_KEY] });
      const headItem = head && head.keys && head.keys[0];
      const n = headItem && headItem.value ? parseInt(headItem.value, 10) : 0;
      if (!n || !isFinite(n) || n <= 0 || n > 50) return null;

      const keys = [];
      for (let i = 0; i < n; i++) keys.push('cd_save_' + i);
      const res = await vkSend('VKWebAppStorageGet', { keys });
      const parts = new Array(n).fill('');
      ((res && res.keys) || []).forEach((item) => {
        const idx = parseInt(String(item.key).split('_').pop(), 10);
        if (!isNaN(idx) && idx >= 0 && idx < n) parts[idx] = item.value || '';
      });
      return parts.join('');
    } catch (e) {
      return null;
    }
  }

  async function vkSaveSave(json) {
    try {
      const chunks = [];
      for (let i = 0; i < json.length; i += VK_CHUNK) chunks.push(json.slice(i, i + VK_CHUNK));
      if (!chunks.length) chunks.push('');
      // write data first, the count last: a crash mid-write leaves the old count valid-ish
      for (let i = 0; i < chunks.length; i++) {
        await vkSend('VKWebAppStorageSet', { key: 'cd_save_' + i, value: chunks[i] });
      }
      await vkSend('VKWebAppStorageSet', { key: VK_COUNT_KEY, value: String(chunks.length) });
      return true;
    } catch (e) {
      return false;
    }
  }

  // Never let a platform call block the game from booting: a bridge that never
  // answers would leave the player on an endless loading screen.
  function withTimeout(promise, ms, fallback) {
    return Promise.race([
      Promise.resolve(promise).then((v) => v).catch(() => fallback),
      new Promise((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);
  }

  // --- VK handshake, sent as early as physically possible -----------------
  // VK keeps its own loading screen until the app sends VKWebAppInit. The bridge
  // may be defined only after this file runs (it is loaded with `defer`), so we
  // poll briefly for it and fire once.
  let vkInitPromise = null;

  function sendVkInit() {
    if (vkInitPromise) return vkInitPromise;
    const b = (typeof window !== 'undefined') ? window.vkBridge : null;
    // do not cache a miss: the bridge may still be loading
    if (!b || typeof b.send !== 'function') return Promise.resolve(null);
    vkInitPromise = Promise.resolve()
      .then(function () {
        // VK docs: send VKWebAppInit with an empty params object, before anything else
        try {
          if (typeof b.subscribe === 'function') {
            b.subscribe(function (e) {
              try {
                if (e && e.detail) console.log('[VK event]', e.detail.type, e.detail.data);
              } catch (err) {}
            });
          }
        } catch (err) {}
        return b.send('VKWebAppInit', {});
      })
      .catch(function () { return null; });
    return vkInitPromise;
  }

  function vkEarlyInit(attempt) {
    attempt = attempt || 0;
    const b = (typeof window !== 'undefined') ? window.vkBridge : null;
    if (b && typeof b.send === 'function') { sendVkInit(); return; }
    if (attempt < 100) setTimeout(function () { vkEarlyInit(attempt + 1); }, 50);
  }

  // start polling immediately at script load
  if (typeof window !== 'undefined') vkEarlyInit();


  async function initVk() {
    // Run handshake and save-restore in parallel: a dead bridge must not cost
    // twice the timeout before the game can start.
    const initP = withTimeout(sendVkInit(), 2500, null);
    const saveP = withTimeout(vkLoadSave(), 2500, null);

    // local copy first (instant), cloud second (authoritative if present)
    try { const d = JSON.parse(localStorage.getItem('cd_save') || '{}'); Object.assign(savedData, d); } catch (e) {}

    const results = await Promise.all([initP, saveP]);
    const initRes = results[0];
    const raw = results[1];

    vkReady = initRes !== null;
    if (!vkReady) console.warn('[VK] VKWebAppInit did not answer in time');

    if (raw) {
      try { Object.assign(savedData, JSON.parse(raw)); } catch (e) {}
    }

    // warm up the ad cache so the first rewarded call is instant
    if (vkReady) {
      Promise.resolve().then(function () {
        vkCheckAds('reward');
        vkCheckAds('interstitial');
      }).catch(function () {});
    }
  }

  async function vkShowAd(format) {
    try {
      const res = await vkSend('VKWebAppShowNativeAds', { ad_format: format });
      return !!(res && res.result);
    } catch (e) {
      console.warn('[VK] ad failed:', e && e.message);
      return false;
    }
  }

  // VK asks reward-enabled apps to confirm ad stock exists before offering a
  // rewarded button (VKWebAppCheckNativeAds).
  const vkAds = { reward: null, interstitial: null };

  async function vkCheckAds(format) {
    try {
      const res = await vkSend('VKWebAppCheckNativeAds', { ad_format: format });
      vkAds[format] = !!(res && res.result);
      return vkAds[format];
    } catch (e) {
      vkAds[format] = false;
      return false;
    }
  }

  function isRewardedAvailable() {
    if (platform === 'vk') return vkAds.reward !== false; // unknown = optimistically true
    return true;
  }

  async function initPoki() {
    try {
      if (typeof PokiSDK.setDebug === 'function') {
        const dbg = /[?&]pokiDebug=1/.test((window.location && window.location.search) || '');
        PokiSDK.setDebug(dbg);
      }
      await withTimeout(PokiSDK.init(), 4000, null);
      pokiReady = true;
      // Tell Poki the loading screen can be dismissed
      if (typeof PokiSDK.gameLoadingFinished === 'function') PokiSDK.gameLoadingFinished();
    } catch (e) {
      pokiReady = false;
      console.warn('[Poki] init failed, continuing without ads:', e && e.message);
    }
  }

  async function init() {
    // Inside VK we are always framed. If the bridge script is still in flight,
    // give it a moment — otherwise we would silently fall back to local mode and
    // VK would never receive VKWebAppInit.
    let framed = false;
    try { framed = !!(window.parent && window.parent !== window); } catch (e) { framed = true; }
    const hasBridge = () => !!(typeof window !== 'undefined' && window.vkBridge && typeof window.vkBridge.send === 'function');
    if (!hasBridge() && framed) {
      await withTimeout(new Promise((resolve) => {
        const t0 = Date.now();
        (function check() {
          if (hasBridge()) return resolve(true);
          if (Date.now() - t0 >= 1200) return resolve(false);
          setTimeout(check, 50);
        })();
      }), 1400, false);
    }

    platform = detectPlatform();

    if (platform === 'poki') {
      isMock = false;
      await initPoki();
      // Poki gives no player storage or leaderboards — we keep local saves
      try { const d = JSON.parse(localStorage.getItem('cd_save') || '{}'); Object.assign(savedData, d); } catch (e) {}
      try { localBoards = savedData.localBoards || {}; } catch (e) {}
      // VK catalog requires Russian as the primary language; the player can switch in Settings
      lang = savedData.lang || 'ru';
      return { platform, isMock, lang, pokiReady };
    }

    if (platform === 'vk') {
      isMock = false;
      await initVk();
      // The bridge script loads anywhere, but VKWebAppInit only succeeds inside VK.
      // If it failed we are on a plain web page: drop to local mode so the UI
      // doesn't offer ads and purchases that cannot work here.
      if (!vkReady) {
        platform = 'local';
        isMock = true;
      }
      try { localBoards = savedData.localBoards || {}; } catch (e) {}
      // VK catalog requires Russian as the primary language; the player can switch in Settings
      lang = savedData.lang || 'ru';
      return { platform, isMock, lang, vkReady };
    }

    if (platform === 'yandex') {
      try { ysdk = await YaGames.init(); isMock = false; } catch (e) { ysdk = null; }
    }
    if (!ysdk) { ysdk = MockSDK; isMock = true; platform = 'local'; }

    // Explicit signal: the page asked for VK Bridge but it never loaded
    if (platform === 'local') {
      try {
        if (window.__vkBridgeFailed) console.warn('[VK] bridge script failed to load — running without VK features');
      } catch (e) {}
    }

    try {
      const env = await ysdk.getEnvironment();
      lang = (env.i18n?.lang || env.browser?.lang || 'ru').startsWith('en') ? 'en' : 'ru';
    } catch (e) { lang = savedData.lang || 'ru'; }

    try {
      player = await ysdk.getPlayer();
      const data = await player.getData();
      Object.assign(savedData, data);
      if (savedData.lang) lang = savedData.lang;
    } catch (e) {}
    try { leaderboards = await ysdk.getLeaderboards(); } catch (e) {}
    try { payments = await ysdk.getPayments(); } catch (e) {}
    try { await ysdk.features.LoadingAPI?.ready(); } catch (e) {}

    return { platform, ysdk, player, leaderboards, isMock, lang };
  }

  function getPlatform() { return platform; }
  function canPurchase() {
    // VK virtual goods require a server-side payment notification endpoint
    // (VK sends a POST to your callback and expects an order confirmation).
    // This build has no backend, so the store is disabled there instead of
    // showing players a purchase flow that cannot complete.
    return platform === 'yandex' && !!payments;
  }
  function hasLeaderboards() { return platform === 'yandex' && !!leaderboards; }

  // --- persistence -------------------------------------------------------
  // Local write is synchronous so nothing is lost on an instant refresh.
  // The platform (cloud) write is debounced to avoid spamming player.setData.
  let cloudTimer = null;

  function saveLocal(data) {
    Object.assign(savedData, data);
    try { localStorage.setItem('cd_save', JSON.stringify(savedData)); return true; }
    catch (e) { return false; }
  }

  let vkSaveTimer = null;

  function saveCloud(data) {
    Object.assign(savedData, data);
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(function () {
      Promise.resolve()
        .then(function () { if (player) return player.setData(savedData, true); })
        .catch(function () {});
    }, 800);

    if (platform === 'vk') {
      clearTimeout(vkSaveTimer);
      vkSaveTimer = setTimeout(function () {
        try { vkSaveSave(JSON.stringify(savedData)); } catch (e) {}
      }, 900);
    }
  }

  function flushCloud() {
    clearTimeout(cloudTimer);
    try { if (player) player.setData(savedData, true).catch(function () {}); } catch (e) {}
    if (platform === 'vk') {
      clearTimeout(vkSaveTimer);
      try { vkSaveSave(JSON.stringify(savedData)); } catch (e) {}
    }
  }

  async function saveData(data) { saveLocal(data); saveCloud(data); }
  async function loadData() { try { if (player) { const d = await player.getData(); Object.assign(savedData, d); } } catch(e) {} return {...savedData}; }

  async function submitScore(lb, score) {
    // Local best always kept so the leaderboard screen has something to show
    if (!localBoards[lb] || score > localBoards[lb]) localBoards[lb] = score;
    savedData.localBoards = localBoards;
    try { localStorage.setItem('cd_save', JSON.stringify(savedData)); } catch (e) {}
    if (leaderboards) { try { await leaderboards.setLeaderboardScore(lb, score); } catch(e) {} }
  }

  async function getLeaderboard(lb, topN) {
    topN = topN || 10;
    if (leaderboards) {
      try {
        const r = await leaderboards.getLeaderboardEntries(lb, { quantityTop: topN, includeUser: true });
        if (r && r.entries && r.entries.length) return r;
      } catch (e) {}
    }
    // Local fallback: show the player's own best
    const best = localBoards[lb] || 0;
    return {
      entries: best > 0 ? [{ score: best, rank: 1, player: { publicName: 'You' } }] : [],
      userRank: best > 0 ? 1 : 0,
      local: true,
    };
  }

  async function purchaseProduct(id) {
    const prod = GameContent.IAP_PRODUCTS.find((p) => p.id === id);
    if (!prod) return { success: false, error: 'unknown product' };
    if (!canPurchase()) return { success: false, product: prod, unsupported: true };

    if (platform === 'vk') {
      try {
        const res = await vkSend('VKWebAppShowOrderBox', { type: 'item', item: id });
        if (res && res.success) return { success: true, product: prod };
        return { success: false, product: prod };
      } catch (e) {
        return { success: false, product: prod, error: e && e.message ? e.message : 'purchase failed' };
      }
    }

    try {
      const result = await payments.purchase({ id });
      if (result && result.purchased) return { success: true, product: prod };
      return { success: false, product: prod };
    } catch (e) {
      return { success: false, product: prod, error: e && e.message ? e.message : 'purchase failed' };
    }
  }

  // Mute everything for the whole ad, whatever platform is in use
  async function showInterstitial() {
    soundPausedByAd = true;
    const t0 = Date.now();
    try {
      if (platform === 'poki' && pokiReady) {
        await PokiSDK.commercialBreak();
      } else if (platform === 'yandex' && ysdk) {
        const adv = await ysdk.getScreenAdv();
        await new Promise((resolve) => {
          adv.showFullscreenAdv({ callbacks: {
            onClose: () => resolve(), onError: () => resolve(), onOffline: () => resolve(),
          } });
        });
      } else if (platform === 'vk') {
        await vkShowAd('interstitial');
      }
    } catch (e) {
      console.warn('[Ads] interstitial failed:', e && e.message);
    } finally {
      const dt = Date.now() - t0;
      if (dt < 400) await new Promise((r) => setTimeout(r, 400 - dt));
      soundPausedByAd = false;
    }
  }

  async function showRewarded() {
    soundPausedByAd = true;
    try {
      if (platform === 'poki' && pokiReady) {
        const ok = await PokiSDK.rewardedBreak();
        return !!ok;
      }
      if (platform === 'yandex' && ysdk) {
        const rw = await ysdk.getRewardedAd();
        return await new Promise((resolve) => {
          rw.showRewardedAd({ callbacks: {
            onRewarded: () => resolve(true),
            onClose: () => resolve(false),
            onError: () => resolve(false),
          } });
        });
      }
      if (platform === 'vk') {
        return await vkShowAd('reward');
      }
      // Local / offline: simulate a short ad
      await new Promise((r) => setTimeout(r, 1200));
      return true;
    } catch (e) {
      console.warn('[Ads] rewarded failed:', e && e.message);
      return false;
    } finally {
      soundPausedByAd = false;
    }
  }

  function setLang(l) { lang = l; savedData.lang = l; saveData({ lang: l }); }
  function getLang() { return lang; }
  function isSoundBlocked() { return soundPausedByAd; }
  function isMockMode() { return isMock; }

  // Platform lifecycle events (ads, pause when unfocused, etc.)
  function bindSystemEvents(onPause, onResume) {
    try {
      if (ysdk && typeof ysdk.on === 'function') {
        ysdk.on('game_api_pause', () => { try { onPause && onPause(); } catch (e) {} });
        ysdk.on('game_api_resume', () => { try { onResume && onResume(); } catch (e) {} });
      }
    } catch (e) {}
  }

  function gameplayStart() {
    try {
      if (platform === 'poki' && pokiReady) PokiSDK.gameplayStart();
      else if (ysdk && ysdk.features && ysdk.features.GameplayAPI) ysdk.features.GameplayAPI.start();
    } catch (e) {}
  }
  function gameplayStop() {
    try {
      if (platform === 'poki' && pokiReady) PokiSDK.gameplayStop();
      else if (ysdk && ysdk.features && ysdk.features.GameplayAPI) ysdk.features.GameplayAPI.stop();
    } catch (e) {}
  }

  // Keeps the Mute-of-game-audio contract during ads: game code polls this.
  function isAdShowing() { return soundPausedByAd; }
  function getSavedData() { return savedData; }
  function setSavedData(d) { Object.assign(savedData, d); }

  const LOC = {
    ru: {
      play:'Играть', shop:'Магазин', skins:'Скины', achievements:'Достижения',
      settings:'Настройки', daily:'Ежедневная награда', dailyChallenge:'Ежедневный забег',
      worldBoss:'Мировой босс', iapStore:'Купить кристаллы', back:'Назад',
      pause:'Пауза', resume:'Продолжить', restart:'Заново', exitMenu:'Выход в меню',
      startWave:'Начать волну', wave:'Волна', lives:'Жизни', gold:'Золото', score:'Очки',
      gems:'Кристаллы', gameOver:'Поражение!', victory:'Победа!',
      archer:'Лучник', mage:'Маг', cannon:'Пушка', ice:'Лёд', tesla:'Тесла', poison:'Яд', sniper:'Снайпер',
      damage:'Урон', range:'Радиус', speed:'Скорость', level:'Уровень',
      upgrade:'Улучшить', sell:'Продать', notEnoughGold:'Недостаточно золота!',
      revive:'Воскресить (Ad)', x2score:'x2 Очки (Ad)',
      langSetting:'Язык / Language', soundOn:'Звук', soundOff:'Без звука',
      infinite:'Бесконечно', waveComplete:'Волна пройдена!', perfectWave:'Идеальная волна!',
      dailyClaim:'Забрать', claimed:'Получено!', nextRewardIn:'Следующая через',
      combo:'Комбо', maxCombo:'Макс. комбо',
      leaderboard:'Таблица лидеров', highScore:'Рекорд',
      gemShop:'За кристаллы', free:'Бесплатно', buy:'Купить',
      t_archer:'Лучник', t_mage:'Маг', t_cannon:'Пушка', t_ice:'Лёд',
      t_tesla:'Тесла', t_poison:'Яд', t_sniper:'Снайпер',
      e_grunt:'Гоблин', e_runner:'Бегун', e_tank:'Танк', e_healer:'Целитель',
      e_shielded:'Щитоносец', e_ghost:'Призрак', e_splitter:'Раздвоитель',
      e_berserker:'Берсерк', e_summoner:'Призыватель', e_vampire:'Вампир',
      e_boss:'Босс', e_fast_boss:'Быстрый босс', e_mega_boss:'Мега-босс',
      e_mini_splitter:'Мини', e_imp:'Бес',
      s_startGold:'Стартовое золото', s_startLives:'Доп. жизни', s_goldBonus:'Бонус золота',
      s_damageBonus:'Усиление урона', s_rangeBonus:'Усиление радиуса', s_speedBonus:'Скорость атаки',
      s_comboBoost:'Окно комбо', s_interestGold:'Процент на золото',
      k_default:'Классика', k_desert:'Пустыня', k_ice:'Ледник', k_void:'Пустота',
      k_candy:'Конфетка', k_golden:'Золото', k_neon:'Неон', k_inferno:'Инферно',
      a_first_kill:'Первая кровь', a_kill_100:'Истребитель', a_kill_1000:'Экстерминатор',
      a_kill_5000:'Легенда', a_win_1:'Победитель', a_win_10:'Чемпион',
      a_gold_1000:'Богач', a_gold_50000:'Миллионер', a_max_tower:'Мастер-строитель',
      a_combo_20:'Бог комбо', a_perfect_5:'Идеальная защита', a_wave_30:'Бесконечный бегун',
    },
    en: {
      play:'Play', shop:'Shop', skins:'Skins', achievements:'Achievements',
      settings:'Settings', daily:'Daily Reward', dailyChallenge:'Daily Challenge',
      worldBoss:'World Boss', iapStore:'Buy Crystals', back:'Back',
      pause:'Pause', resume:'Resume', restart:'Restart', exitMenu:'Exit to Menu',
      startWave:'\u25B6 Start Wave', wave:'Wave', lives:'Lives', gold:'Gold', score:'Score',
      gems:'Crystals', gameOver:'Defeat!', victory:'Victory!',
      archer:'Archer', mage:'Mage', cannon:'Cannon', ice:'Ice', tesla:'Tesla', poison:'Poison', sniper:'Sniper',
      damage:'Damage', range:'Range', speed:'Speed', level:'Level',
      upgrade:'Upgrade', sell:'Sell', notEnoughGold:'Not enough gold!',
      revive:'Revive (Ad)', x2score:'x2 Score (Ad)',
      langSetting:'Language / \u042F\u0437\u044B\u043A', soundOn:'Sound', soundOff:'Mute',
      infinite:'Infinite', waveComplete:'Wave Complete!', perfectWave:'Perfect Wave!',
      dailyClaim:'Claim', claimed:'Claimed!', nextRewardIn:'Next reward in',
      combo:'Combo', maxCombo:'Max Combo',
      leaderboard:'Leaderboard', highScore:'High Score',
      gemShop:'Gem Shop', free:'Free', buy:'Buy',
      t_archer:'Archer', t_mage:'Mage', t_cannon:'Cannon', t_ice:'Ice',
      t_tesla:'Tesla', t_poison:'Poison', t_sniper:'Sniper',
      e_grunt:'Grunt', e_runner:'Runner', e_tank:'Tank', e_healer:'Healer',
      e_shielded:'Shielded', e_ghost:'Ghost', e_splitter:'Splitter',
      e_berserker:'Berserker', e_summoner:'Summoner', e_vampire:'Vampire',
      e_boss:'Boss', e_fast_boss:'Swift Boss', e_mega_boss:'Mega Boss',
      e_mini_splitter:'Mini', e_imp:'Imp',
      s_startGold:'Starting Gold', s_startLives:'Extra Lives', s_goldBonus:'Gold Bonus',
      s_damageBonus:'Damage Boost', s_rangeBonus:'Range Boost', s_speedBonus:'Attack Speed',
      s_comboBoost:'Combo Window', s_interestGold:'Gold Interest',
      k_default:'Classic', k_desert:'Desert', k_ice:'Frozen', k_void:'Void',
      k_candy:'Candy', k_golden:'Golden', k_neon:'Neon', k_inferno:'Inferno',
      a_first_kill:'First Blood', a_kill_100:'Slayer', a_kill_1000:'Exterminator',
      a_kill_5000:'Legend', a_win_1:'Victor', a_win_10:'Champion',
      a_gold_1000:'Fortune', a_gold_50000:'Millionaire', a_max_tower:'Master Builder',
      a_combo_20:'Combo God', a_perfect_5:'Perfect Guard', a_wave_30:'Endless Runner',
    }
  };

  function t(key) { return (LOC[lang] || LOC['en'])[key] || key; }
  // Localized entity name: nm('tower','archer','Archer')
  function nm(kind, id, fallback) {
    const d = LOC[lang] || LOC['en'];
    const k = kind.charAt(0) + '_' + id;
    return d[k] || fallback || id;
  }

  return { init, saveData, saveLocal, saveCloud, flushCloud, loadData,
    submitScore, getLeaderboard, purchaseProduct,
    showInterstitial, showRewarded, setLang, getLang, isSoundBlocked, isMockMode,
    bindSystemEvents, gameplayStart, gameplayStop, isAdShowing,
    getPlatform, canPurchase, hasLeaderboards, pokiReady: () => pokiReady, vkReady: () => vkReady,
    isRewardedAvailable,
    getSavedData, setSavedData, t, nm, LOC };
})();

// Backwards-compatible alias (older game code referenced this name)
const YandexSDK = Platform;