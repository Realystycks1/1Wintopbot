// app.js - Основная логика приложения

// API конфигурация
const API_BASE_URL = 'https://your-backend.com/api';
const ADMIN_ID = '343780993';

// Глобальные переменные
let tg;
let appState = {
    user: null,
    isAdmin: false,
    currentGame: null,
    timer: null,
    lastSignalTime: null,
    gameHistory: [],
    refreshCooldown: 60 // секунд
};

// Инициализация приложения
document.addEventListener('DOMContentLoaded', async () => {
    try {
        // Инициализация Telegram WebApp
        tg = window.Telegram.WebApp;
        tg.expand();
        tg.setHeaderColor('#2D2D3A');
        tg.setBackgroundColor('#1A1A24');
        tg.enableClosingConfirmation();
        
        // Настройка обработчиков событий
        setupEventListeners();
        
        // Проверяем статус пользователя
        await checkUserStatus();
        
        // Инициализация таймера для обновления
        startGlobalTimer();
        
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        showNotification('Ошибка загрузки приложения', 'error');
        showOnboardingStep1();
    }
});

// ================ УТИЛИТЫ ================

function showScreen(screenId) {
    // Скрываем все экраны
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.add('hidden');
    });
    
    // Показываем нужный экран
    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.remove('hidden');
    }
}

function showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    const content = notification.querySelector('.notification-content');
    
    content.textContent = message;
    notification.className = `notification notification-${type}`;
    notification.classList.remove('hidden');
    
    // Автоматическое скрытие через 3 секунды
    setTimeout(() => {
        notification.classList.add('hidden');
    }, 3000);
}

// ================ ВАЛИДАЦИЯ ================

function validateUserId(userId) {
    // Удаляем все нецифровые символы
    const cleanId = userId.replace(/\D/g, '');
    
    // Проверка на админский ID
    if (cleanId === ADMIN_ID) {
        return 'ADMIN';
    }
    
    // Проверка длины обычного ID
    if (cleanId.length >= 5 && cleanId.length <= 13) {
        return 'VALID';
    }
    
    return 'INVALID';
}

// ================ ОБРАБОТЧИКИ СОБЫТИЙ ================

function setupEventListeners() {
    // Копирование промокода
    document.getElementById('copyPromocodeBtn').addEventListener('click', copyPromocode);
    
    // Чекбокс условий
    document.getElementById('conditionsCheckbox').addEventListener('change', toggleNextButton);
    
    // Кнопка Далее на шаге 1
    document.getElementById('step1NextBtn').addEventListener('click', goToStep2);
    
    // Ввод ID
    document.getElementById('userIdInput').addEventListener('input', validateUserIdInput);
    
    // Завершение регистрации
    document.getElementById('completeRegistrationBtn').addEventListener('click', completeRegistration);
    
    // Навигация по табам
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', switchTab);
    });
    
    // Карточки игр
    document.querySelectorAll('.game-card').forEach(card => {
        card.addEventListener('click', openGameScreen);
    });
    
    // Кнопка Назад
    document.getElementById('backToGamesBtn').addEventListener('click', backToGames);
    
    // Копирование ставки
    document.getElementById('copyBetBtn').addEventListener('click', copyBet);
    
    // Обновление игры
    document.getElementById('refreshGameBtn').addEventListener('click', refreshGameSignal);
    
    // Смена ID в профиле
    document.getElementById('changeIdBtn').addEventListener('click', startChangeIdProcess);
    
    // Навигация в админке
    document.querySelectorAll('.admin-nav-tab').forEach(tab => {
        if (tab.id !== 'adminLogoutBtn') {
            tab.addEventListener('click', switchAdminTab);
        }
    });
    
    // Выход из админки
    document.getElementById('adminLogoutBtn').addEventListener('click', logoutAdmin);
    
    // Рассылка в админке
    document.getElementById('sendBroadcastBtn').addEventListener('click', sendBroadcast);
    
    // Добавление администратора
    document.getElementById('addAdminBtn').addEventListener('click', addAdmin);
}

// ================ ОНБОРДИНГ ================

function showOnboardingStep1() {
    showScreen('onboardingStep1');
}

function copyPromocode() {
    const promocode = document.getElementById('promocodeText').textContent;
    navigator.clipboard.writeText(promocode)
        .then(() => {
            showNotification('Промокод скопирован!', 'success');
        })
        .catch(err => {
            console.error('Ошибка копирования:', err);
            showNotification('Ошибка копирования', 'error');
        });
}

