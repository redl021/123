import { useEffect, useRef, useState } from 'react';
import { ITEM_CATALOG, InventorySystem } from '../game/inventory/InventorySystem';
import { PersistentStashData, StashStorage } from '../game/inventory/StashStorage';
import { ShootingRangeSim } from '../game/weapons/ShootingRangeSim';
import { WeaponGunsmithRenderer } from '../game/weapons/WeaponGunsmithRenderer';
import {
  GRIP_MODS,
  MAGAZINE_MODS,
  MUZZLE_MODS,
  OPTIC_MODS,
  STOCK_MODS,
  TACTICAL_MODS,
} from '../game/weapons/WeaponModRegistry';
import { WeaponSystem } from '../game/weapons/WeaponSystem';
import { WEAPON_REGISTRY, WeaponAttachmentSlots } from '../game/weapons/WeaponTypes';
import { RaidAtmosphere } from '../game/world/Sector04State';
import styles from './GameShell.module.css';
import { Hideout3DScene, HideoutStationId } from './Hideout3DScene';

interface HideoutHubModalProps {
  atmosphere: RaidAtmosphere;
  onChangeAtmosphere: (mode: RaidAtmosphere) => void;
  onStartRaid: () => void;
  onClose: () => void;
}

interface TraderItem {
  id: string;
  name: string;
  price: number;
  category: 'weapon' | 'ammo' | 'med' | 'gear' | 'key';
  desc: string;
  traderName: string;
}

const TRADER_STOCK: readonly TraderItem[] = [
  { id: 'smg', name: 'ПП «Вектор-9»', price: 350, category: 'weapon', desc: 'Компактный ПП 9×19 мм для ближнего боя', traderName: 'Прапор' },
  { id: 'carbine', name: 'Карабин «АК-Сектор»', price: 520, category: 'weapon', desc: 'Надежный штурмовой автомат 5.45', traderName: 'Прапор' },
  { id: 'shotgun', name: 'Дробовик «Бастион-12»', price: 420, category: 'weapon', desc: '12 калибр, огромный урон в упор', traderName: 'Прапор' },
  { id: 'sniper', name: 'Винтовка «СВ-Призрак»', price: 780, category: 'weapon', desc: 'Высокоточная винтовка с оптикой', traderName: 'Механик' },
  { id: 'ammo_pack', name: 'Патроны 7Н21 (60 шт)', price: 140, category: 'ammo', desc: 'Бронебойные боеприпасы', traderName: 'Механик' },
  { id: 'ifak', name: 'Аптечка IFAK', price: 180, category: 'med', desc: 'Восстановление HP и остановка крови', traderName: 'Терапевт' },
  { id: 'painkiller', name: 'Анальгин', price: 75, category: 'med', desc: 'Купирует боль и предотвращает шок', traderName: 'Терапевт' },
  { id: 'splint', name: 'Медицинская шина', price: 90, category: 'med', desc: 'Фиксирует переломы конечностей', traderName: 'Терапевт' },
  { id: 'keycard_blue', name: 'Синяя ключ-карта', price: 650, category: 'key', desc: 'Электронный доступ в Оружейную', traderName: 'Скупщик' },
  { id: 'keycard_red', name: 'Красная ключ-карта', price: 950, category: 'key', desc: 'Доступ к гермодвери Бункера', traderName: 'Скупщик' },
];

const WEAPON_SELECT_LIST = [
  { id: 'smg', label: 'ПП «Вектор-9»', caliber: '9×19 мм' },
  { id: 'carbine', label: 'Карабин «АК-Сектор»', caliber: '5.45×39' },
  { id: 'shotgun', label: 'Дробовик «Бастион-12»', caliber: '12/70' },
  { id: 'pistol', label: 'Пистолет «Гюрза-9»', caliber: '9×21 мм' },
  { id: 'sniper', label: 'Винтовка «СВ-Призрак»', caliber: '7.62×54R' },
];

