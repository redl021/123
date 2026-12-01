import {
  GripAttachment,
  MagazineAttachment,
  MuzzleAttachment,
  OpticAttachment,
  StockAttachment,
  TacticalAttachment,
  WEAPON_REGISTRY,
  WeaponAttachmentSlots,
  WeaponDefinition,
} from './WeaponTypes';

export interface GunsmithSlotAnchor {
  slot: keyof WeaponAttachmentSlots;
  label: string;
  x: number;
  y: number;
  calloutX: number;
  calloutY: number;
}

export interface WeaponProfileAnchors {
  muzzle: { x: number; y: number };
  optic: { x: number; y: number };
  grip: { x: number; y: number };
  tactical: { x: number; y: number };
  magazine: { x: number; y: number };
  stock: { x: number; y: number };
}

export class WeaponGunsmithRenderer {
  public static renderWeaponProfile(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    weaponId: string,
    attachments: WeaponAttachmentSlots,
    selectedSlot: keyof WeaponAttachmentSlots | null = null,
  ): GunsmithSlotAnchor[] {
    ctx.save();

    // 1. Technical background
    ctx.fillStyle = '#0d120f';
    ctx.fillRect(0, 0, width, height);

    // Subtle tactical blueprint grid
    ctx.strokeStyle = 'rgba(74, 96, 82, 0.16)';
    ctx.lineWidth = 1;
    const gridSize = 24;
    for (let x = 0; x < width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Technical crosshairs in corners
    this.drawTechnicalReticle(ctx, 24, 24);
    this.drawTechnicalReticle(ctx, width - 24, 24);
    this.drawTechnicalReticle(ctx, 24, height - 24);
    this.drawTechnicalReticle(ctx, width - 24, height - 24);

    // Watermark weapon info
    const def = WEAPON_REGISTRY[weaponId] ?? WEAPON_REGISTRY.smg;
    ctx.fillStyle = 'rgba(148, 168, 155, 0.12)';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(def.name.toUpperCase(), 36, 36);

    ctx.fillStyle = 'rgba(235, 176, 60, 0.45)';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(`КАЛИБР: ${def.caliber} // СТАНДАРТ ТАРКОВ-СПЕЦНАЗ`, 38, 74);

    // Center point of weapon receiver
    const originX = width * 0.46;
    const originY = height * 0.52;

    // Scale weapon geometry nicely
    const scale = width > 750 ? 1.45 : 1.15;

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);

    const anchors = this.drawWeaponGeometry(ctx, weaponId, attachments);

    ctx.restore();

    // Compute absolute screen coordinates for callouts
    const slotAnchors: GunsmithSlotAnchor[] = [
      {
        slot: 'muzzle',
        label: 'ДУЛЬНЫЙ СРЕЗ',
        x: originX + anchors.muzzle.x * scale,
        y: originY + anchors.muzzle.y * scale,
        calloutX: originX + (anchors.muzzle.x + 40) * scale,
        calloutY: originY + (anchors.muzzle.y - 75) * scale,
      },
      {
        slot: 'optic',
        label: 'ВЕРХНЯЯ ПЛАНКА / ПРИЦЕЛ',
        x: originX + anchors.optic.x * scale,
        y: originY + anchors.optic.y * scale,
        calloutX: originX + (anchors.optic.x - 20) * scale,
        calloutY: originY + (anchors.optic.y - 85) * scale,
      },
      {
        slot: 'grip',
        label: 'ПОДСТВОЛЬНАЯ РУКОЯТЬ',
        x: originX + anchors.grip.x * scale,
        y: originY + anchors.grip.y * scale,
        calloutX: originX + (anchors.grip.x + 10) * scale,
        calloutY: originY + (anchors.grip.y + 70) * scale,
      },
      {
        slot: 'tactical',
        label: 'ЛЦУ / ФОНАРЬ',
        x: originX + anchors.tactical.x * scale,
        y: originY + anchors.tactical.y * scale,
        calloutX: originX + (anchors.tactical.x + 35) * scale,
        calloutY: originY + (anchors.tactical.y - 45) * scale,
      },
      {
        slot: 'magazine',
        label: 'МАГАЗИН',
        x: originX + anchors.magazine.x * scale,
        y: originY + anchors.magazine.y * scale,
        calloutX: originX + (anchors.magazine.x - 35) * scale,
        calloutY: originY + (anchors.magazine.y + 75) * scale,
      },
      {
        slot: 'stock',
        label: 'ПРИКЛАД',
        x: originX + anchors.stock.x * scale,
        y: originY + anchors.stock.y * scale,
        calloutX: originX + (anchors.stock.x - 60) * scale,
        calloutY: originY + (anchors.stock.y - 65) * scale,
      },
    ];

    // Render interactive leader lines & slot callout badges
    this.renderSlotCallouts(ctx, slotAnchors, selectedSlot);

    ctx.restore();
    return slotAnchors;
  }

  private static drawTechnicalReticle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.strokeStyle = 'rgba(94, 168, 123, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x + 8, y);
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  private static drawWeaponGeometry(
    ctx: CanvasRenderingContext2D,
    weaponId: string,
    attachments: WeaponAttachmentSlots,
  ): WeaponProfileAnchors {
    switch (weaponId) {
      case 'carbine':
        return this.drawCarbineAK(ctx, attachments);
      case 'shotgun':
        return this.drawShotgunBastion(ctx, attachments);
      case 'pistol':
        return this.drawPistolGyurza(ctx, attachments);
      case 'sniper':
        return this.drawSniperGhost(ctx, attachments);
      case 'smg':
      default:
        return this.drawSmgVector(ctx, attachments);
    }
  }

