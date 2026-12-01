import { EventSystem, EngineEventMap } from '../core/EventSystem';
import { Entity } from './Entity';

export class EntityManager {
  private readonly entities = new Map<string, Entity>();
  private nextAutoId = 1;
  private readonly events: EventSystem<EngineEventMap>;

  constructor(events: EventSystem<EngineEventMap>) {
    this.events = events;
  }

  public createEntity(name?: string, customId?: string): Entity {
    const id = customId ?? `entity_${this.nextAutoId++}`;
    const entity = new Entity(id, name ?? id);
    this.addEntity(entity);
    return entity;
  }

  public addEntity(entity: Entity): void {
    this.entities.set(entity.id, entity);
    this.events.emit('entity:added', { entityId: entity.id });
  }

  public getEntity(id: string): Entity | undefined {
    return this.entities.get(id);
  }

  public removeEntity(id: string): boolean {
    const removed = this.entities.delete(id);
    if (removed) {
      this.events.emit('entity:removed', { entityId: id });
    }
    return removed;
  }

  public getAll(): Entity[] {
    return Array.from(this.entities.values());
  }

  public getActive(): Entity[] {
    return this.getAll().filter((e) => e.active);
  }

  public queryByComponents(...componentTypes: string[]): Entity[] {
    const result: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (!entity.active) continue;
      let matches = true;
      for (let i = 0; i < componentTypes.length; i++) {
        if (!entity.hasComponent(componentTypes[i])) {
          matches = false;
          break;
        }
      }
      if (matches) {
        result.push(entity);
      }
    }
    return result;
  }

  public queryByTag(tag: string): Entity[] {
    const result: Entity[] = [];
    for (const entity of this.entities.values()) {
      if (entity.active && entity.hasTag(tag)) {
        result.push(entity);
      }
    }
    return result;
  }

  public count(): number {
    return this.entities.size;
  }

  public clear(): void {
    const ids = Array.from(this.entities.keys());
    this.entities.clear();
    for (const entityId of ids) {
      this.events.emit('entity:removed', { entityId });
    }
  }
}
