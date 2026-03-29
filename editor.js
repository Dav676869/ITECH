const API_BASE_URL = 'http://localhost:3000/api';
const WS_URL = 'ws://localhost:3000';

let ws = null;
let editor = null;
let currentUser = '';
let currentProject = '';
let currentLanguage = '';
let lockedLines = new Map();
let ownLockedLines = new Set();
let currentEditingLine = -1;
let serverAvailable = false;

window.addEventListener('DOMContentLoaded', async () => {
    currentProject = localStorage.getItem('projectName');
    currentUser = localStorage.getItem('username');
    currentLanguage = localStorage.getItem('currentLanguage') || 'javascript';

    if (!currentProject || !currentUser) {
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('projectNameDisplay').textContent = currentProject;
    document.getElementById('usernameDisplay').textContent = currentUser;
    document.getElementById('languageSelect').value = currentLanguage;

    await checkServerAvailability();
    initializeEditor();
    setupEditorListeners();
    connectWebSocket();
    await loadProjectCode();
    updateLanguageSelector();
    updateLineInfo();
});

async function checkServerAvailability() {
    try {
        const resp = await fetch(`${API_BASE_URL}/projects`);
        serverAvailable = resp.ok;
        if (!serverAvailable) {
            addIOMessage('⚠️ Server local indisponibil. Folosesc modul offline pentru JS simplu.', 'warning');
        }
    } catch (e) {
        serverAvailable = false;
        addIOMessage('⚠️ Server local indisponibil. Folosesc modul offline pentru JS simplu.', 'warning');
    }
}

let lastExecutionOutput = '';

function addIOMessage(message, level = 'info') {
    const ioArea = document.getElementById('ioArea');
    if (!ioArea) return;
    ioArea.value += message + '\n';
    ioArea.scrollTop = ioArea.scrollHeight;
    if (level === 'success' || level === 'error' || level === 'info') {
        lastExecutionOutput += message + '\n';
    }
}

function initializeEditor() {
    editor = document.getElementById('codeEditor');

    const saved = localStorage.getItem(`itecify_${currentProject}_code`);
    if (saved) {
        editor.value = saved;
    }

    updateLineNumbers();
}

function setupEditorListeners() {
    if (!editor) return;

    editor.addEventListener('input', () => {
        updateLineNumbers();
        syncCodeToServer();
    });

    editor.addEventListener('scroll', () => {
        document.getElementById('lineNumbers').scrollTop = editor.scrollTop;
    });

    editor.addEventListener('keydown', (event) => {
        if (event.key === 'Tab') {
            event.preventDefault();
            const start = editor.selectionStart;
            const end = editor.selectionEnd;
            editor.value = editor.value.substring(0, start) + '\t' + editor.value.substring(end);
            editor.selectionStart = editor.selectionEnd = start + 1;
            updateLineNumbers();
            syncCodeToServer();
        }
    });

    editor.addEventListener('click', updateLineInfo);
    editor.addEventListener('keyup', updateLineInfo);
    editor.addEventListener('blur', () => {
        if (currentEditingLine !== -1) {
            unlockLine(currentEditingLine);
            currentEditingLine = -1;
        }
    });
}

function updateLineInfo() {
    if (!editor) return;

    const textBeforeCursor = editor.value.substring(0, editor.selectionStart);
    const lines = textBeforeCursor.split('\n');
    const line = lines.length;
    const column = lines[lines.length - 1].length + 1;

    document.getElementById('lineInfo').textContent = `Linie: ${line}, Coloană: ${column}`;

    const owner = lockedLines.get(line);
    if (owner && owner !== currentUser) {
        editor.setAttribute('readonly', 'true');
        addIOMessage(`Linia ${line} este blocată de ${owner}!`, 'warning');
        return;
    }

    editor.removeAttribute('readonly');

    if (line !== currentEditingLine) {
        if (currentEditingLine !== -1 && ownLockedLines.has(currentEditingLine)) {
            unlockLine(currentEditingLine);
        }
        lockLine(line);
        currentEditingLine = line;
    }
}

function lockLine(lineNumber) {
    if (lockedLines.get(lineNumber) && lockedLines.get(lineNumber) !== currentUser) {
        return;
    }

    if (!ownLockedLines.has(lineNumber)) {
        ownLockedLines.add(lineNumber);
    }

    lockedLines.set(lineNumber, currentUser);
    updateLockedLinesInfo();

    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'line_locked', project: currentProject, lineNumber, user: currentUser }));
    }
}

function unlockLine(lineNumber) {
    if (ownLockedLines.has(lineNumber)) {
        ownLockedLines.delete(lineNumber);
    }

    if (lockedLines.get(lineNumber) === currentUser) {
        lockedLines.delete(lineNumber);
    }

    updateLockedLinesInfo();

    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'line_unlocked', project: currentProject, lineNumber }));
    }
}

