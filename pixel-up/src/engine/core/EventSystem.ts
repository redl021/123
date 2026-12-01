export type EventHandler<T = unknown> = (payload: T) => void;

export interface EngineEventMap {
  'engine:started': void;
  'engine:stopped': void;
  'engine:paused': void;
  'engine:resumed': void;
  'scene:changed': { from: string | null; to: string };
  'entity:added': { entityId: string };
  'entity:removed': { entityId: string };
  'debug:toggled': { enabled: boolean };
  'physics:collision': {
    entityA: string;
    entityB: string;
    normalX: number;
    normalY: number;
    depth: number;
    impactSpeed: number;
  };
  'physics:trigger-enter': { triggerId: string; otherId: string };
  'physics:trigger-stay': { triggerId: string; otherId: string };
  'physics:trigger-exit': { triggerId: string; otherId: string };
  [key: string]: unknown;
}

export class EventSystem<Events extends Record<string, unknown> = EngineEventMap> {
  private listeners = new Map<keyof Events, Set<EventHandler<never>>>();

  public on<K extends keyof Events>(
    event: K,
    handler: EventHandler<Events[K]>,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as EventHandler<never>);
    return () => this.off(event, handler);
  }

  public once<K extends keyof Events>(
    event: K,
    handler: EventHandler<Events[K]>,
  ): () => void {
    const wrapper: EventHandler<Events[K]> = (payload) => {
      this.off(event, wrapper);
      handler(payload);
    };
    return this.on(event, wrapper);
  }

  public off<K extends keyof Events>(
    event: K,
    handler: EventHandler<Events[K]>,
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(handler as EventHandler<never>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends keyof Events>(
    event: K,
    ...args: Events[K] extends void ? [] : [Events[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    const payload = args[0] as Events[K];
    for (const handler of Array.from(set)) {
      (handler as EventHandler<Events[K]>)(payload);
    }
  }

  public listenerCount<K extends keyof Events>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  public clear(): void {
    this.listeners.clear();
  }
}
