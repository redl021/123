import { Component } from './Component';

export type ComponentConstructor<T extends Component> = abstract new (
  ...args: never[]
) => T;

export class Entity {
  public readonly id: string;
  public readonly name: string;
  public readonly tags = new Set<string>();
  public active = true;

  private readonly components = new Map<string, Component>();

  constructor(id: string, name?: string) {
    this.id = id;
    this.name = name ?? id;
  }

  public addComponent<T extends Component>(component: T): this {
    this.components.set(component.type, component);
    return this;
  }

  public getComponent<T extends Component>(type: string): T | undefined {
    return this.components.get(type) as T | undefined;
  }

  public hasComponent(type: string): boolean {
    return this.components.has(type);
  }

  public removeComponent(type: string): boolean {
    return this.components.delete(type);
  }

  public getComponentTypes(): string[] {
    return Array.from(this.components.keys());
  }

  public addTag(tag: string): this {
    this.tags.add(tag);
    return this;
  }

  public removeTag(tag: string): this {
    this.tags.delete(tag);
    return this;
  }

  public hasTag(tag: string): boolean {
    return this.tags.has(tag);
  }
}
