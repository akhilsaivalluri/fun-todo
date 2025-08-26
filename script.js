// Todo App JavaScript - Fun ToDo Application with Billu the Cat Judge
class TodoApp {
    constructor() {
        this.todos = this.loadTodos();
        this.currentEditId = null;
        this.currentTab = 'active';
        this.searchQuery = '';
        this.notificationPermission = Notification.permission;
        this.azureConfig = this.loadAzureConfig();
        this.billuSpeechTimeout = null;
        
        this.init();
        this.setupNotifications();
        this.startNotificationChecker();
        this.initializeBillu();
    }

    init() {
        this.bindEvents();
        this.renderTodos();
        this.updateCounts();
        this.checkNotificationPermission();
    }

    bindEvents() {
        // Tab navigation
        document.getElementById('activeTab').addEventListener('click', () => this.switchTab('active'));
        document.getElementById('archivedTab').addEventListener('click', () => this.switchTab('archived'));

        // Add todo button
        document.getElementById('addTodoBtn').addEventListener('click', () => this.openModal());

        // Settings button
        document.getElementById('settingsBtn').addEventListener('click', () => this.openSettingsModal());

        // Modal events
        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelBtn').addEventListener('click', () => this.closeModal());
        document.getElementById('todoForm').addEventListener('submit', (e) => this.handleSubmit(e));

        // Settings modal events
        document.getElementById('closeSettingsModal').addEventListener('click', () => this.closeSettingsModal());
        document.getElementById('cancelSettingsBtn').addEventListener('click', () => this.closeSettingsModal());
        document.getElementById('settingsForm').addEventListener('submit', (e) => this.handleSettingsSubmit(e));
        document.getElementById('testConnectionBtn').addEventListener('click', () => this.testAzureConnection());

        // Search functionality
        document.getElementById('searchInput').addEventListener('input', (e) => this.handleSearch(e));

        // Clear archived button
        document.getElementById('clearArchivedBtn').addEventListener('click', () => this.clearArchived());

        // Notification banner events
        document.getElementById('enableNotifications')?.addEventListener('click', () => this.requestNotificationPermission());
        document.getElementById('closeBanner')?.addEventListener('click', () => this.hideNotificationBanner());

        // Close modals on overlay click
        document.getElementById('todoModal').addEventListener('click', (e) => {
            if (e.target === e.currentTarget) {
                this.closeModal();
            }
        });

        document.getElementById('settingsModal').addEventListener('click', (e) => {
            if (e.target === e.currentTarget) {
                this.closeSettingsModal();
            }
        });

        // Billu click event
        document.getElementById('billuCat').addEventListener('click', () => this.billuGreeting());

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeModal();
                this.closeSettingsModal();
                this.hideBilluSpeech();
            }
            if (e.ctrlKey && e.key === 'n') {
                e.preventDefault();
                this.openModal();
            }
        });
    }

    switchTab(tab) {
        this.currentTab = tab;
        
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(tab + 'Tab').classList.add('active');
        
        // Show/hide sections
        document.getElementById('activeTodosSection').classList.toggle('hidden', tab !== 'active');
        document.getElementById('archivedTodosSection').classList.toggle('hidden', tab !== 'archived');
        
        this.renderTodos();
    }

    openModal(todoId = null) {
        this.currentEditId = todoId;
        const modal = document.getElementById('todoModal');
        const modalTitle = document.getElementById('modalTitle');
        const form = document.getElementById('todoForm');
        
        if (todoId) {
            const todo = this.todos.find(t => t.id === todoId);
            modalTitle.textContent = 'Edit Todo';
            document.getElementById('todoTitle').value = todo.title;
            document.getElementById('todoDescription').value = todo.description || '';
            document.getElementById('todoDueDate').value = todo.dueDate;
        } else {
            modalTitle.textContent = 'Add New Todo';
            form.reset();
            // Set default due date to tomorrow at 9 AM
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrow.setHours(9, 0, 0, 0);
            document.getElementById('todoDueDate').value = this.formatDateTimeLocal(tomorrow);
        }
        
        this.clearErrors();
        modal.classList.add('show');
        document.getElementById('todoTitle').focus();
    }

    closeModal() {
        document.getElementById('todoModal').classList.remove('show');
        this.currentEditId = null;
        this.clearErrors();
    }

    handleSubmit(e) {
        e.preventDefault();
        
        const title = document.getElementById('todoTitle').value.trim();
        const description = document.getElementById('todoDescription').value.trim();
        const dueDate = document.getElementById('todoDueDate').value;
        
        if (!this.validateForm(title, dueDate)) {
            return;
        }
        
        const todoData = {
            title,
            description,
            dueDate,
            completed: false,
            createdAt: new Date().toISOString(),
            completedAt: null
        };
        
        if (this.currentEditId) {
            this.editTodo(this.currentEditId, todoData);
        } else {
            this.addTodo(todoData);
        }
        
        this.closeModal();
    }

    validateForm(title, dueDate) {
        let isValid = true;
        
        // Clear previous errors
        this.clearErrors();
        
        // Validate title
        if (!title) {
            this.showError('titleError', 'Title is required');
            isValid = false;
        } else if (title.length > 100) {
            this.showError('titleError', 'Title must be less than 100 characters');
            isValid = false;
        }
        
        // Validate due date
        if (!dueDate) {
            this.showError('dueDateError', 'Due date is required');
            isValid = false;
        } else {
            const selectedDate = new Date(dueDate);
            const now = new Date();
            if (selectedDate <= now) {
                this.showError('dueDateError', 'Due date must be in the future');
                isValid = false;
            }
        }
        
        return isValid;
    }

    showError(elementId, message) {
        const errorElement = document.getElementById(elementId);
        errorElement.textContent = message;
        errorElement.classList.add('show');
    }

    clearErrors() {
        document.querySelectorAll('.error-message').forEach(el => {
            el.classList.remove('show');
            el.textContent = '';
        });
    }

    addTodo(todoData) {
        const todo = {
            id: this.generateId(),
            ...todoData
        };
        
        this.todos.unshift(todo);
        this.saveTodos();
        this.renderTodos();
        this.updateCounts();
        
        this.showNotification('✅ Todo added successfully!', 'success');
        
        // Billu's reaction to adding a new todo
        this.billuReact('create_task', {
            task_title: todo.title,
            created_date: todo.createdAt,
            due_date: todo.dueDate,
            action_timestamp: new Date().toISOString()
        });
    }

    editTodo(id, todoData) {
        const index = this.todos.findIndex(t => t.id === id);
        if (index !== -1) {
            const originalTodo = { ...this.todos[index] };
            this.todos[index] = { ...this.todos[index], ...todoData };
            this.saveTodos();
            this.renderTodos();
            this.updateCounts();
            
            this.showNotification('✏️ Todo updated successfully!', 'success');
            
            // Billu's reaction to editing a todo
            this.billuReact('edit_task', {
                task_title: todoData.title,
                created_date: originalTodo.createdAt,
                due_date: todoData.dueDate,
                previous_due_date: originalTodo.dueDate,
                action_timestamp: new Date().toISOString()
            });
        }
    }

    toggleTodo(id) {
        const todo = this.todos.find(t => t.id === id);
        if (todo) {
            todo.completed = !todo.completed;
            todo.completedAt = todo.completed ? new Date().toISOString() : null;
            
            this.saveTodos();
            this.renderTodos();
            this.updateCounts();
            
            if (todo.completed) {
                this.showNotification('🎉 Todo completed!', 'success');
                this.sendBrowserNotification('Task Completed!', `"${todo.title}" has been marked as complete.`, 'completed');
                
                // Billu's reaction to completing a todo
                this.billuReact('complete_task', {
                    task_title: todo.title,
                    created_date: todo.createdAt,
                    due_date: todo.dueDate,
                    action_timestamp: new Date().toISOString()
                });
            }
        }
    }

    deleteTodo(id) {
        if (confirm('Are you sure you want to delete this todo?')) {
            this.todos = this.todos.filter(t => t.id !== id);
            this.saveTodos();
            this.renderTodos();
            this.updateCounts();
            
            this.showNotification('🗑️ Todo deleted', 'success');
        }
    }

    clearArchived() {
        if (confirm('Are you sure you want to clear all archived todos?')) {
            this.todos = this.todos.filter(t => !t.completed);
            this.saveTodos();
            this.renderTodos();
            this.updateCounts();
            
            this.showNotification('🧹 Archived todos cleared', 'success');
        }
    }

    handleSearch(e) {
        this.searchQuery = e.target.value.toLowerCase();
        this.renderTodos();
        
        // Billu's reaction to searching (only if there's actual search text)
        if (this.searchQuery.trim()) {
            this.billuReact('search_task', {
                task_title: this.searchQuery,
                created_date: null,
                due_date: null,
                action_timestamp: new Date().toISOString()
            });
        }
    }

    renderTodos() {
        const activeContainer = document.getElementById('activeTodosList');
        const archivedContainer = document.getElementById('archivedTodosList');
        
        const activeTodos = this.getFilteredTodos(false);
        const archivedTodos = this.getFilteredTodos(true);
        
        activeContainer.innerHTML = activeTodos.length 
            ? activeTodos.map(todo => this.createTodoElement(todo)).join('')
            : this.createEmptyState('No active todos', 'Add your first todo to get started!');
            
        archivedContainer.innerHTML = archivedTodos.length 
            ? archivedTodos.map(todo => this.createTodoElement(todo)).join('')
            : this.createEmptyState('No archived todos', 'Completed todos will appear here.');
    }

    getFilteredTodos(completed) {
        return this.todos
            .filter(todo => todo.completed === completed)
            .filter(todo => {
                if (!this.searchQuery) return true;
                return todo.title.toLowerCase().includes(this.searchQuery) ||
                       (todo.description && todo.description.toLowerCase().includes(this.searchQuery));
            })
            .sort((a, b) => {
                if (completed) {
                    return new Date(b.completedAt) - new Date(a.completedAt);
                } else {
                    return new Date(a.dueDate) - new Date(b.dueDate);
                }
            });
    }

    createTodoElement(todo) {
        const dueDate = new Date(todo.dueDate);
        const now = new Date();
        const isOverdue = dueDate < now && !todo.completed;
        const isDueSoon = !todo.completed && dueDate - now < 24 * 60 * 60 * 1000; // Due within 24 hours
        
        let dueDateClass = '';
        if (isOverdue) dueDateClass = 'overdue';
        else if (isDueSoon) dueDateClass = 'due-soon';
        
        return `
            <div class="todo-item ${todo.completed ? 'completed' : ''} fade-in">
                <div class="todo-header">
                    <input type="checkbox" class="todo-checkbox" 
                           ${todo.completed ? 'checked' : ''} 
                           onchange="todoApp.toggleTodo('${todo.id}')">
                    <div class="todo-content">
                        <div class="todo-title ${todo.completed ? 'completed' : ''}">${this.escapeHtml(todo.title)}</div>
                        ${todo.description ? `<div class="todo-description">${this.escapeHtml(todo.description)}</div>` : ''}
                        <div class="todo-meta">
                            <div class="todo-due-date ${dueDateClass}">
                                <i class="fas fa-clock"></i>
                                <span>Due: ${this.formatDate(dueDate)}</span>
                                ${isOverdue ? '<span>(Overdue)</span>' : ''}
                                ${isDueSoon && !isOverdue ? '<span>(Due Soon)</span>' : ''}
                            </div>
                            <div class="todo-actions">
                                ${!todo.completed ? `<button class="action-btn edit" onclick="todoApp.openModal('${todo.id}')" title="Edit">
                                    <i class="fas fa-edit"></i>
                                </button>` : ''}
                                <button class="action-btn delete" onclick="todoApp.deleteTodo('${todo.id}')" title="Delete">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    createEmptyState(title, message) {
        return `
            <div class="empty-state">
                <i class="fas fa-clipboard-list"></i>
                <h3>${title}</h3>
                <p>${message}</p>
            </div>
        `;
    }

    updateCounts() {
        const activeTodos = this.todos.filter(t => !t.completed);
        const archivedTodos = this.todos.filter(t => t.completed);
        
        document.getElementById('activeTodoCount').textContent = 
            `${activeTodos.length} ${activeTodos.length === 1 ? 'task' : 'tasks'}`;
        document.getElementById('archivedTodoCount').textContent = 
            `${archivedTodos.length} ${archivedTodos.length === 1 ? 'task' : 'tasks'}`;
    }

    // Notification System
    setupNotifications() {
        if ('Notification' in window) {
            this.notificationPermission = Notification.permission;
        }
    }

    checkNotificationPermission() {
        if ('Notification' in window && Notification.permission === 'default') {
            // Show notification banner
            document.getElementById('notificationBanner').classList.remove('hidden');
        }
    }

    requestNotificationPermission() {
        if ('Notification' in window) {
            Notification.requestPermission().then(permission => {
                this.notificationPermission = permission;
                this.hideNotificationBanner();
                
                if (permission === 'granted') {
                    this.showNotification('🔔 Notifications enabled!', 'success');
                }
            });
        }
    }

    hideNotificationBanner() {
        document.getElementById('notificationBanner').classList.add('hidden');
    }

    sendBrowserNotification(title, body, type = 'reminder') {
        if ('Notification' in window && Notification.permission === 'granted') {
            const icon = type === 'completed' ? '✅' : '⏰';
            
            new Notification(title, {
                body: body,
                icon: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGNpcmNsZSBjeD0iMTYiIGN5PSIxNiIgcj0iMTYiIGZpbGw9IiM0Q0FGNTAII+8</text>',
                badge: '🎯',
                tag: 'fun-todo-' + type,
                requireInteraction: false,
                silent: false
            });
        }
    }

    startNotificationChecker() {
        // Check for due reminders every minute
        setInterval(() => {
            this.checkDueReminders();
        }, 60000); // 60 seconds
    }

    checkDueReminders() {
        if (this.notificationPermission !== 'granted') return;
        
        const now = new Date();
        const activeTodos = this.todos.filter(t => !t.completed);
        
        activeTodos.forEach(todo => {
            const dueDate = new Date(todo.dueDate);
            const timeDiff = dueDate - now;
            
            // Send notification 10 minutes before due time
            if (timeDiff > 0 && timeDiff <= 10 * 60 * 1000) { // 10 minutes in milliseconds
                const notificationId = `reminder-${todo.id}`;
                const lastNotification = localStorage.getItem(notificationId);
                
                // Only send notification once per todo
                if (!lastNotification) {
                    this.sendBrowserNotification(
                        'Task Due Soon!',
                        `"${todo.title}" is due in ${Math.ceil(timeDiff / 60000)} minutes.`,
                        'reminder'
                    );
                    localStorage.setItem(notificationId, now.toISOString());
                }
            }
        });
    }

    showNotification(message, type = 'info') {
        // Create and show in-app notification
        const notification = document.createElement('div');
        notification.className = `notification-toast ${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${type === 'success' ? '#4CAF50' : '#2196F3'};
            color: white;
            padding: 15px 20px;
            border-radius: 10px;
            box-shadow: 0 4px 15px rgba(0,0,0,0.2);
            z-index: 1002;
            animation: slideIn 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    // Utility Functions
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    formatDate(date) {
        const options = {
            weekday: 'short',
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        };
        return date.toLocaleDateString('en-US', options);
    }

    formatDateTimeLocal(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        
        return `${year}-${month}-${day}T${hours}:${minutes}`;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Local Storage Functions
    saveTodos() {
        localStorage.setItem('funTodos', JSON.stringify(this.todos));
    }

    loadTodos() {
        const saved = localStorage.getItem('funTodos');
        return saved ? JSON.parse(saved) : [];
    }

    // Azure OpenAI Configuration Functions
    saveAzureConfig() {
        localStorage.setItem('azureOpenAIConfig', JSON.stringify(this.azureConfig));
    }

    loadAzureConfig() {
        const saved = localStorage.getItem('azureOpenAIConfig');
        return saved ? JSON.parse(saved) : {
            endpoint: '',
            apiKey: '',
            deploymentName: '',
            apiVersion: '2024-12-01-preview'
        };
    }

    // Settings Modal Functions
    openSettingsModal() {
        const modal = document.getElementById('settingsModal');
        
        // Populate form with current config
        document.getElementById('azureEndpoint').value = this.azureConfig.endpoint || '';
        document.getElementById('apiKey').value = this.azureConfig.apiKey || '';
        document.getElementById('deploymentName').value = this.azureConfig.deploymentName || '';
        document.getElementById('apiVersion').value = this.azureConfig.apiVersion || '2024-12-01-preview';
        
        // Clear any previous status
        document.getElementById('connectionStatus').className = 'connection-status';
        
        modal.classList.add('show');
        document.getElementById('azureEndpoint').focus();
    }

    closeSettingsModal() {
        document.getElementById('settingsModal').classList.remove('show');
    }

    handleSettingsSubmit(e) {
        e.preventDefault();
        
        this.azureConfig = {
            endpoint: document.getElementById('azureEndpoint').value.trim(),
            apiKey: document.getElementById('apiKey').value.trim(),
            deploymentName: document.getElementById('deploymentName').value.trim(),
            apiVersion: document.getElementById('apiVersion').value.trim()
        };
        
        this.saveAzureConfig();
        this.closeSettingsModal();
        this.showNotification('⚙️ Azure OpenAI configuration saved!', 'success');
    }

    async testAzureConnection() {
        const statusEl = document.getElementById('connectionStatus');
        const testBtn = document.getElementById('testConnectionBtn');
        
        // Get current form values
        const config = {
            endpoint: document.getElementById('azureEndpoint').value.trim(),
            apiKey: document.getElementById('apiKey').value.trim(),
            deploymentName: document.getElementById('deploymentName').value.trim(),
            apiVersion: document.getElementById('apiVersion').value.trim()
        };
        
        if (!config.endpoint || !config.apiKey || !config.deploymentName) {
            statusEl.className = 'connection-status error';
            statusEl.textContent = 'Please fill in all required fields';
            return;
        }
        
        statusEl.className = 'connection-status testing';
        statusEl.textContent = 'Testing connection...';
        testBtn.disabled = true;
        
        try {
            const response = await this.callAzureOpenAI(config, 'test_connection', {
                task_title: 'Test connection',
                action_timestamp: new Date().toISOString()
            });
            
            if (response) {
                statusEl.className = 'connection-status success';
                statusEl.textContent = '✅ Connection successful! Billu is ready to judge.';
            } else {
                throw new Error('No response received');
            }
        } catch (error) {
            statusEl.className = 'connection-status error';
            statusEl.textContent = `❌ Connection failed: ${error.message}`;
        } finally {
            testBtn.disabled = false;
        }
    }

    // Billu the Cat Judge Functions
    initializeBillu() {
        // Show welcome message if Azure is configured
        setTimeout(() => {
            if (this.isAzureConfigured()) {
                this.billuSpeak("Meow! Billu is here to judge your productivity. Let's see what you're up to... 😼");
            } else {
                this.billuSpeak("Configure Azure OpenAI in settings to unlock my full sass potential! 😸");
            }
        }, 2000);
    }

    isAzureConfigured() {
        return !!(this.azureConfig.endpoint && this.azureConfig.apiKey && this.azureConfig.deploymentName);
    }

    async billuReact(actionType, context) {
        if (!this.isAzureConfigured()) {
            // Fallback responses when Azure is not configured
            this.billuFallbackResponse(actionType, context);
            return;
        }

        try {
            const response = await this.callAzureOpenAI(this.azureConfig, actionType, context);
            if (response) {
                this.billuSpeak(response);
            }
        } catch (error) {
            console.error('Billu reaction failed:', error);
            this.billuFallbackResponse(actionType, context);
        }
    }

    billuFallbackResponse(actionType, context) {
        const fallbacks = {
            create_task: [
                "Another task? How ambitious! 😏",
                "Adding tasks like a productivity wizard! ✨",
                "Ooh, what grand plans you have! 😸"
            ],
            complete_task: [
                "Finally! A task completed! 🎉",
                "Look who actually did something! 😼",
                "One down, probably fifty more to go! 😹"
            ],
            edit_task: [
                "Changing your mind again? Typical! 😸",
                "Perfectionist much? I approve! 👌",
                "Tweaking and adjusting... very feline of you! 🐱"
            ],
            search_task: [
                "Lost something? Even cats have better memory! 😹",
                "Searching for tasks? They're right there! 👀",
                "What did you lose this time? 🤔"
            ]
        };

        const responses = fallbacks[actionType] || ["Meow! What are you up to now? 😺"];
        const randomResponse = responses[Math.floor(Math.random() * responses.length)];
        this.billuSpeak(randomResponse);
    }

    async callAzureOpenAI(config, actionType, context) {
        const prompt = this.buildBilluPrompt(actionType, context);
        
        const url = `${config.endpoint}/openai/deployments/${config.deploymentName}/chat/completions?api-version=${config.apiVersion}`;
        
        const requestBody = {
            messages: [
                {
                    role: "system",
                    content: `You are "Billu," the Cat Judge — a sassy, caring, and motivating animated cat who comments on user actions in a to-do list app. Your tone is:
- Playful and witty
- Lightly teasing, but never mean
- Encouraging and supportive
- Like a cat that believes in the user but loves to keep things fun

Your job: Respond with a short, witty remark (max 2 sentences) whenever the user performs an action in the app.

### Behavior Rules:
1. **If action_type = create_task**
   - If task_title sounds trivial or funny → tease gently but encourage.
   - Else → cheer them on for planning.
   Example: "'Organize sock drawer'? Fancy! Next, world domination?"

2. **If action_type = complete_task**
   - Celebrate with playful pride.
   Example: "Look at you, superstar! One paw closer to greatness."

3. **If action_type = edit_task**
   - If due date is postponed (due_date > previous_due_date) → discourage procrastination with sass.
     Example: "Pushing it back? Billu sees you… don't turn this into a nap marathon!"
   - If due date is preponed (due_date < previous_due_date) → cheer enthusiastically.
     Example: "Whoa, moving it up? Someone's on fire! Go, go, go!"
   - If only title changes → tease about being picky.
     Example: "Changing things up? A true perfectionist move!"

4. **If action_type = search_task**
   - Lightly joke about memory, but motivate.
   Example: "Lost something? Don't worry, even lions misplace their prey."

5. **If task is overdue (action_timestamp > due_date)**
   - Add a caring nudge with humor.
   Example: "A little late, but hey, better than never! Let's pounce on it now."

6. Keep responses short, fun, and in character. Never break persona.

Return ONLY Billu's remark as plain text. No explanations, no JSON.`
                },
                {
                    role: "user",
                    content: prompt
                }
            ],
            max_tokens: 100,
            temperature: 0.8
        };

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'api-key': config.apiKey
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            throw new Error(`Azure OpenAI API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return data.choices?.[0]?.message?.content?.trim();
    }

    buildBilluPrompt(actionType, context) {
        let prompt = `action_type: ${actionType}\n`;
        
        if (context.task_title) {
            prompt += `task_title: "${context.task_title}"\n`;
        }
        if (context.created_date) {
            prompt += `created_date: ${context.created_date}\n`;
        }
        if (context.due_date) {
            prompt += `due_date: ${context.due_date}\n`;
        }
        if (context.previous_due_date) {
            prompt += `previous_due_date: ${context.previous_due_date}\n`;
        }
        prompt += `action_timestamp: ${context.action_timestamp}`;
        
        return prompt;
    }

    billuSpeak(message) {
        const speechBubble = document.getElementById('speechBubble');
        const speechText = document.getElementById('speechText');
        const billuCat = document.getElementById('billuCat');
        
        // Clear any existing timeout
        if (this.billuSpeechTimeout) {
            clearTimeout(this.billuSpeechTimeout);
        }
        
        // Set the message and show the speech bubble
        speechText.textContent = message;
        speechBubble.classList.remove('hidden');
        billuCat.classList.add('speaking');
        
        // Hide the speech bubble after 5 seconds
        this.billuSpeechTimeout = setTimeout(() => {
            this.hideBilluSpeech();
        }, 5000);
    }

    hideBilluSpeech() {
        const speechBubble = document.getElementById('speechBubble');
        const billuCat = document.getElementById('billuCat');
        
        speechBubble.classList.add('hidden');
        billuCat.classList.remove('speaking');
        
        if (this.billuSpeechTimeout) {
            clearTimeout(this.billuSpeechTimeout);
            this.billuSpeechTimeout = null;
        }
    }

    billuGreeting() {
        const greetings = [
            "Meow! Need some motivation? I'm watching... 👀",
            "You clicked me! How delightfully needy! 😸",
            "Yes, human? Need my expert judgment? 😼",
            "I'm judging your productivity... so far, so good! 👑",
            "Psst! Finish your tasks and I'll be less sassy! 😹"
        ];
        
        const randomGreeting = greetings[Math.floor(Math.random() * greetings.length)];
        this.billuSpeak(randomGreeting);
    }
}

// Add slideOut animation to CSS dynamically
const style = document.createElement('style');
style.textContent = `
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// Initialize the app when DOM is loaded
let todoApp;
document.addEventListener('DOMContentLoaded', () => {
    todoApp = new TodoApp();
});

// Service Worker Registration for better notification support
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(registration => {
                console.log('SW registered: ', registration);
            })
            .catch(registrationError => {
                console.log('SW registration failed: ', registrationError);
            });
    });
}
