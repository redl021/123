import { useState } from 'react';
import { ITEM_CATALOG, InventorySystem } from '../game/inventory/InventorySystem';
import { PersistentStashData, StashStorage } from '../game/inventory/StashStorage';
import styles from './GameShell.module.css';

interface StashModalProps {
  onClose: () => void;
}

const STASH_CELL = 44;

export function StashModal({ onClose }: StashModalProps) {
  const [stashData, setStashData] = useState<PersistentStashData>(() => StashStorage.load());
  const container = StashStorage.createStashContainer(stashData);

  const handleSellItem = (instanceId: string) => {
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

  const handleSellAllValuables = () => {
    let earned = 0;
    const kept = stashData.stashItems.filter((it) => {
      const def = ITEM_CATALOG[it.itemId];
      if (def && def.category === 'valuable') {
        earned += def.valueCredits;
        return false;
      }
      return true;
    });
    if (earned === 0) return;
    const nextData: PersistentStashData = {
      ...stashData,
      credits: stashData.credits + earned,
      stashItems: kept,
    };
    StashStorage.save(nextData);
    setStashData(nextData);
  };

  const cells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < container.rows; y++) {
    for (let x = 0; x < container.cols; x++) {
      cells.push({ x, y });
    }
  }

  return (
    <div className={styles.modalScrim} role="dialog" aria-modal="true" aria-label="Схрон убежища">
      <div className={styles.stashCard}>
        <div className={styles.gunsmithTopBar}>
          <div className={styles.gunsmithTitleCluster}>
            <h2 className={styles.gunsmithMainTitle}>Схрон Убежища (Сохраняется между рейдами)</h2>
            <span className={styles.gunsmithSubTitle}>
              Баланс: <b style={{ color: '#ebb03c' }}>{stashData.credits} ₵</b> · Успешных выходов: {stashData.extractedRaids} · Потерь: {stashData.failedRaids} · Устранено врагов: {stashData.totalKills}
            </span>
          </div>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Закрыть
          </button>
        </div>

        <div
          className={styles.tarkovGrid}
          style={{
            width: container.cols * STASH_CELL,
            height: container.rows * STASH_CELL,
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
                onClick={() => handleSellItem(item.instanceId)}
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

        <div className={styles.gunsmithFooterBar}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={handleSellAllValuables}
          >
            Продать все ценности скупщику
          </button>
          <span className={styles.gunsmithSubTitle}>
            Кликните по любому предмету в схроне, чтобы обменять его на кредиты ₵.
          </span>
        </div>
      </div>
    </div>
  );
}