function toggleNextButton() {
    const checkbox = document.getElementById('conditionsCheckbox');
    const nextBtn = document.getElementById('step1NextBtn');
    nextBtn.disabled = !checkbox.checked;
}

function goToStep2() {
    showScreen('onboardingStep2');
}

function validateUserIdInput(e) {
    const input = e.target;
    const value = input.value;
    const status = validateUserId(value);
    const completeBtn = document.getElementById('completeRegistrationBtn');
    const statusElement = document.getElementById('validationStatus');
    
    input.classList.remove('valid', 'invalid', 'admin');
    statusElement.textContent = '';
    
    switch (status) {
        case 'ADMIN':
            input.classList.add('admin');
            statusElement.textContent = '🛡️ Администраторский доступ';
            statusElement.className = 'validation-status admin-status';
            completeBtn.disabled = false;
            break;
        case 'VALID':
            input.classList.add('valid');
            statusElement.textContent = '✓ ID корректен';
            statusElement.className = 'validation-status valid-status';
            completeBtn.disabled = false;
            break;
        case 'INVALID':
            input.classList.add('invalid');
            statusElement.textContent = '⚠️ ID должен содержать 5-13 цифр';
            statusElement.className = 'validation-status invalid-status';
            completeBtn.disabled = true;
            break;
    }
}

async function completeRegistration() {
    const userId = document.getElementById('userIdInput').value.replace(/\D/g, '');
    const status = validateUserId(userId);
    
    if (status === 'INVALID') {
        showNotification('Некорректный ID', 'error');
        return;
    }
    
    const loadingBtn = document.getElementById('completeRegistrationBtn');
    const originalText = loadingBtn.innerHTML;
    loadingBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Обработка...';
    loadingBtn.disabled = true;
    
    try {
        const response = await fetch(`${API_BASE_URL}/save_user`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                telegram_id: tg.initDataUnsafe.user?.id,
                win_id: userId,
                is_admin_check: status === 'ADMIN'
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            appState.user = data.user;
            appState.isAdmin = data.is_admin;
            
            if (appState.isAdmin) {
                showNotification('Добро пожаловать, администратор!', 'success');
                setTimeout(() => {
                    showAdminApp();
                    loadAdminData();
                }, 1500);
            } else {
                showNotification('Регистрация успешно завершена!', 'success');
                setTimeout(() => {
                    showMainApp();
                }, 1500);
            }
        } else {
            showNotification(data.error || 'Ошибка регистрации', 'error');
        }
    } catch (error) {
        console.error('Ошибка регистрации:', error);
        showNotification('Ошибка соединения', 'error');
    } finally {
        loadingBtn.innerHTML = originalText;
        loadingBtn.disabled = false;
    }
}

// ================ ОСНОВНОЙ ИНТЕРФЕЙС ================

async function checkUserStatus() {
    try {
        const response = await fetch(`${API_BASE_URL}/check_user`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                telegram_id: tg.initDataUnsafe.user?.id
            })
        });
        
        const data = await response.json();
        
        if (data.has_passed_onboarding) {
            appState.user = data.user;
            appState.isAdmin = data.is_admin;
            
            if (appState.isAdmin) {
                showAdminApp();
                loadAdminData();
            } else {
                showMainApp();
            }
        } else {
            showOnboardingStep1();
        }
    } catch (error) {
        console.error('Ошибка проверки статуса:', error);
        // В режиме разработки показываем онбординг
        showOnboardingStep1();
    }
}

function showMainApp() {
    showScreen('mainApp');
    updateProfileInfo();
    showGamesTab();
}

function showAdminApp() {
    showScreen('adminApp');
    showAdminStatsTab();
}

function switchTab(e) {
    const tabId = e.currentTarget.getAttribute('data-tab');
    
    // Обновляем активные табы
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    e.currentTarget.classList.add('active');
    
    // Показываем соответствующий контент
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(tabId).classList.add('active');
}

function showGamesTab() {
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
        if (tab.getAttribute('data-tab') === 'gamesTab') {
            tab.classList.add('active');
        }
    });
    
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById('gamesTab').classList.add('active');
}

function updateProfileInfo() {
    if (!appState.user) return;
    
    document.getElementById('userGreeting').textContent = `Привет, ${appState.user.win_id}!`;
    document.getElementById('profileUserId').textContent = appState.user.win_id;
    document.getElementById('userIdStat').textContent = appState.user.win_id;
    document.getElementById('regDateStat').textContent = new Date(appState.user.registration_date).toLocaleDateString('ru-RU');
    document.getElementById('signalsCount').textContent = appState.user.signals_requested || 0;
}

