import { DebugTelemetry } from '../engine';
import { EnemyHudSnapshot } from '../game/ai/EnemySystem';
import { OperatorHudSnapshot, WeaponId } from '../game/operator/OperatorState';
import { SectorHudSnapshot } from '../game/world/Sector04State';
import styles from './GameShell.module.css';

interface HudOverlayProps {
  telemetry: DebugTelemetry;
  sector: SectorHudSnapshot | null;
  operator: OperatorHudSnapshot | null;
  enemies?: EnemyHudSnapshot | null;
  onToggleMap: () => void;
  onToggleGunsmith: () => void;
  onToggleInventory: () => void;
  onToggleFlashlight: () => void;
  onUnjamWeapon: () => void;
  onToggleDebug: () => void;
  onToggleMute: () => void;
  onResetScene: () => void;
  onPause: () => void;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onReload: () => void;
  onUseMedkit: () => void;
  onToggleFireMode?: () => void;
  onCycleAmmoType?: () => void;
}

function formatRaidTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function HudOverlay({
  telemetry,
  sector,
  operator,
  enemies,
  onToggleMap,
  onToggleGunsmith,
  onToggleInventory,
  onToggleFlashlight,
  onUnjamWeapon,
  onToggleDebug,
  onToggleMute,
  onResetScene,
  onPause,
  onSelectWeapon,
  onReload,
  onUseMedkit,
  onToggleFireMode,
  onCycleAmmoType,
}: HudOverlayProps) {
  const dtMs = (telemetry.time.unscaledDeltaTime * 1000).toFixed(1);
  const isCriticalHp = operator ? operator.hp <= 30 || operator.bleeding !== 'none' : false;

  return (
    <>
      {isCriticalHp && <div className={styles.lowHpVignette} aria-hidden="true" />}

      <div className={styles.hudTopBar}>
        <div className={styles.hudLeftGroup}>
          <div className={styles.telemetryCluster} aria-label="Метрики движка">
            <div className={styles.metricBlock}>
              <span className={styles.metricKicker}>FPS</span>
              <span className={`${styles.metricValue} ${styles.metricAccent}`} data-testid="hud-fps">
                {Math.round(telemetry.time.fps)}
              </span>
            </div>

            <div className={styles.metricBlock}>
              <span className={styles.metricKicker}>Кадр</span>
              <span className={styles.metricValue} data-testid="hud-dt">
                {dtMs} мс
              </span>
            </div>
          </div>

          {sector && (
            <div className={styles.sectorBadgeCluster} aria-label="Сводка сектора">
              <div className={styles.metricBlock}>
                <span className={styles.metricKicker}>
                  {sector.atmosphereLabel} · {sector.windLabel}
                </span>
                <span className={`${styles.metricValue} ${styles.metricValueCompact}`} data-testid="hud-zone">
                  {sector.currentZoneName}
                </span>
              </div>

              <div className={styles.metricBlock}>
                <span className={styles.metricKicker}>Таймер</span>
                <span className={`${styles.metricValue} ${styles.metricValueMid}`}>
                  {formatRaidTimer(sector.raidTimeRemaining)}
                </span>
              </div>

              <div className={styles.metricBlock}>
                <span className={styles.metricKicker}>Кредиты</span>
                <span className={`${styles.metricValue} ${styles.metricValueMid} ${styles.metricAccent}`} data-testid="hud-credits">
                  {sector.credits} ₵
                </span>
              </div>

              {enemies && (
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Угроза</span>
                  <span className={`${styles.metricValue} ${styles.metricValueCompact}`}>
                    {enemies.kills}/{enemies.totalCount}
                  </span>
                </div>
              )}

              <div className={styles.metricBlock}>
                <span className={styles.metricKicker}>Карты</span>
                <span
                  className={`${styles.metricValue} ${styles.metricValueCompact} ${
                    sector.keycardBlue || sector.keycardRed
                      ? styles.metricValueOk
                      : styles.metricValueMuted
                  }`}
                  data-testid="hud-keycard"
                >
                  {sector.keycardBlue && sector.keycardRed
                    ? 'С+К'
                    : sector.keycardBlue
                      ? 'СИН'
                      : sector.keycardRed
                        ? 'КРС'
                        : 'НЕТ'}
                </span>
              </div>

              {sector.weatherAlerts && (
                <span className={styles.weatherAlertTag} data-testid="hud-weather-alert">
                  {sector.weatherAlerts}
                </span>
              )}

              {sector.sirenActive && (
                <span className={styles.sirenTag}>СИРЕНА</span>
              )}
            </div>
          )}
        </div>

        <div className={styles.utilityActions}>
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-inventory-btn"
            className={styles.iconUtilityButton}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleInventory();
            }}
            aria-label="Открыть рюкзак и разгрузку"
          >
            <span>Рюкзак [I]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-gunsmith-btn"
            className={styles.iconUtilityButton}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleGunsmith();
            }}
            aria-label="Открыть оружейную мастерскую"
          >
            <span>Оружейная [C]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className={styles.iconUtilityButton}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMap();
            }}
            aria-label="Открыть карту сектора"
          >
            <span>Карта [Tab]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className={`${styles.iconUtilityButton} ${
              !telemetry.muted ? styles.iconUtilityButtonActive : ''
            }`}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label="Переключить звук"
          >
            <span>{telemetry.muted ? 'Тихо [M]' : 'Звук [M]'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className={`${styles.iconUtilityButton} ${
              telemetry.enabled ? styles.iconUtilityButtonActive : ''
            }`}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDebug();
            }}
            aria-label="Переключить режим отладки"
          >
            <span>F3</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className={styles.iconUtilityButton}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetScene();
            }}
            aria-label="Сбросить сцену"
          >
            <span>Сброс</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            className={styles.iconUtilityButton}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Пауза"
          >
            <span>Пауза [Esc]</span>
          </button>
        </div>
      </div>

      {operator && (
        <div className={styles.vitalsDock} aria-label="Показатели оператора">
          <div className={styles.vitalRow}>
            <div className={styles.vitalHeader}>
              <span>Здоровье · {operator.totalCarryWeightKg} кг</span>
              <span className={styles.vitalNumber} data-testid="hud-hp">
                {operator.hp} / {operator.maxHp}
              </span>
            </div>
            <div className={styles.vitalTrack}>
              <div
                className={styles.vitalDelayedFill}
                style={{ width: `${(operator.delayedHp / operator.maxHp) * 100}%` }}
              />
              <div
                className={`${styles.vitalHpFill} ${isCriticalHp ? styles.vitalHpCritical : ''}`}
                style={{ width: `${(operator.hp / operator.maxHp) * 100}%` }}
              />
            </div>
          </div>

          <div className={styles.vitalRow}>
            <div className={styles.vitalHeader}>
              <span>Броня</span>
              <span data-testid="hud-armor">
                {operator.armor} / {operator.maxArmor}
              </span>
            </div>
            <div className={styles.vitalTrack}>
              <div
                className={styles.vitalArmorFill}
                style={{ width: `${(operator.armor / operator.maxArmor) * 100}%` }}
              />
            </div>
          </div>

          <div className={styles.vitalRow}>
            <div className={styles.vitalHeader}>
              <span>Выносливость {operator.isExhausted ? '(ИСТОЩЁН)' : ''}</span>
              <span data-testid="hud-stamina">
                {operator.stamina} / {operator.maxStamina}
              </span>
            </div>
            <div className={styles.vitalTrack}>
              <div
                className={`${styles.vitalStaminaFill} ${
                  operator.isExhausted ? styles.vitalStaminaExhausted : ''
                }`}
                style={{ width: `${(operator.stamina / operator.maxStamina) * 100}%` }}
              />
            </div>
          </div>

          {(operator.bleeding !== 'none' ||
            operator.fracture ||
            operator.concussionTimer > 0 ||
            operator.painkillerTimer > 0) && (
            <div className={styles.traumaBadgesRow}>
              {operator.bleeding !== 'none' && (
                <span className={styles.traumaBadgeWarn}>
                  {operator.bleeding === 'heavy' ? 'ТЯЖ. КРОВОТ.' : 'КРОВОТОЧ.'}
                </span>
              )}
              {operator.fracture && <span className={styles.traumaBadgeWarn}>ПЕРЕЛОМ</span>}
              {operator.concussionTimer > 0 && (
                <span className={styles.traumaBadgeWarn}>КОНТУЗИЯ</span>
              )}
              {operator.painkillerTimer > 0 && (
                <span className={styles.traumaBadgeOk}>
                  АНАЛЬГИН {Math.ceil(operator.painkillerTimer)}с
                </span>
              )}
            </div>
          )}

          <div className={styles.vitalsActionsRow}>
            <button
              type="button"
              tabIndex={-1}
              className={styles.stimButton}
              disabled={operator.medkits <= 0 || (operator.hp >= operator.maxHp && operator.bleeding === 'none')}
              onClick={(e) => {
                e.currentTarget.blur();
                onUseMedkit();
              }}
              aria-label="Применить стимулятор"
            >
              Стимулятор [H]: {operator.medkits}
            </button>
            <span
              className={`${styles.dashReadout} ${
                operator.dashCooldownRemaining > 0 ? styles.dashCooldownMuted : ''
              }`}
              data-testid="hud-dash"
            >
              {operator.dashCooldownRemaining > 0
                ? `Рывок [Q]: ${operator.dashCooldownRemaining.toFixed(1)}с`
                : 'Рывок [Q]: ГОТОВ'}
            </span>
          </div>
        </div>
      )}

      {operator && (
        <div className={styles.arsenalDock} aria-label="Вооружение оператора">
          <div className={styles.activeAmmoCard}>
            <div className={styles.metricBlock}>
              <span className={styles.metricKicker}>{operator.activeWeaponName}</span>
              <span className={styles.weaponSlotSub}>{operator.activeWeaponRole}</span>
              <div className={styles.tacticalTagRow}>
                {onToggleFireMode && (
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.fireModeBadge}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleFireMode();
                    }}
                    title="Переключить режим огня [B]"
                    aria-label={`Режим огня: ${operator.fireMode}`}
                  >
                    <span>
                      [B]{' '}
                      {operator.fireMode === 'auto'
                        ? 'АВТО'
                        : operator.fireMode === 'burst3'
                          ? 'ОЧЕРЕДЬ'
                          : 'ОДИНОЧ.'}
                    </span>
                  </button>
                )}

                {onCycleAmmoType && (
                  <button
                    type="button"
                    tabIndex={-1}
                    className={styles.ammoBadge}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onCycleAmmoType();
                    }}
                    title={`Тип патронов: ${operator.ammoSpec.name} [T]`}
                    aria-label={`Патроны: ${operator.ammoSpec.shortName}`}
                  >
                    <span>[T] {operator.ammoSpec.shortName}</span>
                  </button>
                )}

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-flashlight-btn"
                  className={`${styles.fireModeBadge} ${
                    operator.hasFlashlight && operator.flashlightOn
                      ? styles.flashlightActiveBadge
                      : ''
                  }`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleFlashlight();
                  }}
                  title="Фонарь оружия [L]"
                >
                  <span>
                    [L] {operator.hasFlashlight ? (operator.flashlightOn ? 'СВЕТ ВКЛ' : 'СВЕТ ВЫКЛ') : 'НЕТ ФОН.'}
                  </span>
                </button>

                {operator.isAimingDownSights && (
                  <span className={styles.adsIndicatorBadge}>[ПКМ] ADS</span>
                )}
              </div>

              {/* Barrel heat bar */}
              <div className={styles.heatTrackRow}>
                <span className={styles.weaponSlotSub}>Ствол {operator.heat}%</span>
                <div className={styles.heatTrack}>
                  <div
                    className={styles.heatFill}
                    style={{
                      width: `${operator.heat}%`,
                      backgroundColor:
                        operator.heat >= 80 ? '#e06354' : operator.heat >= 50 ? '#ebb03c' : '#5ea87b',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className={styles.metricBlock}>
              <span
                className={`${styles.ammoCountMain} ${
                  operator.isJammed || operator.mag <= Math.ceil(operator.magazineSize * 0.25)
                    ? styles.ammoCountLow
                    : ''
                }`}
                data-testid="hud-ammo"
              >
                {operator.isUnjamming
                  ? `КЛИН ${Math.max(0, operator.unjamDuration - operator.unjamProgress).toFixed(1)}с`
                  : operator.isJammed
                    ? 'КЛИН!'
                    : operator.isReloading
                      ? `${Math.max(0, operator.reloadDuration - operator.reloadProgress).toFixed(1)}с`
                      : operator.mag}
                <span className={styles.ammoReserve}> / {operator.reserve}</span>
              </span>
            </div>

            {operator.isJammed ? (
              <button
                type="button"
                tabIndex={-1}
                className={styles.jamAlertButton}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onUnjamWeapon();
                }}
              >
                Снять клин [J]
              </button>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                className={styles.iconUtilityButton}
                disabled={operator.isReloading || operator.mag >= operator.magazineSize || operator.reserve <= 0}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReload();
                }}
                aria-label="Перезарядить оружие"
              >
                <span>{operator.isReloading ? 'Зарядка...' : 'Заряд [R]'}</span>
              </button>
            )}
          </div>

          <div className={styles.weaponSlotsRow}>
            {operator.weapons.map((w) => {
              const shortLabels: Record<string, string> = {
                smg: 'Вектор-9',
                carbine: 'АК-Сектор',
                shotgun: 'Бастион-12',
                pistol: 'Гюрза-9',
                sniper: 'СВ-Призрак',
              };
              const shortLabel = shortLabels[w.id] ?? w.name;
              return (
                <button
                  key={w.id}
                  type="button"
                  tabIndex={-1}
                  className={`${styles.weaponSlotButton} ${
                    w.active ? styles.weaponSlotActive : ''
                  }`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWeapon(w.id);
                  }}
                  aria-label={`Выбрать ${w.name}`}
                >
                  <span>
                    [{w.slot}] {shortLabel}
                  </span>
                  <span className={styles.weaponSlotSub}>
                    {w.mag}/{w.magazineSize} · {w.reserve}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {sector && (
        <div className={styles.hudCenterAlerts}>
          {sector.activeExtractionName && !sector.extracted && (
            <div className={styles.extractionBarCard}>
              <div className={styles.extractionBarLabel}>
                <span>ЭВАКУАЦИЯ: {sector.activeExtractionName}</span>
                <span>
                  {Math.max(0, sector.extractionDuration - sector.extractionProgress).toFixed(1)} с
                </span>
              </div>
              <div className={styles.extractionBarTrack}>
                <div
                  className={styles.extractionBarFill}
                  style={{
                    width: `${Math.min(
                      100,
                      (sector.extractionProgress / sector.extractionDuration) * 100,
                    ).toFixed(1)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {sector.interactHint && (
            <div className={styles.interactToast} data-testid="interact-hint">
              {sector.interactHint.actionText}
            </div>
          )}

          {sector.statusBanner && (
            <div className={styles.statusToast} data-testid="status-banner">
              {sector.statusBanner}
            </div>
          )}
        </div>
      )}

      <div className={styles.hudBottomHint}>
        WASD · Shift Бег · Q Рывок · ПКМ Прицел · L Свет · E Лут
      </div>
    </>
  );
}
