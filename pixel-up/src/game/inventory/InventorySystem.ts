export type ItemCategory = 'med' | 'valuable' | 'ammo' | 'gear';

export interface ItemDef {
  readonly id: string;
  readonly name: string;
  readonly shortCode: string;
  readonly category: ItemCategory;
  readonly width: number;
  readonly height: number;
  readonly weightKg: number;
  readonly valueCredits: number;
  readonly color: string;
  readonly description: string;
  readonly usable: boolean;
}

export const ITEM_CATALOG: Record<string, ItemDef> = {
  bandage: {
    id: 'bandage',
    name: 'Армейский бинт',
    shortCode: 'БИНТ',
    category: 'med',
    width: 1,
    height: 1,
    weightKg: 0.12,
    valueCredits: 45,
    color: '#5ea87b',
    description: 'Останавливает лёгкое и тяжёлое кровотечение.',
    usable: true,
  },
  tourniquet: {
    id: 'tourniquet',
    name: 'Жгут Эсмарха',
    shortCode: 'ЖГУТ',
    category: 'med',
    width: 1,
    height: 1,
    weightKg: 0.16,
    valueCredits: 75,
    color: '#e06354',
    description: 'Мгновенно перетягивает рану и восстанавливает +10 HP.',
    usable: true,
  },
  splint: {
    id: 'splint',
    name: 'Иммобил. шина',
    shortCode: 'ШИНА',
    category: 'med',
    width: 1,
    height: 2,
    weightKg: 0.35,
    valueCredits: 85,
    color: '#5cb8db',
    description: 'Лечит перелом ноги, возвращая полную скорость бега.',
    usable: true,
  },
  painkiller: {
    id: 'painkiller',
    name: 'Анальгин-С',
    shortCode: 'ОБЕЗБ',
    category: 'med',
    width: 1,
    height: 1,
    weightKg: 0.08,
    valueCredits: 95,
    color: '#8fe0ff',
    description: 'Снимает контузию и позволяет бегать при переломе 45с.',
    usable: true,
  },
  ifak: {
    id: 'ifak',
    name: 'Аптечка IFAK',
    shortCode: 'IFAK',
    category: 'med',
    width: 1,
    height: 1,
    weightKg: 0.32,
    valueCredits: 210,
    color: '#5ea87b',
    description: 'Тактическая аптечка: +55 HP и остановка кровотечения.',
    usable: true,
  },
  ammo_pack: {
    id: 'ammo_pack',
    name: 'Пачка БП 5.45 / 9мм',
    shortCode: 'ПАТР',
    category: 'ammo',
    width: 1,
    height: 1,
    weightKg: 0.28,
    valueCredits: 110,
    color: '#ebb03c',
    description: 'Пополняет боезапас оружия (+35% резерва). В разгрузке ускоряет перезарядку.',
    usable: true,
  },
  ammo_box: {
    id: 'ammo_box',
    name: 'Цинк патронов 5.45',
    shortCode: 'ЦИНК',
    category: 'ammo',
    width: 2,
    height: 2,
    weightKg: 1.6,
    valueCredits: 290,
    color: '#ebb03c',
    description: 'Армейский цинк: +65% боезапаса. В разгрузке даёт +22% к скорости зарядки.',
    usable: true,
  },
  armor_plate: {
    id: 'armor_plate',
    name: 'Бронеплита IV кл.',
    shortCode: 'ПЛИТА',
    category: 'gear',
    width: 2,
    height: 2,
    weightKg: 2.1,
    valueCredits: 360,
    color: '#5cb8db',
    description: 'Керамическая пластина: восстанавливает +35 ед. бронежилета.',
    usable: true,
  },
  equip_rig_tarzan: {
    id: 'equip_rig_tarzan',
    name: 'Разгрузка «Тарзан-М»',
    shortCode: 'ТАРЗАН',
    category: 'gear',
    width: 2,
    height: 2,
    weightKg: 0.85,
    valueCredits: 420,
    color: '#8ce0ad',
    description: 'Расширяет тактическую разгрузку до сетки [4×3]. Примените для замены.',
    usable: true,
  },
  equip_pack_pilgrim: {
    id: 'equip_pack_pilgrim',
    name: 'Рюкзак «Пилигрим»',
    shortCode: 'ПИЛИГР',
    category: 'gear',
    width: 2,
    height: 2,
    weightKg: 1.1,
    valueCredits: 520,
    color: '#8fe0ff',
    description: 'Расширяет рюкзак до [6×6] ячеек для крупного хабара. Примените для замены.',
    usable: true,
  },
  dogtag: {
    id: 'dogtag',
    name: 'Жетон бойца Сектора',
    shortCode: 'ЖЕТОН',
    category: 'valuable',
    width: 1,
    height: 1,
    weightKg: 0.04,
    valueCredits: 220,
    color: '#ebb03c',
    description: 'Личный идентификационный жетон павшего противника. Высокая цена.',
    usable: false,
  },
  gun_part: {
    id: 'gun_part',
    name: 'Ствольная коробка АК',
    shortCode: 'ЗАТВОР',
    category: 'valuable',
    width: 3,
    height: 1,
    weightKg: 1.25,
    valueCredits: 410,
    color: '#d99b26',
    description: 'Оружейный узел (3×1). Поверните клавишей [R] для укладки.',
    usable: false,
  },
  ssd: {
    id: 'ssd',
    name: 'Защищённый SSD',
    shortCode: 'SSD',
    category: 'valuable',
    width: 1,
    height: 1,
    weightKg: 0.18,
    valueCredits: 280,
    color: '#5cb8db',
    description: 'Военный накопитель данных Сектора-04.',
    usable: false,
  },
  intel_folder: {
    id: 'intel_folder',
    name: 'Папка с разведданными',
    shortCode: 'ИНТЕЛ',
    category: 'valuable',
    width: 1,
    height: 2,
    weightKg: 0.4,
    valueCredits: 540,
    color: '#ebb03c',
    description: 'Секретная документация бункера. Высокая цена у скупщика.',
    usable: false,
  },
  fuel_condenser: {
    id: 'fuel_condenser',
    name: 'Топливный кондиционер',
    shortCode: 'КОНД',
    category: 'valuable',
    width: 2,
    height: 2,
    weightKg: 1.9,
    valueCredits: 460,
    color: '#d99b26',
    description: 'Тяжёлый промышленный узел для генераторов.',
    usable: false,
  },
  bolt_box: {
    id: 'bolt_box',
    name: 'Набор болтов и реле',
    shortCode: 'БОЛТЫ',
    category: 'valuable',
    width: 1,
    height: 1,
    weightKg: 0.55,
    valueCredits: 140,
    color: '#8aa495',
    description: 'Технические запчасти для апгрейда убежища.',
    usable: false,
  },
  gold_watch: {
    id: 'gold_watch',
    name: 'Командирские часы',
    shortCode: 'ЧАСЫ',
    category: 'valuable',
    width: 1,
    height: 1,
    weightKg: 0.15,
    valueCredits: 390,
    color: '#ebb03c',
    description: 'Редкая ценная находка.',
    usable: false,
  },
  med_case: {
    id: 'med_case',
    name: 'Хирургический кейс',
    shortCode: 'МЕДК',
    category: 'valuable',
    width: 2,
    height: 1,
    weightKg: 1.15,
    valueCredits: 330,
    color: '#e06354',
    description: 'Ценный медицинский комплект Сектора.',
    usable: false,
  },
};