// ================ ИГРЫ ================

const GAMES = {
    mines: {
        name: 'Mines',
        icon: 'fas fa-bomb',
        getSignal: async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/get_signal`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        telegram_id: tg.initDataUnsafe.user?.id,
                        game: 'mines'
                    })
                });
                
                return await response.json();
            } catch (error) {
                console.error('Ошибка получения сигнала:', error);
                return null;
            }
        },
        render: (signal) => {
            renderMinesField(signal);
        },
        getBetText: (signal) => {
            const positions = signal.stars.map(pos => `(${Math.floor(pos/5)+1},${(pos%5)+1})`);
            return `Mines: Ставьте на клетки ${positions.join(', ')}`;
        }
    },
    luckyjet: {
        name: 'Lucky Jet',
        icon: 'fas fa-plane',
        getSignal: async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/get_signal`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        telegram_id: tg.initDataUnsafe.user?.id,
                        game: 'luckyjet'
                    })
                });
                
                return await response.json();
            } catch (error) {
                console.error('Ошибка получения сигнала:', error);
                return null;
            }
        },
        render: (signal) => {
            document.getElementById('multiplierValue').textContent = `x${signal.multiplier.toFixed(2)}`;
        },
        getBetText: (signal) => {
            return `Lucky Jet: Выводите ставку на множителе x${signal.multiplier.toFixed(2)}`;
        }
    },
    // Аналогичные функции для других игр...
};

function openGameScreen(e) {
    const gameCard = e.currentTarget;
    const gameType = gameCard.getAttribute('data-game');
    
    if (!GAMES[gameType]) return;
    
    appState.currentGame = gameType;
    
    // Обновляем заголовок
    document.getElementById('currentGameTitle').textContent = GAMES[gameType].name;
    
    // Скрываем все игровые поля
    document.querySelectorAll('.game-field').forEach(field => {
        field.classList.add('hidden');
    });
    
    // Показываем нужное поле
    const gameFieldId = `${gameType}Game`;
    const gameField = document.getElementById(gameFieldId);
    if (gameField) {
        gameField.classList.remove('hidden');
    }
    
    // Загружаем историю
    loadGameHistory(gameType);
    
    // Показываем экран игры
    showScreen('gameScreen');
    
    // Запрашиваем новый сигнал
    requestGameSignal(gameType);
    
    // Запускаем таймер
    startGameTimer();
}

function backToGames() {
    showScreen('mainApp');
    showGamesTab();
    
    // Останавливаем таймер
    if (appState.timer) {
        clearInterval(appState.timer);
        appState.timer = null;
    }
}

async function requestGameSignal(gameType) {
    const game = GAMES[gameType];
    if (!game) return;
    
    const signal = await game.getSignal();
    if (signal) {
        appState.lastSignalTime = new Date();
        game.render(signal);
        
        // Сохраняем в историю
        addToHistory(gameType, signal);
        
        // Включаем кнопку копирования
        document.getElementById('copyBetBtn').disabled = false;
        
        // Блокируем кнопку обновления
        const refreshBtn = document.getElementById('refreshGameBtn');
        refreshBtn.disabled = true;
        refreshBtn.innerHTML = `<i class="fas fa-redo"></i> Обновить (${appState.refreshCooldown})`;
        
        // Запускаем таймер разблокировки
        let cooldown = appState.refreshCooldown;
        const cooldownInterval = setInterval(() => {
            cooldown--;
            refreshBtn.innerHTML = `<i class="fas fa-redo"></i> Обновить (${cooldown})`;
            
            if (cooldown <= 0) {
                clearInterval(cooldownInterval);
                refreshBtn.disabled = false;
                refreshBtn.innerHTML = `<i class="fas fa-redo"></i> Обновить`;
            }
        }, 1000);
    }
}

function renderMinesField(signal) {
    const grid = document.getElementById('minesGrid');
    grid.innerHTML = '';
    
    // Создаем поле 5x5
    for (let i = 0; i < 25; i++) {
        const cell = document.createElement('div');
        cell.className = 'mines-cell';
        
        if (signal.stars.includes(i)) {
            cell.className += ' star';
            cell.innerHTML = '<i class="fas fa-star"></i>';
        }
        
        grid.appendChild(cell);
    }
}

