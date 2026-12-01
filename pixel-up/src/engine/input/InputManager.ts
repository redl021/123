import { Camera } from '../camera/Camera';
import { Vector2 } from '../math/Vector2';

export type MouseButton = 0 | 1 | 2;

export interface TouchPoint {
  id: number;
  screenX: number;
  screenY: number;
}

export class InputManager {
  private readonly keysHeld = new Set<string>();
  private readonly keysJustPressed = new Set<string>();
  private readonly keysJustReleased = new Set<string>();

  private readonly mouseButtonsHeld = new Set<number>();
  private readonly mouseButtonsJustPressed = new Set<number>();
  private readonly mouseButtonsJustReleased = new Set<number>();

  private readonly touches = new Map<number, TouchPoint>();

  private readonly mouseScreen = new Vector2(0, 0);
  private readonly mouseWorld = new Vector2(0, 0);
  private wheelDeltaY = 0;

  private readonly virtualMoveAxis = new Vector2(0, 0);

  private targetElement: HTMLElement | null = null;
  private camera: Camera | null = null;
  private attached = false;

  public attach(targetElement: HTMLElement, camera?: Camera): void {
    if (this.attached) {
      this.detach();
    }
    this.targetElement = targetElement;
    this.camera = camera ?? null;
    this.attached = true;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    targetElement.addEventListener('mousemove', this.handleMouseMove);
    targetElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    targetElement.addEventListener('wheel', this.handleWheel, { passive: true });
    targetElement.addEventListener('contextmenu', this.handleContextMenu);

    targetElement.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    targetElement.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    targetElement.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    targetElement.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
  }

  public detach(): void {
    if (!this.attached) return;

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (this.targetElement) {
      this.targetElement.removeEventListener('mousemove', this.handleMouseMove);
      this.targetElement.removeEventListener('mousedown', this.handleMouseDown);
      this.targetElement.removeEventListener('wheel', this.handleWheel);
      this.targetElement.removeEventListener('contextmenu', this.handleContextMenu);
      this.targetElement.removeEventListener('touchstart', this.handleTouchStart);
      this.targetElement.removeEventListener('touchmove', this.handleTouchMove);
      this.targetElement.removeEventListener('touchend', this.handleTouchEnd);
      this.targetElement.removeEventListener('touchcancel', this.handleTouchEnd);
    }
    window.removeEventListener('mouseup', this.handleMouseUp);

    this.clearAll();
    this.targetElement = null;
    this.camera = null;
    this.attached = false;
  }

  public setCamera(camera: Camera): void {
    this.camera = camera;
  }

  public clearAll(): void {
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.mouseButtonsHeld.clear();
    this.mouseButtonsJustPressed.clear();
    this.mouseButtonsJustReleased.clear();
    this.touches.clear();
    this.wheelDeltaY = 0;
    this.virtualMoveAxis.set(0, 0);
  }

  public endFrame(): void {
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.mouseButtonsJustPressed.clear();
    this.mouseButtonsJustReleased.clear();
    this.wheelDeltaY = 0;
    this.updateMouseWorld();
  }

  /**
   * Programmatic input helpers (also useful for automated deterministic tests).
   */
  public simulateKeyDown(code: string): void {
    if (!this.keysHeld.has(code)) {
      this.keysJustPressed.add(code);
    }
    this.keysHeld.add(code);
  }

  public simulateKeyUp(code: string): void {
    if (this.keysHeld.has(code)) {
      this.keysHeld.delete(code);
      this.keysJustReleased.add(code);
    }
  }

  public isKeyDown(code: string): boolean {
    return this.keysHeld.has(code);
  }

  public isKeyJustPressed(code: string): boolean {
    return this.keysJustPressed.has(code);
  }

  public isKeyJustReleased(code: string): boolean {
    return this.keysJustReleased.has(code);
  }

  public isAnyKeyDown(codes: readonly string[]): boolean {
    for (let i = 0; i < codes.length; i++) {
      if (this.keysHeld.has(codes[i])) return true;
    }
    return false;
  }

  public isMouseButtonDown(button: MouseButton): boolean {
    return this.mouseButtonsHeld.has(button);
  }

