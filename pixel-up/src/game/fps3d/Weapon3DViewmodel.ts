import * as THREE from 'three';
import { WeaponInstanceState } from '../weapons/WeaponSystem';
import { WeaponAttachmentSlots } from '../weapons/WeaponTypes';

export class Weapon3DViewmodel {
  public readonly root = new THREE.Group();
  private readonly weaponGroup = new THREE.Group();
  private readonly muzzleFlashMesh: THREE.Mesh;
  private readonly muzzleLight: THREE.PointLight;
  private readonly laserBeamMesh: THREE.Mesh;

  private currentWeaponKey = '';
  private currentSig = '';
  private recoilZ = 0;
  private recoilPitch = 0;
  private flashTimer = 0;
  private bobPhase = 0;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.root.add(this.weaponGroup);

    const flashGeo = new THREE.OctahedronGeometry(0.055, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd068,
      transparent: true,
      opacity: 0.9,
    });
    this.disposables.push(flashGeo, flashMat);
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlashMesh.visible = false;
    this.weaponGroup.add(this.muzzleFlashMesh);

    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 5);
    this.weaponGroup.add(this.muzzleLight);

    const laserGeo = new THREE.CylinderGeometry(0.002, 0.002, 16, 6);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, -8);
    const laserMat = new THREE.MeshBasicMaterial({
      color: 0xff3030,
      transparent: true,
      opacity: 0.5,
    });
    this.disposables.push(laserGeo, laserMat);
    this.laserBeamMesh = new THREE.Mesh(laserGeo, laserMat);
    this.laserBeamMesh.visible = false;
    this.weaponGroup.add(this.laserBeamMesh);
  }

  public triggerShot(isSuppressed: boolean): void {
    this.recoilZ = isSuppressed ? 0.032 : 0.055;
    this.recoilPitch = isSuppressed ? 0.045 : 0.085;
    this.flashTimer = isSuppressed ? 0.025 : 0.05;
    this.muzzleFlashMesh.scale.setScalar(isSuppressed ? 0.45 : 1.0);
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;
  }

  public update(params: {
    dt: number;
    weapon: WeaponInstanceState;
    adsAlpha: number;
    isMoving: boolean;
    isSprinting: boolean;
    isReloading: boolean;
    reloadProgress: number;
    isUnjamming: boolean;
    hasLaser: boolean;
  }): void {
    const {
      dt,
      weapon,
      adsAlpha,
      isMoving,
      isSprinting,
      isReloading,
      reloadProgress,
      isUnjamming,
      hasLaser,
    } = params;

    const sig = `${weapon.definitionId}|${weapon.attachments.muzzle}|${weapon.attachments.optic}|${weapon.attachments.tactical}|${weapon.attachments.magazine}`;
    if (sig !== this.currentSig) {
      this.currentSig = sig;
      this.currentWeaponKey = weapon.definitionId;
      this.rebuildWeaponMesh(weapon.definitionId, weapon.attachments);
    }

    // Recoil & flash decay
    this.recoilZ = THREE.MathUtils.damp(this.recoilZ, 0, 16, dt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      this.muzzleFlashMesh.visible = true;
      this.muzzleLight.intensity = 3.2;
    } else {
      this.muzzleFlashMesh.visible = false;
      this.muzzleLight.intensity = 0;
    }

    this.laserBeamMesh.visible = hasLaser && !isReloading;

    // Walk / sprint bobbing
    if (isMoving) {
      this.bobPhase += dt * (isSprinting ? 13 : 8.5);
    } else {
      this.bobPhase += dt * 1.4;
    }
    const bobAmp = isMoving ? (isSprinting ? 0.018 : 0.008) * (1 - adsAlpha * 0.75) : 0.0015;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * bobAmp * 1.2;

    // Hip vs ADS positioning
    const hipX = this.currentWeaponKey === 'pistol' ? 0.19 : 0.23;
    const hipY = -0.21;
    const hipZ = -0.42;

    const adsX = 0.0;
    const adsY = this.currentWeaponKey === 'pistol' ? -0.135 : -0.142;
    const adsZ = -0.32;

    let targetX = THREE.MathUtils.lerp(hipX, adsX, adsAlpha) + bobX;
    let targetY = THREE.MathUtils.lerp(hipY, adsY, adsAlpha) - bobY;
    let targetZ = THREE.MathUtils.lerp(hipZ, adsZ, adsAlpha) + this.recoilZ;

    let rotX = this.recoilPitch;
    let rotY = isSprinting && adsAlpha < 0.2 ? 0.38 : 0;
    let rotZ = 0;

    if (isReloading) {
      const dip = Math.sin(Math.min(1, reloadProgress) * Math.PI);
      targetY -= dip * 0.14;
      rotX -= dip * 0.45;
      rotZ += dip * 0.28;
    } else if (isUnjamming) {
      rotZ = Math.sin(this.bobPhase * 3.5) * 0.18;
      rotY = 0.25;
    }

    this.weaponGroup.position.set(targetX, targetY, targetZ);
    this.weaponGroup.rotation.set(rotX, rotY, rotZ);
  }

  private rebuildWeaponMesh(weaponId: string, attachments: WeaponAttachmentSlots): void {
    // Remove previous meshes (except flash, light, laser)
    for (let i = this.weaponGroup.children.length - 1; i >= 0; i--) {
      const child = this.weaponGroup.children[i];
      if (
        child !== this.muzzleFlashMesh &&
        child !== this.muzzleLight &&
        child !== this.laserBeamMesh
      ) {
        this.weaponGroup.remove(child);
      }
    }

    const metalDark = new THREE.MeshStandardMaterial({ color: 0x222629, metalness: 0.78, roughness: 0.36 });
    const polymer = new THREE.MeshStandardMaterial({ color: 0x1a1e1c, metalness: 0.15, roughness: 0.78 });
    const accent = new THREE.MeshStandardMaterial({ color: 0x454d46, metalness: 0.45, roughness: 0.55 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2c332e, roughness: 0.85 });

    const isPistol = weaponId === 'pistol';
    const isSmg = weaponId === 'smg';
    const isShotgun = weaponId === 'shotgun';
    const isSniper = weaponId === 'sniper';

    const bodyLen = isPistol ? 0.18 : isSmg ? 0.34 : isSniper ? 0.62 : 0.46;
    const barrelLen = isPistol ? 0.12 : isSmg ? 0.18 : isSniper ? 0.42 : isShotgun ? 0.38 : 0.28;

    // Receiver
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, isPistol ? 0.048 : 0.072, bodyLen),
      metalDark,
    );
    this.weaponGroup.add(receiver);

    // Barrel
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.013, barrelLen, 8),
      metalDark,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.014, -(bodyLen * 0.5 + barrelLen * 0.5));
    this.weaponGroup.add(barrel);

    // Handguard / Forend
    if (!isPistol) {
      const handguard = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.052, barrelLen * 0.65),
        isShotgun ? accent : polymer,
      );
      handguard.position.set(0, 0.004, -(bodyLen * 0.5 + barrelLen * 0.32));
      this.weaponGroup.add(handguard);
    }

    // Pistol grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.045), polymer);
    grip.position.set(0, -0.065, bodyLen * 0.28);
    grip.rotation.x = 0.24;
    this.weaponGroup.add(grip);

    // Magazine
    if (!isShotgun) {
      const isExt = attachments.magazine !== 'mag_std';
      const magH = isPistol ? 0.09 : isSmg ? (isExt ? 0.19 : 0.14) : isExt ? 0.18 : 0.13;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, magH, 0.048), accent);
      mag.position.set(0, -0.055 - magH * 0.3, isPistol ? bodyLen * 0.28 : -0.03);
      mag.rotation.x = isSmg ? 0.12 : -0.15;
      this.weaponGroup.add(mag);
    }

    // Suppressor attachment
    let muzzleZ = -(bodyLen * 0.5 + barrelLen);
    if (attachments.muzzle === 'suppressor') {
      const sup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.021, 0.021, 0.18, 10),
        metalDark,
      );
      sup.rotation.x = Math.PI / 2;
      sup.position.set(0, 0.014, muzzleZ - 0.08);
      this.weaponGroup.add(sup);
      muzzleZ -= 0.17;
    } else if (attachments.muzzle === 'compensator') {
      const comp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.03, 0.055), accent);
      comp.position.set(0, 0.014, muzzleZ - 0.025);
      this.weaponGroup.add(comp);
      muzzleZ -= 0.05;
    }

    // Optic attachment
    if (attachments.optic !== 'optic_iron') {
      const isScope = attachments.optic === 'optic_acog' || attachments.optic === 'optic_sniper';
      if (isScope) {
        const scope = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.024, 0.17, 10),
          metalDark,
        );
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 0.062, -0.02);
        this.weaponGroup.add(scope);
      } else {
        const holo = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.065), metalDark);
        holo.position.set(0, 0.055, -0.02);
        this.weaponGroup.add(holo);
      }
    } else {
      // Iron sight post
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.01), accent);
      frontSight.position.set(0, 0.042, -(bodyLen * 0.5 + barrelLen * 0.78));
      this.weaponGroup.add(frontSight);
    }

    // Tactical Laser / Flashlight module
    if (attachments.tactical !== 'tac_none') {
      const tac = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.07), accent);
      tac.position.set(0.034, 0.008, -(bodyLen * 0.5 + 0.08));
      this.weaponGroup.add(tac);
    }

    // Right hand & Left hand (gloved tactical)
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.075), gloveMat);
    rightHand.position.set(0.01, -0.06, bodyLen * 0.28);
    this.weaponGroup.add(rightHand);

    if (!isPistol) {
      const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.065, 0.095), gloveMat);
      leftHand.position.set(-0.015, -0.022, -(bodyLen * 0.45 + 0.06));
      this.weaponGroup.add(leftHand);
    }

    // Position muzzle flash, light, and laser
    this.muzzleFlashMesh.position.set(0, 0.014, muzzleZ - 0.04);
    this.muzzleLight.position.set(0, 0.04, muzzleZ - 0.06);
    this.laserBeamMesh.position.set(0.034, 0.008, -(bodyLen * 0.5 + 0.12));
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