  // ==========================================
  // 1. SMG: «Вектор-9» (Kriss Super V archetype)
  // ==========================================
  private static drawSmgVector(
    ctx: CanvasRenderingContext2D,
    att: WeaponAttachmentSlots,
  ): WeaponProfileAnchors {
    const anchors: WeaponProfileAnchors = {
      muzzle: { x: 120, y: -6 },
      optic: { x: 10, y: -26 },
      grip: { x: 62, y: 18 },
      tactical: { x: 78, y: -12 },
      magazine: { x: 14, y: 12 },
      stock: { x: -84, y: -10 },
    };

    // Receiver Drop Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.rect(-80, -22, 160, 48);
    ctx.fill();

    // Receiver & Main Lower Body (Iconic downward slanted V-mechanism)
    ctx.fillStyle = '#222924';
    ctx.strokeStyle = '#3d4b43';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-80, -20);
    ctx.lineTo(84, -20);
    ctx.lineTo(84, -2);
    ctx.lineTo(34, 4);
    ctx.lineTo(24, 38);
    ctx.lineTo(-4, 38);
    ctx.lineTo(4, 4);
    ctx.lineTo(-38, 2);
    ctx.lineTo(-58, 36);
    ctx.lineTo(-76, 34);
    ctx.lineTo(-52, 2);
    ctx.lineTo(-80, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pistol Grip
    ctx.fillStyle = '#181e1a';
    ctx.strokeStyle = '#2d3731';
    ctx.beginPath();
    ctx.moveTo(-38, 2);
    ctx.lineTo(-56, 38);
    ctx.lineTo(-74, 36);
    ctx.lineTo(-52, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trigger Guard & Trigger
    ctx.strokeStyle = '#ebb03c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-34, 10);
    ctx.lineTo(-30, 24);
    ctx.lineTo(-12, 24);
    ctx.lineTo(-8, 10);
    ctx.stroke();

    // Trigger curved blade
    ctx.fillStyle = '#d99b26';
    ctx.beginPath();
    ctx.arc(-22, 14, 3, 0, Math.PI);
    ctx.fill();

    // Ejection port & mechanical bolt track
    ctx.fillStyle = '#141715';
    ctx.fillRect(-22, -14, 28, 8);
    ctx.strokeStyle = '#5a6860';
    ctx.strokeRect(-22, -14, 28, 8);

    // Super-V recoil vector slider channel
    ctx.strokeStyle = 'rgba(235, 176, 60, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(16, 26);
    ctx.stroke();

    // Barrel (from receiver to muzzle)
    ctx.fillStyle = '#1a1f1c';
    ctx.strokeStyle = '#323d37';
    ctx.lineWidth = 1.2;
    ctx.fillRect(84, -9, 36, 6);
    ctx.strokeRect(84, -9, 36, 6);

    // Handguard / Shroud around barrel
    ctx.fillStyle = '#262f2a';
    ctx.fillRect(52, -18, 36, 24);
    ctx.strokeRect(52, -18, 36, 24);

    // Handguard cooling slots
    ctx.fillStyle = '#121614';
    ctx.fillRect(56, -12, 6, 4);
    ctx.fillRect(66, -12, 6, 4);
    ctx.fillRect(76, -12, 6, 4);

    // Top Picatinny Rail teeth
    this.drawPicatinnyRail(ctx, -70, -24, 150, 4);

    // Underbarrel rail for grip
    this.drawPicatinnyRail(ctx, 44, 8, 34, 3);

    // Mount Attachments dynamically
    this.drawMuzzle(ctx, anchors.muzzle.x, anchors.muzzle.y, att.muzzle ?? 'flash_hider', 6);
    this.drawOptic(ctx, anchors.optic.x, anchors.optic.y, att.optic ?? 'iron_sights');
    this.drawGrip(ctx, anchors.grip.x, anchors.grip.y, att.grip ?? 'none');
    this.drawTactical(ctx, anchors.tactical.x, anchors.tactical.y, att.tactical ?? 'laser_pointer');
    this.drawMagazine(ctx, anchors.magazine.x, anchors.magazine.y, att.magazine ?? 'standard', 'curved_smg');
    this.drawStock(ctx, anchors.stock.x, anchors.stock.y, att.stock ?? 'tactical_buffer', 'compact');

    return anchors;
  }

  // ==========================================
  // 2. CARBINE: «АК-Сектор» (AK-12 / Kalashnikov)
  // ==========================================
  private static drawCarbineAK(
    ctx: CanvasRenderingContext2D,
    att: WeaponAttachmentSlots,
  ): WeaponProfileAnchors {
    const anchors: WeaponProfileAnchors = {
      muzzle: { x: 174, y: -4 },
      optic: { x: -10, y: -22 },
      grip: { x: 92, y: 16 },
      tactical: { x: 124, y: -10 },
      magazine: { x: 26, y: 14 },
      stock: { x: -88, y: -4 },
    };

    // Stamped Receiver
    ctx.fillStyle = '#1e2420';
    ctx.strokeStyle = '#39463e';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-84, -18, 120, 26);
    ctx.strokeRect(-84, -18, 120, 26);

    // Receiver cover ribbing (AK ribbed dust cover)
    ctx.strokeStyle = '#2c3730';
    ctx.lineWidth = 1;
    for (let rx = -74; rx < 24; rx += 14) {
      ctx.beginPath();
      ctx.moveTo(rx, -18);
      ctx.lineTo(rx, -6);
      ctx.stroke();
    }

    // Fire selector lever (in semi/auto position)
    ctx.strokeStyle = '#8fa195';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-52, -6);
    ctx.lineTo(-24, 0);
    ctx.stroke();

