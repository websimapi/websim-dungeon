
import { Tooltip } from './Tooltip.js';
import { Container } from './Container.js';

export class InventorySystem {
    constructor() {
        this.containers = [];
        this.dragItem = null;
        this.dragSourceContainer = null;
        this.dragOffset = { x: 0, y: 0 }; 
        this.ghostElement = document.getElementById('drag-ghost');
        // Ensure ghost uses hardware acceleration
        this.ghostElement.style.willChange = 'transform';
        this.ghostElement.style.top = '0';
        this.ghostElement.style.left = '0';
        
        this.onDropItem = null; 
        this.onItemRightClick = null; 

        this.tooltip = new Tooltip();

        this.setupGlobalEvents();
        // this.setupDraggableWindows(); // Disabled in new UI refactor as static layout is preferred

        this.sounds = {
            pickup: new Audio('pickup.mp3'),
            place: new Audio('place.mp3'),
            error: new Audio('error.mp3')
        };

        Object.values(this.sounds).forEach(s => s.volume = 0.4);
        
        // State for distinguishing tap vs drag
        this.dragStartTime = 0;
        this.dragHasMoved = false;

        // Window dragging state
        this.dragWindow = null;
        this.dragWindowData = null; 
    }

    setupDraggableWindows() {
        const handles = document.querySelectorAll('.label[data-drag-handle="true"]');
        handles.forEach(handle => {
            if (!handle.hasAttribute('data-bound')) {
                this.bindWindowDrag(handle);
            }
        });
    }

    bindWindowDrag(handle) {
        // Disabled drag for standard containers in new UI
        // handle.setAttribute('data-bound', 'true');
        // ... (drag logic removed/disabled)
    }

    createContainer(elementId, width, height, allowedSlot = null) {
        const el = document.getElementById(elementId);
        if (!el) {
            console.error(`InventorySystem.createContainer: element with id "${elementId}" not found; skipping container creation.`);
            return null;
        }

        const container = new Container(elementId, width, height, this, allowedSlot);
        this.containers.push(container);
        return container;
    }
    
    createExternalContainer(id, title, width, height, unrevealedItems = []) {
        return this.createExternalTabbedContainer(id, title, [
            { name: 'CONTENTS', width, height, id: id, items: [] } 
        ], unrevealedItems);
    }

    createExternalTabbedContainer(wrapperId, title, tabsConfig, unrevealedItems = []) {
        if (document.getElementById('wrapper-' + wrapperId)) {
            return this.containers.find(c => c.element && c.element.id === tabsConfig[0].id);
        }

        // New Logic: Target the inventory-loot-col if it exists (Menu Open), otherwise fallback (shouldn't happen with new logic)
        const lootCol = document.getElementById('inventory-loot-col');
        const worldList = document.getElementById('world-containers-list'); // Fallback
        const targetParent = lootCol || worldList;

        if (!targetParent) {
            console.warn("No valid parent for external container.");
            return null;
        }
        
        const wrapper = document.createElement('div');
        wrapper.className = 'container-wrapper';
        wrapper.id = 'wrapper-' + wrapperId;
        
        const label = document.createElement('div');
        label.className = 'label';
        label.textContent = title;
        // label.dataset.dragHandle = "true"; // Disabled drag for now in fixed layout
        
        label.onclick = function(e) {
            wrapper.classList.toggle('collapsed');
            this.classList.toggle('minimized');
        };
        wrapper.appendChild(label);
        
        const tabHeader = document.createElement('div');
        tabHeader.className = 'tab-header';
        
        const tabContentWrapper = document.createElement('div');
        tabContentWrapper.className = 'tab-wrapper'; 
        
        wrapper.appendChild(tabHeader);
        wrapper.appendChild(tabContentWrapper);
        
        // Append to the correct column (top of list)
        if (targetParent.firstChild) {
            targetParent.insertBefore(wrapper, targetParent.firstChild);
        } else {
            targetParent.appendChild(wrapper);
        }

        if (tabsConfig.length === 1) {
            tabHeader.style.display = 'none';
        }

        const createdContainers = [];

        tabsConfig.forEach((tab, index) => {
            const btn = document.createElement('button');
            btn.className = 'tab-btn' + (index === 0 ? ' active' : '');
            btn.textContent = tab.name;
            btn.onclick = () => {
                wrapper.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                wrapper.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById('tab-content-' + tab.id).classList.add('active');
            };
            tabHeader.appendChild(btn);

            const contentDiv = document.createElement('div');
            contentDiv.id = 'tab-content-' + tab.id;
            contentDiv.className = 'tab-content' + (index === 0 ? ' active' : '');
            
            const grid = document.createElement('div');
            grid.id = tab.id;
            grid.className = 'inventory-grid';
            contentDiv.appendChild(grid);
            
            tabContentWrapper.appendChild(contentDiv);

            const container = this.createContainer(tab.id, tab.width, tab.height);
            if (container) {
                createdContainers.push(container);
            }
        });

        if (unrevealedItems.length > 0 || (tabsConfig[0] && tabsConfig[0].unrevealed)) {
            const searchControls = document.createElement('div');
            searchControls.className = 'search-controls';
            
            const btn = document.createElement('button');
            btn.className = 'btn-search';
            btn.textContent = 'SEARCH';
            
            const progressCanvas = document.createElement('canvas');
            progressCanvas.className = 'search-progress';
            progressCanvas.width = 24;
            progressCanvas.height = 24;

            searchControls.appendChild(btn);
            searchControls.appendChild(progressCanvas);
            wrapper.appendChild(searchControls); 
            
            const primary = createdContainers[0];
            if (primary) {
                primary.unrevealedItems = unrevealedItems;
                primary.searchControls = searchControls;
                primary.searchBtn = btn;
                primary.searchCanvas = progressCanvas;
                primary.searchCtx = progressCanvas.getContext('2d');
                primary.isSearching = false;
                
                btn.onclick = () => primary.startSearch();
            }
        }

        return createdContainers[0] || null; 
    }
    
