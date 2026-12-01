import { Renderer } from '../../engine/renderer/Renderer';
import { WeaponAttachmentSlots } from '../weapons/WeaponTypes';

export interface OperatorRenderParams {
  x: number;
  y: number;
  rotation: number;
  gaitPhase: number;
  isMoving: boolean;
  isSprinting: boolean;
  isDashing: boolean;
  hitFlash: boolean;
  isDead: boolean;
  bleeding: 'none' | 'light' | 'heavy';
  weaponId: string;
  attachments: WeaponAttachmentSlots;
  heat: number;
  isReloading: boolean;
  reloadProgressRatio: number;
  isUnjamming: boolean;
  unjamProgressRatio: number;
  tracerColor: string;
  isJammed: boolean;
}

export interface EnemyRenderParams {
  x: number;
  y: number;
  rotation: number;
  gaitPhase: number;
  isMoving: boolean;
  role: 'scav' | 'raider';
  aiState: 'patrol' | 'investigate' | 'combat' | 'dead';
  hitFlash: boolean;
  hpRatio: number;
  armorRatio: number;
  name: string;
  looted: boolean;
}

/**
 * Procedural pixel-art top-down tactical sprite renderer for Operator & Enemies.
 * Renders animated boots/legs gait, chest rig, tactical helmet, two-handed weapon
 * silhouette with visible attachments (suppressor, optic, flashlight, barrel heat glow).
 */