    // Pistol Grip
    ctx.fillStyle = '#171c19';
    ctx.strokeStyle = '#2b352f';
    ctx.beginPath();
    ctx.moveTo(-58, 8);
    ctx.lineTo(-76, 44);
    ctx.lineTo(-94, 40);
    ctx.lineTo(-72, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trigger Guard & Trigger
    ctx.strokeStyle = '#8fa195';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-54, 10);
    ctx.lineTo(-48, 26);
    ctx.lineTo(-28, 26);
    ctx.lineTo(-22, 10);
    ctx.stroke();

    ctx.fillStyle = '#ebb03c';
    ctx.beginPath();
    ctx.arc(-40, 16, 2.5, 0, Math.PI);
    ctx.fill();

    // Gas Tube & Upper Handguard
    ctx.fillStyle = '#28322c';
    ctx.strokeStyle = '#3f4e45';
    ctx.fillRect(36, -16, 86, 10);
    ctx.strokeRect(36, -16, 86, 10);

    // Lower Handguard (tactical rail)
    ctx.fillStyle = '#222924';
    ctx.fillRect(36, -6, 90, 14);
    ctx.strokeRect(36, -6, 90, 14);

    // Gas Block & Front Sight Base
    ctx.fillStyle = '#191f1b';
    ctx.fillRect(122, -18, 14, 22);
    ctx.strokeRect(122, -18, 14, 22);

    // Exposed Barrel forward
    ctx.fillStyle = '#141816';
    ctx.fillRect(136, -7, 38, 6);
    ctx.strokeRect(136, -7, 38, 6);

    // Top Picatinny Rail along receiver & gas tube
    this.drawPicatinnyRail(ctx, -70, -22, 185, 4);

    // Underbarrel Picatinny Rail
    this.drawPicatinnyRail(ctx, 48, 8, 70, 3);

    // Mount Attachments
    this.drawMuzzle(ctx, anchors.muzzle.x, anchors.muzzle.y, att.muzzle ?? 'compensator', 6);
    this.drawOptic(ctx, anchors.optic.x, anchors.optic.y, att.optic ?? 'reflex');
    this.drawGrip(ctx, anchors.grip.x, anchors.grip.y, att.grip ?? 'foregrip_vertical');
    this.drawTactical(ctx, anchors.tactical.x, anchors.tactical.y, att.tactical ?? 'none');
    this.drawMagazine(ctx, anchors.magazine.x, anchors.magazine.y, att.magazine ?? 'standard', 'ak_banana');
    this.drawStock(ctx, anchors.stock.x, anchors.stock.y, att.stock ?? 'standard', 'ak_stock');

