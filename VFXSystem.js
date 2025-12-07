
import * as THREE from 'https://esm.sh/three@0.160.0';

export class VFXSystem {
    constructor(scene) {
        this.scene = scene;
        this.bloodParticles = []; 
        this.particlePool = [];   
        this.bloodSplats = [];
        this.bloodDecals = []; 
        this.dashBeams = []; 
        
        // Material Cache
        this.materialCache = {};

        // Shared Geometry and Material for pooled particles
        this.particleGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
        this.particleMat = new THREE.MeshBasicMaterial({ color: 0x880000 });
        
        // Decal Material (Wall Stain)
        this.decalGeo = new THREE.PlaneGeometry(0.4, 0.4);
        this.decalMat = new THREE.MeshBasicMaterial({ 
            color: 0x660000, 
            transparent: true, 
            opacity: 0.9, 
            depthWrite: false, 
            side: THREE.DoubleSide
        });
        
        // Dash Beam Geometry
        this.beamGeo = new THREE.CylinderGeometry(0.1, 0.3, 1.0, 8, 1, true);
        this.beamGeo.rotateX(-Math.PI / 2); 
    }
    
    getParticle() {
        if (this.particlePool.length > 0) {
            const p = this.particlePool.pop();
            p.visible = true;
            return p;
        }
        return new THREE.Mesh(this.particleGeo, this.particleMat);
    }
    
    recycleParticle(p) {
        p.visible = false;
        this.particlePool.push(p);
    }
    
    getMaterial(colorHex) {
        // Ensure valid key
        const key = String(colorHex);
        if (!this.materialCache[key]) {
            this.materialCache[key] = new THREE.MeshBasicMaterial({ color: colorHex });
        }
        return this.materialCache[key];
    }
    
    clear() {
        this.bloodParticles.forEach(bp => this.scene.remove(bp.mesh));
        this.bloodParticles = [];
        this.particlePool = [];
        this.bloodSplats.forEach(s => this.scene.remove(s.mesh));
        this.bloodSplats = [];
        this.bloodDecals.forEach(d => this.scene.remove(d.mesh));
        this.bloodDecals = [];
        this.dashBeams.forEach(b => this.scene.remove(b.mesh));
        this.dashBeams = [];
    }

    spawnBlood(pos, dir, intensity = 0.5, nearWall = false) {
        // Lower particle count to reduce per-hit cost
        const particleCount = 1 + Math.floor(intensity * 2); 
        
        if (nearWall) {
             this.spawnWallStain(pos);
        }

        for (let i = 0; i < particleCount; i++) {
            const speed = 0.02 + (Math.random() * 0.05) + (intensity * 0.05);
            const vel = dir.clone().multiplyScalar(speed);

            vel.x += (Math.random() - 0.5) * 0.1;
            vel.z += (Math.random() - 0.5) * 0.1;
            vel.y = (Math.random() * 0.1) + 0.05;

            const p = this.getParticle();
            p.position.copy(pos);
            p.position.x += (Math.random() - 0.5) * 0.2;
            p.position.y += (Math.random() - 0.5) * 0.2;
            p.position.z += (Math.random() - 0.5) * 0.2;
            
            p.material = this.particleMat;

            this.scene.add(p); 
            this.bloodParticles.push({ mesh: p, vel: vel, life: 1.0 });
        }
    }
    
    spawnSparks(pos, dir) {
        // Fewer sparks for cheaper impacts
        const particleCount = 3;
        // Use cached material for sparks if possible, or keep this one if it's constant
        const sparkMat = this.getMaterial(0xffffaa); 
        
        for (let i = 0; i < particleCount; i++) {
             const p = this.getParticle();
             p.position.copy(pos);
             p.material = sparkMat; 
             
             const speed = 0.05; 
             const vel = dir.clone().negate().multiplyScalar(speed); 
             vel.x += (Math.random() - 0.5) * 0.05;
             vel.z += (Math.random() - 0.5) * 0.05;
             vel.y = (Math.random() * 0.1);
             
             this.scene.add(p);
             this.bloodParticles.push({ mesh: p, vel: vel, life: 0.3 });
        }
    }
    