export interface PlacedItem {
  instanceId: string;
  itemId: string;
  x: number;
  y: number;
  rotated: boolean;
}

export interface GridContainer {
  id: string;
  title: string;
  cols: number;
  rows: number;
  items: PlacedItem[];
  searched?: boolean;
  revealedCount?: number;
}

export class InventorySystem {
  public readonly rig: GridContainer;
  public readonly backpack: GridContainer;
  private nextInstanceSeq = 1;

  constructor(seedStarter = true) {
    this.rig = {
      id: 'rig',
      title: 'Разгрузка «Скаут» [4×2]',
      cols: 4,
      rows: 2,
      items: [],
      searched: true,
    };
    this.backpack = {
      id: 'backpack',
      title: 'Рюкзак «Беркут» [6×5]',
      cols: 6,
      rows: 5,
      items: [],
      searched: true,
    };

    if (seedStarter) {
      this.addItem(this.rig, 'bandage');
      this.addItem(this.rig, 'painkiller');
      this.addItem(this.rig, 'splint');
      this.addItem(this.rig, 'ammo_pack');
      this.addItem(this.backpack, 'ifak');
    }
  }

  public makeInstanceId(): string {
    const id = `itm_${this.nextInstanceSeq}`;
    this.nextInstanceSeq += 1;
    return id;
  }

