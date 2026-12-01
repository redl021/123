import { WeaponAttachmentSlots } from '../weapons/WeaponTypes';
import {
  GridContainer,
  ITEM_CATALOG,
  InventorySystem,
  PlacedItem,
} from './InventorySystem';

export interface PersistentStashData {
  version: number;
  credits: number;
  extractedRaids: number;
  failedRaids: number;
  totalKills: number;
  stashItems: PlacedItem[];
  savedWeaponAttachments: Record<string, WeaponAttachmentSlots>;
}

const STORAGE_KEY = 'pixel_extraction_stash_v1';

export class StashStorage {
  public static createDefault(): PersistentStashData {
    return {
      version: 1,
      credits: 450,
      extractedRaids: 0,
      failedRaids: 0,
      totalKills: 0,
      stashItems: [
        { instanceId: 'st_1', itemId: 'ifak', x: 0, y: 0, rotated: false },
        { instanceId: 'st_2', itemId: 'splint', x: 1, y: 0, rotated: false },
        { instanceId: 'st_3', itemId: 'ammo_pack', x: 2, y: 0, rotated: false },
        { instanceId: 'st_4', itemId: 'ssd', x: 3, y: 0, rotated: false },
      ],
      savedWeaponAttachments: {},
    };
  }

  public static load(): PersistentStashData {
    if (typeof localStorage === 'undefined') {
      return this.createDefault();
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.createDefault();
      const parsed = JSON.parse(raw) as Partial<PersistentStashData>;
      if (!parsed || typeof parsed !== 'object') return this.createDefault();
      return {
        version: 1,
        credits: typeof parsed.credits === 'number' ? parsed.credits : 450,
        extractedRaids: typeof parsed.extractedRaids === 'number' ? parsed.extractedRaids : 0,
        failedRaids: typeof parsed.failedRaids === 'number' ? parsed.failedRaids : 0,
        totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
        stashItems: Array.isArray(parsed.stashItems) ? parsed.stashItems : [],
        savedWeaponAttachments: parsed.savedWeaponAttachments ?? {},
      };
    } catch {
      return this.createDefault();
    }
  }

  public static save(data: PersistentStashData): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors cleanly
    }
  }

  public static createStashContainer(data: PersistentStashData): GridContainer {
    return {
      id: 'stash',
      title: 'Схрон Убежища [8×6]',
      cols: 8,
      rows: 6,
      items: data.stashItems.map((it) => ({ ...it })),
    };
  }

  public static depositExtractedLoot(params: {
    raidCredits: number;
    kills: number;
    inventory: InventorySystem;
    attachments: Record<string, WeaponAttachmentSlots>;
  }): { savedCount: number; convertedCredits: number } {
    const data = this.load();
    const stash = this.createStashContainer(data);
    let savedCount = 0;
    let convertedCredits = 0;

    for (const item of [...params.inventory.backpack.items, ...params.inventory.rig.items]) {
      const def = ITEM_CATALOG[item.itemId];
      if (!def) continue;
      const slot = InventorySystem.findFreeSlot(stash, item.itemId);
      if (slot) {
        stash.items.push({
          instanceId: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          itemId: item.itemId,
          x: slot.x,
          y: slot.y,
          rotated: slot.rotated,
        });
        savedCount += 1;
      } else {
        convertedCredits += def.valueCredits;
      }
    }

    data.credits += Math.max(0, params.raidCredits) + convertedCredits;
    data.extractedRaids += 1;
    data.totalKills += params.kills;
    data.stashItems = stash.items;
    data.savedWeaponAttachments = params.attachments;
    this.save(data);

    return { savedCount, convertedCredits };
  }

  public static recordFailedRaid(kills: number, attachments: Record<string, WeaponAttachmentSlots>): void {
    const data = this.load();
    data.failedRaids += 1;
    data.totalKills += kills;
    data.savedWeaponAttachments = attachments;
    this.save(data);
  }
}
