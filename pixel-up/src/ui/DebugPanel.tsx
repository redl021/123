import { DebugFlags, DebugTelemetry } from '../engine';
import styles from './GameShell.module.css';

interface DebugPanelProps {
  telemetry: DebugTelemetry;
  onToggleFlag: (flag: keyof DebugFlags, value: boolean) => void;
  onClose: () => void;
}

export function DebugPanel({
  telemetry,
  onToggleFlag,
  onClose,
}: DebugPanelProps) {
  if (!telemetry.enabled) return null;

  const dtMs = (telemetry.time.deltaTime * 1000).toFixed(2);
  const fixedMs = (telemetry.time.fixedDeltaTime * 1000).toFixed(2);

  return (
    <aside className={styles.debugPanel} aria-label="Панель отладки движка">
      <div className={styles.debugHeader}>
        <h2 className={styles.debugTitle}>Отладка движка</h2>
        <button
          type="button"
          tabIndex={-1}
          className={styles.iconUtilityButton}
          onClick={(e) => {
            e.currentTarget.blur();
            onClose();
          }}
          aria-label="Скрыть панель отладки"
        >
          Скрыть
        </button>
      </div>

      <div className={styles.debugGrid}>
        <div className={styles.debugStatRow}>
          <span className={styles.debugStatLabel}>FPS / Кадр</span>
          <span className={styles.debugStatVal}>
            {Math.round(telemetry.time.fps)} / {dtMs} мс
          </span>
        </div>

        <div className={styles.debugStatRow}>
          <span className={styles.debugStatLabel}>Фикс. шаг</span>
          <span className={styles.debugStatVal}>{fixedMs} мс</span>
        </div>

        <div className={styles.debugStatRow}>
          <span className={styles.debugStatLabel}>Объекты / Физ. тела</span>
          <span className={styles.debugStatVal}>
            {telemetry.entityCount} / {telemetry.bodyCount}
          </span>
        </div>

        <div className={styles.debugStatRow}>
          <span className={styles.debugStatLabel}>Коллизии / Пары</span>
          <span className={styles.debugStatVal}>
            {telemetry.collisionCount} / {telemetry.broadphasePairs}
          </span>
        </div>

        <div className={styles.debugStatRow}>
          <span className={styles.debugStatLabel}>Частицы / Триггеры</span>
          <span className={styles.debugStatVal}>
            {telemetry.activeParticles} / {telemetry.triggerCount}
          </span>
        </div>

        <div className={styles.debugStatRow}>
          <span className={styles.debugStatLabel}>Камера (Зум/Наклон)</span>
          <span className={styles.debugStatVal}>
            {telemetry.cameraZoom}x / {telemetry.cameraTilt}
          </span>
        </div>

        {telemetry.selectedEntity && (
          <>
            <div className={styles.debugStatRow}>
              <span className={styles.debugStatLabel}>Выбран ({telemetry.selectedEntity.name})</span>
              <span className={styles.debugStatVal}>
                {telemetry.selectedEntity.x}, {telemetry.selectedEntity.y}
              </span>
            </div>
            <div className={styles.debugStatRow}>
              <span className={styles.debugStatLabel}>Скорость / Масса</span>
              <span className={styles.debugStatVal}>
                {telemetry.selectedEntity.speed} пикс/с · {telemetry.selectedEntity.mass}
              </span>
            </div>
          </>
        )}
      </div>

      <div className={styles.debugToggles}>
        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showGrid}
            onChange={(e) => onToggleFlag('showGrid', e.target.checked)}
          />
          <span>Сетка координат</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showColliders}
            onChange={(e) => onToggleFlag('showColliders', e.target.checked)}
          />
          <span>Коллайдеры и триггеры</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showVelocityVectors}
            onChange={(e) => onToggleFlag('showVelocityVectors', e.target.checked)}
          />
          <span>Векторы скорости</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showAccelerationVectors}
            onChange={(e) => onToggleFlag('showAccelerationVectors', e.target.checked)}
          />
          <span>Векторы ускорения</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showCoordinates}
            onChange={(e) => onToggleFlag('showCoordinates', e.target.checked)}
          />
          <span>Координаты объектов</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showCameraBounds}
            onChange={(e) => onToggleFlag('showCameraBounds', e.target.checked)}
          />
          <span>Границы камеры</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.showRaycast}
            onChange={(e) => onToggleFlag('showRaycast', e.target.checked)}
          />
          <span>Луч трассировки (Raycast)</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.enableLighting}
            onChange={(e) => onToggleFlag('enableLighting', e.target.checked)}
          />
          <span>Освещение и туман</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.enableWeather}
            onChange={(e) => onToggleFlag('enableWeather', e.target.checked)}
          />
          <span>Погодные эффекты</span>
        </label>

        <label className={styles.debugCheckboxLabel}>
          <input
            type="checkbox"
            checked={telemetry.flags.enableTilt25D}
            onChange={(e) => onToggleFlag('enableTilt25D', e.target.checked)}
          />
          <span>Наклон камеры 2.5D</span>
        </label>
      </div>
    </aside>
  );
}