function updateLineNumbers() {
    const content = editor.value;
    const totalLines = content.split('\n').length;
    const lineNumbers = Array.from({ length: totalLines }, (_, i) => i + 1).join('\n');
    document.getElementById('lineNumbers').textContent = lineNumbers;
}

function updateLockedLinesInfo() {
    document.getElementById('lockedLinesInfo').textContent = `Linii Blocate: ${lockedLines.size}`;
}

function updateUsersList(users) {
    const usersList = document.getElementById('usersList');
    usersList.innerHTML = '';

    users.forEach((user) => {
        const li = document.createElement('li');
        li.textContent = user === currentUser ? `${user} (tu)` : user;
        if (user === currentUser) li.classList.add('self');
        usersList.appendChild(li);
    });
}

function updateLanguageSelector() {
    document.getElementById('languageSelect').value = currentLanguage;
}

function connectWebSocket() {
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
        // nu afisam mesajul de conectare in interfața de date
        ws.send(JSON.stringify({ type: 'user_join', project: currentProject, user: currentUser }));
    };

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            switch (data.type) {
                case 'code_update':
                    if (data.user !== currentUser && editor) {
                        const scrollTop = editor.scrollTop;
                        const cursorStart = editor.selectionStart;
                        const cursorEnd = editor.selectionEnd;

                        editor.value = data.code;
                        updateLineNumbers();

                        editor.selectionStart = cursorStart;
                        editor.selectionEnd = cursorEnd;
                        editor.scrollTop = scrollTop;
                    }
                    break;
                case 'users_list':
                case 'user_left':
                    updateUsersList(data.users);
                    break;
                case 'line_locked':
                    lockedLines.set(data.lineNumber, data.user);
                    updateLockedLinesInfo();
                    break;
                case 'line_unlocked':
                    lockedLines.delete(data.lineNumber);
                    updateLockedLinesInfo();
                    break;
                case 'console_output':
                    addIOMessage(data.message, data.level);
                    break;
            }
        } catch (err) {
            console.error('Eroare WS parse', err);
        }
    };

    ws.onclose = () => {
        addIOMessage('Datele nu s-au putut afisa. Reconectare in 3s...', 'warning');
        setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = (err) => {
        console.error('WebSocket error', err);
        addIOMessage('Datele nu s-au putut afisa', 'error');
    };
}

function syncCodeToServer() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (!editor) return;

    ws.send(JSON.stringify({ type: 'code_change', project: currentProject, user: currentUser, code: editor.value, language: currentLanguage }));
}

async function saveCode() {
    if (!editor) return;

    const code = editor.value;
    localStorage.setItem(`itecify_${currentProject}_code`, code);

    if (serverAvailable) {
        try {
            const response = await fetch(`${API_BASE_URL}/projects/${currentProject}/save`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, language: currentLanguage })
            });
            if (response.ok) addIOMessage('💾 Cod salvat pe server.', 'success');
            else addIOMessage('⚠️ Salvare pe server eșuată.', 'warning');
        } catch (e) {
            addIOMessage('⚠️ Salvare pe server eșuată.', 'warning');
        }
    }
}

async function loadProjectCode() {
    let code = '';

    if (serverAvailable) {
        try {
            const response = await fetch(`${API_BASE_URL}/projects/${currentProject}/code`);
            if (response.ok) {
                const data = await response.json();
                code = data.code || '';
                currentLanguage = data.language || currentLanguage;
            }
        } catch (e) {
            addIOMessage('⚠️ Nu am putut încărca proiectul local, folosesc localStorage.', 'warning');
        }
    }

    if (!code) {
        code = localStorage.getItem(`itecify_${currentProject}_code`) || '';
    }

    if (editor) {
        editor.value = code;
        updateLineNumbers();
    }
}

