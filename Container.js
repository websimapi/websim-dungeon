
import { Tooltip } from './Tooltip.js';

export class Container {
    constructor(elementId, width, height, system, allowedSlot = null) {
        this.element = document.getElementById(elementId);
        this.width = width;
        this.height = height;
        this.system = system;
        this.allowedSlot = allowedSlot;
        this.items = []; // List of item objects with x, y

        this.gridSize = 40; // px
        this.gap = 0; // px - No gap per request
        
        // Special constraint for dual wield slots
        this.maxItemCount = null;

        this.initGrid();
        
        // Search State
        this.unrevealedItems = [];
        this.isSearching = false;
        this.searchStartTime = 0;
        this.nextItemTime = 0;
        this.searchInterval = null;
    }

    startSearch() {
        if (this.isSearching || this.unrevealedItems.length === 0) return;
        
        this.isSearching = true;
        this.searchBtn.disabled = true;
        this.searchBtn.textContent = 'SEARCHING...';
        this.searchCanvas.classList.add('active');
        
        const timePerItem = 1000;
        let progress = 0;
        const intervalRate = 50;

        this.searchInterval = setInterval(() => {
            progress += intervalRate;
            
            // Draw Progress
            const pct = (progress % timePerItem) / timePerItem;
            const ctx = this.searchCtx;
            ctx.clearRect(0, 0, 24, 24);
            ctx.beginPath();
            ctx.arc(12, 12, 10, -Math.PI/2, (-Math.PI/2) + (Math.PI * 2 * pct));
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffd700';
            ctx.stroke();

            if (progress >= timePerItem) {
                progress = 0;
                // Reveal one item
                const item = this.unrevealedItems.shift();
                if (item) {
                    this.addItemAuto(item);
                }
                
                if (this.unrevealedItems.length === 0) {
                    this.stopSearch();
                    this.searchControls.style.display = 'none'; // Done
                }
            }
        }, intervalRate);
    }

    stopSearch() {
        if (this.searchInterval) {
            clearInterval(this.searchInterval);
            this.searchInterval = null;
        }
        this.isSearching = false;
        if (this.searchBtn) {
            this.searchBtn.disabled = false;
            this.searchBtn.textContent = 'SEARCH';
        }
        if (this.searchCanvas) {
             this.searchCanvas.classList.remove('active');
        }
    }

    initGrid() {
        if (!this.element) {
            console.error('Container.initGrid: element is null; grid will not be initialized for this container.');
            return;
        }

        // CSS Grid setup
        this.element.style.gridTemplateColumns = `repeat(${this.width}, ${this.gridSize}px)`;
        this.element.style.gridTemplateRows = `repeat(${this.height}, ${this.gridSize}px)`;
        this.element.style.gap = `${this.gap}px`;
        this.element.style.width = 'fit-content';
        this.element.style.height = 'fit-content';

        // Create cells
        for (let i = 0; i < this.width * this.height; i++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell';
            this.element.appendChild(cell);
        }
    }

    addItemAt(item, x, y) {
        if (!this.canPlaceItem(item, x, y)) return false;

        item.x = x;
        item.y = y;
        item.container = this; // Link item to this container
        this.items.push(item);

        // Render
        this.renderItem(item);
        if (this.onUpdate) this.onUpdate();
        return true;
    }