    spawnTrail(pos, color) {
        const p = this.getParticle();
        p.position.copy(pos);
        
        // USE CACHED MATERIAL
        p.material = this.getMaterial(color);
        // Slightly smaller trail so fewer overlapping pixels
        p.scale.setScalar(0.6);
        
        // Zero velocity, static particle that fades
        this.scene.add(p);
        this.bloodParticles.push({ mesh: p, vel: new THREE.Vector3(0,0,0), life: 0.25 });
    }
    
    spawnExplosion(pos, color) {
        // Fewer explosion particles to keep combat smooth
        const count = 8;
        // USE CACHED MATERIAL
        const mat = this.getMaterial(color);
        
        for(let i=0; i<count; i++) {
             const p = this.getParticle();
             p.position.copy(pos);
             p.material = mat;
             p.scale.setScalar(1.0);
             
             const speed = 0.1 + Math.random() * 0.1;
             const dir = new THREE.Vector3((Math.random()-0.5), (Math.random()-0.5), (Math.random()-0.5)).normalize().multiplyScalar(speed);
             
             this.scene.add(p);
             this.bloodParticles.push({ mesh: p, vel: dir, life: 0.4 });
        }
    }
    
    spawnWallStain(pos) {
        if (this.bloodDecals.length > 20) {
            const old = this.bloodDecals.shift();
            this.scene.remove(old.mesh);
        }

        const mesh = new THREE.Mesh(this.decalGeo, this.decalMat.clone());
        mesh.position.copy(pos);
        mesh.position.y += 0.5; 
        mesh.rotation.y = Math.floor(Math.random() * 4) * (Math.PI/2); 
        
        mesh.userData.isDecal = true;
        
        this.scene.add(mesh);
        this.bloodDecals.push({ mesh, life: 30.0, scaleY: 1.0 });
    }