  public static getDims(itemId: string, rotated: boolean): { w: number; h: number } {
    const def = ITEM_CATALOG[itemId];
    if (!def) return { w: 1, h: 1 };
    return rotated ? { w: def.height, h: def.width } : { w: def.width, h: def.height };
  }

  public static canPlace(
    container: GridContainer,
    itemId: string,
    gx: number,
    gy: number,
    rotated: boolean,
    ignoreInstanceId?: string,
  ): boolean {
    const { w, h } = InventorySystem.getDims(itemId, rotated);
    if (gx < 0 || gy < 0 || gx + w > container.cols || gy + h > container.rows) {
      return false;
    }

    for (const existing of container.items) {
      if (ignoreInstanceId && existing.instanceId === ignoreInstanceId) continue;
      const ed = InventorySystem.getDims(existing.itemId, existing.rotated);
      const overlapX = gx < existing.x + ed.w && gx + w > existing.x;
      const overlapY = gy < existing.y + ed.h && gy + h > existing.y;
      if (overlapX && overlapY) return false;
    }

    return true;
  }

  public static findFreeSlot(
    container: GridContainer,
    itemId: string,
  ): { x: number; y: number; rotated: boolean } | null {
    for (const rotated of [false, true]) {
      const def = ITEM_CATALOG[itemId];
      if (rotated && (!def || def.width === def.height)) continue;
      for (let y = 0; y < container.rows; y++) {
        for (let x = 0; x < container.cols; x++) {
          if (InventorySystem.canPlace(container, itemId, x, y, rotated)) {
            return { x, y, rotated };
          }
        }
      }
    }
    return null;
  }

  /**
   * Initializes Tarkov-style unsearched container state so items are revealed progressively.
   */
  public static initUnsearched(container: GridContainer): GridContainer {
    container.searched = container.items.length === 0;
    container.revealedCount = 0;
    return container;
  }

  public static getVisibleItems(container: GridContainer): PlacedItem[] {
    if (container.searched !== false) return container.items;
    const count = Math.max(0, Math.min(container.items.length, container.revealedCount ?? 0));
    return container.items.slice(0, count);
  }

  public static advanceSearch(container: GridContainer): {
    revealedItem: PlacedItem | null;
    completed: boolean;
  } {
    if (container.searched !== false) {
      return { revealedItem: null, completed: true };
    }
    const current = container.revealedCount ?? 0;
    if (current >= container.items.length) {
      container.searched = true;
      container.revealedCount = container.items.length;
      return { revealedItem: null, completed: true };
    }
    const revealedItem = container.items[current];
    container.revealedCount = current + 1;
    const completed = container.revealedCount >= container.items.length;
    if (completed) {
      container.searched = true;
    }
    return { revealedItem, completed };
  }

  public static getUsedCellCount(container: GridContainer): number {
    let used = 0;
    for (const it of container.items) {
      const dims = InventorySystem.getDims(it.itemId, it.rotated);
      used += dims.w * dims.h;
    }
    return used;
  }

  public static getTotalCellCount(container: GridContainer): number {
    return container.cols * container.rows;
  }

  public static getContainerWeightKg(container: GridContainer): number {
    let total = 0;
    for (const it of container.items) {
      total += ITEM_CATALOG[it.itemId]?.weightKg ?? 0;
    }
    return Number(total.toFixed(2));
  }

