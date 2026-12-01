import { SECTOR_04_BOUNDS, SectorHudSnapshot } from '../game/world/Sector04State';
import styles from './GameShell.module.css';

interface SectorMapModalProps {
  sector: SectorHudSnapshot;
  onClose: () => void;
}

function toPercent(x: number, y: number, padX = 11, padY = 8): { left: string; top: string } {
  const w = SECTOR_04_BOUNDS.maxX - SECTOR_04_BOUNDS.minX;
  const h = SECTOR_04_BOUNDS.maxY - SECTOR_04_BOUNDS.minY;
  const rawX = ((x - SECTOR_04_BOUNDS.minX) / w) * 100;
  const rawY = ((y - SECTOR_04_BOUNDS.minY) / h) * 100;
  const px = Math.min(100 - padX, Math.max(padX, rawX));
  const py = Math.min(100 - padY, Math.max(padY, rawY));
  return { left: `${px.toFixed(2)}%`, top: `${py.toFixed(2)}%` };
}

export function SectorMapModal({ sector, onClose }: SectorMapModalProps) {
  const totalW = SECTOR_04_BOUNDS.maxX - SECTOR_04_BOUNDS.minX;
  const totalH = SECTOR_04_BOUNDS.maxY - SECTOR_04_BOUNDS.minY;

  const genPos = toPercent(sector.generatorCoords.x, sector.generatorCoords.y);
  const playerLeft = `${(sector.playerNormPos.x * 100).toFixed(2)}%`;
  const playerTop = `${(sector.playerNormPos.y * 100).toFixed(2)}%`;

  const keycardSummary =
    sector.keycardBlue && sector.keycardRed
      ? 'Синяя + Красная'
      : sector.keycardBlue
        ? 'Синяя (Оружейка)'
        : sector.keycardRed
          ? 'Красная (Бункер)'
          : 'Нет';

  return (
    <div
      className={styles.modalScrim}
      role="dialog"
      aria-modal="true"
      aria-label={`Тактическая карта: ${sector.sectorTitle}`}
      onClick={onClose}
    >
      <div className={styles.mapCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.debugHeader}>
          <h2 className={styles.modalTitle}>{sector.sectorTitle}</h2>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Закрыть [Tab]
          </button>
        </div>

        <div className={styles.mapCanvasBox}>
          {sector.zones.map((z) => {
            const left = ((z.minX - SECTOR_04_BOUNDS.minX) / totalW) * 100;
            const top = ((z.minY - SECTOR_04_BOUNDS.minY) / totalH) * 100;
            const width = ((z.maxX - z.minX) / totalW) * 100;
            const height = ((z.maxY - z.minY) / totalH) * 100;

            return (
              <div
                key={z.id}
                className={styles.mapZoneBlock}
                style={{
                  left: `${left.toFixed(2)}%`,
                  top: `${top.toFixed(2)}%`,
                  width: `${width.toFixed(2)}%`,
                  height: `${height.toFixed(2)}%`,
                  borderColor: `${z.color}88`,
                  backgroundColor: `${z.color}18`,
                  color: z.color,
                }}
              >
                <span>{z.name}</span>
              </div>
            );
          })}

          {sector.safeCoords.map((safe) => {
            const pos = toPercent(safe.x, safe.y);
            return (
              <div
                key={safe.id}
                className={`${styles.mapPoiDot} ${
                  safe.looted ? styles.mapPoiDotOpen : styles.mapPoiDotPower
                }`}
                style={pos}
              >
                {safe.looted ? `${safe.name} (вскрыт)` : safe.name}
              </div>
            );
          })}

          <div
            className={`${styles.mapPoiDot} ${
              sector.generatorOnline ? styles.mapPoiDotOpen : styles.mapPoiDotPaid
            }`}
            style={genPos}
          >
            {sector.generatorOnline ? 'Генератор (ВКЛ)' : 'Генератор выхода'}
          </div>

          {sector.tunnels.map((t) => {
            const pos = toPercent(t.x, t.y, 13, 8);
            const compactName = t.name.replace(/\s*\([^)]*\)/, '');
            return (
              <div
                key={t.id}
                className={`${styles.mapPoiDot} ${styles.mapTunnelDot}`}
                style={pos}
                title={`${t.name} -> ${t.targetName}`}
              >
                ↓ {compactName}
              </div>
            );
          })}

          {sector.extractions.map((ext) => {
            const pos = toPercent(ext.x, ext.y, 14, 7);
            const isOpen = ext.status === 'open';
            const statusClass = isOpen
              ? styles.mapPoiDotOpen
              : ext.status === 'locked_power'
                ? styles.mapPoiDotPower
                : styles.mapPoiDotPaid;
            const modeTag =
              ext.visualKind === 'heli'
                ? 'ВЕРТ.'
                : ext.visualKind === 'boat'
                  ? 'ЛОДКА'
                  : 'ДЫМ';
            const tag = isOpen
              ? `${ext.name} [${modeTag} · ОТКР]`
              : ext.status === 'locked_power'
                ? `${ext.name} [ПИТАНИЕ]`
                : `${ext.name} [${ext.cost} ₵]`;

            return (
              <div
                key={ext.id}
                className={`${styles.mapPoiDot} ${statusClass}`}
                style={pos}
              >
                {tag}
              </div>
            );
          })}

          <div
            className={styles.mapPlayerDot}
            style={{ left: playerLeft, top: playerTop }}
            title="Юнит-01"
          />
        </div>

        <div className={styles.mapLegend}>
          <span>● Жёлтая точка: Юнит-01</span>
          <span>Зона: {sector.currentZoneName}</span>
          <span>Погода: {sector.atmosphereLabel} · Ветер {sector.windLabel}</span>
          <span>Ключ-карты: {keycardSummary}</span>
          <span>Кредиты: {sector.credits} ₵</span>
        </div>
      </div>
    </div>
  );
}
