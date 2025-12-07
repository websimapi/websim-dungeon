
export class WindowWidget {
    constructor(id, title, tabs = []) {
        this.id = id;
        this.title = title;
        this.tabs = tabs;
        this.activeTabIndex = 0;
        this.element = this.build();
    }

    build() {
        // Main Container
        const win = document.createElement('div');
        win.className = 'ui-window hidden';
        win.id = this.id;
        
        // Header
        const header = document.createElement('div');
        header.className = 'window-header';
        
        const titleEl = document.createElement('div');
        titleEl.className = 'window-title';
        titleEl.textContent = this.title;
        
        const closeBtn = document.createElement('button');
        closeBtn.className = 'window-close-btn';
        closeBtn.textContent = 'X';
        closeBtn.onclick = () => this.close();

        header.appendChild(titleEl);
        header.appendChild(closeBtn);
        win.appendChild(header);

        // Tabs
        if (this.tabs.length > 0) {
            const tabsContainer = document.createElement('div');
            tabsContainer.className = 'window-tabs';
            
            this.tabs.forEach((tabName, index) => {
                const btn = document.createElement('button');
                btn.className = `window-tab-btn ${index === 0 ? 'active' : ''}`;
                btn.textContent = tabName;
                btn.dataset.index = index;
                btn.onclick = () => this.selectTab(index);
                tabsContainer.appendChild(btn);
            });
            win.appendChild(tabsContainer);
        }

        // Content Area
        const contentArea = document.createElement('div');
        contentArea.className = 'window-content-area';

        // Content Sections for each tab
        this.tabs.forEach((tabName, index) => {
            const content = document.createElement('div');
            content.className = `window-tab-content ${index === 0 ? 'active' : ''}`;
            content.id = this.getContentId(tabName);
            contentArea.appendChild(content);
        });

        win.appendChild(contentArea);
        
        // Dragging Logic
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;

        const onMouseDown = (e) => {
            e.preventDefault();
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            
            // Get computed style for current position (handling transforms)
            // But we set left/top on dragging
            const rect = win.getBoundingClientRect();
            // If centered via transform translate(-50%), we need to switch to absolute pixels relative to parent
            // Or just adjust left/top
            
            // Simpler: Just rely on offsets
            initialLeft = win.offsetLeft;
            initialTop = win.offsetTop;
            
            // Disable transition during drag
            win.style.transition = 'none';
        };

        const onMouseMove = (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            
            // Remove transform centering if dragging starts
            win.style.transform = 'none';
            win.style.left = (initialLeft + dx) + 'px';
            win.style.top = (initialTop + dy) + 'px';
        };

        const onMouseUp = () => {
            isDragging = false;
            win.style.transition = '';
        };

        header.addEventListener('mousedown', onMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        return win;
    }

    getContentId(tabName) {
        return `${this.id}-tab-${tabName.toLowerCase().replace(/\s+/g, '-')}`;
    }

    selectTab(index) {
        this.activeTabIndex = index;
        
        // Update Buttons
        const btns = this.element.querySelectorAll('.window-tab-btn');
        btns.forEach((btn, i) => {
            if (i === index) btn.classList.add('active');
            else btn.classList.remove('active');
        });

        // Update Content
        const contents = this.element.querySelectorAll('.window-tab-content');
        contents.forEach((content, i) => {
            if (i === index) content.classList.add('active');
            else content.classList.remove('active');
        });
    }

    open() {
        this.element.classList.remove('hidden');
        // Reset z-index handling could go here
    }

    close() {
        this.element.classList.add('hidden');
    }

    toggle() {
        if (this.element.classList.contains('hidden')) {
            this.open();
        } else {
            this.close();
        }
    }
    
    isOpen() {
        return !this.element.classList.contains('hidden');
    }
}