  public static getContainerValue(container: GridContainer): number {
    let total = 0;
    for (const it of container.items) {
      total += ITEM_CATALOG[it.itemId]?.valueCredits ?? 0;
    }
    return total;
  }

  public addItem(container: GridContainer, itemId: string): PlacedItem | null {
    if (!ITEM_CATALOG[itemId]) return null;
    const slot = InventorySystem.findFreeSlot(container, itemId);
    if (!slot) return null;
    const placed: PlacedItem = {
      instanceId: this.makeInstanceId(),
      itemId,
      x: slot.x,
      y: slot.y,
      rotated: slot.rotated,
    };
    container.items.push(placed);
    if (container.searched !== false) {
      container.revealedCount = container.items.length;
    }
    return placed;
  }

  public upgradeRig(cols: number, rows: number, title: string): boolean {
    if (cols < this.rig.cols || rows < this.rig.rows) return false;
    this.rig.cols = cols;
    this.rig.rows = rows;
    this.rig.title = title;
    return true;
  }

  public upgradeBackpack(cols: number, rows: number, title: string): boolean {
    if (cols < this.backpack.cols || rows < this.backpack.rows) return false;
    this.backpack.cols = cols;
    this.backpack.rows = rows;
    this.backpack.title = title;
    return true;
  }

  public moveItem(
    from: GridContainer,
    to: GridContainer,
    instanceId: string,
    targetX: number,
    targetY: number,
    rotated?: boolean,
  ): boolean {
    const idx = from.items.findIndex((it) => it.instanceId === instanceId);
    if (idx === -1) return false;
    const item = from.items[idx];
    const nextRot = rotated ?? item.rotated;

    const ignoreId = from.id === to.id ? instanceId : undefined;
    if (InventorySystem.canPlace(to, item.itemId, targetX, targetY, nextRot, ignoreId)) {
      from.items.splice(idx, 1);
      to.items.push({
        ...item,
        x: targetX,
        y: targetY,
        rotated: nextRot,
      });
      if (to.searched === false) {
        to.revealedCount = Math.min(to.items.length, (to.revealedCount ?? 0) + 1);
      }
      return true;
    }

    // Attempt Tarkov 1-for-1 swap if target footprint overlaps exactly one other item
    const { w, h } = InventorySystem.getDims(item.itemId, nextRot);
    if (
      targetX < 0 ||
      targetY < 0 ||
      targetX + w > to.cols ||
      targetY + h > to.rows
    ) {
      return false;
    }

    const overlapping: PlacedItem[] = [];
    for (const existing of to.items) {
      if (ignoreId && existing.instanceId === ignoreId) continue;
      const ed = InventorySystem.getDims(existing.itemId, existing.rotated);
      const overlapX = targetX < existing.x + ed.w && targetX + w > existing.x;
      const overlapY = targetY < existing.y + ed.h && targetY + h > existing.y;
      if (overlapX && overlapY) overlapping.push(existing);
    }

    if (overlapping.length !== 1) return false;
    const other = overlapping[0];

    // Check if `other` can fit cleanly at `item`'s original (x, y) in `from`
    const canOtherFitOriginal = InventorySystem.canPlace(
      from,
      other.itemId,
      item.x,
      item.y,
      other.rotated,
      instanceId,
    );
    const otherTargetRot = canOtherFitOriginal
      ? other.rotated
      : InventorySystem.canPlace(from, other.itemId, item.x, item.y, !other.rotated, instanceId)
        ? !other.rotated
        : null;

    if (otherTargetRot === null) return false;

    const otherIdx = to.items.findIndex((it) => it.instanceId === other.instanceId);
    if (otherIdx === -1) return false;

    // Remove both, place swapped items
    if (from.id === to.id) {
      const movedA: PlacedItem = { ...item, x: targetX, y: targetY, rotated: nextRot };
      const movedB: PlacedItem = { ...other, x: item.x, y: item.y, rotated: otherTargetRot };
      from.items[idx] = movedA;
      from.items[otherIdx] = movedB;
    } else {
      from.items.splice(idx, 1);
      to.items.splice(otherIdx, 1);
      to.items.push({ ...item, x: targetX, y: targetY, rotated: nextRot });
      from.items.push({ ...other, x: item.x, y: item.y, rotated: otherTargetRot });
    }
    return true;
  }