    return anchors;
  }

  // ==========================================
  // 3. SHOTGUN: «Бастион-12» (12-Gauge Tactical)
  // ==========================================
  private static drawShotgunBastion(
    ctx: CanvasRenderingContext2D,
    att: WeaponAttachmentSlots,
  ): WeaponProfileAnchors {
    const anchors: WeaponProfileAnchors = {
      muzzle: { x: 168, y: -8 },
      optic: { x: -8, y: -24 },
      grip: { x: 74, y: 16 },
      tactical: { x: 122, y: -2 },
      magazine: { x: 28, y: 12 },
      stock: { x: -86, y: -6 },
    };

    // Heavy Receiver Box
    ctx.fillStyle = '#212723';
    ctx.strokeStyle = '#3e4a42';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-82, -20, 114, 28);
    ctx.strokeRect(-82, -20, 114, 28);

    // Large 12-gauge ejection port
    ctx.fillStyle = '#0f1210';
    ctx.fillRect(-24, -14, 36, 12);
    ctx.strokeStyle = '#ebb03c';
    ctx.lineWidth = 1;
    ctx.strokeRect(-24, -14, 36, 12);

    // Pistol Grip
    ctx.fillStyle = '#181e1a';
    ctx.strokeStyle = '#2d3731';
    ctx.beginPath();
    ctx.moveTo(-54, 8);
    ctx.lineTo(-72, 42);
    ctx.lineTo(-90, 38);
    ctx.lineTo(-68, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trigger Guard & Trigger
    ctx.strokeStyle = '#8fa195';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-50, 10);
    ctx.lineTo(-44, 26);
    ctx.lineTo(-24, 26);
    ctx.lineTo(-18, 10);
    ctx.stroke();

    ctx.fillStyle = '#ebb03c';
    ctx.beginPath();
    ctx.arc(-36, 16, 2.5, 0, Math.PI);
    ctx.fill();

    // Heavy 12ga Barrel (top tube)
    ctx.fillStyle = '#161a18';
    ctx.fillRect(32, -13, 136, 10);
    ctx.strokeStyle = '#38423c';
    ctx.strokeRect(32, -13, 136, 10);

    // Underbarrel Tubular Magazine (bottom tube)
    ctx.fillStyle = '#1e2420';
    ctx.fillRect(32, -2, 124, 9);
    ctx.strokeStyle = '#38423c';
    ctx.strokeRect(32, -2, 124, 9);

    // Magazine tube clamp bracket
    ctx.fillStyle = '#2d3832';
    ctx.fillRect(138, -14, 8, 22);

    // Vented Heat Shield over barrel
    ctx.strokeStyle = 'rgba(148, 168, 155, 0.45)';
    ctx.lineWidth = 1;
    for (let hx = 42; hx < 120; hx += 10) {
      ctx.strokeRect(hx, -16, 6, 2);
    }

    // Forend pump slider / handguard
    ctx.fillStyle = '#2b352f';
    ctx.fillRect(52, 2, 44, 12);
    ctx.strokeStyle = '#4b5b52';
    ctx.strokeRect(52, 2, 44, 12);

    // Top Rail
    this.drawPicatinnyRail(ctx, -70, -24, 100, 4);

    // Underbarrel Rail
    this.drawPicatinnyRail(ctx, 50, 12, 48, 3);

    // Mount Attachments
    this.drawMuzzle(ctx, anchors.muzzle.x, anchors.muzzle.y, att.muzzle ?? 'none', 10);
    this.drawOptic(ctx, anchors.optic.x, anchors.optic.y, att.optic ?? 'iron_sights');
    this.drawGrip(ctx, anchors.grip.x, anchors.grip.y, att.grip ?? 'none');
    this.drawTactical(ctx, anchors.tactical.x, anchors.tactical.y, att.tactical ?? 'flashlight');
    this.drawMagazine(ctx, anchors.magazine.x, anchors.magazine.y, att.magazine ?? 'standard', 'shotgun_box');
    this.drawStock(ctx, anchors.stock.x, anchors.stock.y, att.stock ?? 'none', 'shotgun_stock');

    return anchors;
  }

  // ==========================================
  // 4. PISTOL: «Гюрза-9» (SR-1M Gyurza 9x21)
  // ==========================================
  private static drawPistolGyurza(
    ctx: CanvasRenderingContext2D,
    att: WeaponAttachmentSlots,
  ): WeaponProfileAnchors {
    const anchors: WeaponProfileAnchors = {
      muzzle: { x: 74, y: -10 },
      optic: { x: -8, y: -22 },
      grip: { x: 34, y: 14 },
      tactical: { x: 44, y: -2 },
      magazine: { x: -28, y: 24 },
      stock: { x: -54, y: -4 },
    };

    // Polymer Frame
    ctx.fillStyle = '#1c221e';
    ctx.strokeStyle = '#323c36';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-52, -12);
    ctx.lineTo(54, -12);
    ctx.lineTo(54, -2);
    ctx.lineTo(24, 0);
    ctx.lineTo(12, 10);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-30, 44);
    ctx.lineTo(-52, 42);
    ctx.lineTo(-44, 2);
    ctx.lineTo(-52, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Slide (steel top)
    ctx.fillStyle = '#27312b';
    ctx.strokeStyle = '#4a5b51';
    ctx.fillRect(-54, -22, 116, 12);
    ctx.strokeRect(-54, -22, 116, 12);

    // Slide serrations (front and rear)
    ctx.strokeStyle = '#1a201c';
    ctx.lineWidth = 1.5;
    for (let sx = -48; sx < -32; sx += 4) {
      ctx.beginPath();
      ctx.moveTo(sx, -21);
      ctx.lineTo(sx, -11);
      ctx.stroke();
    }
    for (let sx = 36; sx < 52; sx += 4) {
      ctx.beginPath();
      ctx.moveTo(sx, -21);
      ctx.lineTo(sx, -11);
      ctx.stroke();
    }

    // Bare barrel tip protruding from slide
    ctx.fillStyle = '#151917';
    ctx.fillRect(62, -18, 12, 6);
    ctx.strokeRect(62, -18, 12, 6);

    // Trigger Guard & Trigger
    ctx.strokeStyle = '#8fa195';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-28, 4);
    ctx.lineTo(-24, 20);
    ctx.lineTo(-6, 20);
    ctx.lineTo(-2, 4);
    ctx.stroke();

    ctx.fillStyle = '#ebb03c';
    ctx.beginPath();
    ctx.arc(-16, 10, 2, 0, Math.PI);
    ctx.fill();

    // Underbarrel accessory rail (for laser / light)
    this.drawPicatinnyRail(ctx, 16, -2, 36, 3);

    // Mount Attachments
    this.drawMuzzle(ctx, anchors.muzzle.x, anchors.muzzle.y, att.muzzle ?? 'suppressor', 6);
    this.drawOptic(ctx, anchors.optic.x, anchors.optic.y, att.optic ?? 'iron_sights');
    this.drawGrip(ctx, anchors.grip.x, anchors.grip.y, att.grip ?? 'none');
    this.drawTactical(ctx, anchors.tactical.x, anchors.tactical.y, att.tactical ?? 'laser_pointer');
    this.drawMagazine(ctx, anchors.magazine.x, anchors.magazine.y, att.magazine ?? 'standard', 'pistol_stick');
    this.drawStock(ctx, anchors.stock.x, anchors.stock.y, att.stock ?? 'none', 'pistol_stock');

    return anchors;
  }

  // ==========================================
  // 5. SNIPER: «СВ-Призрак» (7.62x54R Precision Rifle)
  // ==========================================
  private static drawSniperGhost(
    ctx: CanvasRenderingContext2D,
    att: WeaponAttachmentSlots,
  ): WeaponProfileAnchors {
    const anchors: WeaponProfileAnchors = {
      muzzle: { x: 218, y: -4 },
      optic: { x: -6, y: -24 },
      grip: { x: 104, y: 14 },
      tactical: { x: 146, y: -8 },
      magazine: { x: 18, y: 16 },
      stock: { x: -94, y: -2 },
    };

    // Heavy Stamped & Milled Receiver
    ctx.fillStyle = '#1e2420';
    ctx.strokeStyle = '#39463e';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-92, -18, 124, 24);
    ctx.strokeRect(-92, -18, 124, 24);

    // Bolt Carrier & Charging Handle
    ctx.fillStyle = '#0f1210';
    ctx.fillRect(-28, -14, 24, 8);
    ctx.strokeStyle = '#c5a059';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-18, -10);
    ctx.lineTo(-12, -22);
    ctx.stroke();
    ctx.fillStyle = '#c5a059';
    ctx.beginPath();
    ctx.arc(-12, -22, 3, 0, Math.PI * 2);
    ctx.fill();

    // Ergonomic Sniper Grip
    ctx.fillStyle = '#171c19';
    ctx.strokeStyle = '#2b352f';
    ctx.beginPath();
    ctx.moveTo(-64, 6);
    ctx.lineTo(-84, 44);
    ctx.lineTo(-102, 40);
    ctx.lineTo(-78, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trigger Guard & Trigger
    ctx.strokeStyle = '#8fa195';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-58, 8);
    ctx.lineTo(-52, 24);
    ctx.lineTo(-32, 24);
    ctx.lineTo(-26, 8);
    ctx.stroke();

    ctx.fillStyle = '#ebb03c';
    ctx.beginPath();
    ctx.arc(-44, 15, 2.5, 0, Math.PI);
    ctx.fill();

    // Long Heavy Fluted Match Barrel
    ctx.fillStyle = '#141816';
    ctx.fillRect(32, -8, 186, 7);
    ctx.strokeStyle = '#38423c';
    ctx.strokeRect(32, -8, 186, 7);

    // Barrel flutes
    ctx.strokeStyle = 'rgba(74, 96, 82, 0.4)';
    ctx.lineWidth = 1;
    for (let fx = 56; fx < 190; fx += 16) {
      ctx.beginPath();
      ctx.moveTo(fx, -6);
      ctx.lineTo(fx + 10, -6);
      ctx.stroke();
    }

    // Extended Carbon Handguard
    ctx.fillStyle = '#26302a';
    ctx.strokeStyle = '#43544a';
    ctx.fillRect(32, -14, 104, 18);
    ctx.strokeRect(32, -14, 104, 18);

    // Handguard M-LOK slots
    ctx.fillStyle = '#121614';
    ctx.fillRect(48, -10, 14, 4);
    ctx.fillRect(72, -10, 14, 4);
    ctx.fillRect(96, -10, 14, 4);

    // Full Length Top Rail for optics
    this.drawPicatinnyRail(ctx, -80, -22, 175, 4);

    // Underbarrel bipod/grip rail
    this.drawPicatinnyRail(ctx, 70, 6, 60, 3);

    // Mount Attachments
    this.drawMuzzle(ctx, anchors.muzzle.x, anchors.muzzle.y, att.muzzle ?? 'suppressor', 7);
    this.drawOptic(ctx, anchors.optic.x, anchors.optic.y, att.optic ?? 'scope4x');
    this.drawGrip(ctx, anchors.grip.x, anchors.grip.y, att.grip ?? 'foregrip_angled');
    this.drawTactical(ctx, anchors.tactical.x, anchors.tactical.y, att.tactical ?? 'none');
    this.drawMagazine(ctx, anchors.magazine.x, anchors.magazine.y, att.magazine ?? 'standard', 'sv_box');
    this.drawStock(ctx, anchors.stock.x, anchors.stock.y, att.stock ?? 'standard', 'sniper_stock');

    return anchors;
  }

  // ==========================================
  // ATTACHMENT PART RENDERERS (Tarkov modular parts)
  // ==========================================

  private static drawPicatinnyRail(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    length: number,
    height: number,
  ): void {
    ctx.fillStyle = '#191f1c';
    ctx.fillRect(x, y, length, height);
    ctx.strokeStyle = '#3d4b43';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, length, height);

    // Rail teeth notches
    ctx.fillStyle = '#101412';
    for (let rx = x + 3; rx < x + length - 4; rx += 7) {
      ctx.fillRect(rx, y, 3, height);
    }
  }

  // 1. Muzzle Device
  private static drawMuzzle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    muzzle: MuzzleAttachment,
    barrelDia: number,
  ): void {
    const halfDia = barrelDia * 0.5;

    if (muzzle === 'none') {
      // "Голый ствол" - bare threaded muzzle
      ctx.fillStyle = '#8fa195';
      ctx.fillRect(x, y - halfDia + 0.5, 9, barrelDia - 1);
      // Thread grooves
      ctx.strokeStyle = '#121614';
      ctx.lineWidth = 1;
      for (let tx = x + 1; tx < x + 8; tx += 2) {
        ctx.beginPath();
        ctx.moveTo(tx, y - halfDia);
        ctx.lineTo(tx, y + halfDia);
        ctx.stroke();
      }
      return;
    }

    if (muzzle === 'flash_hider') {
      // Slotted birdcage flash hider
      ctx.fillStyle = '#2b3630';
      ctx.strokeStyle = '#4e6155';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x, y - halfDia - 2, 22, barrelDia + 4);
      ctx.strokeRect(x, y - halfDia - 2, 22, barrelDia + 4);

      // Gas venting slots
      ctx.fillStyle = '#101412';
      ctx.fillRect(x + 5, y - halfDia - 1, 12, 2);
      ctx.fillRect(x + 5, y + halfDia - 1, 12, 2);
    } else if (muzzle === 'compensator') {
      // Heavy dual-port compensator ДТК-2
      ctx.fillStyle = '#222b26';
      ctx.strokeStyle = '#5a7062';
      ctx.lineWidth = 1.4;
      ctx.fillRect(x, y - halfDia - 4, 28, barrelDia + 8);
      ctx.strokeRect(x, y - halfDia - 4, 28, barrelDia + 8);

      // Baffle expansion chambers
      ctx.fillStyle = '#0f1411';
      ctx.fillRect(x + 6, y - halfDia - 3, 6, barrelDia + 6);
      ctx.fillRect(x + 16, y - halfDia - 3, 6, barrelDia + 6);
    } else if (muzzle === 'suppressor') {
      // Tactical suppressor «Скат-Т»
      ctx.fillStyle = '#18201b';
      ctx.strokeStyle = '#3e4d44';
      ctx.lineWidth = 1.4;
      const suppLen = 64;
      const suppDia = barrelDia + 14;
      const halfSupp = suppDia * 0.5;
      ctx.fillRect(x, y - halfSupp, suppLen, suppDia);
      ctx.strokeRect(x, y - halfSupp, suppLen, suppDia);

      // Ribbed body knurling & collar
      ctx.fillStyle = '#26332b';
      ctx.fillRect(x + 2, y - halfSupp, 8, suppDia);
      ctx.fillRect(x + suppLen - 6, y - halfSupp, 4, suppDia);

      // Textured flutes on suppressor
      ctx.strokeStyle = '#121814';
      ctx.lineWidth = 1;
      for (let sx = x + 14; sx < x + suppLen - 10; sx += 8) {
        ctx.beginPath();
        ctx.moveTo(sx, y - halfSupp + 2);
        ctx.lineTo(sx, y + halfSupp - 2);
        ctx.stroke();
      }

      // End cap exit hole
      ctx.fillStyle = '#0a0d0b';
      ctx.fillRect(x + suppLen - 2, y - 2.5, 2, 5);
    }
  }

  // 2. Optics
  private static drawOptic(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    optic: OpticAttachment,
  ): void {
    if (optic === 'none') {
      // Bare Picatinny rail - no sight mounted
      return;
    }

    if (optic === 'iron_sights') {
      // Steel front and rear post
      ctx.fillStyle = '#4a5b51';
      ctx.strokeStyle = '#8fa195';
      ctx.lineWidth = 1.2;
      // Rear notch
      ctx.fillRect(x - 24, y - 10, 8, 10);
      ctx.strokeRect(x - 24, y - 10, 8, 10);
      // Front post
      ctx.fillRect(x + 60, y - 12, 6, 12);
      ctx.strokeRect(x + 60, y - 12, 6, 12);
      ctx.fillStyle = '#ebb03c';
      ctx.beginPath();
      ctx.arc(x + 63, y - 12, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (optic === 'reflex') {
      // Holographic/Reflex sight «Кобра-М»
      // Riser clamp
      ctx.fillStyle = '#1b221d';
      ctx.fillRect(x - 14, y - 4, 32, 4);

      // Sight hood / frame
      ctx.fillStyle = '#252f28';
      ctx.strokeStyle = '#4b5d51';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 4);
      ctx.lineTo(x - 16, y - 24);
      ctx.lineTo(x + 20, y - 24);
      ctx.lineTo(x + 16, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tinted lens glass
      ctx.fillStyle = 'rgba(92, 184, 219, 0.45)';
      ctx.fillRect(x - 10, y - 22, 24, 16);

      // Glowing reticle dot inside lens
      ctx.fillStyle = '#ebb03c';
      ctx.beginPath();
      ctx.arc(x + 2, y - 14, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 176, 60, 0.4)';
      ctx.beginPath();
      ctx.arc(x + 2, y - 14, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (optic === 'scope4x') {
      // Precision 3.5x sniper scope tube «Призрак»
      // Dual mounting rings clamped to rail
      ctx.fillStyle = '#171d19';
      ctx.fillRect(x - 24, y - 6, 10, 6);
      ctx.fillRect(x + 18, y - 6, 10, 6);

      // Central scope tube
      ctx.fillStyle = '#202823';
      ctx.strokeStyle = '#43544a';
      ctx.lineWidth = 1.4;
      ctx.fillRect(x - 38, y - 19, 90, 11);
      ctx.strokeRect(x - 38, y - 19, 90, 11);

      // Rear ocular bell (eyepiece)
      ctx.fillStyle = '#181f1b';
      ctx.fillRect(x - 48, y - 22, 12, 17);
      ctx.strokeRect(x - 48, y - 22, 12, 17);

      // Rubber eyecup
      ctx.fillStyle = '#0d110f';
      ctx.fillRect(x - 54, y - 24, 6, 21);

      // Front objective bell
      ctx.fillStyle = '#28332c';
      ctx.fillRect(x + 48, y - 24, 24, 21);
      ctx.strokeRect(x + 48, y - 24, 24, 21);

      // Objective coated lens
      ctx.fillStyle = 'rgba(224, 99, 84, 0.65)';
      ctx.fillRect(x + 70, y - 22, 3, 17);

      // Elevation & windage adjustment turrets
      ctx.fillStyle = '#c5a059';
      ctx.fillRect(x - 4, y - 26, 8, 7);
      ctx.strokeRect(x - 4, y - 26, 8, 7);
    }
  }

  // 3. Foregrip
  private static drawGrip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    grip: GripAttachment,
  ): void {
    if (grip === 'none') {
      // Bare handguard - no foregrip
      return;
    }

    if (grip === 'foregrip_vertical') {
      // Heavy machined vertical grip РК-2
      // Picatinny clamp
      ctx.fillStyle = '#18201b';
      ctx.fillRect(x - 8, y - 2, 18, 4);

      // Main cylindrical vertical grip body
      ctx.fillStyle = '#252f28';
      ctx.strokeStyle = '#46564b';
      ctx.lineWidth = 1.3;
      ctx.fillRect(x - 6, y + 2, 14, 38);
      ctx.strokeRect(x - 6, y + 2, 14, 38);

      // Finger grooves / ribbed texture
      ctx.strokeStyle = '#151a17';
      ctx.lineWidth = 1.2;
      for (let gy = y + 8; gy < y + 36; gy += 6) {
        ctx.beginPath();
        ctx.moveTo(x - 5, gy);
        ctx.lineTo(x + 7, gy);
        ctx.stroke();
      }

      // Bottom screw cap
      ctx.fillStyle = '#8fa195';
      ctx.fillRect(x - 4, y + 40, 10, 3);
    } else if (grip === 'foregrip_angled') {
      // Ergonomic angled grip AFG-2
      ctx.fillStyle = '#242e27';
      ctx.strokeStyle = '#445549';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 14, y);
      ctx.lineTo(x + 28, y);
      ctx.lineTo(x + 28, y + 8);
      ctx.lineTo(x + 4, y + 26);
      ctx.lineTo(x - 10, y + 26);
      ctx.lineTo(x - 14, y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front finger rest hook
      ctx.fillStyle = '#161c18';
      ctx.fillRect(x + 24, y + 8, 5, 8);
    }
  }

  // 4. Tactical Module (Laser / Flashlight)
  private static drawTactical(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tactical: TacticalAttachment,
  ): void {
    if (tactical === 'none') {
      return;
    }

    if (tactical === 'laser_pointer') {
      // Tactical laser box «Перст-4»
      ctx.fillStyle = '#1b221d';
      ctx.strokeStyle = '#4c5e52';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x - 4, y - 6, 26, 12);
      ctx.strokeRect(x - 4, y - 6, 26, 12);

      // Emitter diode front
      ctx.fillStyle = '#ebb03c';
      ctx.fillRect(x + 22, y - 3, 3, 6);

      // Subtle preview laser line extending forward
      ctx.strokeStyle = 'rgba(235, 176, 60, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 25, y);
      ctx.lineTo(x + 120, y);
      ctx.stroke();
    } else if (tactical === 'flashlight') {
      // Weapon light «Клещ-2П»
      ctx.fillStyle = '#1f2822';
      ctx.strokeStyle = '#485a4e';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x - 6, y - 7, 28, 14);
      ctx.strokeRect(x - 6, y - 7, 28, 14);

      // Light bezel & reflector
      ctx.fillStyle = '#e8f0eb';
      ctx.fillRect(x + 22, y - 6, 4, 12);

      // Soft light beam preview
      const grad = ctx.createLinearGradient(x + 26, y, x + 130, y);
      grad.addColorStop(0, 'rgba(255, 255, 220, 0.35)');
      grad.addColorStop(1, 'rgba(255, 255, 220, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x + 26, y - 3);
      ctx.lineTo(x + 130, y - 30);
      ctx.lineTo(x + 130, y + 30);
      ctx.lineTo(x + 26, y + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 5. Magazine
  private static drawMagazine(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    mag: MagazineAttachment,
    style: 'curved_smg' | 'ak_banana' | 'shotgun_box' | 'pistol_stick' | 'sv_box',
  ): void {
    ctx.lineWidth = 1.3;

    if (mag === 'drum') {
      // High-capacity Drum Magazine «Улитка»
      ctx.fillStyle = '#181e1a';
      ctx.strokeStyle = '#3e4d44';
      ctx.beginPath();
      ctx.arc(x, y + 26, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Drum ribs & central spindle
      ctx.fillStyle = '#28342d';
      ctx.beginPath();
      ctx.arc(x, y + 26, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5a7062';
      ctx.stroke();
      return;
    }

    const isExtended = mag === 'extended';
    const extraLen = isExtended ? 18 : 0;

    ctx.fillStyle = isExtended ? '#222b25' : '#1c221e';
    ctx.strokeStyle = isExtended ? '#ebb03c' : '#3c4a41';

    if (style === 'ak_banana') {
      // Iconic curved banana mag
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x + 12, y);
      ctx.lineTo(x + 18, y + 36 + extraLen);
      ctx.lineTo(x - 4, y + 40 + extraLen);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (style === 'curved_smg') {
      // Straight-angled stick mag
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x + 4, y + 34 + extraLen);
      ctx.lineTo(x - 10, y + 34 + extraLen);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (style === 'pistol_stick') {
      // Pistol magazine protruding from grip
      ctx.fillRect(x - 8, y, 16, 18 + extraLen);
      ctx.strokeRect(x - 8, y, 16, 18 + extraLen);
      // Floorplate
      ctx.fillStyle = '#2b362f';
      ctx.fillRect(x - 10, y + 18 + extraLen, 20, 4);
    } else {
      // Box magazine (shotgun / sniper)
      ctx.fillRect(x - 10, y, 22, 28 + extraLen);
      ctx.strokeRect(x - 10, y, 22, 28 + extraLen);
      // Horizontal ribbing
      ctx.strokeStyle = '#121614';
      ctx.lineWidth = 1;
      for (let my = y + 6; my < y + 24 + extraLen; my += 6) {
        ctx.beginPath();
        ctx.moveTo(x - 9, my);
        ctx.lineTo(x + 11, my);
        ctx.stroke();
      }
    }
  }

  // 6. Stock
  private static drawStock(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    stock: StockAttachment,
    weaponCategory: 'compact' | 'ak_stock' | 'shotgun_stock' | 'pistol_stock' | 'sniper_stock',
  ): void {
    if (stock === 'none') {
      // "Снятый приклад" - bare receiver plug / buffer tube cap
      ctx.fillStyle = '#141816';
      ctx.strokeStyle = '#2b352f';
      ctx.lineWidth = 1.2;
      ctx.fillRect(x, y - 6, 8, 14);
      ctx.strokeRect(x, y - 6, 8, 14);
      return;
    }

    if (stock === 'standard') {
      // Factory standard stock
      ctx.fillStyle = '#1d2420';
      ctx.strokeStyle = '#3d4b43';
      ctx.lineWidth = 1.3;

      if (weaponCategory === 'ak_stock') {
        // Classic AK skeleton folding stock
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x - 62, y - 10);
        ctx.lineTo(x - 68, y + 24);
        ctx.lineTo(x - 56, y + 20);
        ctx.lineTo(x - 10, y + 4);
        ctx.lineTo(x, y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (weaponCategory === 'sniper_stock') {
        // Full precision stock with adjustable cheek rest
        ctx.beginPath();
        ctx.moveTo(x, y - 8);
        ctx.lineTo(x - 74, y - 12);
        ctx.lineTo(x - 82, y + 28);
        ctx.lineTo(x - 68, y + 30);
        ctx.lineTo(x - 30, y + 14);
        ctx.lineTo(x, y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Adjustable cheek riser pad
        ctx.fillStyle = '#2e3b33';
        ctx.fillRect(x - 52, y - 20, 32, 8);
        ctx.strokeStyle = '#8fa195';
        ctx.strokeRect(x - 52, y - 20, 32, 8);
      } else {
        // Compact folding stock
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x - 50, y - 8);
        ctx.lineTo(x - 56, y + 18);
        ctx.lineTo(x - 46, y + 16);
        ctx.lineTo(x, y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (stock === 'tactical_buffer') {
      // Collapsible tactical CTR stock on buffer tube
      // Cylindrical buffer tube
      ctx.fillStyle = '#2d3831';
      ctx.fillRect(x - 38, y - 4, 38, 8);
      ctx.strokeStyle = '#4e6155';
      ctx.strokeRect(x - 38, y - 4, 38, 8);

      // Polymer CTR stock sliding assembly
      ctx.fillStyle = '#212a24';
      ctx.strokeStyle = '#5a7061';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 24, y - 8);
      ctx.lineTo(x - 70, y - 12);
      ctx.lineTo(x - 78, y + 26);
      ctx.lineTo(x - 66, y + 26);
      ctx.lineTo(x - 48, y + 4);
      ctx.lineTo(x - 20, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Thick rubber buttpad
      ctx.fillStyle = '#0f1411';
      ctx.fillRect(x - 84, y - 14, 7, 42);

      // Quick-adjust friction latch
      ctx.fillStyle = '#ebb03c';
      ctx.fillRect(x - 48, y + 6, 8, 4);
    }
  }

  // ==========================================
  // CALLOUT LABELS & LEADER LINES
  // ==========================================
  private static renderSlotCallouts(
    ctx: CanvasRenderingContext2D,
    anchors: GunsmithSlotAnchor[],
    selectedSlot: keyof WeaponAttachmentSlots | null,
  ): void {
    for (const a of anchors) {
      const isSelected = selectedSlot === a.slot;
      const accentColor = isSelected ? '#ebb03c' : 'rgba(148, 168, 155, 0.75)';
      const circleFill = isSelected ? '#ebb03c' : '#1e2621';

      // Leader line connecting callout card to mounting anchor
      ctx.strokeStyle = isSelected ? '#ebb03c' : 'rgba(94, 168, 123, 0.35)';
      ctx.lineWidth = isSelected ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.calloutX, a.calloutY);
      ctx.stroke();

      // Glowing dot at mounting point
      ctx.fillStyle = circleFill;
      ctx.beginPath();
      ctx.arc(a.x, a.y, isSelected ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Callout label badge
      ctx.fillStyle = isSelected ? 'rgba(235, 176, 60, 0.15)' : 'rgba(17, 24, 20, 0.88)';
      ctx.strokeStyle = isSelected ? '#ebb03c' : 'rgba(74, 96, 82, 0.6)';
      ctx.lineWidth = isSelected ? 1.5 : 1;

      const padX = 8;
      const padY = 4;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const textWidth = ctx.measureText(a.label).width;
      const boxW = textWidth + padX * 2;
      const boxH = 20;
      const boxX = a.calloutX - (a.calloutX > a.x ? 0 : boxW);
      const boxY = a.calloutY - boxH * 0.5;

      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      ctx.fillStyle = isSelected ? '#ebb03c' : '#c8d6cb';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(a.label, boxX + padX, a.calloutY);
    }
  }
}