    removeExternalContainer(wrapperId) {
        const wrapper = document.getElementById('wrapper-' + wrapperId);
        if (!wrapper) return;
        
        const grids = wrapper.querySelectorAll('.inventory-grid');
        grids.forEach(grid => {
             const idx = this.containers.findIndex(c => c.element.id === grid.id);
             if (idx > -1) {
                 const c = this.containers[idx];
                 if (c.stopSearch) c.stopSearch();
                 this.containers.splice(idx, 1);
             }
        });
        
        wrapper.remove();
    }

    setupGlobalEvents() {
        window.addEventListener('mousemove', this.handleMove.bind(this));
        window.addEventListener('touchmove', this.handleMove.bind(this), { passive: false });

        window.addEventListener('mouseup', this.handleEnd.bind(this));
        window.addEventListener('touchend', this.handleEnd.bind(this));

        // Global dismiss for tooltips on mobile/touch when clicking empty space
        window.addEventListener('touchstart', (e) => {
            const isItem = e.target.closest('.item');
            const isBuff = e.target.closest('.buff-icon');
            const isHotbar = e.target.closest('.hotbar-slot');
            
            // If not tapping something that should have a tooltip, hide it.
            if (!isItem && !isBuff && !isHotbar) {
                this.tooltip.hide();
            }
        });
    }

    startDrag(item, container, event, startSlotX, startSlotY) {
        this.dragItem = item;
        this.dragSourceContainer = container;
        this.dragStartTime = Date.now();
        this.dragHasMoved = false;

        const clientX = event.touches ? event.touches[0].clientX : event.clientX;
        const clientY = event.touches ? event.touches[0].clientY : event.clientY;

        const itemRect = item.element.getBoundingClientRect();
        
        this.dragOffset.x = clientX - itemRect.left;
        this.dragOffset.y = clientY - itemRect.top;

        this.dragStartCoords = { x: startSlotX, y: startSlotY };

        item.element.classList.add('dragging');
        this.ghostElement.innerHTML = '';
        const img = item.element.querySelector('img').cloneNode(true);
        this.ghostElement.appendChild(img);
        this.ghostElement.classList.remove('hidden');

        this.ghostElement.style.width = itemRect.width + 'px';
        this.ghostElement.style.height = itemRect.height + 'px';
        this.ghostElement.style.borderColor = item.element.style.borderColor;
        this.ghostElement.style.backgroundColor = item.element.style.backgroundColor;

        this.updateGhostPosition(clientX, clientY);
        this.tooltip.hide();

        this.playSound('pickup');
    }

    handleMove(event) {
        const clientX = event.touches ? event.touches[0].clientX : event.clientX;
        const clientY = event.touches ? event.touches[0].clientY : event.clientY;

        // Handle Item Drag
        if (!this.dragItem) return;
        event.preventDefault(); // Prevent scroll on mobile
        
        this.dragHasMoved = true;

        this.updateGhostPosition(clientX, clientY);

        this.containers.forEach(c => {
            c.clearHighlights();
            if (c.canAcceptType(this.dragItem)) {
                c.element.classList.add('container-compatible');
            } else {
                c.element.classList.remove('container-compatible');
            }
        });

        const targetContainer = this.getContainerAt(clientX, clientY);

        if (targetContainer) {
            const gridPos = targetContainer.getGridCoordinates(
                clientX - this.dragOffset.x, 
                clientY - this.dragOffset.y
            );

            const valid = targetContainer.canPlaceItem(this.dragItem, gridPos.x, gridPos.y, this.dragItem);
            targetContainer.highlight(gridPos.x, gridPos.y, this.dragItem.width, this.dragItem.height, valid);
        }
    }

