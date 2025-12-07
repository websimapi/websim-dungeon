
import * as THREE from 'https://esm.sh/three@0.160.0';

const GEO = {};
const MAT = {};

const getGeo = (id, fn) => { if(!GEO[id]) GEO[id] = fn(); return GEO[id]; };
const getMat = (id, fn) => { if(!MAT[id]) MAT[id] = fn(); return MAT[id]; };

export class MeshFactory {
    static createKobold(isCultist = false) {
        const group = new THREE.Group();

        // Materials
        const skinColor = isCultist ? 0x550000 : 0x8B4513; 
        const skinMat = getMat(`kobold_skin_${skinColor}`, () => new THREE.MeshStandardMaterial({ color: skinColor }));
        const eyeMat = getMat('kobold_eye', () => new THREE.MeshStandardMaterial({ color: 0xffff00, emissive: 0xffff00, emissiveIntensity: 2 }));
        const robeMat = getMat('kobold_robe', () => new THREE.MeshStandardMaterial({ color: 0x221111 }));

        // Body
        const bodyGeo = getGeo('kobold_body', () => new THREE.CylinderGeometry(0.25, 0.3, 0.7, 8));
        const body = new THREE.Mesh(bodyGeo, isCultist ? robeMat : skinMat);
        body.position.y = 0.35;
        body.castShadow = true;
        group.add(body);

        // Armor Group (Hidden by default)
        const armorGroup = new THREE.Group();
        armorGroup.visible = false;
        body.add(armorGroup);
        
        // Armor Plate (Primary Color)
        // These are instance specific as they change color, so we create new Materials but reuse Geometry
        const armorMat1 = new THREE.MeshStandardMaterial({ color: 0xffffff });
        const plateGeo = getGeo('kobold_plate', () => new THREE.CylinderGeometry(0.27, 0.32, 0.5, 8));
        const plate = new THREE.Mesh(plateGeo, armorMat1);
        plate.position.y = -0.05;
        armorGroup.add(plate);

        // Armor Trim/Shoulders (Secondary Color)
        const armorMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff });
        const shoulderGeo = getGeo('kobold_shoulder', () => new THREE.BoxGeometry(0.25, 0.25, 0.25));
        const shoulderL = new THREE.Mesh(shoulderGeo, armorMat2);
        shoulderL.position.set(0.35, 0.25, 0);
        shoulderL.rotation.z = -0.2;
        armorGroup.add(shoulderL);

        const shoulderR = new THREE.Mesh(shoulderGeo, armorMat2);
        shoulderR.position.set(-0.35, 0.25, 0);
        shoulderR.rotation.z = 0.2;
        armorGroup.add(shoulderR);

        // Store references for color updating
        group.userData.armor = {
            group: armorGroup,
            mat1: armorMat1,
            mat2: armorMat2
        };

        // Arms
        const armGeo = getGeo('kobold_arm', () => new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6));

        const leftArm = new THREE.Mesh(armGeo, isCultist ? robeMat : skinMat);
        leftArm.position.set(0.35, 0.55, 0);
        leftArm.rotation.z = 0.1; 
        leftArm.castShadow = true;
        group.add(leftArm);
        group.userData.leftArm = leftArm; // Save ref

        // Shield Holder (Left Arm Attachment)
        const shieldHolder = new THREE.Group();
        shieldHolder.position.set(0, -0.2, 0.1); 
        shieldHolder.rotation.x = -Math.PI / 2;
        leftArm.add(shieldHolder);
        group.userData.shieldHolder = shieldHolder;

        // Right Arm
        const rightArm = new THREE.Mesh(armGeo, isCultist ? robeMat : skinMat);
        rightArm.position.set(-0.35, 0.55, 0);
        rightArm.rotation.z = -0.1; 
        rightArm.castShadow = true;
        group.add(rightArm);
        group.userData.rightArm = rightArm; // Save ref for rotation

        // Weapon Holder (Attachment Point)
        const weaponHolder = new THREE.Group();
        weaponHolder.position.set(0, -0.25, 0); // End of arm
        weaponHolder.rotation.z = Math.PI / 2; // Adjust for holding angle
        rightArm.add(weaponHolder);
        group.userData.weaponHolder = weaponHolder;

        // Head
        const headGeo = getGeo('kobold_head', () => new THREE.BoxGeometry(0.4, 0.45, 0.5));
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 0.85;
        head.castShadow = true;
        group.add(head);

        // Snout
        const snoutGeo = getGeo('kobold_snout', () => new THREE.BoxGeometry(0.25, 0.2, 0.3));
        const snout = new THREE.Mesh(snoutGeo, skinMat);
        snout.position.set(0, 0.8, 0.35);
        group.add(snout);

        // Eyes
        const eyeGeo = getGeo('kobold_eye_geo', () => new THREE.BoxGeometry(0.08, 0.08, 0.05));
        const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
        leftEye.position.set(0.12, 0.9, 0.26);
        group.add(leftEye);

        const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
        rightEye.position.set(-0.12, 0.9, 0.26);
        group.add(rightEye);

        // Ears
        const earGeo = getGeo('kobold_ear', () => new THREE.ConeGeometry(0.1, 0.3, 4));
        const leftEar = new THREE.Mesh(earGeo, skinMat);
        leftEar.position.set(0.25, 1.0, -0.1);
        leftEar.rotation.z = -0.5;
        leftEar.rotation.x = -0.3;
        group.add(leftEar);

        const rightEar = new THREE.Mesh(earGeo, skinMat);
        rightEar.position.set(-0.25, 1.0, -0.1);
        rightEar.rotation.z = 0.5;
        rightEar.rotation.x = -0.3;
        group.add(rightEar);

        // Tail (Cone) - Thicker
        const tailGeo = getGeo('kobold_tail', () => new THREE.ConeGeometry(0.15, 0.9, 8));
        const tail = new THREE.Mesh(tailGeo, skinMat);
        tail.position.set(0, 0.2, -0.4);
        tail.rotation.x = -1.2;
        group.add(tail);

        return group;
    }

    static createCultist() {
        const group = new THREE.Group();
        const robeMat = getMat('cultist_robe', () => new THREE.MeshStandardMaterial({ color: 0x330000 }));
        const skinMat = getMat('cultist_skin', () => new THREE.MeshStandardMaterial({ color: 0x885555 }));

        // Robe Body
        const bodyGeo = getGeo('cultist_body', () => new THREE.ConeGeometry(0.4, 1.4, 8));
        const body = new THREE.Mesh(bodyGeo, robeMat);
        body.position.y = 0.7;
        body.castShadow = true;
        group.add(body);

        // Head
        const headGeo = getGeo('cultist_head', () => new THREE.BoxGeometry(0.3, 0.35, 0.3));
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.35; 
        head.castShadow = true;
        group.add(head);

        // Hood
        const hoodGeo = getGeo('cultist_hood', () => new THREE.BoxGeometry(0.35, 0.35, 0.35));
        const hood = new THREE.Mesh(hoodGeo, robeMat);
        hood.position.y = 1.4; 
        hood.position.z = -0.05; 
        hood.castShadow = true;
        group.add(hood);
        
        // Shoulders / Arms
        const armGeo = getGeo('cultist_arm', () => new THREE.BoxGeometry(0.2, 0.5, 0.2));
        const leftArm = new THREE.Mesh(armGeo, robeMat);
        leftArm.position.set(0.3, 1.0, 0);
        leftArm.rotation.z = -0.2;
        group.add(leftArm);
        
        const rightArm = new THREE.Mesh(armGeo, robeMat);
        rightArm.position.set(-0.3, 1.0, 0);
        rightArm.rotation.z = 0.2;
        group.add(rightArm);

        return group;
    }

    static createDetailedChest(size = 'medium', type = 'wooden') {
        const group = new THREE.Group();
        
        let woodColor = 0x5C4033;
        let trimColor = 0x111111;
        let roughness = 0.9;
        let metalness = 0.0;

        // Visual properties based on type
        switch(type) {
            case 'reinforced':
                woodColor = 0x222222; // Dark Charcoal
                trimColor = 0x8899aa; // Blue-ish Steel
                roughness = 0.6;
                metalness = 0.4;
                break;
            case 'ornate':
                woodColor = 0x4a004a; // Deep Purple
                trimColor = 0xffd700; // Gold Trim
                roughness = 0.4;
                metalness = 0.5;
                break;
            case 'bronze':
                woodColor = 0xcd7f32; // Bronze
                trimColor = 0x8c7853; // Darker Bronze
                roughness = 0.4;
                metalness = 0.8;
                break;
            case 'golden':
                woodColor = 0xffcc00; // Gold
                trimColor = 0xffffff; // White/Platinum
                roughness = 0.2;
                metalness = 1.0;
                break;
            case 'wooden':
            default:
                // Standard brown
                if (size === 'large') {
                     woodColor = 0x3d2b1f; 
                     trimColor = 0x886600; // Slight brass for large wooden
                }
                break;
        }

        const woodMat = new THREE.MeshStandardMaterial({ color: woodColor, roughness: roughness, metalness: metalness });
        const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.5, metalness: 0.8 });

        const w = 1.0;
        const h = 0.5;
        const d = 0.6;
        const t = 0.05;

        // Base
        const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), woodMat);
        bottom.position.y = t/2;
        bottom.castShadow = true;
        group.add(bottom);

        const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), woodMat);
        back.position.set(0, h/2, -d/2 + t/2);
        back.castShadow = true;
        group.add(back);

        const front = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), woodMat);
        front.position.set(0, h/2, d/2 - t/2);
        front.castShadow = true;
        group.add(front);

        const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - 2*t), woodMat);
        left.position.set(-w/2 + t/2, h/2, 0);
        left.castShadow = true;
        group.add(left);

        const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - 2*t), woodMat);
        right.position.set(w/2 - t/2, h/2, 0);
        right.castShadow = true;
        group.add(right);

        // Interior
        const interior = new THREE.Mesh(new THREE.PlaneGeometry(w-2*t, d-2*t), trimMat);
        interior.rotation.x = -Math.PI/2;
        interior.position.y = t + 0.01;
        group.add(interior);

        // Lid
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, h, -d/2 + t/2);
        group.add(lidPivot);

        const lidH = 0.2;
        const lidTop = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), woodMat);
        lidTop.position.set(0, lidH, d/2 - t/2);
        lidTop.castShadow = true;
        lidPivot.add(lidTop);

        const lidFront = new THREE.Mesh(new THREE.BoxGeometry(w, lidH, t), woodMat);
        lidFront.position.set(0, lidH/2, d - t/2 - t/2);
        lidFront.castShadow = true;
        lidPivot.add(lidFront);

        const lidBack = new THREE.Mesh(new THREE.BoxGeometry(w, lidH, t), woodMat);
        lidBack.position.set(0, lidH/2, 0);
        lidBack.castShadow = true;
        lidPivot.add(lidBack);

        const lidLeft = new THREE.Mesh(new THREE.BoxGeometry(t, lidH, d-2*t), woodMat);
        lidLeft.position.set(-w/2 + t/2, lidH/2, d/2 - t/2);
        lidLeft.castShadow = true;
        lidPivot.add(lidLeft);

        const lidRight = new THREE.Mesh(new THREE.BoxGeometry(t, lidH, d-2*t), woodMat);
        lidRight.position.set(w/2 - t/2, lidH/2, d/2 - t/2);
        lidRight.castShadow = true;
        lidPivot.add(lidRight);

        group.userData.lid = lidPivot;
        
        // Scaling
        if (size === 'small') {
            group.scale.setScalar(0.7);
        } else if (size === 'large') {
            group.scale.setScalar(1.3);
        }
        
        return group;
    }
    
    static createShieldModel(colorHex = '#aaaaaa') {
        const group = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.5, roughness: 0.5 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.7 });
        
        // Base shield shape (Heater shield roughly)
        // Box with taper? Or composed shapes.
        // Simple rectangular-ish with point
        const main = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.05), mat);
        group.add(main);
        
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.2, 4), mat);
        point.rotation.x = Math.PI;
        point.rotation.y = Math.PI / 4;
        point.position.y = -0.4;
        point.scale.z = 0.1;
        group.add(point);
        
        // Rim
        const rimTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.06), trimMat);
        rimTop.position.y = 0.3;
        group.add(rimTop);

        return group;
    }

    static createWeaponModel(size) {
        if (size === 'torch') {
            const torch = this.createTorch(false);
            torch.position.y = -0.15;
            return torch;
        }

        const group = new THREE.Group();
        const metal = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.8, roughness: 0.2 });
        const handle = new THREE.MeshStandardMaterial({ color: 0x5C4033 });

        if (size === 'small') {
            const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2), handle);
            h.rotation.x = Math.PI/2;
            group.add(h);
            const b = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.4, 4), metal);
            b.rotation.x = Math.PI/2;
            b.position.z = 0.3;
            group.add(b);
        } else if (size === 'large') {
            const h = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6), handle);
            h.rotation.x = Math.PI/2;
            h.position.z = -0.1;
            group.add(h);
            const guard = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.1), metal);
            guard.position.z = 0.2;
            group.add(guard);
            const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 1.5), metal);
            b.position.z = 1.0;
            group.add(b);
        } else {
            const h = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3), handle);
            h.rotation.x = Math.PI/2;
            group.add(h);
            const guard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), metal);
            guard.position.z = 0.15;
            group.add(guard);
            const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.8), metal);
            b.position.z = 0.6;
            group.add(b);
        }
        return group;
    }

    static createWorldItem(colorHex) {
        const color = new THREE.Color(colorHex);
        const geo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
        const mat = new THREE.MeshStandardMaterial({ 
            color: color,
            emissive: color,
            emissiveIntensity: 0.5
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        return mesh;
    }

    static createSword() {
        const group = new THREE.Group();
        
        // Blade
        const bladeGeo = new THREE.BoxGeometry(0.1, 1.2, 0.05);
        const bladeMat = new THREE.MeshStandardMaterial({ 
            color: 0xcccccc,
            roughness: 0.3,
            metalness: 0.8
        });
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = 0.6;
        blade.castShadow = true;
        group.add(blade);

        // Hilt
        const hiltGeo = new THREE.BoxGeometry(0.3, 0.1, 0.1);
        const hiltMat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
        const hilt = new THREE.Mesh(hiltGeo, hiltMat);
        hilt.position.y = 0.1;
        hilt.castShadow = true;
        group.add(hilt);

        // Handle
        const handleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.4);
        const handleMat = new THREE.MeshStandardMaterial({ color: 0x4a3c31 });
        const handle = new THREE.Mesh(handleGeo, handleMat);
        handle.position.y = -0.1;
        handle.castShadow = true;
        group.add(handle);

        return group;
    }

    static createTorch(castShadow = true) {
        const group = new THREE.Group();

        // Handle
        const handleGeo = getGeo('torch_handle', () => new THREE.CylinderGeometry(0.04, 0.03, 0.6, 8));
        const handleMat = getMat('torch_handle_mat', () => new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 1.0 }));
        const handle = new THREE.Mesh(handleGeo, handleMat);
        handle.position.y = 0.1;
        handle.castShadow = true;
        group.add(handle);

        // Head
        const headGeo = getGeo('torch_head', () => new THREE.CylinderGeometry(0.08, 0.05, 0.2, 8));
        const headMat = getMat('torch_head_mat', () => new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 1.0 }));
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.y = 0.45;
        head.castShadow = true;
        group.add(head);

        // Fire Emissive Part
        const fireGeo = getGeo('torch_fire', () => new THREE.ConeGeometry(0.07, 0.2, 8));
        const fireMat = getMat('torch_fire_mat', () => new THREE.MeshStandardMaterial({ 
            color: 0xff5500, 
            emissive: 0xffaa00,
            emissiveIntensity: 2
        }));
        const fire = new THREE.Mesh(fireGeo, fireMat);
        fire.position.y = 0.6;
        group.add(fire);

        // Light
        const light = new THREE.PointLight(0xffaa00, 6, 20);
        light.position.set(0, 0.7, 0);
        light.castShadow = castShadow; 
        if (castShadow) light.shadow.bias = -0.001;
        group.add(light);

        return group;
    }
    
    static createSkylightBeam(color = 0x88ccff) {
        // Visual cone for skylight - Flipped geometry (Narrow top, Wide bottom)
        const geo = new THREE.CylinderGeometry(0.5, 2.5, 20, 16, 1, true);
        const mat = new THREE.MeshBasicMaterial({ 
            color: color, 
            transparent: true, 
            opacity: 0.05, 
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const mesh = new THREE.Mesh(geo, mat);
        // Pivot is center, so move it down to simulate beam coming from ceiling
        mesh.position.y = 0; 
        
        return mesh;
    }
    
    static createPedestal() {
        const group = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: 0x222222 });
        const gemMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2.0 });

        const base = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.0, 0.6), mat);
        base.position.y = 0.5;
        base.castShadow = true;
        group.add(base);
        
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), gemMat);
        gem.position.y = 1.3;
        group.add(gem);
        
        // Animation update function will need to be attached externally or simple rotation in game loop
        
        return group;
    }
}