function copyBet() {
    const game = GAMES[appState.currentGame];
    if (!game) return;
    
    // Получаем последний сигнал из истории
    const lastSignal = appState.gameHistory[appState.gameHistory.length - 1];
    if (!lastSignal) return;
    
    const betText = game.getBetText(lastSignal.signal);
    navigator.clipboard.writeText(betText)
        .then(() => {
            showNotification('Ставка скопирована!', 'success');
        })
        .catch(err => {
            console.error('Ошибка копирования:', err);
            showNotification('Ошибка копирования', 'error');
        });
}

function refreshGameSignal() {
    if (appState.currentGame) {
        requestGameSignal(appState.currentGame);
    }
}

function addToHistory(gameType, signal) {
    const historyItem = {
        game: gameType,
        signal: signal,
        timestamp: new Date()
    };
    
    appState.gameHistory.unshift(historyItem);
    
    // Ограничиваем историю 10 записями
    if (appState.gameHistory.length > 10) {
        appState.gameHistory = appState.gameHistory.slice(0, 10);
    }
    
    // Обновляем отображение истории
    updateHistoryDisplay();
}

function updateHistoryDisplay() {
    const historyList = document.getElementById('historyList');
    historyList.innerHTML = '';
    
    appState.gameHistory.forEach(item => {
        const historyItem = document.createElement('div');
        historyItem.className = 'history-item';
        
        const time = item.timestamp.toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        });
        
        let content = '';
        switch (item.game) {
            case 'mines':
                content = `⭐ ${item.signal.stars.length} звёзд`;
                break;
            case 'luckyjet':
                content = `✈️ x${item.signal.multiplier.toFixed(2)}`;
                break;
            // Добавьте другие игры...
        }
        
        historyItem.innerHTML = `
            <div class="history-time">${time}</div>
            <div class="history-content">${content}</div>
        `;
        
        historyList.appendChild(historyItem);
    });
}

function loadGameHistory(gameType) {
    // Загрузка истории с сервера
    // Временная заглушка
    appState.gameHistory = [];
    updateHistoryDisplay();
}

