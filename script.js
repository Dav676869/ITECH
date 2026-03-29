const API_BASE_URL = 'http://localhost:3000/api';
const WS_URL = 'ws://localhost:3000';

// ===== LANDING PAGE NAVIGATION =====
function goToCreate() {
    window.location.href = 'create.html';
}

function goToJoin() {
    window.location.href = 'join.html';
}

function goHome() {
    window.location.href = 'index.html';
}

// ===== CREATE PROJECT =====
async function handleCreateProject(event) {
    event.preventDefault();
    
    const creatorName = document.getElementById('creatorName').value.trim();
    const projectName = document.getElementById('projectName').value.trim();
    const projectPassword = document.getElementById('projectPassword').value;
    const programmingLanguage = document.getElementById('programmingLanguage').value;
    const messageDiv = document.getElementById('messageCreate');
    
    if (!creatorName || !projectName || !projectPassword || !programmingLanguage) {
        showMessage(messageDiv, 'Completează toate câmpurile!', 'error');
        return;
    }

    if (projectPassword.length < 4) {
        showMessage(messageDiv, 'Parola trebuie să aibă cel puțin 4 caractere!', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/projects/create`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                projectName: projectName,
                password: projectPassword,
                language: programmingLanguage,
                creator: creatorName
            })
        });

        const data = await response.json();

        if (response.ok) {
            // Salvează datele în localStorage și folosește creatorul
            localStorage.setItem('projectName', projectName);
            localStorage.setItem('username', creatorName);
            localStorage.setItem('currentLanguage', programmingLanguage);

            showMessage(messageDiv, 'Proiect creat cu succes! Redirecționare direct în editor...', 'success');
            window.location.href = 'editor.html';
        } else {
            showMessage(messageDiv, data.error || 'Eroare la crearea proiectului!', 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        showMessage(messageDiv, 'Eroare de conexiune la server!', 'error');
    }
}

// ===== JOIN PROJECT =====
async function handleJoinProject(event) {
    event.preventDefault();
    
    const username = document.getElementById('joinUsername').value.trim();
    const projectName = document.getElementById('joinProjectName').value.trim();
    const projectPassword = document.getElementById('joinProjectPassword').value;
    const messageDiv = document.getElementById('messageJoin');
    
    if (!username || !projectName || !projectPassword) {
        showMessage(messageDiv, 'Completează toate câmpurile!', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/projects/join`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                username: username,
                projectName: projectName,
                password: projectPassword
            })
        });

        const data = await response.json();

        if (response.ok) {
            // Salvează datele în localStorage
            localStorage.setItem('projectName', projectName);
            localStorage.setItem('username', username);
            localStorage.setItem('currentLanguage', data.language);

            showMessage(messageDiv, 'Conectat cu succes! Mergi la editor...', 'success');
            setTimeout(() => {
                window.location.href = 'editor.html';
            }, 1500);
        } else {
            showMessage(messageDiv, data.error || 'Proiect netrăsurat sau parolă greșită!', 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        showMessage(messageDiv, 'Eroare de conexiune la server!', 'error');
    }
}

// ===== UTILITY FUNCTIONS =====
function showMessage(element, message, type) {
    element.textContent = message;
    element.className = `message ${type}`;
}

function logout() {
    localStorage.removeItem('projectName');
    localStorage.removeItem('username');
    localStorage.removeItem('currentLanguage');
    window.location.href = 'index.html';
}
