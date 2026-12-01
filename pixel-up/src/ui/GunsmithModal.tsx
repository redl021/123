import { useEffect, useRef, useState } from 'react';
import {
  GRIP_MODS,
  MAGAZINE_MODS,
  MUZZLE_MODS,
  OPTIC_MODS,
  STOCK_MODS,
  TACTICAL_MODS,
} from '../game/weapons/WeaponModRegistry';
import { WeaponGunsmithRenderer } from '../game/weapons/WeaponGunsmithRenderer';
import { ShootingRangeSim } from '../game/weapons/ShootingRangeSim';
import { WEAPON_REGISTRY, WeaponAttachmentSlots } from '../game/weapons/WeaponTypes';
import { WeaponEffectiveStats } from '../game/weapons/WeaponSystem';
import styles from './GameShell.module.css';

interface GunsmithModalProps {
  activeWeaponId: string;
  onSelectWeapon: (weaponId: string) => void;
  getAttachments: (weaponId: string) => WeaponAttachmentSlots;
  getStats: (weaponId: string) => WeaponEffectiveStats;
  onSetAttachment: (weaponId: string, slot: keyof WeaponAttachmentSlots, attachmentId: string) => void;
  onResetAttachments: (weaponId: string, preset: 'bare' | 'stock' | 'max') => void;
  onClose: () => void;
}

const WEAPON_TABS = [
  { id: 'smg', label: '[1] ПП «Вектор-9»' },
  { id: 'carbine', label: '[2] АК-Сектор' },
  { id: 'shotgun', label: '[3] Бастион-12' },
  { id: 'pistol', label: '[4] Гюрза-9' },
  { id: 'sniper', label: '[5] СВ-Призрак' },
];