    spawnDashEffect(startPos, endPos) {
        // Reduce burst count to make dashes cheaper
        const burstCount = 6;
        // We can cache this too if we want, but it's specific
        const burstMat = this.getMaterial(0x00ffff);
        // Note: original was transparent, getMaterial is basic opaque. 
        // For simplicity we use getMaterial or custom if transparency needed.
        // Keeping original logic for dash since it's infrequent.
        const customBurstMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true });

        for (let i = 0; i < burstCount; i++) {
            const p = this.getParticle();
            p.position.copy(startPos);
            p.position.y += 0.5;
            p.material = customBurstMat;
            
            const angle = Math.random() * Math.PI * 2;
            const speed = 0.1 + Math.random() * 0.1;
            const vel = new THREE.Vector3(Math.cos(angle) * speed, (Math.random() - 0.5) * 0.1, Math.sin(angle) * speed);
            
            this.scene.add(p);
            this.bloodParticles.push({ mesh: p, vel: vel, life: 0.5 });
        }

        const dist = startPos.distanceTo(endPos);
        if (dist > 0.1) {
            const beamMat = new THREE.MeshBasicMaterial({ 
                color: 0x00ffff, 
                transparent: true, 
                opacity: 0.7,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            
            const beam = new THREE.Mesh(this.beamGeo, beamMat);
            beam.scale.z = dist; 
            
            const mid = new THREE.Vector3().addVectors(startPos, endPos).multiplyScalar(0.5);
            mid.y += 0.5; 
            beam.position.copy(mid);
            
            beam.lookAt(endPos.x, mid.y, endPos.z);
            
            this.scene.add(beam);
            this.dashBeams.push({ mesh: beam, life: 0.25 }); 
        }
    }
    
    spawnProjectile(colorHex) {
        const group = new THREE.Group();
        
        // Core
        const coreGeo = new THREE.SphereGeometry(0.2, 8, 8);
        const coreMat = new THREE.MeshStandardMaterial({ 
            color: colorHex, 
            emissive: colorHex, 
            emissiveIntensity: 3.0 
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        group.add(core);
        
        // Light
        const light = new THREE.PointLight(colorHex, 5.0, 5.0);
        group.add(light);
        
        return group;
    }

    update(dt) {
        for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
            const bp = this.bloodParticles[i];
            bp.life -= dt;
            bp.mesh.position.add(bp.vel);
            
            // Gravity for blood
            if (bp.mesh.material === this.particleMat) {
                bp.vel.y -= 9.8 * dt * 0.05;
            }

            // Hit Ground
            if (bp.mesh.position.y <= 0.02) {
                if(bp.mesh.material === this.particleMat) {
                    this.createSplat(bp.mesh.position.x, bp.mesh.position.z);
                }
                
                // Reset material before recycling
                if (bp.mesh.material !== this.particleMat) {
                    bp.mesh.material = this.particleMat;
                    bp.mesh.scale.setScalar(1.0); // Reset scale too just in case
                }

                this.recycleParticle(bp.mesh);
                this.scene.remove(bp.mesh); 
                this.bloodParticles.splice(i, 1);
                continue;
            }

            if (bp.life <= 0) {
                 if (bp.mesh.material !== this.particleMat) {
                    bp.mesh.material = this.particleMat;
                    bp.mesh.scale.setScalar(1.0);
                }
                this.recycleParticle(bp.mesh);
                this.scene.remove(bp.mesh);
                this.bloodParticles.splice(i, 1);
            }
        }
        
        // Clamp maximum active dash beams for performance
        if (this.dashBeams.length > 20) {
            const extra = this.dashBeams.splice(0, this.dashBeams.length - 20);
            extra.forEach(b => this.scene.remove(b.mesh));
        }
        
        for (let i = this.dashBeams.length - 1; i >= 0; i--) {
            const beam = this.dashBeams[i];
            beam.life -= dt;
            
            beam.mesh.material.opacity = beam.life * 3.0; 
            beam.mesh.scale.x *= 0.9; 
            beam.mesh.scale.y *= 0.9; 

            if (beam.life <= 0) {
                this.scene.remove(beam.mesh);
                this.dashBeams.splice(i, 1);
            }
        }

        const maxSplats = 40;
        if (this.bloodSplats.length > maxSplats) {
            const toRemove = this.bloodSplats.splice(0, this.bloodSplats.length - maxSplats);
            toRemove.forEach(s => this.scene.remove(s.mesh));
        }

        for (let i = this.bloodSplats.length - 1; i >= 0; i--) {
            const s = this.bloodSplats[i];
            s.life -= dt;
            
            if (s.currentScale < s.targetScale) {
                s.currentScale += dt * 5.0; 
                if(s.currentScale > s.targetScale) s.currentScale = s.targetScale;
                s.mesh.scale.setScalar(s.currentScale);
            }

            if (s.life <= 0) {
                s.mesh.material.opacity -= dt; 
                if (s.mesh.material.opacity <= 0) {
                    this.scene.remove(s.mesh);
                    this.bloodSplats.splice(i, 1);
                }
            }
        }
        
        for (let i = this.bloodDecals.length - 1; i >= 0; i--) {
            const d = this.bloodDecals[i];
            d.life -= dt;
            
            if (d.scaleY < 2.5) {
                 const growth = dt * 0.2;
                 d.scaleY += growth;
                 d.mesh.scale.y = d.scaleY;
                 d.mesh.position.y -= growth * 0.2; 
            }
            
            if (d.life <= 0) {
                d.mesh.material.opacity -= dt;
                if (d.mesh.material.opacity <= 0) {
                    this.scene.remove(d.mesh);
                    this.bloodDecals.splice(i, 1);
                }
            }
        }
    }

    createSplat(x, z) {
        const mergeDist = 0.5;
        let merged = false;

        for (const s of this.bloodSplats) {
            const dx = s.mesh.position.x - x;
            const dz = s.mesh.position.z - z;
            if (dx*dx + dz*dz < mergeDist * mergeDist) {
                s.targetScale = Math.min(s.targetScale + 0.2, 3.0); 
                s.life = 15.0;
                s.mesh.material.opacity = 0.9;
                merged = true;
                break;
            }
        }

        if (!merged) {
            const geo = new THREE.CircleGeometry(0.1, 8); 
            const mat = new THREE.MeshBasicMaterial({ 
                color: 0x660000, 
                transparent: true, 
                opacity: 0.9,
                depthWrite: false,
                side: THREE.DoubleSide
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.position.set(x, 0.02, z); 
            
            mesh.scale.setScalar(0.1);

            this.scene.add(mesh);
            this.bloodSplats.push({ 
                mesh, 
                life: 15.0, 
                currentScale: 0.1, 
                targetScale: 1.0 + Math.random() * 0.5 
            });
        }
    }
}