    handleEnd(event) {
        if (!this.dragItem) return;

        const clientX = event.changedTouches ? event.changedTouches[0].clientX : event.clientX;
        const clientY = event.changedTouches ? event.changedTouches[0].clientY : event.clientY;
        
        const duration = Date.now() - this.dragStartTime;
        const isTap = duration < 250 && !this.dragHasMoved;

        if (isTap) {
             const item = this.dragItem;
             const sourceContainer = this.dragSourceContainer;
             const originalX = this.dragStartCoords.x;
             const originalY = this.dragStartCoords.y;

             item.x = originalX;
             item.y = originalY;
             item.container = sourceContainer;
             
             if (!sourceContainer.items.includes(item)) sourceContainer.items.push(item);

             if (item.element) {
                item.element.classList.remove('dragging');
                item.element.style.opacity = '1';
                item.element.style.display = 'flex';
                item.element.style.transform = 'none';
                item.element.style.left = ''; 
                item.element.style.top = '';
            }
            sourceContainer.renderItem(item);

            this.ghostElement.classList.add('hidden');
            this.containers.forEach(c => {
                c.clearHighlights();
                c.element.classList.remove('container-compatible');
            });
            this.dragItem = null;
            this.dragSourceContainer = null;
            
            this.tooltip.show(item);
            return;
        }

        const targetContainer = this.getContainerAt(clientX, clientY);

        let success = false;
        const originalX = this.dragStartCoords.x;
        const originalY = this.dragStartCoords.y;
        const sourceContainer = this.dragSourceContainer;
        const item = this.dragItem;

        this.containers.forEach(c => c.removeItem(item));

        if (targetContainer) {
            const gridPos = targetContainer.getGridCoordinates(
                clientX - this.dragOffset.x, 
                clientY - this.dragOffset.y
            );

            if (targetContainer.canPlaceItem(item, gridPos.x, gridPos.y)) {
                if (targetContainer.addItemAt(item, gridPos.x, gridPos.y)) {
                    success = true;
                }
            } 
            
            if (!success) {
                if (targetContainer.addItemAuto(item)) {
                    success = true;
                }
            }
        } else {
            if (this.onDropItem) {
                this.onDropItem(item);
                success = true; 
                this.playSound('place');
                
                if (item.element && item.element.parentNode) {
                    item.element.parentNode.removeChild(item.element);
                }
                item.element = null;
            }
        }

        if (success) {
            this.playSound('place');
            
            if (item.quantity <= 0) {
                if (item.element && item.element.parentNode) {
                    item.element.parentNode.removeChild(item.element);
                }
                item.element = null; 
            } else if (item.element) {
                item.element.classList.remove('dragging');
                item.element.style.opacity = '1';
                item.element.style.display = 'flex';
                item.element.style.transform = '';
                if (item.container && (!item.element.parentNode || item.element.parentNode !== item.container.element)) {
                     item.container.renderItem(item);
                }
            }
        } else {
            if (sourceContainer) {
                item.x = originalX;
                item.y = originalY;
                item.container = sourceContainer;
                sourceContainer.items.push(item);
                
                if (item.element) {
                    item.element.classList.remove('dragging');
                    item.element.style.opacity = '1';
                    item.element.style.display = 'flex';
                    item.element.style.transform = 'none';
                    item.element.style.left = ''; 
                    item.element.style.top = '';
                }
                
                sourceContainer.renderItem(item);
            }
        }

        this.ghostElement.classList.add('hidden');
        this.containers.forEach(c => {
            c.clearHighlights();
            c.element.classList.remove('container-compatible');
        });

        this.dragItem = null;
        this.dragSourceContainer = null;
    }

    updateGhostPosition(x, y) {
        const tx = x - this.dragOffset.x;
        const ty = y - this.dragOffset.y;
        this.ghostElement.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    }

    getContainerAt(x, y) {
        return this.containers.find(c => {
            if (c.element.offsetParent === null) return false; // Important check for hidden tabs
            const rect = c.element.getBoundingClientRect();
            return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        });
    }

    adjustColor(color, factor = 0.2) {
        let c = color.substring(1);
        if (c.length === 3) c = c.split('').map(x=>x+x).join('');
        const num = parseInt(c, 16);
        let r = (num >> 16) & 255;
        let g = (num >> 8) & 255;
        let b = num & 255;
        
        r = Math.floor(r * factor);
        g = Math.floor(g * factor);
        b = Math.floor(b * factor);
        
        return `rgb(${r},${g},${b})`;
    }

    playSound(name) {
        const sound = this.sounds[name];
        if (sound) {
            sound.currentTime = 0;
            sound.play().catch(e => {});
        }
    }
}