    addItemAuto(item) {
        // 1. Try to Stack First
        if (item.maxStack > 1) {
            for (const existingItem of this.items) {
                if (existingItem.id === item.id && existingItem.quantity < existingItem.maxStack && existingItem.rarity === item.rarity) {
                     // Check if stacking exceeds limit
                     const space = existingItem.maxStack - existingItem.quantity;
                     if (space > 0) {
                         const take = Math.min(space, item.quantity);
                         existingItem.quantity += take;
                         item.quantity -= take;
                         
                         // Re-render visual count
                         this.renderItem(existingItem);
                         
                         if (item.quantity <= 0) {
                             if (this.onUpdate) this.onUpdate();
                             return true; // Fully merged
                         }
                     }
                }
            }
        }
        
        // 2. Find Empty Slot
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (this.canPlaceItem(item, x, y)) {
                    return this.addItemAt(item, x, y);
                }
            }
        }
        return false;
    }

    removeItem(item) {
        const idx = this.items.indexOf(item);
        if (idx > -1) {
            this.items.splice(idx, 1);
            // Only remove from DOM if I am the parent
            if (item.element && item.element.parentNode === this.element) {
                item.element.parentNode.removeChild(item.element);
            }
        }
        if (this.onUpdate) this.onUpdate();
    }

    renderItem(item) {
        // Reuse element or create
        if (!item.element) {
            item.element = document.createElement('div');
            item.element.className = 'item';
            
            // Color Logic
            if (item.color) {
                item.element.style.borderColor = item.color;
                // Darker background (very dark shade)
                item.element.style.backgroundColor = this.system.adjustColor(item.color, 0.15);
                
                // Name color in tooltip is handled by Tooltip.js, but we can store it
                item.element.dataset.color = item.color;
            }

            const img = document.createElement('img');
            img.src = item.imageUrl;
            item.element.appendChild(img);

            // Drag events
            const startDrag = (e) => {
                // If it's a right click, don't drag
                if (e.button === 2) return;
                this.system.startDrag(item, this, e, item.x, item.y);
            };
            item.element.addEventListener('mousedown', startDrag);
            item.element.addEventListener('touchstart', startDrag, { passive: false });

            // Tooltip events
            item.element.addEventListener('mouseenter', () => this.system.tooltip.show(item));
            item.element.addEventListener('mouseleave', () => this.system.tooltip.hide());

            // Right Click Event
            item.element.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                if (this.system.onItemRightClick) {
                    this.system.onItemRightClick(item);
                }
            });
        }
        
        // Stack count overlay
        let stackLabel = item.element.querySelector('.item-stack-count');
        if (item.quantity > 1) {
            if (!stackLabel) {
                stackLabel = document.createElement('div');
                stackLabel.className = 'item-stack-count';
                item.element.appendChild(stackLabel);
            }
            stackLabel.textContent = `x${item.quantity}`;
        } else if (stackLabel) {
            stackLabel.remove();
        }

        // Calculate Pixel Position
        // Grid cell size + gap
        const step = this.gridSize + this.gap;

        item.element.style.width = (item.width * this.gridSize + (item.width - 1) * this.gap) + 'px';
        item.element.style.height = (item.height * this.gridSize + (item.height - 1) * this.gap) + 'px';

        item.element.style.left = (item.x * step) + 'px';
        item.element.style.top = (item.y * step) + 'px';

        // Ensure rendered items are visible
        item.element.style.display = 'flex';
        
        if (item.element.parentNode !== this.element) {
             this.element.appendChild(item.element);
        }
    }

    canAcceptType(item) {
        if (!this.allowedSlot) return true; // Generic container accepts all
        
        if (Array.isArray(this.allowedSlot)) {
            return this.allowedSlot.includes(item.slot);
        }
        return item.slot === this.allowedSlot;
    }

    canPlaceItem(item, x, y, ignoreItem = null) {
        // Type Check
        if (!this.canAcceptType(item)) return false;
        
        // Max Item Check for Weapon Slots (Primary/Secondary)
        if (this.maxItemCount !== null) {
            let currentCount = this.items.length;
            if (ignoreItem && this.items.includes(ignoreItem)) currentCount--;
            if (currentCount >= this.maxItemCount) return false;
        }

        // Bounds check
        if (x < 0 || y < 0 || x + item.width > this.width || y + item.height > this.height) {
            return false;
        }

        // Collision check
        // Check every cell the new item would occupy
        for (let i = 0; i < item.width; i++) {
            for (let j = 0; j < item.height; j++) {
                const checkX = x + i;
                const checkY = y + j;

                // Check against all other items
                for (const existingItem of this.items) {
                    if (existingItem === ignoreItem) continue;

                    // Simple AABB collision for grid cells
                    if (checkX >= existingItem.x && checkX < existingItem.x + existingItem.width &&
                        checkY >= existingItem.y && checkY < existingItem.y + existingItem.height) {
                        return false;
                    }
                }
            }
        }

        return true;
    }

    getGridCoordinates(localX, localY) {
        const rect = this.element.getBoundingClientRect();
        const relX = localX - rect.left;
        const relY = localY - rect.top;

        const step = this.gridSize + this.gap;

        return {
            x: Math.round(relX / step),
            y: Math.round(relY / step)
        };
    }

    highlight(x, y, w, h, valid) {
        const cells = this.element.children;
        const step = this.gridSize + this.gap;

        for (let i = 0; i < w; i++) {
            for (let j = 0; j < h; j++) {
                const cx = x + i;
                const cy = y + j;

                if (cx >= 0 && cx < this.width && cy >= 0 && cy < this.height) {
                    const idx = cy * this.width + cx;
                    if (cells[idx]) {
                        cells[idx].classList.add(valid ? 'cell-valid' : 'cell-invalid');
                    }
                }
            }
        }
    }

    clearHighlights() {
        const cells = this.element.children;
        for (let cell of cells) {
            cell.classList.remove('cell-valid', 'cell-invalid');
        }
    }
}