  public transferAuto(from: GridContainer, to: GridContainer, instanceId: string): boolean {
    const idx = from.items.findIndex((it) => it.instanceId === instanceId);
    if (idx === -1) return false;
    const item = from.items[idx];
    const slot = InventorySystem.findFreeSlot(to, item.itemId);
    if (!slot) return false;
    from.items.splice(idx, 1);
    to.items.push({
      instanceId: item.instanceId,
      itemId: item.itemId,
      x: slot.x,
      y: slot.y,
      rotated: slot.rotated,
    });
    if (to.searched === false) {
      to.revealedCount = Math.min(to.items.length, (to.revealedCount ?? 0) + 1);
    }
    return true;
  }

  public rotateItem(container: GridContainer, instanceId: string): boolean {
    const item = container.items.find((it) => it.instanceId === instanceId);
    if (!item) return false;
    const def = ITEM_CATALOG[item.itemId];
    if (!def || def.width === def.height) return false;
    const nextRot = !item.rotated;
    if (!InventorySystem.canPlace(container, item.itemId, item.x, item.y, nextRot, instanceId)) {
      return false;
    }
    item.rotated = nextRot;
    return true;
  }

  public removeItem(container: GridContainer, instanceId: string): PlacedItem | null {
    const idx = container.items.findIndex((it) => it.instanceId === instanceId);
    if (idx === -1) return null;
    const removed = container.items.splice(idx, 1)[0];
    if (container.revealedCount !== undefined && container.revealedCount > container.items.length) {
      container.revealedCount = container.items.length;
    }
    return removed;
  }

  public findFirstItemById(itemId: string): { container: GridContainer; item: PlacedItem } | null {
    const inRig = this.rig.items.find((it) => it.itemId === itemId);
    if (inRig) return { container: this.rig, item: inRig };
    const inPack = this.backpack.items.find((it) => it.itemId === itemId);
    if (inPack) return { container: this.backpack, item: inPack };
    return null;
  }

  /**
   * Storing spare ammo in the chest rig grants +22% faster reload speed.
   */
  public getRigReloadSpeedMultiplier(): number {
    const hasRigAmmo = this.rig.items.some((it) => ITEM_CATALOG[it.itemId]?.category === 'ammo');
    return hasRigAmmo ? 1.22 : 1.0;
  }

  public getTotalWeightKg(): number {
    return Number(
      (
        InventorySystem.getContainerWeightKg(this.rig) +
        InventorySystem.getContainerWeightKg(this.backpack)
      ).toFixed(2),
    );
  }

  public getTotalLootValue(): number {
    return (
      InventorySystem.getContainerValue(this.rig) +
      InventorySystem.getContainerValue(this.backpack)
    );
  }

  public static rollLootItems(
    tier: 'standard' | 'military' | 'medical' | 'tech' | 'scav',
    rng: () => number = Math.random,
  ): string[] {
    const pools: Record<typeof tier, string[]> = {
      standard: ['bandage', 'bolt_box', 'ammo_pack', 'painkiller', 'ssd', 'gun_part'],
      military: ['ammo_pack', 'ammo_box', 'armor_plate', 'ifak', 'ssd', 'intel_folder', 'tourniquet', 'equip_rig_tarzan'],
      medical: ['bandage', 'tourniquet', 'splint', 'painkiller', 'ifak', 'med_case'],
      tech: ['ssd', 'fuel_condenser', 'bolt_box', 'intel_folder', 'gun_part', 'equip_pack_pilgrim'],
      scav: ['bandage', 'ammo_pack', 'bolt_box', 'painkiller', 'gold_watch', 'gun_part'],
    };
    const pool = pools[tier];
    const count = tier === 'military' || tier === 'tech' ? 3 : 2 + (rng() > 0.5 ? 1 : 0);
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      out.push(pool[Math.floor(rng() * pool.length)]);
    }
    return out;
  }
}