export function HideoutHubModal({
  atmosphere,
  onChangeAtmosphere,
  onStartRaid,
  onClose,
}: HideoutHubModalProps) {
  const [stashData, setStashData] = useState<PersistentStashData>(() => StashStorage.load());
  const [station, setStation] = useState<HideoutStationId>('overview');
  const [selectedTraderCategory, setSelectedTraderCategory] = useState<string>('all');

  // Gunsmith Workbench state
  const [selectedWeaponId, setSelectedWeaponId] = useState<string>('carbine');
  const [selectedSlot, setSelectedSlot] = useState<keyof WeaponAttachmentSlots | null>('optic');
  const [weaponSystem] = useState<WeaponSystem>(() => new WeaponSystem());
  const blueprintCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Shooting Range simulator state
  const rangeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rangeSimRef = useRef<ShootingRangeSim>(new ShootingRangeSim());
  const [rangeNight, setRangeNight] = useState(false);
  const [rangeStats, setRangeStats] = useState({
    mag: 30,
    maxMag: 30,
    dps: 0,
    accuracy: 100,
    hits: 0,
    shots: 0,
  });

  const [hideoutLevels, setHideoutLevels] = useState<Record<string, number>>({
    workbench: 1,
    medstation: 1,
    stash: 1,
    intel: 1,
  });

  const container = StashStorage.createStashContainer(stashData);

  // Sync saved weapon attachments on mount
  useEffect(() => {
    if (stashData.savedWeaponAttachments) {
      weaponSystem.importAllAttachments(stashData.savedWeaponAttachments);
    }
  }, [stashData.savedWeaponAttachments, weaponSystem]);

  // Render blueprint in Gunsmith workbench
  useEffect(() => {
    if (station !== 'gunsmith') return;
    const canvas = blueprintCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const attachments = weaponSystem.getAttachments(selectedWeaponId);
    WeaponGunsmithRenderer.renderWeaponProfile(
      ctx,
      rect.width,
      rect.height,
      selectedWeaponId,
      attachments,
      selectedSlot
    );
  }, [station, selectedWeaponId, selectedSlot, weaponSystem, stashData]);

  // Sync ShootingRangeSim
  useEffect(() => {
    if (station !== 'shooting_range') return;
    const attachments = weaponSystem.getAttachments(selectedWeaponId);
    rangeSimRef.current.syncWeapon(selectedWeaponId, attachments);
  }, [station, selectedWeaponId, weaponSystem]);

  // Shooting Range Loop
  useEffect(() => {
    if (station !== 'shooting_range') return;
    const canvas = rangeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const sim = rangeSimRef.current;
      sim.update(dt);

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Range corridor floor & target rendering
      ctx.fillStyle = rangeNight ? '#0b100d' : '#141d18';
      ctx.fillRect(0, 0, rect.width, rect.height);

      // Distance guidelines
      ctx.strokeStyle = 'rgba(148, 168, 155, 0.2)';
      ctx.lineWidth = 1;
      for (let y = 40; y < rect.height; y += 50) {
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(rect.width - 20, y);
        ctx.stroke();
      }

      // Render Targets
      for (const t of sim.targets) {
        const tx = t.x * rect.width;
        const ty = t.y * rect.height;
        const tw = 40;
        const th = 80;

        ctx.fillStyle = t.hp <= 0 ? '#442220' : t.hitFlash > 0 ? '#ffffff' : '#d99b26';
        ctx.fillRect(tx - tw * 0.5, ty - th * 0.5, tw, th);

        ctx.strokeStyle = '#101512';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx - tw * 0.5, ty - th * 0.5, tw, th);

        // Distance text
        ctx.fillStyle = '#b7c5bc';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(t.label, tx, ty - th * 0.5 - 6);
      }

      // Render Decals
      for (const d of sim.decals) {
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x * rect.width, d.y * rect.height, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      const inst = sim.weaponSystem.getActiveInstance();
      const stats = sim.weaponSystem.getWeaponEffectiveStats(selectedWeaponId);
      setRangeStats({
        mag: inst.mag,
        maxMag: stats.magazineCapacity,
        dps: Math.round(sim.getLiveDps()),
        accuracy: Math.round(sim.getAccuracyPercent()),
        hits: sim.totalHits,
        shots: sim.totalShots,
      });

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [station, rangeNight]);

  const handleShootRange = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = rangeCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    rangeSimRef.current.fireAtNormalized(nx, ny);
  };

  const handleReloadRange = () => {
    rangeSimRef.current.weaponSystem.startReload(1.0);
  };

  const handleSetAttachment = (slot: keyof WeaponAttachmentSlots, attachmentId: string) => {
    weaponSystem.setAttachment(selectedWeaponId, slot, attachmentId);
    const nextStash = { ...stashData };
    nextStash.savedWeaponAttachments = weaponSystem.exportAllAttachments();
    StashStorage.save(nextStash);
    setStashData(nextStash);
  };

  const handleResetAttachments = (preset: 'bare' | 'stock' | 'max') => {
    weaponSystem.resetAttachments(selectedWeaponId, preset);
    const nextStash = { ...stashData };
    nextStash.savedWeaponAttachments = weaponSystem.exportAllAttachments();
    StashStorage.save(nextStash);
    setStashData(nextStash);
  };

  const handleBuyItem = (item: TraderItem) => {
    if (stashData.credits < item.price) {
      alert('Недостаточно кредитов в схроне!');
      return;
    }
    const stash = StashStorage.createStashContainer(stashData);
    const slot = InventorySystem.findFreeSlot(stash, item.id);
    if (!slot) {
      alert('В схроне нет свободного места! Освободите ячейки.');
      return;
    }
    stash.items.push({
      instanceId: `buy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: item.id,
      x: slot.x,
      y: slot.y,
      rotated: slot.rotated,
    });
    const nextData: PersistentStashData = {
      ...stashData,
      credits: stashData.credits - item.price,
      stashItems: stash.items,
    };
    StashStorage.save(nextData);
    setStashData(nextData);
  };

  const handleSellStashItem = (instanceId: string) => {
    const idx = stashData.stashItems.findIndex((it) => it.instanceId === instanceId);
    if (idx === -1) return;
    const item = stashData.stashItems[idx];
    const def = ITEM_CATALOG[item.itemId];
    const nextItems = [...stashData.stashItems];
    nextItems.splice(idx, 1);
    const nextData: PersistentStashData = {
      ...stashData,
      credits: stashData.credits + (def?.valueCredits ?? 50),
      stashItems: nextItems,
    };
    StashStorage.save(nextData);
    setStashData(nextData);
  };

  const handleUpgradeHideout = (modId: string, cost: number) => {
    const current = hideoutLevels[modId] ?? 1;
    if (current >= 3) return;
    if (stashData.credits < cost) {
      alert('Недостаточно кредитов для улучшения модуля!');
      return;
    }
    const nextData: PersistentStashData = {
      ...stashData,
      credits: stashData.credits - cost,
    };
    StashStorage.save(nextData);
    setStashData(nextData);
    setHideoutLevels((prev) => ({ ...prev, [modId]: current + 1 }));
  };

  const handleSeasonalWipe = () => {
    if (
      !confirm(
        'Внимание! Сезонный вайп обнулит накопленные кредиты, схрон и модули укрытия. Начать новый сезон?'
      )
    ) {
      return;
    }
    const defData = StashStorage.createDefault();
    StashStorage.save(defData);
    setStashData(defData);
    setHideoutLevels({ workbench: 1, medstation: 1, stash: 1, intel: 1 });
    alert('Сезонный вайп успешно проведён!');
  };

  const currentStats = weaponSystem.getWeaponEffectiveStats(selectedWeaponId);
  const currentAttachments = weaponSystem.getAttachments(selectedWeaponId);
  const weaponDef = WEAPON_REGISTRY[selectedWeaponId] ?? WEAPON_REGISTRY.carbine;

  const filteredStock =
    selectedTraderCategory === 'all'
      ? TRADER_STOCK
      : TRADER_STOCK.filter((it) => it.category === selectedTraderCategory);

  const STASH_CELL = 42;
  const cells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < container.rows; y++) {
    for (let x = 0; x < container.cols; x++) {
      cells.push({ x, y });
    }
  }

  return (
    <div className={styles.hideout3DWrapper}>
      {/* 1. Underlying First-Person Three.js Bunker Scene */}
      <div className={styles.hideout3DCanvasMount}>
        <Hideout3DScene
          activeStation={station}
          onSelectStation={(st) => setStation(st)}
        />
      </div>

      <div className={styles.hideoutVignette} />

      {/* 2. Top Tactical Status Bar */}
      <div className={styles.hideoutTopBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div className={styles.titleBadge}>
            <span className={styles.titleBadgeDot} />
            <span>УБЕЖИЩЕ ЧВК · РЕЖИМ 1-ГО ЛИЦА</span>
          </div>
          <span className={styles.gunsmithSubTitle}>
            Баланс: <b style={{ color: '#ebb03c' }}>{stashData.credits} ₵</b> · Рейды: {stashData.extractedRaids} эвак / {stashData.failedRaids} потерь
          </span>
        </div>

        <button type="button" className={styles.secondaryButton} onClick={onClose}>
          Выйти [Esc]
        </button>
      </div>

      {/* 3. Floating Prompt when in Overview Mode */}
      {station === 'overview' && (
        <div className={styles.hideoutHintBadge}>
          <span>👁 Зажмите ЛКМ и двигайте мышь для осмотра убежища на 360° · Кликните на любой верстак</span>
        </div>
      )}

      {/* 4. Active Station Floating Panel */}
      {station !== 'overview' && (
        <div
          className={`${styles.hideoutStationPanel} ${
            station === 'gunsmith' || station === 'shooting_range' ? styles.hideoutStationPanelFull : ''
          }`}
        >
          {/* Header */}
          <div className={styles.gunsmithTopBar}>
            <div className={styles.gunsmithTitleCluster}>
              <h2 className={styles.gunsmithMainTitle}>
                {station === 'gunsmith' && 'Оружейная модификационная (Верстак)'}
                {station === 'traders' && 'Лавка торговца и рынок снабжения'}
                {station === 'stash' && 'Арсенал и Склад схрона'}
                {station === 'workbench' && 'Модули базы и крафт'}
                {station === 'shooting_range' && 'Стрелковый полигон (10м / 25м)'}
                {station === 'departure' && 'Гермошлюз высадки в рейд'}
              </h2>
              <span className={styles.gunsmithSubTitle}>
                {station === 'gunsmith' && 'Тонкая настройка ствола, затвора, прицелов и рукояток'}
                {station === 'traders' && 'Снабжение от Прапора, Механика и Терапевта'}
                {station === 'stash' && 'Сетка 8×6 для хранения трофеев и снаряжения'}
                {station === 'workbench' && 'Прокачка энергоблока, медстанции и схрона'}
                {station === 'shooting_range' && 'Пристрелка оружия, замер DPS и точности'}
                {station === 'departure' && 'Подтверждение десантирования в Сектор-04'}
              </span>
            </div>

            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setStation('overview')}
            >
              Осмотреться [1-е лицо]
            </button>
          </div>

          {/* STATION CONTENT: 1. Gunsmith */}
          {station === 'gunsmith' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Weapon tabs */}
              <div className={styles.gunsmithTabsRow}>
                {WEAPON_SELECT_LIST.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`${styles.gunsmithTab} ${
                      selectedWeaponId === w.id ? styles.gunsmithTabActive : ''
                    }`}
                    onClick={() => setSelectedWeaponId(w.id)}
                  >
                    {w.label} ({w.caliber})
                  </button>
                ))}
              </div>

              {/* Blueprint Canvas */}
              <div
                style={{
                  width: '100%',
                  height: '240px',
                  background: '#0d1310',
                  border: '1px solid rgba(148, 168, 155, 0.25)',
                  borderRadius: '6px',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <canvas
                  ref={blueprintCanvasRef}
                  style={{ width: '100%', height: '100%', display: 'block' }}
                />
              </div>

              {/* Stats Bar */}
              <div className={styles.gunsmithStatsRow}>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Урон</span>
                  <span className={styles.gunsmithStatVal}>{currentStats.damage} HP</span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Отдача В / Г</span>
                  <span className={styles.gunsmithStatVal}>
                    {currentStats.recoilVertical.toFixed(2)} / {currentStats.recoilHorizontal.toFixed(2)}
                  </span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Эргономика</span>
                  <span className={styles.gunsmithStatVal}>{currentStats.ergonomics}/100</span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Вес ствола</span>
                  <span className={styles.gunsmithStatVal}>{currentStats.weightKg.toFixed(2)} кг</span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Прицел</span>
                  <span className={styles.gunsmithStatVal}>{currentAttachments.optic ? 'Установлен' : 'Мушка'}</span>
                </div>
              </div>

              {/* Slot Category Buttons */}
              <div className={styles.gunsmithPresetsRow}>
                <span className={styles.metricKicker}>Слот модификации:</span>
                <div className={styles.gunsmithPresetButtons}>
                  {(['muzzle', 'optic', 'grip', 'stock', 'magazine', 'tactical'] as const).map(
                    (s) => (
                      <button
                        key={s}
                        type="button"
                        className={`${styles.gunsmithPresetButton} ${
                          selectedSlot === s ? styles.gunsmithPresetMax : ''
                        }`}
                        onClick={() => setSelectedSlot(s)}
                      >
                        {s === 'muzzle' && 'Дуло / ДТК'}
                        {s === 'optic' && 'Прицел'}
                        {s === 'grip' && 'Рукоятка'}
                        {s === 'stock' && 'Приклад'}
                        {s === 'magazine' && 'Магазин'}
                        {s === 'tactical' && 'ЛЦУ / Фонарь'}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Available Attachments List */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '8px',
                  maxHeight: '180px',
                  overflowY: 'auto',
                }}
              >
                {selectedSlot &&
                  (selectedSlot === 'muzzle'
                    ? Object.values(MUZZLE_MODS)
                    : selectedSlot === 'optic'
                      ? Object.values(OPTIC_MODS)
                      : selectedSlot === 'grip'
                        ? Object.values(GRIP_MODS)
                        : selectedSlot === 'stock'
                          ? Object.values(STOCK_MODS)
                          : selectedSlot === 'magazine'
                            ? Object.values(MAGAZINE_MODS)
                            : Object.values(TACTICAL_MODS)
                  ).map((mod) => {
                      const isCurrent = currentAttachments[selectedSlot] === mod.id;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          className={`${styles.gunsmithSlotCard} ${
                            isCurrent ? styles.gunsmithSlotCardActive : ''
                          }`}
                          style={{ textAlign: 'left', cursor: 'pointer' }}
                          onClick={() => handleSetAttachment(selectedSlot, mod.id)}
                        >
                          <div className={styles.gunsmithSlotHeader}>
                            <span className={styles.gunsmithSlotLabel}>{mod.name}</span>
                            {isCurrent && <span style={{ color: '#5ea87b', fontSize: '10px' }}>[АКТИВЕН]</span>}
                          </div>
                          <span className={styles.gunsmithSlotCurrent}>{mod.description}</span>
                        </button>
                      );
                    })}
              </div>

              {/* Presets & Actions */}
              <div className={styles.gunsmithPresetsRow} style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={`${styles.gunsmithPresetButton} ${styles.gunsmithPresetBare}`}
                    onClick={() => handleResetAttachments('bare')}
                  >
                    Снять всё
                  </button>
                  <button
                    type="button"
                    className={styles.gunsmithPresetButton}
                    onClick={() => handleResetAttachments('stock')}
                  >
                    Заводской сток
                  </button>
                  <button
                    type="button"
                    className={`${styles.gunsmithPresetButton} ${styles.gunsmithPresetMax}`}
                    onClick={() => handleResetAttachments('max')}
                  >
                    Максимальный обвес
                  </button>
                </div>

                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => setStation('shooting_range')}
                >
                  Перейти на полигон ➜
                </button>
              </div>
            </div>
          )}

          {/* STATION CONTENT: 2. Traders */}
          {station === 'traders' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className={styles.gunsmithPresetsRow}>
                <span className={styles.metricKicker}>Категория снабжения:</span>
                <div className={styles.gunsmithPresetButtons}>
                  {['all', 'weapon', 'ammo', 'med', 'key'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`${styles.gunsmithPresetButton} ${
                        selectedTraderCategory === cat ? styles.gunsmithPresetMax : ''
                      }`}
                      onClick={() => setSelectedTraderCategory(cat)}
                    >
                      {cat === 'all' && 'Все'}
                      {cat === 'weapon' && 'Оружие (Прапор)'}
                      {cat === 'ammo' && 'Патроны (Механик)'}
                      {cat === 'med' && 'Медицина (Терапевт)'}
                      {cat === 'key' && 'Ключ-карты (Скупщик)'}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '10px',
                  maxHeight: '400px',
                  overflowY: 'auto',
                }}
              >
                {filteredStock.map((it) => (
                  <div key={it.id} className={styles.gunsmithSlotCard}>
                    <div className={styles.gunsmithSlotHeader}>
                      <span className={styles.gunsmithSlotLabel}>{it.name}</span>
                      <span style={{ color: '#ebb03c', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {it.price} ₵
                      </span>
                    </div>
                    <span className={styles.gunsmithSlotCurrent}>Торговец: {it.traderName}</span>
                    <span style={{ fontSize: '11px', color: '#8fa195' }}>{it.desc}</span>
                    <button
                      type="button"
                      className={styles.primaryButton}
                      style={{ minHeight: '32px', padding: '4px 12px', fontSize: '11px', marginTop: '6px' }}
                      onClick={() => handleBuyItem(it)}
                    >
                      Купить в схрон
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STATION CONTENT: 3. Stash */}
          {station === 'stash' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                className={styles.tarkovGrid}
                style={{
                  width: container.cols * STASH_CELL,
                  height: container.rows * STASH_CELL,
                  margin: '0 auto',
                  maxHeight: '360px',
                  overflowY: 'auto',
                }}
              >
                {cells.map((c) => (
                  <div
                    key={`${c.x}_${c.y}`}
                    className={styles.tarkovCell}
                    style={{
                      left: c.x * STASH_CELL,
                      top: c.y * STASH_CELL,
                      width: STASH_CELL,
                      height: STASH_CELL,
                    }}
                  />
                ))}
                {container.items.map((item) => {
                  const def = ITEM_CATALOG[item.itemId];
                  if (!def) return null;
                  const dims = InventorySystem.getDims(item.itemId, item.rotated);
                  return (
                    <button
                      key={item.instanceId}
                      type="button"
                      className={styles.tarkovItemTile}
                      style={{
                        left: item.x * STASH_CELL + 2,
                        top: item.y * STASH_CELL + 2,
                        width: dims.w * STASH_CELL - 4,
                        height: dims.h * STASH_CELL - 4,
                        borderColor: def.color,
                      }}
                      onClick={() => handleSellStashItem(item.instanceId)}
                      title={`Клик — продать «${def.name}» за ${def.valueCredits} ₵`}
                    >
                      <span className={styles.tarkovItemCode} style={{ color: def.color }}>
                        {def.shortCode}
                      </span>
                      <span className={styles.tarkovItemMeta}>+{def.valueCredits}₵</span>
                    </button>
                  );
                })}
              </div>

              <span className={styles.gunsmithSubTitle} style={{ textAlign: 'center' }}>
                Кликните по любому предмету в схроне, чтобы продать его торговцам за кредиты ₵.
              </span>
            </div>
          )}

          {/* STATION CONTENT: 4. Workbench & Modules */}
          {station === 'workbench' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '12px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                }}
              >
                {[
                  {
                    id: 'workbench',
                    name: 'Верстак оружейника',
                    level: hideoutLevels.workbench ?? 1,
                    maxLevel: 3,
                    cost: 400 * (hideoutLevels.workbench ?? 1),
                    bonus: 'Снижает износ ствола и открывает редкие пресеты',
                  },
                  {
                    id: 'medstation',
                    name: 'Медицинская станция',
                    level: hideoutLevels.medstation ?? 1,
                    maxLevel: 3,
                    cost: 350 * (hideoutLevels.medstation ?? 1),
                    bonus: 'Ускоряет заживление ран и производство стимуляторов',
                  },
                  {
                    id: 'stash',
                    name: 'Модуль схрона',
                    level: hideoutLevels.stash ?? 1,
                    maxLevel: 3,
                    cost: 600 * (hideoutLevels.stash ?? 1),
                    bonus: 'Расширяет вместимость личного схрона',
                  },
                  {
                    id: 'intel',
                    name: 'Разведывательный центр',
                    level: hideoutLevels.intel ?? 1,
                    maxLevel: 3,
                    cost: 500 * (hideoutLevels.intel ?? 1),
                    bonus: '+15% к полученным кредитам за успешный рейд',
                  },
                ].map((mod) => (
                  <div key={mod.id} className={styles.gunsmithSlotCard}>
                    <div className={styles.gunsmithSlotHeader}>
                      <span className={styles.gunsmithSlotLabel}>{mod.name}</span>
                      <span className={styles.gunsmithSlotCurrent}>Ур. {mod.level} / {mod.maxLevel}</span>
                    </div>
                    <span style={{ fontSize: '12px', color: '#b7c5bc' }}>{mod.bonus}</span>
                    <div className={styles.gunsmithFooterBar} style={{ marginTop: '8px' }}>
                      <span style={{ color: '#ebb03c', fontFamily: 'var(--font-mono)' }}>
                        {mod.level < mod.maxLevel ? `Улучшение: ${mod.cost} ₵` : 'Максимум'}
                      </span>
                      {mod.level < mod.maxLevel && (
                        <button
                          type="button"
                          className={styles.primaryButton}
                          style={{ minHeight: '30px', padding: '3px 10px', fontSize: '11px' }}
                          onClick={() => handleUpgradeHideout(mod.id, mod.cost)}
                        >
                          Улучшить
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.gunsmithPresetsRow} style={{ justifyContent: 'space-between' }}>
                <span className={styles.gunsmithSubTitle}>
                  Сезонный вайп сбрасывает базу до начального состояния для нового сезона.
                </span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  style={{ borderColor: 'rgba(224, 99, 84, 0.6)', color: '#ff9e94' }}
                  onClick={handleSeasonalWipe}
                >
                  Сезонный вайп
                </button>
              </div>
            </div>
          )}

          {/* STATION CONTENT: 5. Shooting Range */}
          {station === 'shooting_range' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  width: '100%',
                  height: '280px',
                  background: '#0a0f0d',
                  border: '1px solid rgba(217, 155, 38, 0.4)',
                  borderRadius: '6px',
                  position: 'relative',
                  overflow: 'hidden',
                  cursor: 'crosshair',
                }}
              >
                <canvas
                  ref={rangeCanvasRef}
                  onClick={handleShootRange}
                  style={{ width: '100%', height: '100%', display: 'block' }}
                />
              </div>

              <div className={styles.gunsmithStatsRow}>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Патроны в магазине</span>
                  <span className={styles.gunsmithStatVal}>
                    {rangeStats.mag} / {rangeStats.maxMag}
                  </span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Замеряемый DPS</span>
                  <span className={styles.gunsmithStatValOk}>{rangeStats.dps} HP/с</span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Кучность / Точность</span>
                  <span className={styles.gunsmithStatVal}>{rangeStats.accuracy}%</span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Попадания</span>
                  <span className={styles.gunsmithStatVal}>
                    {rangeStats.hits} / {rangeStats.shots}
                  </span>
                </div>
              </div>

              <div className={styles.gunsmithPresetsRow} style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={handleReloadRange}
                  >
                    Перезарядить [R]
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => setRangeNight((prev) => !prev)}
                  >
                    {rangeNight ? 'Дневной свет' : 'Ночной режим / ПНВ'}
                  </button>
                </div>

                <span className={styles.gunsmithSubTitle}>
                  Кликайте по мишеням ЛКМ для стрельбы. Прицел тестирует баллистику и отдачу.
                </span>
              </div>
            </div>
          )}

          {/* STATION CONTENT: 6. Departure */}
          {station === 'departure' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className={styles.atmosphereSelector}>
                <span className={styles.metricKicker}>Атмосфера и условия рейда:</span>
                <span className={styles.gunsmithSubTitle}>
                  Режим рейда настроен на случайную погоду и процедурную генерацию карты. При старте высадки сектор генерируется заново!
                </span>
              </div>

              <div className={styles.gunsmithFooterBar}>
                <span className={styles.gunsmithSubTitle}>
                  Проверьте магазины и броню перед выходом. Ценный лут защищен в Альфа-подсумке.
                </span>
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => {
                    onStartRaid();
                    onClose();
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  Выйти в рейд
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Bottom Tactical Dock (Switch between 1st person overview and stations) */}
      <div className={styles.hideoutBottomDock}>
        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'overview' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('overview')}
        >
          👁 Осмотреться [1-е лицо]
        </button>

        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'gunsmith' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('gunsmith')}
        >
          🔧 Оружейная
        </button>

        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'traders' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('traders')}
        >
          🛒 Торговцы
        </button>

        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'stash' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('stash')}
        >
          🎒 Склад
        </button>

        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'workbench' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('workbench')}
        >
          🔨 Верстак
        </button>

        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'shooting_range' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('shooting_range')}
        >
          🎯 Полигон
        </button>

        <button
          type="button"
          className={`${styles.hideoutDockButton} ${
            station === 'departure' ? styles.hideoutDockButtonActive : ''
          }`}
          onClick={() => setStation('departure')}
        >
          🚪 В рейд
        </button>
      </div>
    </div>
  );
}
