import { useState } from 'react';
import {
  GridContainer,
  ITEM_CATALOG,
  InventorySystem,
  PlacedItem,
} from '../game/inventory/InventorySystem';
import { OperatorHudSnapshot } from '../game/operator/OperatorState';
import { InventorySnapshot } from '../game/scenes/TestSandboxScene';
import styles from './GameShell.module.css';

interface InventoryModalProps {
  inventory: InventorySnapshot;
  operator: OperatorHudSnapshot;
  onUseItem: (containerId: string, instanceId: string) => void;
  onRotateItem: (containerId: string, instanceId: string) => void;
  onTransferItem: (fromId: string, toId: string, instanceId: string) => void;
  onMoveItem: (
    fromId: string,
    toId: string,
    instanceId: string,
    x: number,
    y: number,
    rotated?: boolean,
  ) => void;
  onTakeAllLoot: () => void;
  onClose: () => void;
}

const CELL_PX = 42;

export function InventoryModal({
  inventory,
  operator,
  onUseItem,
  onRotateItem,
  onTransferItem,
  onMoveItem,
  onTakeAllLoot,
  onClose,
}: InventoryModalProps) {
  const [selected, setSelected] = useState<{
    containerId: string;
    item: PlacedItem;
  } | null>(null);

  const renderGrid = (container: GridContainer) => {
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < container.rows; y++) {
      for (let x = 0; x < container.cols; x++) {
        cells.push({ x, y });
      }
    }

    return (
      <div className={styles.gridCard}>
        <div className={styles.gridHeader}>
          <span className={styles.gunsmithSlotLabel}>{container.title}</span>
          {container.id === 'rig' && (
            <span className={styles.gridBonusTag}>
              {inventory.rigReloadBonusPct > 0
                ? `+${inventory.rigReloadBonusPct}% к скорости зарядки`
                : 'Положите патроны для бонуса'}
            </span>
          )}
        </div>

        <div
          className={styles.tarkovGrid}
          style={{
            width: container.cols * CELL_PX,
            height: container.rows * CELL_PX,
          }}
        >
          {cells.map((c) => (
            <div
              key={`${c.x}_${c.y}`}
              className={styles.tarkovCell}
              style={{
                left: c.x * CELL_PX,
                top: c.y * CELL_PX,
                width: CELL_PX,
                height: CELL_PX,
              }}
              onClick={() => {
                if (selected) {
                  onMoveItem(
                    selected.containerId,
                    container.id,
                    selected.item.instanceId,
                    c.x,
                    c.y,
                    selected.item.rotated,
                  );
                  setSelected(null);
                }
              }}
            />
          ))}

          {container.items.map((item) => {
            const def = ITEM_CATALOG[item.itemId];
            if (!def) return null;
            const dims = InventorySystem.getDims(item.itemId, item.rotated);
            const isSel =
              selected?.containerId === container.id &&
              selected.item.instanceId === item.instanceId;

            return (
              <button
                key={item.instanceId}
                type="button"
                className={`${styles.tarkovItemTile} ${isSel ? styles.tarkovItemTileSelected : ''}`}
                style={{
                  left: item.x * CELL_PX + 2,
                  top: item.y * CELL_PX + 2,
                  width: dims.w * CELL_PX - 4,
                  height: dims.h * CELL_PX - 4,
                  borderColor: def.color,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected({ containerId: container.id, item });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (def.usable) {
                    onUseItem(container.id, item.instanceId);
                    setSelected(null);
                  } else if (inventory.loot && container.id === inventory.loot.id) {
                    onTransferItem(container.id, 'backpack', item.instanceId);
                    setSelected(null);
                  }
                }}
                title={`${def.name} (${def.weightKg} кг · ${def.valueCredits} ₵)`}
              >
                <span className={styles.tarkovItemCode} style={{ color: def.color }}>
                  {def.shortCode}
                </span>
                <span className={styles.tarkovItemMeta}>
                  {def.valueCredits}₵
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const selectedDef = selected ? ITEM_CATALOG[selected.item.itemId] : null;

  return (
    <div className={styles.modalScrim} role="dialog" aria-modal="true" aria-label="Рюкзак и разгрузка">
      <div className={styles.inventoryCard}>
        <div className={styles.gunsmithTopBar}>
          <div className={styles.gunsmithTitleCluster}>
            <h2 className={styles.gunsmithMainTitle}>Снаряжение и рюкзак оператора</h2>
            <span className={styles.gunsmithSubTitle}>
              Масса груза: {inventory.totalWeightKg} кг (Общая с оружием: {operator.totalCarryWeightKg} кг) · Ценность: {inventory.totalLootValue} ₵
            </span>
          </div>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Закрыть [I / Esc]
          </button>
        </div>

        {/* Medical Trauma & Vitals Status Strip */}
        <div className={styles.traumaStatusStrip}>
          <span className={styles.rangeMetricChip}>
            HP: <b style={{ color: operator.hp <= 35 ? '#e06354' : '#5ea87b' }}>{operator.hp}/{operator.maxHp}</b>
          </span>
          <span className={styles.rangeMetricChip}>
            Кровотечение:{' '}
            <b style={{ color: operator.bleeding !== 'none' ? '#e06354' : '#5ea87b' }}>
              {operator.bleeding === 'heavy'
                ? 'ТЯЖЁЛОЕ'
                : operator.bleeding === 'light'
                  ? 'ЛЁГКОЕ'
                  : 'НЕТ'}
            </b>
          </span>
          <span className={styles.rangeMetricChip}>
            Перелом:{' '}
            <b style={{ color: operator.fracture ? '#e06354' : '#5ea87b' }}>
              {operator.fracture ? 'ДА (нужна шина)' : 'НЕТ'}
            </b>
          </span>
          <span className={styles.rangeMetricChip}>
            Контузия / Анальгин:{' '}
            <b style={{ color: operator.concussionTimer > 0 ? '#e06354' : '#8fe0ff' }}>
              {operator.concussionTimer > 0
                ? `${operator.concussionTimer}с`
                : operator.painkillerTimer > 0
                  ? `Анальгин ${operator.painkillerTimer}с`
                  : 'Норма'}
            </b>
          </span>
        </div>

        <div className={styles.inventoryLayout}>
          <div className={styles.inventoryLeftCol}>
            {renderGrid(inventory.rig)}
            {renderGrid(inventory.backpack)}
          </div>

          <div className={styles.inventoryRightCol}>
            {inventory.loot ? (
              <div className={styles.lootPanel}>
                {renderGrid(inventory.loot)}
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={inventory.loot.items.length === 0}
                  onClick={onTakeAllLoot}
                >
                  Забрать всё в рюкзак / разгрузку
                </button>
              </div>
            ) : (
              <div className={styles.emptyLootInfo}>
                <span className={styles.gunsmithSlotLabel}>КОНТЕЙНЕР НЕ ВЫБРАН</span>
                <p className={styles.gunsmithSubTitle}>
                  Подойдите к ящику с лутом или павшему противнику и нажмите [E] для обыска.
                  Выберите любой предмет в сетке и кликните по пустой клетке, чтобы переместить.
                </p>
              </div>
            )}

            {/* Selected Item Inspector */}
            <div className={styles.itemInspectorCard}>
              {selected && selectedDef ? (
                <>
                  <div className={styles.gunsmithSlotHeader}>
                    <span className={styles.gunsmithSlotLabel} style={{ color: selectedDef.color }}>
                      {selectedDef.name}
                    </span>
                    <span className={styles.gunsmithSlotCurrent}>
                      {selectedDef.weightKg} кг · {selectedDef.valueCredits} ₵
                    </span>
                  </div>
                  <p className={styles.gunsmithSubTitle}>{selectedDef.description}</p>
                  <div className={styles.inspectorActions}>
                    {selectedDef.usable && (
                      <button
                        type="button"
                        className={styles.primaryButton}
                        onClick={() => {
                          onUseItem(selected.containerId, selected.item.instanceId);
                          setSelected(null);
                        }}
                      >
                        Применить
                      </button>
                    )}
                    {selectedDef.width !== selectedDef.height && (
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        onClick={() => {
                          onRotateItem(selected.containerId, selected.item.instanceId);
                          setSelected(null);
                        }}
                      >
                        Повернуть (90°)
                      </button>
                    )}
                    {selected.containerId !== 'rig' && (
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        onClick={() => {
                          onTransferItem(selected.containerId, 'rig', selected.item.instanceId);
                          setSelected(null);
                        }}
                      >
                        В разгрузку
                      </button>
                    )}
                    {selected.containerId !== 'backpack' && (
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        onClick={() => {
                          onTransferItem(selected.containerId, 'backpack', selected.item.instanceId);
                          setSelected(null);
                        }}
                      >
                        В рюкзак
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <span className={styles.gunsmithSubTitle}>
                  Кликните по предмету для осмотра, вращения или применения.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