async function runCode() {
    if (!editor) return;
    await saveCode();

    const code = editor.value;
    const ioArea = document.getElementById('ioArea');
    const input = ioArea.value.split('--- OUTPUT ---')[0].trim(); // Take only input part

    ioArea.value = '--- OUTPUT ---\n';
    lastExecutionOutput = '';
    addIOMessage('▶️ Rulare inițiată...', 'info');

    if (serverAvailable) {
        try {
            const checkResponse = await fetch(`${API_BASE_URL}/projects/${currentProject}/compile`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, language: currentLanguage, input, checkOnly: true })
            });
            const check = await checkResponse.json();

            if (!checkResponse.ok || !check.success) {
                addIOMessage('❌ Eroare de sintaxă: ' + (check.stderr || check.error || ''), 'error');
                return;
            }
            addIOMessage('✅ Sintaxă OK', 'success');

            const execResponse = await fetch(`${API_BASE_URL}/projects/${currentProject}/compile`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, language: currentLanguage, input })
            });
            const result = await execResponse.json();

            if (!execResponse.ok || !result.success) {
                addIOMessage('❌ Eroare execuție: ' + (result.stderr || result.error || ''), 'error');
                return;
            }

            if (result.stdout) addIOMessage(result.stdout, 'success');
            if (result.stderr) addIOMessage(result.stderr, 'error');
            if (!result.stdout && !result.stderr) addIOMessage('✅ Executie fara output', 'success');

            return;
        } catch (error) {
            addIOMessage('❌ Eroare execuție: ' + error.message, 'error');
            return;
        }
    }

    if (currentLanguage !== 'javascript') {
        addIOMessage('⚠️ Modul offline acceptă doar JavaScript.', 'warning');
        return;
    }

    try {
        new Function(code);
        addIOMessage('✅ Sintaxă OK (JS offline)', 'success');

        const output = [];
        const originalLog = console.log;
        console.log = (...args) => { output.push(args.join(' ')); };
        try {
            eval(code);
        } finally {
            console.log = originalLog;
        }

        addIOMessage('📤 Output JS: ' + output.join('\n'), 'success');
    } catch (error) {
        addIOMessage('❌ Eroare JS: ' + error.message, 'error');
    }
}

async function askAssistant() {
    const question = document.getElementById('assistantPrompt').value.trim();
    if (!question) {
        addIOMessage('⚠️ Scrie o întrebare pentru Gemini.', 'warning');
        return;
    }

    if (!serverAvailable) {
        const answer = generateLocalGemini(question);
        document.getElementById('assistantResponse').textContent = answer;
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/assistant`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question, code: editor.value, language: currentLanguage })
        });
        const data = await response.json();
        if (response.ok && data.success) {
            document.getElementById('assistantResponse').textContent = data.answer;
        } else {
            document.getElementById('assistantResponse').textContent = data.error || 'Gemini nu poate răspunde momentan.';
        }
    } catch (e) {
        document.getElementById('assistantResponse').textContent = 'Eroare la Gemini: ' + e.message;
    }
}

function askGemini() {
    const panel = document.getElementById('assistantPanel');
    panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
}

function generateLocalGemini(question) {
    const q = question.toLowerCase();
    if (q.includes('compile') || q.includes('ruleaza') || q.includes('rulare')) return 'Gemini: apasă ▶️ Rulează și verifică eroarea afișată.';
    if (q.includes('eroare') || q.includes('error') || q.includes('bug')) return 'Gemini: verifică sintaxa și indentarea.';
    if (q.includes('javascript') || q.includes('js')) return 'Gemini: folosește console.log(...) pentru debugging.';
    return 'Gemini: încearcă să încarci din nou sau să schimbi limbajul.';
}

function logout() {
    if (ws) ws.close();
    localStorage.removeItem('projectName');
    localStorage.removeItem('username');
    localStorage.removeItem('currentLanguage');
    window.location.href = 'index.html';
}

function getFileExtension(language) {
    const extensions = { cpp: 'cpp', c: 'c', python: 'py', javascript: 'js', java: 'java', csharp: 'cs' };
    return extensions[language] || 'txt';
}

function clearCode() {
    if (!editor) return;
    if (confirm('Sigur vrei să ștergi tot codul?')) {
        editor.value = '';
        updateLineNumbers();
    }
}

function downloadCode() {
    const element = document.createElement('a');
    const code = editor ? editor.value : '';
    const extension = getFileExtension(currentLanguage);
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(code));
    element.setAttribute('download', `${currentProject}_${Date.now()}.${extension}`);
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
}

function clearIO() {
    document.getElementById('ioArea').value = '';
    lastExecutionOutput = '';
}

function saveOutputToFile() {
    if (!lastExecutionOutput) {
        addIOMessage('Nu exista date care s-au afisat', 'error');
        return;
    }

    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(lastExecutionOutput));
    element.setAttribute('download', `output_${currentProject}_${Date.now()}.txt`);
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    addIOMessage('📥 Output salvat ca fișier.', 'success');
}

function loadCodeFromFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();

    reader.onload = (e) => {
        const content = e.target.result;
        if (editor) {
            editor.value = content;
            updateLineNumbers();
            syncCodeToServer();
            addIOMessage(`📁 Cod încărcat din fișier: ${file.name}`, 'success');
        }
    };

    reader.onerror = () => {
        addIOMessage('⚠️ Nu s-a putut încărca fișierul de cod.', 'warning');
    };

    reader.readAsText(file);
    event.target.value = '';
}

function loadInputFromFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();

    reader.onload = (e) => {
        const content = e.target.result;
        const ioArea = document.getElementById('ioArea');
        ioArea.value = content;
        addIOMessage(`📄 Input încărcat din fișier: ${file.name}`, 'success');
    };

    reader.onerror = () => {
        addIOMessage('⚠️ Nu s-a putut încărca fișierul de input.', 'warning');
    };

    reader.readAsText(file);
    event.target.value = '';
}
