import { DebugTelemetry } from '../engine';
import styles from './GameShell.module.css';

interface PauseModalProps {
  telemetry: DebugTelemetry | null;
  onResume: () => void;
  onReset: () => void;
  onReturnToTitle: () => void;
}

export function PauseModal({
  telemetry,
  onResume,
  onReset,
  onReturnToTitle,
}: PauseModalProps) {
  const elapsed = telemetry ? telemetry.time.elapsedTime.toFixed(1) : '0.0';
  const entities = telemetry ? telemetry.entityCount : 0;

  return (
    <div className={styles.modalScrim} role="dialog" aria-modal="true" aria-label="Пауза">
      <div className={styles.modalCard}>
        <h2 className={styles.modalTitle}>Симуляция на паузе</h2>

        <div className={styles.modalStats}>
          <div className={styles.metricBlock}>
            <span className={styles.metricKicker}>Время сцены</span>
            <span className={styles.metricValue}>{elapsed} с</span>
          </div>
          <div className={styles.metricBlock}>
            <span className={styles.metricKicker}>Объекты</span>
            <span className={styles.metricValue}>{entities}</span>
          </div>
        </div>

        <div className={styles.modalActions}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={onResume}
          >
            Продолжить
          </button>

          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onReset}
          >
            Сбросить сцену
          </button>

          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onReturnToTitle}
          >
            В главное меню
          </button>
        </div>
      </div>
    </div>
  );
}
