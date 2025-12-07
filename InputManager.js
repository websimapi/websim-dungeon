
import * as THREE from 'https://esm.sh/three@0.160.0';
import nipplejs from 'https://esm.sh/nipplejs';

export class InputManager {
    constructor() {
        this.keys = { 
            w: false, a: false, s: false, d: false, f: false, e: false, r: false, t: false, labels: false, space: false,
            1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false, 8: false, 9: false
        };
        this.pointer = new THREE.Vector2();
        
        // Dual Joystick Data
        this.joystickLeft = { x: 0, y: 0, active: false };
        this.joystickRight = { x: 0, y: 0, active: false };
        
        // Compatibility getter for existing code using joystickData (maps to left/movement)
        this.joystickData = this.joystickLeft; 

        this.isRightClickHeld = false;
        this.isLeftClickHeld = false;
        this.isTouchDevice = false;
        
        this.callbacks = {
            onMouseDown: null
        };

        this.initListeners();
        this.initJoysticks();
    }

    initListeners() {
        window.addEventListener('keydown', (e) => this.onKey(e, true));
        window.addEventListener('keyup', (e) => this.onKey(e, false));
        
        window.addEventListener('mousedown', (e) => {
            if (e.button === 0) this.isLeftClickHeld = true;
            if (e.button === 2) this.isRightClickHeld = true;
            if (this.callbacks.onMouseDown) this.callbacks.onMouseDown(e);
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.isLeftClickHeld = false;
            if (e.button === 2) this.isRightClickHeld = false;
        });

        window.addEventListener('mousemove', (e) => {
            this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
        });
        
        window.addEventListener('contextmenu', e => e.preventDefault());
        
        // Detect Touch for Joysticks
        window.addEventListener('touchstart', () => {
             this.isTouchDevice = true;
             this.setJoysticksVisible(true);
        }, { once: true });
    }
    
    setJoysticksVisible(visible) {
        if (!this.isTouchDevice) return; // Never show on non-touch (unless touch detected)
        
        const left = document.getElementById('joystick-zone-left');
        const right = document.getElementById('joystick-zone-right');
        
        if (visible) {
            left.classList.remove('hidden');
            right.classList.remove('hidden');
        } else {
            left.classList.add('hidden');
            right.classList.add('hidden');
        }
    }

    onKey(e, pressed) {
        if (e.key === 'w' || e.key === 'W') this.keys.w = pressed;
        if (e.key === 'a' || e.key === 'A') this.keys.a = pressed;
        if (e.key === 's' || e.key === 'S') this.keys.s = pressed;
        if (e.key === 'd' || e.key === 'D') this.keys.d = pressed;
        if (e.key === 'f' || e.key === 'F') this.keys.f = pressed;
        if (e.key === 'e' || e.key === 'E') this.keys.e = pressed;
        if (e.key === 'r' || e.key === 'R') this.keys.r = pressed;
        if (e.key === 't' || e.key === 'T') this.keys.t = pressed;
        if (e.key === 'v' || e.key === 'V') this.keys.labels = pressed;
        if (e.key === ' ') this.keys.space = pressed;
        
        // Number keys
        if (e.key >= '1' && e.key <= '9') {
            this.keys[e.key] = pressed;
        }
    }

    initJoysticks() {
        const zoneLeft = document.getElementById('joystick-zone-left');
        if (zoneLeft) {
            const managerLeft = nipplejs.create({
                zone: zoneLeft,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: 'white'
            });

            managerLeft.on('move', (evt, data) => {
                if (data.vector) {
                    this.joystickLeft.x = data.vector.x;
                    this.joystickLeft.y = data.vector.y; 
                    this.joystickLeft.active = true;
                }
            });
            
            managerLeft.on('end', () => {
                this.joystickLeft.x = 0;
                this.joystickLeft.y = 0;
                this.joystickLeft.active = false;
            });
        }

        const zoneRight = document.getElementById('joystick-zone-right');
        if (zoneRight) {
            const managerRight = nipplejs.create({
                zone: zoneRight,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: 'red'
            });

            managerRight.on('move', (evt, data) => {
                if (data.vector) {
                    this.joystickRight.x = data.vector.x;
                    this.joystickRight.y = data.vector.y;
                    this.joystickRight.active = true;
                }
            });
            
            managerRight.on('end', () => {
                this.joystickRight.x = 0;
                this.joystickRight.y = 0;
                this.joystickRight.active = false;
            });
        }
    }
}