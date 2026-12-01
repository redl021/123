import { AnimationComponent, SpriteComponent } from '../ecs/Component';
import { EntityManager } from '../ecs/EntityManager';

export class AnimationSystem {
  public update(entities: EntityManager, dt: number): void {
    const animated = entities.queryByComponents('Sprite', 'Animation');
    for (let i = 0; i < animated.length; i++) {
      const entity = animated[i];
      const sprite = entity.getComponent<SpriteComponent>('Sprite');
      const anim = entity.getComponent<AnimationComponent>('Animation');
      if (!sprite || !anim || !anim.playing || !anim.currentClip) continue;

      const clip = anim.clips.get(anim.currentClip);
      if (!clip || clip.frames.length === 0) continue;

      const frameDuration = 1 / Math.max(1, clip.fps);
      anim.timer += dt;

      while (anim.timer >= frameDuration) {
        anim.timer -= frameDuration;
        if (anim.currentFrameIndex + 1 < clip.frames.length) {
          anim.currentFrameIndex += 1;
        } else if (clip.loop) {
          anim.currentFrameIndex = 0;
        } else {
          anim.playing = false;
          break;
        }
      }

      const frame = clip.frames[anim.currentFrameIndex];
      sprite.frameX = frame.x;
      sprite.frameY = frame.y;
      sprite.frameWidth = frame.w;
      sprite.frameHeight = frame.h;
    }
  }
}