export class OperatorSpriteRenderer {
  public static drawOperator(renderer: Renderer, p: OperatorRenderParams): void {
    const ctx = renderer.getContext();
    ctx.save();
    ctx.translate(p.x, p.y);

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 16, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dash i-frame aura
    if (p.isDashing) {
      ctx.strokeStyle = 'rgba(92, 184, 219, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.rotation);

    const stride = p.isMoving ? Math.sin(p.gaitPhase) * (p.isSprinting ? 7.5 : 5.2) : 0;

    // 1. Tactical Boots / Legs Gait
    ctx.fillStyle = '#151a17';
    ctx.fillRect(Math.round(stride - 4), -11, 9, 5);
    ctx.fillRect(Math.round(-stride - 4), 6, 9, 5);

    // 2. Backpack silhouette on back
    ctx.fillStyle = '#253129';
    ctx.fillRect(-15, -10, 8, 20);
    ctx.strokeStyle = '#475c4f';
    ctx.lineWidth = 1;
    ctx.strokeRect(-15, -10, 8, 20);

    // 3. Shoulders & Armored Rig
    ctx.fillStyle = p.hitFlash ? '#ffffff' : p.isDead ? '#4f201d' : '#2a3a30';
    ctx.fillRect(-8, -13, 15, 26);
    ctx.strokeStyle = p.isDead ? '#e06354' : '#5ea87b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-8, -13, 15, 26);

    // Plate carrier chest rig webbing
    ctx.fillStyle = p.hitFlash ? '#f6d6d2' : '#3a4a3f';
    ctx.fillRect(-5, -9, 10, 18);

    // 4. Arms & Hands holding the weapon
    ctx.fillStyle = p.hitFlash ? '#ffffff' : '#34473b';
    ctx.fillRect(2, -11, 10, 5);
    ctx.fillRect(5, 4, 9, 5);

    // 5. Equipped Weapon Top-Down Silhouette + Mounted Attachments
    if (!p.isDead) {
      this.drawWeaponTopDown(ctx, p.weaponId, p.attachments, p.heat, p.tracerColor);
    }

    // 6. Tactical Helmet & Visor
    ctx.fillStyle = p.hitFlash ? '#ffffff' : p.isDead ? '#6e2824' : '#1e2722';
    ctx.beginPath();
    ctx.arc(-1, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.isDead ? '#e06354' : '#d99b26';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // NVG / Visor goggles glint
    ctx.fillStyle = p.isDead ? '#e06354' : '#8fe0ff';
    ctx.fillRect(4, -5, 3, 4);
    ctx.fillRect(4, 1, 3, 4);

    ctx.restore();

    // Overhead Reload / Unjam / Trauma markers (unrotated screen-aligned)
    if (p.isUnjamming) {
      const pct = Math.max(0, Math.min(1, p.unjamProgressRatio));
      ctx.fillStyle = 'rgba(15, 20, 17, 0.92)';
      ctx.fillRect(p.x - 20, p.y - 31, 40, 5);
      ctx.fillStyle = '#e06354';
      ctx.fillRect(p.x - 20, p.y - 31, 40 * pct, 5);
    } else if (p.isReloading) {
      const pct = Math.max(0, Math.min(1, p.reloadProgressRatio));
      ctx.fillStyle = 'rgba(15, 20, 17, 0.92)';
      ctx.fillRect(p.x - 18, p.y - 30, 36, 4);
      ctx.fillStyle = '#ebb03c';
      ctx.fillRect(p.x - 18, p.y - 30, 36 * pct, 4);
    } else if (p.isJammed) {
      ctx.fillStyle = '#e06354';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('КЛИН [J]', p.x, p.y - 26);
    } else if (p.bleeding !== 'none') {
      ctx.fillStyle = '#e06354';
      ctx.fillRect(p.x - 2, p.y - 27, 4, 4);
    }
  }

  private static drawWeaponTopDown(
    ctx: CanvasRenderingContext2D,
    weaponId: string,
    att: WeaponAttachmentSlots,
    heat: number,
    accentColor: string,
  ): void {
    const isPistol = weaponId === 'pistol';
    const isSniper = weaponId === 'sniper';
    const isShotgun = weaponId === 'shotgun';
    const barrelLen = isPistol ? 12 : isSniper ? 30 : isShotgun ? 24 : 21;

    // Stock
    if (!isPistol && att.stock && att.stock !== 'none') {
      ctx.fillStyle = att.stock === 'tactical_buffer' ? '#3d4741' : '#533c24';
      ctx.fillRect(-1, -1.5, 7, 3);
    }

    // Receiver body
    ctx.fillStyle = '#1b201e';
    ctx.fillRect(5, -2.5, isPistol ? 8 : 13, 5);

    // Barrel + glowing heat overlay
    ctx.fillStyle = '#38423d';
    ctx.fillRect(14, -1.5, barrelLen - 8, 3);
    if (heat > 50) {
      const hotAlpha = Math.min(0.9, (heat - 50) / 55);
      ctx.fillStyle = `rgba(255, 110, 42, ${hotAlpha.toFixed(2)})`;
      ctx.fillRect(15, -1.5, barrelLen - 9, 3);
    }

    // Muzzle attachment
    const muzzleX = 6 + barrelLen;
    if (att.muzzle === 'suppressor') {
      ctx.fillStyle = '#101412';
      ctx.fillRect(muzzleX, -2.5, 9, 5);
      ctx.strokeStyle = '#5ea87b';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(muzzleX, -2.5, 9, 5);
    } else if (att.muzzle === 'compensator' || att.muzzle === 'flash_hider') {
      ctx.fillStyle = '#606c66';
      ctx.fillRect(muzzleX, -2, 4, 4);
    }

    // Optic on top rail
    if (att.optic === 'scope4x') {
      ctx.fillStyle = '#12181c';
      ctx.fillRect(8, -2.5, 9, 5);
      ctx.fillStyle = '#5cb8db';
      ctx.fillRect(16, -1.5, 2, 3);
    } else if (att.optic === 'reflex') {
      ctx.fillStyle = accentColor;
      ctx.fillRect(10, -1.5, 3, 3);
    }

    // Tactical Laser / Flashlight mounted under-right
    if (att.tactical === 'flashlight') {
      ctx.fillStyle = '#d99b26';
      ctx.fillRect(15, 2.5, 6, 2.5);
    } else if (att.tactical === 'laser_pointer') {
      ctx.fillStyle = '#e06354';
      ctx.fillRect(15, 2.5, 5, 2);
    }
  }

  public static drawEnemy(renderer: Renderer, e: EnemyRenderParams): void {
    const ctx = renderer.getContext();
    ctx.save();
    ctx.translate(e.x, e.y);

    if (e.aiState === 'dead') {
      ctx.fillStyle = 'rgba(130, 34, 30, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 18, 12, 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(e.rotation + 0.5);
      ctx.fillStyle = e.role === 'raider' ? '#2c3032' : '#2d3326';
      ctx.fillRect(-12, -8, 22, 16);
      ctx.strokeStyle = e.looted ? '#4e5c53' : '#ebb03c';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-12, -8, 22, 16);
      ctx.restore();

      ctx.fillStyle = e.looted ? 'rgba(143, 161, 149, 0.65)' : '#ebb03c';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(e.looted ? 'ОБЫСКАН' : `${e.name} [E Обыск]`, e.x, e.y - 20);
      return;
    }

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 15, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(e.rotation);
    const stride = e.isMoving ? Math.sin(e.gaitPhase) * 5.0 : 0;
    const isRaider = e.role === 'raider';

    // Boots
    ctx.fillStyle = '#141715';
    ctx.fillRect(Math.round(stride - 3), -10, 8, 4);
    ctx.fillRect(Math.round(-stride - 3), 6, 8, 4);

    // Jacket / Armored Vest
    ctx.fillStyle = e.hitFlash ? '#ffffff' : isRaider ? '#2f3438' : '#3a422d';
    ctx.fillRect(-7, -12, 14, 24);
    ctx.strokeStyle =
      e.aiState === 'combat' ? '#e06354' : isRaider ? '#d99b26' : '#85966a';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-7, -12, 14, 24);

    // Weapon held
    ctx.fillStyle = '#1b1f1d';
    ctx.fillRect(6, -1.5, isRaider ? 19 : 15, 3);

    // Head / Helmet
    ctx.fillStyle = e.hitFlash ? '#ffffff' : isRaider ? '#1d2226' : '#534c3a';
    ctx.beginPath();
    ctx.arc(-1, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isRaider ? '#e06354' : '#b7c5bc';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();

    // Overhead AI status + HP bar
    const alertMark = e.aiState === 'combat' ? '!' : e.aiState === 'investigate' ? '?' : '';
    if (alertMark) {
      ctx.fillStyle = e.aiState === 'combat' ? '#e06354' : '#ebb03c';
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(alertMark, e.x, e.y - 29);
    }
    if (e.hpRatio < 1 || e.aiState === 'combat') {
      ctx.fillStyle = 'rgba(12, 16, 14, 0.88)';
      ctx.fillRect(e.x - 16, e.y - 24, 32, 4);
      ctx.fillStyle = '#e06354';
      ctx.fillRect(e.x - 16, e.y - 24, 32 * Math.max(0, e.hpRatio), 4);
    }
  }
}