  public isMouseButtonJustPressed(button: MouseButton): boolean {
    return this.mouseButtonsJustPressed.has(button);
  }

  public isMouseButtonJustReleased(button: MouseButton): boolean {
    return this.mouseButtonsJustReleased.has(button);
  }

  public getMouseScreenPosition(): Vector2 {
    return this.mouseScreen.clone();
  }

  public getMouseWorldPosition(): Vector2 {
    this.updateMouseWorld();
    return this.mouseWorld.clone();
  }

  public getWheelDeltaY(): number {
    return this.wheelDeltaY;
  }

  public getActiveTouches(): TouchPoint[] {
    return Array.from(this.touches.values());
  }

  public getTouchCount(): number {
    return this.touches.size;
  }

  public setVirtualMoveAxis(x: number, y: number): void {
    this.virtualMoveAxis.set(x, y);
  }

  public getMovementVector(): Vector2 {
    let x = this.virtualMoveAxis.x;
    let y = this.virtualMoveAxis.y;

    if (this.isKeyDown('KeyD') || this.isKeyDown('ArrowRight')) x += 1;
    if (this.isKeyDown('KeyA') || this.isKeyDown('ArrowLeft')) x -= 1;
    if (this.isKeyDown('KeyS') || this.isKeyDown('ArrowDown')) y += 1;
    if (this.isKeyDown('KeyW') || this.isKeyDown('ArrowUp')) y -= 1;

    const vec = new Vector2(x, y);
    if (vec.lengthSquared() > 1) {
      vec.normalizeInPlace();
    }
    return vec;
  }

  private updateMouseWorld(): void {
    if (!this.camera) {
      this.mouseWorld.copy(this.mouseScreen);
      return;
    }
    const world = this.camera.screenToWorld(this.mouseScreen.x, this.mouseScreen.y);
    this.mouseWorld.copy(world);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    this.simulateKeyDown(event.code);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.simulateKeyUp(event.code);
  };

  private handleWindowBlur = (): void => {
    this.clearAll();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAll();
    }
  };

  private handleMouseMove = (event: MouseEvent): void => {
    if (!this.targetElement) return;
    const rect = this.targetElement.getBoundingClientRect();
    this.mouseScreen.set(event.clientX - rect.left, event.clientY - rect.top);
    this.updateMouseWorld();
  };

  private handleMouseDown = (event: MouseEvent): void => {
    if (!this.targetElement) return;
    const rect = this.targetElement.getBoundingClientRect();
    this.mouseScreen.set(event.clientX - rect.left, event.clientY - rect.top);
    this.updateMouseWorld();

    if (!this.mouseButtonsHeld.has(event.button)) {
      this.mouseButtonsJustPressed.add(event.button);
    }
    this.mouseButtonsHeld.add(event.button);
  };

  private handleMouseUp = (event: MouseEvent): void => {
    if (this.mouseButtonsHeld.has(event.button)) {
      this.mouseButtonsHeld.delete(event.button);
      this.mouseButtonsJustReleased.add(event.button);
    }
  };

  private handleWheel = (event: WheelEvent): void => {
    this.wheelDeltaY += event.deltaY;
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private handleTouchStart = (event: TouchEvent): void => {
    if (!this.targetElement) return;
    const rect = this.targetElement.getBoundingClientRect();
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches[i];
      this.touches.set(t.identifier, {
        id: t.identifier,
        screenX: t.clientX - rect.left,
        screenY: t.clientY - rect.top,
      });
    }
  };

  private handleTouchMove = (event: TouchEvent): void => {
    if (!this.targetElement) return;
    const rect = this.targetElement.getBoundingClientRect();
    for (let i = 0; i < event.changedTouches.length; i++) {
      const t = event.changedTouches[i];
      this.touches.set(t.identifier, {
        id: t.identifier,
        screenX: t.clientX - rect.left,
        screenY: t.clientY - rect.top,
      });
    }
  };

  private handleTouchEnd = (event: TouchEvent): void => {
    for (let i = 0; i < event.changedTouches.length; i++) {
      this.touches.delete(event.changedTouches[i].identifier);
    }
  };
}
