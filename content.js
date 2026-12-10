// Expanded Game Content
const GameContent = (() => {

  // ==================== UI ICON SET (pure SVG, no emoji fonts) ====================
  const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#FFD54A"/><circle cx="12" cy="12" r="9" fill="none" stroke="#B8860B" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="#C89A12" stroke-width="1.6"/><path d="M8.8 9.4A4.4 4.4 0 0 1 13.2 7.2" stroke="#FFF6C2" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>',
    gems: '<svg viewBox="0 0 24 24"><path d="M7 3h10l4.5 6L12 21 2.5 9z" fill="#8E6BF0"/><path d="M7 3l2.5 6L12 21l2.5-12L17 3" fill="none" stroke="#C9B6FF" stroke-width="1.3" opacity=".85"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.8 15 3.8 9.6A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.2 3.2c0 5.4-8.2 10.9-8.2 10.9z" fill="#E8455A"/></svg>',
    money: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="#4CAF50"/><circle cx="12" cy="12" r="3" fill="none" stroke="#D9FFD9" stroke-width="1.6"/><path d="M6 9.5v5M18 9.5v5" stroke="#D9FFD9" stroke-width="1.4" stroke-linecap="round"/></svg>',
    sword: '<svg viewBox="0 0 24 24"><path d="M20.5 3.5l-9.8 9.8-2.4-2.4z" fill="currentColor"/><path d="M8 13.5l2.5 2.5M6.5 15L3 21l6-3.5" ' + S + '/><path d="M14 6l4 4" ' + S + '/></svg>',
    target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" ' + S + '/><circle cx="12" cy="12" r="3.4" ' + S + '/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13.5 2L4.5 13.5h6L9.5 22l9-12h-6z" fill="#FFC107"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 2.2c3.2 4 5.3 6.2 5.3 9.3a5.3 5.3 0 1 1-10.6 0c0-1.9 1-3.2 2.2-4.2-.2 2 .8 3.2 2 3.2 0-3 1.1-5 1.1-8.3z" fill="#FF7043"/></svg>',
    chart: '<svg viewBox="0 0 24 24"><rect x="3.5" y="13" width="4" height="7.5" rx="1" fill="currentColor"/><rect x="10" y="8" width="4" height="12.5" rx="1" fill="currentColor"/><rect x="16.5" y="3.5" width="4" height="17" rx="1" fill="currentColor"/></svg>',
    cart: '<svg viewBox="0 0 24 24"><path d="M2.5 4h2.2l2.6 11.2h9.8L20 7.2H6.2" ' + S + '/><circle cx="9" cy="19" r="1.7" fill="currentColor"/><circle cx="17" cy="19" r="1.7" fill="currentColor"/></svg>',
    palette: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-2 2-1.7 3.4-1.7A3.6 3.6 0 0 0 21 13.8C21 7.9 17 3 12 3z" ' + S + '/><circle cx="8" cy="10" r="1.3" fill="currentColor"/><circle cx="12" cy="7.6" r="1.3" fill="currentColor"/><circle cx="16" cy="10" r="1.3" fill="currentColor"/></svg>',
    trophy: '<svg viewBox="0 0 24 24"><path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="#FFC107"/><path d="M7 4.5H4.2v1.8A3.2 3.2 0 0 0 7 9.5M17 4.5h2.8v1.8a3.2 3.2 0 0 1-2.8 3.2" ' + S + '/><path d="M12 13v4M8.5 21h7M10 17h4l.8 4h-5.6z" ' + S + '/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="#FFD54A"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="11.5" rx="1.8" fill="#E8455A"/><rect x="2.2" y="6" width="19.6" height="3.6" rx="1.2" fill="#FF6B7E"/><path d="M12 6v14.5M12 6C10 6 7.5 5 7.5 3.3 7.5 2.2 8.4 1.6 9.4 1.9 11 2.4 12 4.3 12 6zM12 6c2 0 4.5-1 4.5-2.7 0-1.1-.9-1.7-1.9-1.4C13 2.4 12 4.3 12 6z" fill="#FFD54A"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.4" ' + S + '/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.9 1.9M16.9 16.9l1.9 1.9M18.8 5.2l-1.9 1.9M7.1 16.9l-1.9 1.9" ' + S + '/></svg>',
    calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2.5" ' + S + '/><path d="M3 10h18M8 2.8v3.4M16 2.8v3.4" ' + S + '/><circle cx="8.5" cy="14.5" r="1.2" fill="currentColor"/><circle cx="12" cy="14.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="14.5" r="1.2" fill="currentColor"/></svg>',
    boss: '<svg viewBox="0 0 24 24"><path d="M12 4.5c-4.4 0-8 3.2-8 7.2v3.1c0 2 1.6 3.7 3.6 3.7h8.8c2 0 3.6-1.7 3.6-3.7v-3.1c0-4-3.6-7.2-8-7.2z" fill="#7E57C2"/><path d="M8 3.2l1.6 2.6M16 3.2l-1.6 2.6M12 2.2v2.4" ' + S + '/><circle cx="9.2" cy="11.4" r="1.6" fill="#fff"/><circle cx="14.8" cy="11.4" r="1.6" fill="#fff"/><path d="M9.5 15.6h5" ' + S + '/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.2l11 6.8-11 6.8z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    ff: '<svg viewBox="0 0 24 24"><path d="M3 5.5l8 6.5-8 6.5zM12.5 5.5L21 12l-8.5 6.5z" fill="currentColor"/></svg>',
    sound: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" ' + S + '/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" ' + S + '/></svg>',
    restart: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9" ' + S + '/><path d="M20.5 3.5v4.6h-4.6" ' + S + '/></svg>',
    exit: '<svg viewBox="0 0 24 24"><path d="M14 3.5H5.5v17H14" ' + S + '/><path d="M10 12h11M17.5 8.5L21 12l-3.5 3.5" ' + S + '/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" ' + S + '/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6.5 10.5L12 5l5.5 5.5" ' + S + '/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L20 7" ' + S + ' stroke-width="2.6"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="4.5" y="10" width="15" height="11" rx="2.2" ' + S + '/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" ' + S + '/><circle cx="12" cy="15.4" r="1.6" fill="currentColor"/></svg>',
    skull: '<svg viewBox="0 0 24 24"><path d="M12 2.5a7.5 7.5 0 0 0-7.5 7.5v2.4c0 1 .5 1.6 1.3 1.9l1 .3v2.9c0 .8.6 1.4 1.4 1.4h7.6c.8 0 1.4-.6 1.4-1.4v-2.9l1-.3c.8-.3 1.3-.9 1.3-1.9V10A7.5 7.5 0 0 0 12 2.5z" fill="#CFD8DC"/><circle cx="9.2" cy="10.2" r="1.7" fill="#263238"/><circle cx="14.8" cy="10.2" r="1.7" fill="#263238"/><path d="M10.5 14.2h3" stroke="#263238" stroke-width="1.6" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8 3v6.2c0 4.6-3.3 8.4-8 10.3-4.7-1.9-8-5.7-8-10.3V5.5z" fill="#42A5F5"/><path d="M8.5 12l2.6 2.6 4.6-5" fill="none" stroke="#E8F4FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    crown: '<svg viewBox="0 0 24 24"><path d="M3 7.5l4.2 3.4L12 4l4.8 6.9L21 7.5l-2 11.5H5z" fill="#FFC107"/><circle cx="12" cy="14.5" r="1.4" fill="#B8860B"/></svg>',
    leaf: '<svg viewBox="0 0 24 24"><path d="M20.5 3.5C11 3.5 4 8.5 4 15a5.5 5.5 0 0 0 5.5 5.5c6.5 0 11-7 11-17z" fill="#4CAF50"/><path d="M6 20C9 14 13 10 18 7.5" fill="none" stroke="#C8E6C9" stroke-width="1.6" stroke-linecap="round"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6" fill="#FFB300"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" ' + S + '/></svg>',
    snow: '<svg viewBox="0 0 24 24"><path d="M12 2.5v19M3.7 7.2l16.6 9.6M20.3 7.2L3.7 16.8" stroke="#4FC3F7" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 15.2A8.6 8.6 0 0 1 8.8 4 8.6 8.6 0 1 0 20 15.2z" fill="#9C8CFF"/></svg>',
    candy: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="5" ry="4.2" fill="#F06292"/><path d="M7.2 9.4L3 6.5l1.2 5.5L3 17.5l4.2-2.9M16.8 9.4l4.2-2.9-1.2 5.5 1.2 5.5-4.2-2.9" fill="#F8BBD0"/></svg>',
    infinity: '<svg viewBox="0 0 24 24"><path d="M7.2 8.5a3.5 3.5 0 1 0 0 7c2.5 0 4-3.5 4.8-3.5s2.3 3.5 4.8 3.5a3.5 3.5 0 1 0 0-7c-2.5 0-4 3.5-4.8 3.5s-2.3-3.5-4.8-3.5z" ' + S + '/></svg>',
    build: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5.5 21V9.5l6.5-6 6.5 6V21" ' + S + '/><path d="M9.8 21v-5.4h4.4V21" ' + S + '/></svg>',
    wave: '<svg viewBox="0 0 24 24"><path d="M2 9.5c2.2 0 2.2 2.4 4.4 2.4S8.6 9.5 10.8 9.5s2.2 2.4 4.4 2.4 2.2-2.4 4.4-2.4M2 15.5c2.2 0 2.2 2.4 4.4 2.4S8.6 15.5 10.8 15.5s2.2 2.4 4.4 2.4 2.2-2.4 4.4-2.4" ' + S + '/></svg>',
    gift2: '<svg viewBox="0 0 24 24"><rect x="3" y="9.5" width="18" height="11" rx="1.8" fill="#FFB300"/><rect x="2.4" y="6.5" width="19.2" height="3.4" rx="1.2" fill="#FFD54A"/><path d="M12 6.5v14" stroke="#B26A00" stroke-width="1.6"/></svg>',
  };

  // Which icon each list item uses
  const ICON_FOR = {
    shop: { startGold:'coin', startLives:'heart', goldBonus:'money', damageBonus:'sword',
            rangeBonus:'target', speedBonus:'bolt', comboBoost:'flame', interestGold:'chart' },
    skin: { default:'leaf', desert:'sun', ice:'snow', void:'moon', candy:'candy',
            golden:'crown', neon:'bolt', inferno:'flame', aurora:'snow' },
    ach: { first_kill:'sword', kill_100:'skull', kill_1000:'skull', kill_5000:'star',
           win_1:'trophy', win_10:'crown', gold_1000:'money', gold_50000:'gems',
           max_tower:'build', combo_20:'flame', perfect_5:'shield', wave_30:'infinity' },
    daily: ['coin','coin','money','money','gems','gems','crown'],
    iap: { gems_small:'gems', gems_medium:'gems', gems_large:'gems', gems_xl:'gems',
           gold_pack:'money', gold_pack_xl:'money', resource_bundle:'gift',
           starter_pack:'gift', mega_bundle:'crown' },
    gem: { gem_gold_small:'coin', gem_gold_large:'money', gem_lives:'heart',
           gem_xp:'star', gem_boost_gold:'chart' },
  };

  const SVG = {
    archer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M5 3 Q16 12 5 21"/><path d="M5 3 L5 21"/><path d="M5 12 H20"/><path d="M16 8 L20 12 L16 16"/></svg>',
    mage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/>' +
      '<path d="M8 8.5 Q12 10.5 16 8.5" opacity="0.55"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2" stroke-linecap="round"/></svg>',
    cannon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="10" cy="14.5" r="6.5"/><path d="M14.5 8.5 Q16 5.5 18.5 4.5" stroke-linecap="round"/>' +
      '<circle cx="19.5" cy="3.8" r="1.6" fill="currentColor" stroke="none"/></svg>',
    ice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<path d="M12 2v20M2.7 7l18.6 10M21.3 7L2.7 17"/>' +
      '<path d="M12 5l2.5-2M12 5L9.5 3M12 19l2.5 2M12 19l-2.5 2"/></svg>',
    tesla: '<svg viewBox="0 0 24 24"><path d="M13.5 2 L4.5 13.5 h6 L9.5 22 l9-12 h-6 z" fill="currentColor"/></svg>',
    poison: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">' +
      '<path d="M12 2.5a7.5 7.5 0 0 0-7.5 7.5v2.2c0 1 .5 1.6 1.4 1.9l1.1.4v3.3c0 .7.6 1.2 1.3 1.2h7.4c.7 0 1.3-.5 1.3-1.2v-3.3l1.1-.4c.9-.3 1.4-.9 1.4-1.9V10A7.5 7.5 0 0 0 12 2.5z"/>' +
      '<circle cx="9.2" cy="10" r="1.6" fill="currentColor" stroke="none"/><circle cx="14.8" cy="10" r="1.6" fill="currentColor" stroke="none"/>' +
      '<path d="M9.5 17.5v3M12 17.5v3M14.5 17.5v3" stroke-linecap="round"/></svg>',
    sniper: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
      '<circle cx="12" cy="12" r="8"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/>' +
      '<circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/></svg>',
  };

  // ==================== TOWERS (7 types) ====================
  const TOWERS = {
    archer: {
      id: 'archer', nameKey: 'archer', icon: '\u{1F3F9}', iconSvg: SVG.archer, cost: 75,
      levels: [
        { damage: 18, range: 130, attackSpeed: 0.8,  color: '#4CAF50', name: 'Archer I' },
        { damage: 30, range: 140, attackSpeed: 0.7,  color: '#66BB6A', name: 'Archer II', upgradeCost: 50 },
        { damage: 50, range: 155, attackSpeed: 0.6,  color: '#81C784', name: 'Archer III', upgradeCost: 100 },
        { damage: 80, range: 170, attackSpeed: 0.5,  color: '#A5D6A7', name: 'Archer IV', upgradeCost: 200 },
      ],
      projectileColor: '#aaffaa', projectileSpeed: 9, projectileSize: 3, special: 'none',
      damageType: 'physical',
    },
    mage: {
      id: 'mage', nameKey: 'mage', icon: '\u{1F52E}', iconSvg: SVG.mage, cost: 100,
      levels: [
        { damage: 35, range: 145, attackSpeed: 1.3,  color: '#9C27B0', name: 'Mage I' },
        { damage: 60, range: 160, attackSpeed: 1.2,  color: '#AB47BC', name: 'Mage II', upgradeCost: 70 },
        { damage: 100, range: 180, attackSpeed: 1.05, color: '#BA68C8', name: 'Mage III', upgradeCost: 140 },
        { damage: 170, range: 200, attackSpeed: 0.9,  color: '#CE93D8', name: 'Mage IV', upgradeCost: 280 },
      ],
      projectileColor: '#e0a0ff', projectileSpeed: 6, projectileSize: 5, special: 'splash',
      splashRadius: 55, damageType: 'magic',
    },
    cannon: {
      id: 'cannon', nameKey: 'cannon', icon: '\u{1F4A3}', iconSvg: SVG.cannon, cost: 130,
      levels: [
        { damage: 75, range: 115, attackSpeed: 2.0,  color: '#F44336', name: 'Cannon I' },
        { damage: 130, range: 125, attackSpeed: 1.8,  color: '#EF5350', name: 'Cannon II', upgradeCost: 100 },
        { damage: 220, range: 140, attackSpeed: 1.55, color: '#E57373', name: 'Cannon III', upgradeCost: 200 },
        { damage: 380, range: 155, attackSpeed: 1.3,  color: '#EF9A9A', name: 'Cannon IV', upgradeCost: 400 },
      ],
      projectileColor: '#ff6666', projectileSpeed: 5, projectileSize: 7, special: 'aoe',
      aoeRadius: 65, damageType: 'physical',
    },
    ice: {
      id: 'ice', nameKey: 'ice', icon: '\u2744\uFE0F', iconSvg: SVG.ice, cost: 85,
      levels: [
        { damage: 10, range: 130, attackSpeed: 1.0,  color: '#03A9F4', name: 'Ice I' },
        { damage: 18, range: 145, attackSpeed: 0.9,  color: '#29B6F6', name: 'Ice II', upgradeCost: 55 },
        { damage: 30, range: 165, attackSpeed: 0.8,  color: '#4FC3F7', name: 'Ice III', upgradeCost: 110 },
        { damage: 50, range: 185, attackSpeed: 0.65, color: '#81D4FA', name: 'Ice IV', upgradeCost: 220 },
      ],
      projectileColor: '#aaddff', projectileSpeed: 7, projectileSize: 4, special: 'slow',
      slowAmount: 0.55, slowDuration: 2.5, damageType: 'ice',
    },
    tesla: {
      id: 'tesla', nameKey: 'tesla', icon: '\u26A1', iconSvg: SVG.tesla, cost: 160,
      levels: [
        { damage: 40, range: 125, attackSpeed: 1.4,  color: '#FFD700', name: 'Tesla I' },
        { damage: 70, range: 140, attackSpeed: 1.25, color: '#FFC107', name: 'Tesla II', upgradeCost: 110 },
        { damage: 120, range: 160, attackSpeed: 1.1,  color: '#FFB300', name: 'Tesla III', upgradeCost: 220 },
        { damage: 200, range: 180, attackSpeed: 0.9,  color: '#FFA000', name: 'Tesla IV', upgradeCost: 440 },
      ],
      projectileColor: '#ffff44', projectileSpeed: 14, projectileSize: 3, special: 'chain',
      chainCount: 3, chainRange: 80, damageType: 'magic',
    },
    poison: {
      id: 'poison', nameKey: 'poison', icon: '\u2620\uFE0F', iconSvg: SVG.poison, cost: 110,
      levels: [
        { damage: 12, range: 120, attackSpeed: 1.1,  color: '#8BC34A', name: 'Poison I' },
        { damage: 20, range: 135, attackSpeed: 1.0,  color: '#9CCC65', name: 'Poison II', upgradeCost: 75 },
        { damage: 35, range: 150, attackSpeed: 0.9,  color: '#AED581', name: 'Poison III', upgradeCost: 150 },
        { damage: 60, range: 170, attackSpeed: 0.75, color: '#C5E1A5', name: 'Poison IV', upgradeCost: 300 },
      ],
      projectileColor: '#88ff44', projectileSpeed: 7, projectileSize: 4, special: 'poison',
      poisonDamage: 0.4, poisonDuration: 3.0, damageType: 'poison',
    },
    sniper: {
      id: 'sniper', nameKey: 'sniper', icon: '\u{1F3AF}', iconSvg: SVG.sniper, cost: 140,
      levels: [
        { damage: 55, range: 220, attackSpeed: 2.5,  color: '#607D8B', name: 'Sniper I' },
        { damage: 100, range: 250, attackSpeed: 2.3, color: '#78909C', name: 'Sniper II', upgradeCost: 120 },
        { damage: 180, range: 290, attackSpeed: 2.0, color: '#90A4AE', name: 'Sniper III', upgradeCost: 250 },
        { damage: 320, range: 340, attackSpeed: 1.7, color: '#B0BEC5', name: 'Sniper IV', upgradeCost: 500 },
      ],
      projectileColor: '#ffffff', projectileSpeed: 20, projectileSize: 2, special: 'crit',
      critChance: 0.3, critMult: 2.5, damageType: 'physical',
    },
  };

  // ==================== ENEMIES (10+ types) ====================
  const ENEMIES = {
    grunt:    { id:'grunt', name:'Grunt', icon:'\u{1F47E}', baseHp:70,  speed:1.0, gold:6,  score:10, color:'#e74c3c', size:8,  resistance:{}, tier:1 },
    runner:   { id:'runner', name:'Runner', icon:'\u{1F3C3}', baseHp:35,  speed:2.4, gold:9,  score:15, color:'#f39c12', size:6,  resistance:{}, tier:1 },
    tank:     { id:'tank', name:'Tank', icon:'\u{1F6E1}', baseHp:250, speed:0.55, gold:18, score:30, color:'#8e44ad', size:12, resistance:{physical:0.35}, tier:2 },
    healer:   { id:'healer', name:'Healer', icon:'\u{1F49A}', baseHp:90,  speed:0.85, gold:14, score:22, color:'#2ecc71', size:9,  heals:true, healAmount:6, healRange:85, healInterval:1.8, resistance:{magic:0.35}, tier:2 },
    shielded: { id:'shielded', name:'Shielded', icon:'\u{1F530}', baseHp:130, speed:0.75, gold:20, score:35, color:'#607d8b', size:10, hasShield:true, shieldHp:80, resistance:{physical:0.4,magic:0.3}, tier:2 },
    ghost:    { id:'ghost', name:'Ghost', icon:'\u{1F47B}', baseHp:55,  speed:1.3, gold:16, score:28, color:'#b0bec5', size:7,  ghostly:true, dodgeChance:0.30, resistance:{physical:0.7,magic:0.5}, tier:3 },
    splitter: { id:'splitter', name:'Splitter', icon:'\u{1F9EA}', baseHp:160, speed:0.9, gold:25, score:40, color:'#ff5722', size:11, splitsInto:'mini_splitter', splitCount:3, resistance:{}, tier:3 },
    berserker:{ id:'berserker', name:'Berserker', icon:'\u{1F92F}', baseHp:200, speed:0.7, gold:22, score:38, color:'#f44336', size:10, enrageThreshold:0.4, enrageSpeed:3.0, resistance:{}, tier:3 },
    summoner: { id:'summoner', name:'Summoner', icon:'\u{1F52E}', baseHp:180, speed:0.65, gold:30, score:50, color:'#7b1fa2', size:11, summons:true, summonType:'imp', summonInterval:4.0, summonCount:2, resistance:{magic:0.4}, tier:4 },
    vampire:  { id:'vampire', name:'Vampire', icon:'\u{1F9DB}', baseHp:150, speed:0.85, gold:28, score:45, color:'#880e4f', size:10, lifesteal:0.25, resistance:{physical:0.2,magic:0.2}, tier:4 },
    boss:     { id:'boss', name:'Boss', icon:'\u{1F451}', baseHp:1200, speed:0.45, gold:150, score:300, color:'#e74c3c', size:17, isBoss:true, resistance:{physical:0.5,magic:0.35}, tier:5 },
    fast_boss:{ id:'fast_boss', name:'Swift Boss', icon:'\u26A1', baseHp:700, speed:1.5, gold:180, score:350, color:'#ff9800', size:14, isBoss:true, resistance:{ice:1.0}, tier:5 },
    mega_boss:{ id:'mega_boss', name:'Mega Boss', icon:'\u{1F480}', baseHp:3000, speed:0.35, gold:400, score:800, color:'#c62828', size:20, isBoss:true, mega:true, resistance:{physical:0.6,magic:0.5,ice:0.3,poison:0.3}, tier:6 },
    mini_splitter:{ id:'mini_splitter', name:'Mini', icon:'\u{1F4A5}', baseHp:40, speed:1.5, gold:3, score:5, color:'#ff7043', size:5, resistance:{}, tier:1, noSpawn:true },
    imp:    { id:'imp', name:'Imp', icon:'\u{1F47F}', baseHp:30, speed:1.8, gold:4, score:6, color:'#d32f2f', size:5, resistance:{}, tier:1, noSpawn:true },
  };

  // ==================== WAVES ====================
  const PRESET_WAVES = [
    { groups:[{ enemy:'grunt', count:6, interval:1.2 }] },
    { groups:[{ enemy:'grunt', count:8, interval:1.0 }, { enemy:'runner', count:3, interval:0.8, delay:8 }] },
    { groups:[{ enemy:'grunt', count:6, interval:0.9 }, { enemy:'tank', count:2, interval:2.0, delay:5 }] },
    { groups:[{ enemy:'runner', count:8, interval:0.7 }, { enemy:'grunt', count:10, interval:0.9 }] },
    { groups:[{ enemy:'grunt', count:8, interval:1.0 }, { enemy:'boss', count:1, interval:0, delay:10, hpMult:1.0 }] },
    { groups:[{ enemy:'tank', count:4, interval:1.5, hpMult:1.1 }, { enemy:'healer', count:2, interval:2.0, delay:6 }] },
    { groups:[{ enemy:'runner', count:12, interval:0.6, hpMult:1.1 }, { enemy:'grunt', count:10, interval:0.8, hpMult:1.1 }] },
    { groups:[{ enemy:'tank', count:5, interval:1.3, hpMult:1.2 }, { enemy:'shielded', count:3, interval:1.5, delay:8 }] },
    { groups:[{ enemy:'healer', count:4, interval:1.8, hpMult:1.1 }, { enemy:'ghost', count:5, interval:1.0, delay:6 }] },
    { groups:[{ enemy:'tank', count:4, interval:1.5, hpMult:1.3 }, { enemy:'boss', count:1, interval:0, delay:10, hpMult:1.2 }, { enemy:'fast_boss', count:1, interval:0, delay:20 }] },
    { groups:[{ enemy:'shielded', count:5, interval:1.2, hpMult:1.2 }, { enemy:'splitter', count:4, interval:1.5, delay:6 }] },
    { groups:[{ enemy:'tank', count:6, interval:1.2, hpMult:1.3 }, { enemy:'healer', count:5, interval:2.0, hpMult:1.2 }, { enemy:'grunt', count:10, interval:0.7, hpMult:1.3 }] },
    { groups:[{ enemy:'shielded', count:6, interval:1.0, hpMult:1.3 }, { enemy:'berserker', count:5, interval:1.3 }] },
    { groups:[{ enemy:'tank', count:8, interval:1.0, hpMult:1.4 }, { enemy:'summoner', count:3, interval:2.5, hpMult:1.1 }, { enemy:'vampire', count:3, interval:2.0, delay:8 }] },
    { groups:[{ enemy:'tank', count:6, interval:1.0, hpMult:1.5 }, { enemy:'boss', count:1, interval:0, delay:8, hpMult:1.4 }, { enemy:'mega_boss', count:1, interval:0, delay:16, hpMult:1.0 }] },
  ];

  // ==================== PROCEDURAL WAVE GENERATION ====================
  function generateWave(waveNumber, seed) {
    const rng = mulberry32(seed + waveNumber * 137);
    const groups = [];
    const hpMult = 1.0 + (waveNumber - 15) * 0.16;
    const availableEnemies = ['grunt', 'runner', 'tank', 'healer', 'shielded', 'ghost', 'splitter', 'berserker', 'summoner', 'vampire'];

    // Main group
    const mainType = availableEnemies[Math.floor(rng() * Math.min(waveNumber - 10, availableEnemies.length))];
    const mainCount = 5 + Math.floor(waveNumber * 0.8);
    const mainInterval = Math.max(0.3, 1.2 - waveNumber * 0.015);
    groups.push({ enemy: mainType, count: mainCount, interval: mainInterval, hpMult: hpMult });

    // Secondary group
    if (rng() > 0.25) {
      const secType = availableEnemies[Math.floor(rng() * availableEnemies.length)];
      const secCount = 3 + Math.floor(waveNumber * 0.3);
      groups.push({ enemy: secType, count: secCount, interval: Math.max(0.4, 1.0 - waveNumber * 0.01), delay: mainCount * mainInterval * 0.6, hpMult: hpMult });
    }

    // Boss every 5 waves
    if (waveNumber % 5 === 0) {
      const bossType = waveNumber % 10 === 0 ? 'mega_boss' : (rng() > 0.5 ? 'boss' : 'fast_boss');
      groups.push({ enemy: bossType, count: 1, interval: 0, delay: mainCount * mainInterval * 0.8, hpMult: hpMult * (bossType === 'mega_boss' ? 1.2 : 1.0) });
    }

    // Every 10th wave: elite pack with two bosses
    if (waveNumber % 10 === 0 && waveNumber > 15) {
      groups.push({ enemy: rng() > 0.5 ? 'fast_boss' : 'boss', count: 2, interval: 3, delay: 6, hpMult: hpMult * 1.1 });
    }

    // Extra challenge
    if (rng() > 0.6 && waveNumber > 25) {
      const extra = ['vampire', 'summoner', 'berserker'][Math.floor(rng() * 3)];
      groups.push({ enemy: extra, count: Math.floor(waveNumber * 0.15), interval: 1.5, delay: 3, hpMult: hpMult * 1.1 });
    }

    return { groups };
  }

  function mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ==================== SHOP UPGRADES ====================
  const SHOP_ITEMS = [
    { id:'startGold', name:'Starting Gold', desc:'+25 gold per level', icon:'\u{1FA99}', maxLevel:15, baseCost:150, costMult:1.45, effect:(l)=>l*25 },
    { id:'startLives', name:'Extra Lives', desc:'+2 lives per level', icon:'\u2764\uFE0F', maxLevel:15, baseCost:200, costMult:1.5, effect:(l)=>l*2 },
    { id:'goldBonus', name:'Gold Bonus', desc:'+% gold per kill', icon:'\u{1F4B0}', maxLevel:10, baseCost:300, costMult:1.6, effect:(l)=>Math.floor(l*0.25*100)/100 },
    { id:'damageBonus', name:'Damage Boost', desc:'+% tower damage', icon:'\u2694\uFE0F', maxLevel:10, baseCost:350, costMult:1.65, effect:(l)=>Math.floor(l*0.18*100)/100 },
    { id:'rangeBonus', name:'Range Boost', desc:'+pixels range', icon:'\u{1F3AF}', maxLevel:8, baseCost:400, costMult:1.7, effect:(l)=>l*10 },
    { id:'speedBonus', name:'Speed Boost', desc:'-% attack cooldown', icon:'\u26A1', maxLevel:8, baseCost:400, costMult:1.7, effect:(l)=>Math.floor(l*0.12*100)/100 },
    { id:'comboBoost', name:'Combo Window', desc:'+seconds combo time', icon:'\u{1F525}', maxLevel:8, baseCost:250, costMult:1.55, effect:(l)=>l*0.4 },
    { id:'interestGold', name:'Interest Rate', desc:'+% gold interest/wave', icon:'\u{1F4C8}', maxLevel:10, baseCost:500, costMult:1.7, effect:(l)=>Math.floor(l*0.06*100)/100 },
  ];

  // ==================== SKINS ====================
  // Gold-priced skins get pricey on purpose: they are the long-term gold sink.
  // Gem skins are the premium tier and are deliberately not cheap.
  const SKINS = [
    { id:'default', name:'Classic', desc:'Green fields', icon:'\u{1F33F}', cost:0, premium:false,
      colors:{bg:'#1a3a1a',grid:'#2a4a2a',path:'#5a4a3a',grass:'#2d5a1e',panel:'#1a2a1a'} },
    { id:'desert', name:'Desert', desc:'Scorching sands', icon:'\u{1F3DC}', cost:2500, premium:false,
      colors:{bg:'#3a2a1a',grid:'#4a3a2a',path:'#6a5a4a',grass:'#8a7a3a',panel:'#2a1a0a'} },
    { id:'ice', name:'Frozen', desc:'Icy tundra', icon:'\u{1F9CA}', cost:2500, premium:false,
      colors:{bg:'#1a2a3a',grid:'#2a3a4a',path:'#4a5a6a',grass:'#2a4a5a',panel:'#1a2a3a'} },
    { id:'void', name:'Void', desc:'Deep space', icon:'\u{1F30C}', cost:6000, premium:false,
      colors:{bg:'#0a0a1a',grid:'#1a1a2a',path:'#2a2a3a',grass:'#1a1a3a',panel:'#0a0a1a'} },
    { id:'candy', name:'Candy', desc:'Sweet land', icon:'\u{1F36C}', cost:9000, premium:false,
      colors:{bg:'#3a1a3a',grid:'#4a2a4a',path:'#5a3a5a',grass:'#4a2a5a',panel:'#2a1a2a'} },
    { id:'golden', name:'Golden', desc:'Royal gold', icon:'\u{1F451}', cost:15000, premium:false,
      colors:{bg:'#2a2a1a',grid:'#3a3a2a',path:'#4a4a3a',grass:'#3a3a1a',panel:'#2a2a0a'} },
    { id:'neon', name:'Neon', desc:'Cyberpunk', icon:'\u{1F4A1}', cost:900, premium:true,
      colors:{bg:'#0a0a2a',grid:'#1a1a3a',path:'#1a0a2a',grass:'#0a1a3a',panel:'#0a0a2a'} },
    { id:'inferno', name:'Inferno', desc:'Burning hell', icon:'\u{1F525}', cost:1200, premium:true,
      colors:{bg:'#2a0a0a',grid:'#3a1a1a',path:'#4a2a1a',grass:'#3a0a0a',panel:'#2a0a0a'} },
    { id:'aurora', name:'Aurora', desc:'Polar lights', icon:'\u2744', cost:1800, premium:true,
      colors:{bg:'#0b1e2e',grid:'#143247',path:'#2a4a63',grass:'#123a4a',panel:'#08161f'} },
  ];

  // ==================== IAP PRODUCTS ====================
  // `gems` and `bonusGold` are both credited on a successful purchase.
  const IAP_PRODUCTS = [
    { id:'gems_small', name:'100 Gems', desc:'Small crystal pack', price:'$0.99', gems:100 },
    { id:'gems_medium', name:'550 Gems', desc:'Medium pack — 50 bonus crystals', price:'$4.99', gems:550 },
    { id:'gems_large', name:'1400 Gems', desc:'Large pack — 200 bonus crystals', price:'$9.99', gems:1400 },
    { id:'gems_xl', name:'6500 Gems', desc:'Mega pack — 1500 bonus crystals', price:'$24.99', gems:6500 },
    { id:'gold_pack', name:'15 000 Gold', desc:'Straight into your meta wallet — buy upgrades and skins', price:'$2.99', gems:0, bonusGold:15000 },
    { id:'gold_pack_xl', name:'60 000 Gold', desc:'Big gold vault for the whole skin collection', price:'$7.99', gems:0, bonusGold:60000 },
    { id:'resource_bundle', name:'Resource Bundle', desc:'400 crystals + 20 000 gold — best value for upgrades', price:'$6.99', gems:400, bonusGold:20000 },
    { id:'starter_pack', name:'Starter Pack', desc:'300 crystals + 5 000 gold + Neon skin', price:'$1.99', gems:300, bonusGold:5000, bonusSkin:'neon' },
    { id:'mega_bundle', name:'Mega Bundle', desc:'2500 crystals + 50 000 gold + Inferno & Aurora skins', price:'$29.99', gems:2500, bonusGold:50000, bonusSkins:['inferno','aurora'] },
  ];

  // Crystal sink: resources and boosts. Skin unlocks live in the Skins screen.
  const GEM_ITEMS = [
    { id:'gem_gold_small', name:'5 000 Gold', desc:'Convert crystals into meta gold', cost:150, action:'addGold', amount:5000 },
    { id:'gem_gold_large', name:'20 000 Gold', desc:'Better rate than the small pack', cost:500, action:'addGold', amount:20000 },
    { id:'gem_lives', name:'+5 Lives', desc:'Extra lives for the current run', cost:40, action:'addLives', amount:5 },
    { id:'gem_xp', name:'2x Score (1 run)', desc:'Doubles the score of your next run', cost:100, action:'doubleScore' },
    { id:'gem_boost_gold', name:'+25% Gold (1 run)', desc:'Better income for one run', cost:120, action:'boostGold' },
  ];

  // ==================== ACHIEVEMENTS ====================
  const ACHIEVEMENTS = [
    { id:'first_kill', name:'First Blood', desc:'Kill 1 enemy', icon:'\u2694\uFE0F', cond:(s)=>s.totalKills>=1, reward:50 },
    { id:'kill_100', name:'Slayer', desc:'Kill 100 enemies', icon:'\u{1F480}', cond:(s)=>s.totalKills>=100, reward:200 },
    { id:'kill_1000', name:'Exterminator', desc:'Kill 1000 enemies', icon:'\u2620\uFE0F', cond:(s)=>s.totalKills>=1000, reward:500 },
    { id:'kill_5000', name:'Legend', desc:'Kill 5000 enemies', icon:'\u{1F31F}', cond:(s)=>s.totalKills>=5000, reward:2000 },
    { id:'win_1', name:'Victor', desc:'Win 1 game', icon:'\u{1F3C6}', cond:(s)=>s.gamesWon>=1, reward:300 },
    { id:'win_10', name:'Champion', desc:'Win 10 games', icon:'\u{1F451}', cond:(s)=>s.gamesWon>=10, reward:1000 },
    { id:'gold_1000', name:'Fortune', desc:'Earn 1000 total gold', icon:'\u{1F4B0}', cond:(s)=>s.totalGoldEarned>=1000, reward:100 },
    { id:'gold_50000', name:'Millionaire', desc:'Earn 50000 total gold', icon:'\u{1F48E}', cond:(s)=>s.totalGoldEarned>=50000, reward:500 },
    { id:'max_tower', name:'Master Builder', desc:'Max level tower', icon:'\u{1F3D7}\uFE0F', cond:(s)=>s.maxTowerLevel>=4, reward:300 },
    { id:'combo_20', name:'Combo God', desc:'Reach 20x combo', icon:'\u{1F525}', cond:(s)=>s.maxCombo>=20, reward:400 },
    { id:'perfect_5', name:'Perfect Guard', desc:'5 perfect waves total', icon:'\u{1F6E1}\uFE0F', cond:(s)=>s.perfectWaves>=5, reward:250 },
    { id:'wave_30', name:'Endless Runner', desc:'Reach wave 30 in one run', icon:'\u221E\uFE0F', cond:(s)=>s.maxWaveReached>=30, reward:1000 },
  ];

  // ==================== DAILY REWARDS ====================
  const DAILY_REWARDS = [
    { day:1, gold:150, gems:0, icon:'\u{1FA99}' },
    { day:2, gold:250, gems:0, icon:'\u{1FA99}' },
    { day:3, gold:350, gems:5, icon:'\u{1F4B0}' },
    { day:4, gold:500, gems:5, icon:'\u{1F4B0}' },
    { day:5, gold:700, gems:10, icon:'\u{1F48E}' },
    { day:6, gold:900, gems:10, icon:'\u{1F48E}' },
    { day:7, gold:2000, gems:25, icon:'\u{1F451}' },
  ];

  // ==================== MAP ====================
  const PATH_WAYPOINTS = [
    {col:0,row:0},{col:1,row:0},{col:2,row:0},
    {col:2,row:1},{col:2,row:2},{col:2,row:3},
    {col:3,row:3},{col:4,row:3},{col:5,row:3},
    {col:5,row:4},{col:5,row:5},{col:5,row:6},
    {col:4,row:6},{col:3,row:6},{col:2,row:6},
    {col:2,row:7},{col:2,row:8},{col:2,row:9},
    {col:3,row:9},{col:4,row:9},{col:5,row:9},
    {col:5,row:10},{col:5,row:11},{col:5,row:12},
    {col:6,row:12},{col:7,row:12},
    {col:7,row:11},{col:7,row:10},
    {col:7,row:9},{col:8,row:9},{col:9,row:9},
    {col:9,row:10},{col:9,row:11},{col:9,row:12},
  ];
  const GRID_COLS = 10;
  const GRID_ROWS = 13;

  function getPathSet() {
    const s = new Set();
    PATH_WAYPOINTS.forEach(p => s.add(p.col+','+p.row));
    return s;
  }

  return {
    TOWERS, ENEMIES, PRESET_WAVES, generateWave, SHOP_ITEMS, SKINS,
    IAP_PRODUCTS, GEM_ITEMS, ACHIEVEMENTS, DAILY_REWARDS,
    PATH_WAYPOINTS, GRID_COLS, GRID_ROWS, getPathSet, SVG, ICONS, ICON_FOR
  };
})();