export function GunsmithModal({
  activeWeaponId,
  onSelectWeapon,
  getAttachments,
  getStats,
  onSetAttachment,
  onResetAttachments,
  onClose,
}: GunsmithModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rangeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rangeSimRef = useRef<ShootingRangeSim>(new ShootingRangeSim());
  const rangeAimRef = useRef<{ x: number; y: number; holding: boolean }>({
    x: 0.54,
    y: 0.44,
    holding: false,
  });

  const [mode, setMode] = useState<'build' | 'range'>('build');
  const [selectedSlot, setSelectedSlot] = useState<keyof WeaponAttachmentSlots | null>('muzzle');
  const [rangeNight, setRangeNight] = useState(false);
  const [rangeFlashlight, setRangeFlashlight] = useState(true);
  const [rangeStats, setRangeStats] = useState({
    mag: 28,
    maxMag: 28,
    heat: 0,
    isJammed: false,
    dps: 0,
    accuracy: 100,
    hits: 0,
    shots: 0,
  });

  const currentAttachments = getAttachments(activeWeaponId);
  const currentStats = getStats(activeWeaponId);
  const weaponDef = WEAPON_REGISTRY[activeWeaponId] ?? WEAPON_REGISTRY.smg;

  // Keep ShootingRangeSim synced with current Gunsmith weapon + mods
  useEffect(() => {
    rangeSimRef.current.syncWeapon(activeWeaponId, currentAttachments);
  }, [activeWeaponId, currentAttachments]);

  // Render profile blueprint in Build mode
  useEffect(() => {
    if (mode !== 'build') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    WeaponGunsmithRenderer.renderWeaponProfile(
      ctx,
      rect.width,
      rect.height,
      activeWeaponId,
      currentAttachments,
      selectedSlot,
    );
  }, [mode, activeWeaponId, currentAttachments, selectedSlot]);

  // Interactive Shooting Range loop
  useEffect(() => {
    if (mode !== 'range') return;
    let raf = 0;
    let last = performance.now();
    let uiTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      const sim = rangeSimRef.current;
      sim.nightMode = rangeNight;
      sim.flashlightOn = rangeFlashlight;
      sim.update(dt);

      const ws = sim.weaponSystem;
      const inst = ws.getActiveInstance();
      const def = ws.getActiveDefinition();
      if (rangeAimRef.current.holding && inst.currentFireMode === 'auto') {
        sim.fireAtNormalized(rangeAimRef.current.x, rangeAimRef.current.y);
      }

      const canvas = rangeCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        if (ctx && rect.width > 0 && rect.height > 0) {
          const dpr = window.devicePixelRatio || 1;
          if (canvas.width !== Math.round(rect.width * dpr)) {
            canvas.width = Math.round(rect.width * dpr);
            canvas.height = Math.round(rect.height * dpr);
          }
          ctx.save();
          ctx.scale(dpr, dpr);
          renderShootingRange(ctx, rect.width, rect.height, sim, rangeAimRef.current, currentStats.hasFlashlight);
          ctx.restore();
        }
      }

      uiTimer += dt;
      if (uiTimer >= 0.08) {
        uiTimer = 0;
        const maxMag = ws.getEffectiveMagazineSize(def, inst);
        setRangeStats({
          mag: inst.mag,
          maxMag,
          heat: Math.round(inst.heat),
          isJammed: inst.isJammed,
          dps: sim.getLiveDps(),
          accuracy: sim.getAccuracyPercent(),
          hits: sim.totalHits,
          shots: sim.totalShots,
        });
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, rangeNight, rangeFlashlight, currentStats.hasFlashlight]);

  const handleRangePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    rangeAimRef.current = { x: nx, y: ny, holding: true };
    rangeSimRef.current.fireAtNormalized(nx, ny);
  };

  const handleRangePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    rangeAimRef.current.x = nx;
    rangeAimRef.current.y = ny;
  };

  return (
    <div className={styles.modalScrim} role="dialog" aria-modal="true" aria-label="Оружейная мастерская">
      <div className={styles.gunsmithCard}>
        <div className={styles.gunsmithTopBar}>
          <div className={styles.gunsmithTitleCluster}>
            <div className={styles.gunsmithModeRow}>
              <h2 className={styles.gunsmithMainTitle}>Оружейная мастерская</h2>
              <div className={styles.gunsmithModeTabs}>
                <button
                  type="button"
                  className={`${styles.gunsmithTab} ${mode === 'build' ? styles.gunsmithTabActive : ''}`}
                  onClick={() => setMode('build')}
                >
                  Сборка модулей
                </button>
                <button
                  type="button"
                  data-testid="gunsmith-range-tab"
                  className={`${styles.gunsmithTab} ${mode === 'range' ? styles.gunsmithTabActive : ''}`}
                  onClick={() => setMode('range')}
                >
                  Стрельбище (Тир 10/25/50м)
                </button>
              </div>
            </div>
            <div className={styles.gunsmithTabsRow}>
              {WEAPON_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`${styles.gunsmithTab} ${
                    activeWeaponId === tab.id ? styles.gunsmithTabActive : ''
                  }`}
                  onClick={() => onSelectWeapon(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
            aria-label="Закрыть оружейную"
          >
            Закрыть [C / Esc]
          </button>
        </div>

        {mode === 'range' ? (
          <div className={styles.rangeContainer}>
            <div className={styles.rangeToolbar}>
              <div className={styles.gunsmithPresetButtons}>
                <button
                  type="button"
                  className={`${styles.gunsmithPresetButton} ${rangeNight ? styles.gunsmithPresetMax : ''}`}
                  onClick={() => setRangeNight((p) => !p)}
                >
                  {rangeNight ? 'Свет: Ночь в тире' : 'Свет: Дневной тир'}
                </button>
                <button
                  type="button"
                  className={styles.gunsmithPresetButton}
                  disabled={!currentStats.hasFlashlight}
                  onClick={() => setRangeFlashlight((p) => !p)}
                >
                  {currentStats.hasFlashlight
                    ? `Фонарь: ${rangeFlashlight ? 'ВКЛ' : 'ВЫКЛ'}`
                    : 'Фонарь не установлен'}
                </button>
                <button
                  type="button"
                  className={styles.gunsmithPresetButton}
                  onClick={() => rangeSimRef.current.weaponSystem.startReload(1.2)}
                >
                  Перезарядка [R]
                </button>
                {rangeStats.isJammed && (
                  <button
                    type="button"
                    className={`${styles.gunsmithPresetButton} ${styles.gunsmithPresetBare}`}
                    onClick={() => rangeSimRef.current.weaponSystem.startClearJam()}
                  >
                    Устранить клин [J]
                  </button>
                )}
              </div>

              <div className={styles.rangeMetrics}>
                <span className={styles.rangeMetricChip}>
                  Патроны: <b>{rangeStats.mag}/{rangeStats.maxMag}</b>
                </span>
                <span className={styles.rangeMetricChip}>
                  Нагрев: <b style={{ color: rangeStats.heat >= 80 ? '#e06354' : '#ebb03c' }}>{rangeStats.heat}%</b>
                </span>
                <span className={styles.rangeMetricChip}>
                  DPS: <b style={{ color: '#5ea87b' }}>{rangeStats.dps}</b>
                </span>
                <span className={styles.rangeMetricChip}>
                  Точность: <b>{rangeStats.accuracy}%</b> ({rangeStats.hits}/{rangeStats.shots})
                </span>
              </div>
            </div>

            <div className={styles.rangeCanvasBox}>
              <canvas
                ref={rangeCanvasRef}
                data-testid="shooting-range-canvas"
                className={styles.rangeCanvasElement}
                onPointerDown={handleRangePointerDown}
                onPointerMove={handleRangePointerMove}
                onPointerUp={() => {
                  rangeAimRef.current.holding = false;
                }}
                onPointerLeave={() => {
                  rangeAimRef.current.holding = false;
                }}
              />
            </div>

            <span className={styles.gunsmithSubTitle}>
              Кликните или зажмите ЛКМ по мишеням на дистанциях 10 м, 25 м и 50 м для проверки разброса, отдачи, перегрева и конуса фонаря.
            </span>
          </div>
        ) : (
          <>
            <div className={styles.gunsmithCanvasBox}>
              <canvas
                ref={canvasRef}
                className={styles.gunsmithCanvasElement}
                aria-label="Чертеж оружия в оружейной"
              />
            </div>

            <div className={styles.gunsmithPresetsRow}>
              <div className={styles.gunsmithPresetButtons}>
                <button
                  type="button"
                  className={`${styles.gunsmithPresetButton} ${styles.gunsmithPresetBare}`}
                  onClick={() => onResetAttachments(activeWeaponId, 'bare')}
                >
                  [Снять всё] Голый ствол
                </button>
                <button
                  type="button"
                  className={styles.gunsmithPresetButton}
                  onClick={() => onResetAttachments(activeWeaponId, 'stock')}
                >
                  Заводской сток
                </button>
                <button
                  type="button"
                  className={`${styles.gunsmithPresetButton} ${styles.gunsmithPresetMax}`}
                  onClick={() => onResetAttachments(activeWeaponId, 'max')}
                >
                  Макс. обвес
                </button>
              </div>

              <div className={styles.gunsmithStatsRow}>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Урон</span>
                  <span className={styles.gunsmithStatVal}>{currentStats.damage} ед</span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Отдача (В/Г)</span>
                  <span
                    className={`${styles.gunsmithStatVal} ${
                      currentStats.recoilVertical < weaponDef.recoilVertical
                        ? styles.gunsmithStatValOk
                        : ''
                    }`}
                  >
                    {currentStats.recoilVertical.toFixed(3)} / {currentStats.recoilHorizontal.toFixed(3)}
                  </span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Эргономика</span>
                  <span
                    className={`${styles.gunsmithStatVal} ${
                      currentStats.ergonomics >= 75
                        ? styles.gunsmithStatValOk
                        : currentStats.ergonomics < 45
                          ? styles.gunsmithStatValWarn
                          : ''
                    }`}
                  >
                    {currentStats.ergonomics} / 100
                  </span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Магазин</span>
                  <span
                    className={`${styles.gunsmithStatVal} ${
                      currentStats.magazineCapacity > weaponDef.baseMagazineSize
                        ? styles.gunsmithStatValGold
                        : ''
                    }`}
                  >
                    {currentStats.magazineCapacity} патр.
                  </span>
                </div>
                <div className={styles.gunsmithStatItem}>
                  <span className={styles.gunsmithStatKicker}>Масса</span>
                  <span className={styles.gunsmithStatVal}>{currentStats.weightKg} кг</span>
                </div>
              </div>
            </div>

            <div className={styles.gunsmithSlotsGrid}>
              <div
                className={`${styles.gunsmithSlotCard} ${selectedSlot === 'muzzle' ? styles.gunsmithSlotCardSelected : ''}`}
                onClick={() => setSelectedSlot('muzzle')}
              >
                <div className={styles.gunsmithSlotHeader}>
                  <span className={styles.gunsmithSlotLabel}>ДУЛЬНЫЙ СРЕЗ</span>
                  <span className={styles.gunsmithSlotCurrent}>
                    {MUZZLE_MODS[currentAttachments.muzzle ?? 'none']?.shortName ?? 'Голый ствол'}
                  </span>
                </div>
                <div className={styles.gunsmithOptionsList}>
                  {Object.values(MUZZLE_MODS).map((mod) => {
                    const isActive = (currentAttachments.muzzle ?? 'none') === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`${styles.gunsmithOptionBtn} ${isActive ? styles.gunsmithOptionBtnActive : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetAttachment(activeWeaponId, 'muzzle', mod.id);
                          setSelectedSlot('muzzle');
                        }}
                      >
                        <span>{mod.name}</span>
                        <span className={`${styles.gunsmithOptionTag} ${isActive ? styles.gunsmithOptionTagActive : ''}`}>
                          {mod.isSuppressed
                            ? 'Тихо'
                            : mod.recoilVerticalMod < 1
                              ? `-${Math.round((1 - mod.recoilVerticalMod) * 100)}% отдачи`
                              : 'Резьба'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`${styles.gunsmithSlotCard} ${selectedSlot === 'optic' ? styles.gunsmithSlotCardSelected : ''}`}
                onClick={() => setSelectedSlot('optic')}
              >
                <div className={styles.gunsmithSlotHeader}>
                  <span className={styles.gunsmithSlotLabel}>ПРИЦЕЛ</span>
                  <span className={styles.gunsmithSlotCurrent}>
                    {OPTIC_MODS[currentAttachments.optic ?? 'none']?.shortName ?? 'Без прицела'}
                  </span>
                </div>
                <div className={styles.gunsmithOptionsList}>
                  {Object.values(OPTIC_MODS).map((mod) => {
                    const isActive = (currentAttachments.optic ?? 'none') === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`${styles.gunsmithOptionBtn} ${isActive ? styles.gunsmithOptionBtnActive : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetAttachment(activeWeaponId, 'optic', mod.id);
                          setSelectedSlot('optic');
                        }}
                      >
                        <span>{mod.name}</span>
                        <span className={`${styles.gunsmithOptionTag} ${isActive ? styles.gunsmithOptionTagActive : ''}`}>
                          {mod.adsZoomMod ? `${mod.adsZoomMod}× зум` : 'Планка'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`${styles.gunsmithSlotCard} ${selectedSlot === 'grip' ? styles.gunsmithSlotCardSelected : ''}`}
                onClick={() => setSelectedSlot('grip')}
              >
                <div className={styles.gunsmithSlotHeader}>
                  <span className={styles.gunsmithSlotLabel}>РУКОЯТЬ ЦЕВЬЯ</span>
                  <span className={styles.gunsmithSlotCurrent}>
                    {GRIP_MODS[currentAttachments.grip ?? 'none']?.shortName ?? 'Без рукояти'}
                  </span>
                </div>
                <div className={styles.gunsmithOptionsList}>
                  {Object.values(GRIP_MODS).map((mod) => {
                    const isActive = (currentAttachments.grip ?? 'none') === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`${styles.gunsmithOptionBtn} ${isActive ? styles.gunsmithOptionBtnActive : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetAttachment(activeWeaponId, 'grip', mod.id);
                          setSelectedSlot('grip');
                        }}
                      >
                        <span>{mod.name}</span>
                        <span className={`${styles.gunsmithOptionTag} ${isActive ? styles.gunsmithOptionTagActive : ''}`}>
                          {mod.recoilVerticalMod < 1
                            ? `-${Math.round((1 - mod.recoilVerticalMod) * 100)}% подброса`
                            : 'Хват'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`${styles.gunsmithSlotCard} ${selectedSlot === 'tactical' ? styles.gunsmithSlotCardSelected : ''}`}
                onClick={() => setSelectedSlot('tactical')}
              >
                <div className={styles.gunsmithSlotHeader}>
                  <span className={styles.gunsmithSlotLabel}>ЛЦУ / ФОНАРЬ</span>
                  <span className={styles.gunsmithSlotCurrent}>
                    {TACTICAL_MODS[currentAttachments.tactical ?? 'none']?.shortName ?? 'Без модуля'}
                  </span>
                </div>
                <div className={styles.gunsmithOptionsList}>
                  {Object.values(TACTICAL_MODS).map((mod) => {
                    const isActive = (currentAttachments.tactical ?? 'none') === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`${styles.gunsmithOptionBtn} ${isActive ? styles.gunsmithOptionBtnActive : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetAttachment(activeWeaponId, 'tactical', mod.id);
                          setSelectedSlot('tactical');
                        }}
                      >
                        <span>{mod.name}</span>
                        <span className={`${styles.gunsmithOptionTag} ${isActive ? styles.gunsmithOptionTagActive : ''}`}>
                          {mod.id === 'flashlight'
                            ? 'Конус света [L]'
                            : mod.hasLaser
                              ? 'Лазер -40% разброса'
                              : 'M-LOK'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`${styles.gunsmithSlotCard} ${selectedSlot === 'magazine' ? styles.gunsmithSlotCardSelected : ''}`}
                onClick={() => setSelectedSlot('magazine')}
              >
                <div className={styles.gunsmithSlotHeader}>
                  <span className={styles.gunsmithSlotLabel}>МАГАЗИН</span>
                  <span className={styles.gunsmithSlotCurrent}>
                    {MAGAZINE_MODS[currentAttachments.magazine ?? 'standard']?.shortName ?? 'Штатный'}
                  </span>
                </div>
                <div className={styles.gunsmithOptionsList}>
                  {Object.values(MAGAZINE_MODS).map((mod) => {
                    const isActive = (currentAttachments.magazine ?? 'standard') === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`${styles.gunsmithOptionBtn} ${isActive ? styles.gunsmithOptionBtnActive : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetAttachment(activeWeaponId, 'magazine', mod.id);
                          setSelectedSlot('magazine');
                        }}
                      >
                        <span>{mod.name}</span>
                        <span className={`${styles.gunsmithOptionTag} ${isActive ? styles.gunsmithOptionTagActive : ''}`}>
                          {mod.capacityBonus > 0 ? `+${mod.capacityBonus} патр.` : 'Стандарт'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`${styles.gunsmithSlotCard} ${selectedSlot === 'stock' ? styles.gunsmithSlotCardSelected : ''}`}
                onClick={() => setSelectedSlot('stock')}
              >
                <div className={styles.gunsmithSlotHeader}>
                  <span className={styles.gunsmithSlotLabel}>ПРИКЛАД</span>
                  <span className={styles.gunsmithSlotCurrent}>
                    {STOCK_MODS[currentAttachments.stock ?? 'none']?.shortName ?? 'Без приклада'}
                  </span>
                </div>
                <div className={styles.gunsmithOptionsList}>
                  {Object.values(STOCK_MODS).map((mod) => {
                    const isActive = (currentAttachments.stock ?? 'none') === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        className={`${styles.gunsmithOptionBtn} ${isActive ? styles.gunsmithOptionBtnActive : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetAttachment(activeWeaponId, 'stock', mod.id);
                          setSelectedSlot('stock');
                        }}
                      >
                        <span>{mod.name}</span>
                        <span className={`${styles.gunsmithOptionTag} ${isActive ? styles.gunsmithOptionTagActive : ''}`}>
                          {mod.recoilVerticalMod < 1
                            ? `-${Math.round((1 - mod.recoilVerticalMod) * 100)}% отдачи`
                            : 'Буфер'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        <div className={styles.gunsmithFooterBar}>
          <span className={styles.gunsmithSubTitle}>
            Тюнинг мгновенно применяется в рейде и сохраняется в схроне убежища.
          </span>
          <button type="button" className={styles.primaryButton} onClick={onClose}>
            Применить и закрыть [C]
          </button>
        </div>
      </div>
    </div>
  );
}

function renderShootingRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sim: ShootingRangeSim,
  aim: { x: number; y: number },
  hasFlashlight: boolean,
): void {
  // Background lanes
  ctx.fillStyle = sim.nightMode ? '#090d0b' : '#131a16';
  ctx.fillRect(0, 0, w, h);

  // Depth range floor lines
  ctx.strokeStyle = 'rgba(148, 168, 155, 0.14)';
  ctx.lineWidth = 1;
  for (const frac of [0.31, 0.44, 0.58, 0.78]) {
    ctx.beginPath();
    ctx.moveTo(0, h * frac + 26);
    ctx.lineTo(w, h * frac + 26);
    ctx.stroke();
  }

  // Targets at 10m, 25m, 50m
  for (const target of sim.targets) {
    const tx = target.x * w;
    const ty = target.y * h;
    const scale = target.distanceMeters === 10 ? 1.0 : target.distanceMeters === 25 ? 0.78 : 0.62;
    const tw = 64 * scale;
    const th = 92 * scale;

    ctx.fillStyle = target.hp <= 0 ? 'rgba(60, 72, 66, 0.35)' : target.hitFlash > 0 ? '#ffffff' : '#26342c';
    ctx.strokeStyle = target.hp <= 0 ? '#4e5c53' : '#ebb03c';
    ctx.lineWidth = 1.5;
    ctx.fillRect(tx - tw * 0.5, ty - th * 0.5, tw, th);
    ctx.strokeRect(tx - tw * 0.5, ty - th * 0.5, tw, th);

    // Head zone ring
    if (target.hp > 0) {
      ctx.fillStyle = '#e06354';
      ctx.beginPath();
      ctx.arc(tx, ty - th * 0.28, 9 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(235, 176, 60, 0.65)';
      ctx.beginPath();
      ctx.arc(tx, ty + th * 0.08, 14 * scale, 0, Math.PI * 2);
      ctx.stroke();

      // Target HP bar
      ctx.fillStyle = '#0e1310';
      ctx.fillRect(tx - tw * 0.5, ty - th * 0.5 - 10, tw, 5);
      ctx.fillStyle = '#5ea87b';
      ctx.fillRect(tx - tw * 0.5, ty - th * 0.5 - 10, tw * (target.hp / target.maxHp), 5);
    }

    ctx.fillStyle = '#b7c5bc';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      target.hp > 0 ? `${target.label} · ${target.hp} HP` : `${target.label} [Подъём...]`,
      tx,
      ty + th * 0.5 + 14,
    );
  }

  // Impact bullet holes
  for (const d of sim.decals) {
    ctx.globalAlpha = Math.max(0.15, d.life / 3.5);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x * w, d.y * h, d.isHit ? 3.2 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Night overlay + working flashlight beam cone
  const ax = aim.x * w;
  const ay = aim.y * h;
  if (sim.nightMode) {
    ctx.fillStyle = 'rgba(4, 7, 6, 0.82)';
    ctx.fillRect(0, 0, w, h);

    if (hasFlashlight && sim.flashlightOn) {
      const grad = ctx.createRadialGradient(ax, ay, 8, ax, ay, 165);
      grad.addColorStop(0, 'rgba(255, 240, 195, 0.42)');
      grad.addColorStop(0.65, 'rgba(255, 232, 175, 0.14)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ax, ay, 165, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Aiming reticle
  ctx.strokeStyle = '#ebb03c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ax, ay, 12, 0, Math.PI * 2);
  ctx.moveTo(ax - 18, ay);
  ctx.lineTo(ax - 6, ay);
  ctx.moveTo(ax + 6, ay);
  ctx.lineTo(ax + 18, ay);
  ctx.moveTo(ax, ay - 18);
  ctx.lineTo(ax, ay - 6);
  ctx.moveTo(ax, ay + 6);
  ctx.lineTo(ax, ay + 18);
  ctx.stroke();
}
