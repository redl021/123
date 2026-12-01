import * as THREE from 'three';
import { EnemyUnit } from '../ai/EnemySystem';
import { to3DCoord } from './Sector3DBuilder';

interface EnemyRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  visorMesh: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  baseColor: number;
}

interface Tracer3D {
  mesh: THREE.Mesh;
  timer: number;
  maxTimer: number;
}

export class Enemy3DRenderer {
  public readonly root = new THREE.Group();
  private readonly rigs = new Map<string, EnemyRig>();
  private readonly tracers: Tracer3D[] = [];
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  private readonly legGeo: THREE.BoxGeometry;
  private readonly torsoGeo: THREE.BoxGeometry;
  private readonly headGeo: THREE.BoxGeometry;
  private readonly visorGeo: THREE.BoxGeometry;
  private readonly gunGeo: THREE.BoxGeometry;

  constructor(isSoftwareGl: boolean) {
    this.legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.18);
    this.torsoGeo = new THREE.BoxGeometry(0.46, 0.62, 0.28);
    this.headGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    this.visorGeo = new THREE.BoxGeometry(0.22, 0.08, 0.06);
    this.gunGeo = new THREE.BoxGeometry(0.08, 0.1, 0.56);
    this.sharedGeos.push(this.legGeo, this.torsoGeo, this.headGeo, this.visorGeo, this.gunGeo);
    void isSoftwareGl;
  }

  public spawnTracer(
    fromX2D: number,
    fromY2D: number,
    fromHeight: number,
    toX2D: number,
    toY2D: number,
    toHeight: number,
    colorHex: string,
  ): void {
    const start = new THREE.Vector3(to3DCoord(fromX2D), fromHeight, to3DCoord(fromY2D));
    const end = new THREE.Vector3(to3DCoord(toX2D), toHeight, to3DCoord(toY2D));
    const dist = start.distanceTo(end);
    if (dist < 0.05) return;

    const geo = new THREE.CylinderGeometry(0.014, 0.014, dist, 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.root.add(mesh);
    this.tracers.push({ mesh, timer: 0.09, maxTimer: 0.09 });
  }

  public sync(enemies: readonly EnemyUnit[], dt: number): void {
    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.timer -= dt;
      if (tr.timer <= 0) {
        this.root.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else if (tr.mesh.material instanceof THREE.MeshBasicMaterial) {
        tr.mesh.material.opacity = 0.85 * (tr.timer / tr.maxTimer);
      }
    }

    for (const enemy of enemies) {
      let rig = this.rigs.get(enemy.id);
      if (!rig) {
        rig = this.createRig(enemy);
        this.rigs.set(enemy.id, rig);
        this.root.add(rig.root);
      }

      rig.root.position.set(to3DCoord(enemy.x), 0, to3DCoord(enemy.y));
      // 2D angle=0 faces +X; in Three.js model faces -Z by default, so rotateY(-angle - PI/2)
      rig.root.rotation.y = -enemy.rotation - Math.PI * 0.5;

      if (!enemy.alive) {
        // Collapse corpse onto ground
        rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, -Math.PI * 0.48, 10, dt);
        rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, 0.22, 10, dt);
        rig.visorMesh.visible = false;
        continue;
      }

      rig.bodyGroup.rotation.x = 0;
      rig.bodyGroup.position.y = 0;
      rig.visorMesh.visible = true;

      // Leg stride animation
      const speedSq = enemy.vx * enemy.vx + enemy.vy * enemy.vy;
      const stride = speedSq > 25 ? Math.sin(enemy.gaitPhase) * 0.42 : 0;
      rig.leftLeg.rotation.x = stride;
      rig.rightLeg.rotation.x = -stride;

      // Hit flash
      if (enemy.hitFlashTimer > 0) {
        rig.torsoMat.emissive.setHex(0xffffff);
        rig.torsoMat.emissiveIntensity = 0.75;
      } else {
        rig.torsoMat.emissive.setHex(0x000000);
        rig.torsoMat.emissiveIntensity = 0;
      }

      // Visor state color (combat = red, investigate = amber, patrol = dim green)
      if (rig.visorMesh.material instanceof THREE.MeshBasicMaterial) {
        rig.visorMesh.material.color.setHex(
          enemy.aiState === 'combat'
            ? 0xff4238
            : enemy.aiState === 'investigate'
              ? 0xebb03c
              : 0x5ea87b,
        );
      }
    }
  }

  private createRig(enemy: EnemyUnit): EnemyRig {
    const isRaider = enemy.role === 'raider';
    const baseColor = isRaider ? 0x3b4852 : 0x524b3d;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x252b29, roughness: 0.9 });
    const torsoMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.65,
      metalness: isRaider ? 0.35 : 0.1,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: isRaider ? 0x1e2428 : 0x3d382c,
      roughness: 0.55,
      metalness: 0.4,
    });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x5ea87b });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x181c1e, metalness: 0.8, roughness: 0.35 });

    this.sharedMats.push(pantsMat, torsoMat, helmetMat, visorMat, gunMat);

    const leftLeg = new THREE.Mesh(this.legGeo, pantsMat);
    leftLeg.position.set(-0.12, 0.36, 0);
    bodyGroup.add(leftLeg);

    const rightLeg = new THREE.Mesh(this.legGeo, pantsMat);
    rightLeg.position.set(0.12, 0.36, 0);
    bodyGroup.add(rightLeg);

    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.position.set(0, 1.03, 0);
    bodyGroup.add(torso);

    const head = new THREE.Mesh(this.headGeo, helmetMat);
    head.position.set(0, 1.5, 0);
    bodyGroup.add(head);

    const visorMesh = new THREE.Mesh(this.visorGeo, visorMat);
    visorMesh.position.set(0, 1.51, -0.13);
    bodyGroup.add(visorMesh);

    const gun = new THREE.Mesh(this.gunGeo, gunMat);
    gun.position.set(0.24, 1.08, -0.32);
    bodyGroup.add(gun);

    return { root, bodyGroup, leftLeg, rightLeg, visorMesh, torsoMat, baseColor };
  }

  public dispose(): void {
    for (const tr of this.tracers) {
      tr.mesh.geometry.dispose();
      (tr.mesh.material as THREE.Material).dispose();
    }
    this.tracers.length = 0;
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