function startGameTimer() {
    const timerElement = document.getElementById('timerValue');
    
    if (appState.timer) {
        clearInterval(appState.timer);
    }
    
    let seconds = 60;
    
    appState.timer = setInterval(() => {
        seconds--;
        if (seconds < 0) seconds = 60;
        
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        timerElement.textContent = `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }, 1000);
}

// ================ АДМИН ПАНЕЛЬ ================

function switchAdminTab(e) {
    const tabId = e.currentTarget.getAttribute('data-tab');
    
    // Обновляем активные табы
    document.querySelectorAll('.admin-nav-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    e.currentTarget.classList.add('active');
    
    // Показываем соответствующий контент
    document.querySelectorAll('.admin-tab').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(tabId).classList.add('active');
}

function showAdminStatsTab() {
    document.querySelectorAll('.admin-nav-tab').forEach(tab => {
        tab.classList.remove('active');
        if (tab.getAttribute('data-tab') === 'adminStatsTab') {
            tab.classList.add('active');
        }
    });
    
    document.querySelectorAll('.admin-tab').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById('adminStatsTab').classList.add('active');
}

async function loadAdminData() {
    try {
        // Загружаем статистику
        const statsResponse = await fetch(`${API_BASE_URL}/admin/stats`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const statsData = await statsResponse.json();
        
        if (statsData.success) {
            document.getElementById('totalUsers').textContent = statsData.total_users;
            document.getElementById('activeUsers').textContent = statsData.active_users;
            document.getElementById('totalSignals').textContent = statsData.total_signals;
            document.getElementById('signalsToday').textContent = statsData.signals_today;
            
            // Обновляем график
            updateActivityChart(statsData.weekly_activity);
        }
        
        // Загружаем список пользователей
        await loadUsersList();
        
        // Загружаем настройки
        await loadSettings();
        
        // Загружаем список администраторов
        await loadAdminsList();
        
    } catch (error) {
        console.error('Ошибка загрузки админ данных:', error);
        showNotification('Ошибка загрузки данных', 'error');
    }
}

async function loadUsersList() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/users`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const tbody = document.getElementById('usersTableBody');
            tbody.innerHTML = '';
            
            data.users.forEach(user => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${user.telegram_id}</td>
                    <td>${user.win_id}</td>
                    <td>${new Date(user.registration_date).toLocaleDateString('ru-RU')}</td>
                    <td>${user.signals_requested}</td>
                    <td>
                        <button class="btn-icon" onclick="banUser(${user.telegram_id})">
                            <i class="fas fa-ban"></i>
                        </button>
                    </td>
                `;
                tbody.appendChild(row);
            });
        }
    } catch (error) {
        console.error('Ошибка загрузки пользователей:', error);
    }
}

function updateActivityChart(weeklyData) {
    const ctx = document.getElementById('activityChart').getContext('2d');
    
    // Создаем или обновляем график
    if (window.activityChart) {
        window.activityChart.destroy();
    }
    
    const labels = weeklyData.map(item => item.day);
    const data = weeklyData.map(item => item.count);
    
    window.activityChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Активность',
                data: data,
                borderColor: '#00b894',
                backgroundColor: 'rgba(0, 184, 148, 0.1)',
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

async function sendBroadcast() {
    const message = document.getElementById('broadcastMessage').value.trim();
    
    if (!message) {
        showNotification('Введите сообщение', 'error');
        return;
    }
    
    if (!confirm('Отправить рассылку всем пользователям?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/broadcast`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ message })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Рассылка отправлена!', 'success');
            document.getElementById('broadcastMessage').value = '';
        } else {
            showNotification('Ошибка отправки рассылки', 'error');
        }
    } catch (error) {
        console.error('Ошибка отправки рассылки:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

async function addAdmin() {
    const adminId = document.getElementById('newAdminId').value.trim();
    
    if (!adminId || isNaN(adminId)) {
        showNotification('Введите корректный Telegram ID', 'error');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/add_admin`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ telegram_id: adminId })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Администратор добавлен', 'success');
            document.getElementById('newAdminId').value = '';
            await loadAdminsList();
        } else {
            showNotification(data.error || 'Ошибка добавления', 'error');
        }
    } catch (error) {
        console.error('Ошибка добавления администратора:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

async function loadAdminsList() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/admins`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const list = document.getElementById('adminsList');
            list.innerHTML = '';
            
            data.admins.forEach(admin => {
                const item = document.createElement('div');
                item.className = 'admin-item';
                item.innerHTML = `
                    <span class="admin-id">${admin.telegram_id}</span>
                    <button class="btn-icon btn-danger" onclick="removeAdmin(${admin.telegram_id})">
                        <i class="fas fa-trash"></i>
                    </button>
                `;
                list.appendChild(item);
            });
        }
    } catch (error) {
        console.error('Ошибка загрузки списка администраторов:', error);
    }
}

function logoutAdmin() {
    if (confirm('Выйти из админ-панели?')) {
        appState.isAdmin = false;
        showMainApp();
    }
}

// ================ ОБЩИЕ ФУНКЦИИ ================

function startChangeIdProcess() {
    if (confirm('Вы уверены, что хотите изменить ID? Это перезапустит процесс регистрации.')) {
        showOnboardingStep1();
    }
}

function startGlobalTimer() {
    // Таймер для обновления данных каждую минуту
    setInterval(async () => {
        if (appState.user && !appState.isAdmin) {
            // Обновляем статистику пользователя
            await checkUserStatus();
            updateProfileInfo();
        }
    }, 60000); // Каждую минуту
}

// ================ ГЛОБАЛЬНЫЕ ФУНКЦИИ ДЛЯ HTML ================

window.banUser = async function(telegramId) {
    if (!confirm(`Заблокировать пользователя ${telegramId}?`)) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/ban_user`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ telegram_id: telegramId })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Пользователь заблокирован', 'success');
            await loadUsersList();
        } else {
            showNotification('Ошибка блокировки', 'error');
        }
    } catch (error) {
        console.error('Ошибка блокировки:', error);
        showNotification('Ошибка соединения', 'error');
    }
};

window.removeAdmin = async function(telegramId) {
    if (telegramId.toString() === tg.initDataUnsafe.user?.id.toString()) {
        showNotification('Нельзя удалить самого себя', 'error');
        return;
    }
    
    if (!confirm(`Удалить администратора ${telegramId}?`)) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/remove_admin`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${appState.user.token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ telegram_id: telegramId })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showNotification('Администратор удален', 'success');
            await loadAdminsList();
        } else {
            showNotification('Ошибка удаления', 'error');
        }
    } catch (error) {
        console.error('Ошибка удаления администратора:', error);
        showNotification('Ошибка соединения', 'error');
    }
};