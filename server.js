import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { exec } from 'child_process';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ===== CONFIGURATION =====
const PORT = 3000;
const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const PROJECTS_DIR = path.join(__dirname, 'projects');

// Ensure projects directory exists
if (!fs.existsSync(PROJECTS_DIR)) {
    fs.mkdirSync(PROJECTS_DIR);
}

// ===== MIDDLEWARE =====
app.use(express.json());
app.use(cors());

// Serve static files from parent directory
app.use(express.static(path.join(__dirname)));

// ===== DATA STRUCTURES =====
const projects = new Map(); // projectName -> { password, language, code, users }
const userConnections = new Map(); // ws -> { username, project }

// ===== UTILITY FUNCTIONS =====
function getProjectPath(projectName) {
    return path.join(PROJECTS_DIR, `${projectName}.json`);
}

function saveProjectToDisk(projectName, data) {
    try {
        const projectPath = getProjectPath(projectName);
        fs.writeFileSync(projectPath, JSON.stringify(data, null, 2));
        console.log(`Project "${projectName}" saved to disk`);
    } catch (error) {
        console.error(`Error saving project ${projectName}:`, error);
    }
}

function loadProjectFromDisk(projectName) {
    try {
        const projectPath = getProjectPath(projectName);
        if (fs.existsSync(projectPath)) {
            const data = fs.readFileSync(projectPath, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error(`Error loading project ${projectName}:`, error);
    }
    return null;
}

function getProjectUsers(projectName) {
    const users = [];
    userConnections.forEach(value => {
        if (value.project === projectName) {
            users.push(value.username);
        }
    });
    return users;
}

function broadcastToProject(projectName, message, excludeUser = null) {
    const messageStr = JSON.stringify(message);
    userConnections.forEach((value, ws) => {
        if (value.project === projectName && ws.readyState === 1) { // readyState 1 = OPEN
            if (!excludeUser || value.username !== excludeUser) {
                ws.send(messageStr);
            }
        }
    });
}

// ===== REST API ROUTES =====

// Create Project
app.post('/api/projects/create', (req, res) => {
    const { projectName, password, language } = req.body;

    if (!projectName || !password || !language) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    if (projects.has(projectName)) {
        return res.status(409).json({ error: 'Project already exists' });
    }

    const projectData = {
        projectName,
        password,
        language,
        code: getDefaultCode(language),
        createdAt: new Date().toISOString(),
        users: []
    };

    projects.set(projectName, projectData);
    saveProjectToDisk(projectName, projectData);

    res.json({ success: true, message: 'Project created successfully' });
});

// Join Project
app.post('/api/projects/join', (req, res) => {
    const { username, projectName, password } = req.body;

    if (!username || !projectName || !password) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    let projectData = projects.get(projectName);
    
    // Try loading from disk if not in memory
    if (!projectData) {
        projectData = loadProjectFromDisk(projectName);
        if (projectData) {
            projects.set(projectName, projectData);
        }
    }

    if (!projectData) {
        return res.status(404).json({ error: 'Project not found' });
    }

    if (projectData.password !== password) {
        return res.status(401).json({ error: 'Invalid password' });
    }

    res.json({
        success: true,
        language: projectData.language,
        message: 'Joined project successfully'
    });
});

// Get Project Code
app.get('/api/projects/:projectName/code', (req, res) => {
    const { projectName } = req.params;

    let projectData = projects.get(projectName);
    
    if (!projectData) {
        projectData = loadProjectFromDisk(projectName);
    }

    if (!projectData) {
        return res.status(404).json({ error: 'Project not found' });
    }

    res.json({
        code: projectData.code,
        language: projectData.language
    });
});

// Save Project Code
app.post('/api/projects/:projectName/save', (req, res) => {
    const { projectName } = req.params;
    const { code, language } = req.body;

    let projectData = projects.get(projectName);

    if (!projectData) {
        projectData = loadProjectFromDisk(projectName);
    }

    if (!projectData) {
        return res.status(404).json({ error: 'Project not found' });
    }

    projectData.code = code;
    if (language) {
        projectData.language = language;
    }

    projects.set(projectName, projectData);
    saveProjectToDisk(projectName, projectData);

    res.json({ success: true, message: 'Code saved successfully' });
});

// List All Projects
app.get('/api/projects', (req, res) => {
    const projectsList = Array.from(projects.values()).map(p => ({
        name: p.projectName,
        language: p.language,
        createdAt: p.createdAt,
        usersCount: getProjectUsers(p.projectName).length
    }));

    res.json({ projects: projectsList });
});

function executeCommand(command, options = {}) {
    return new Promise((resolve) => {
        exec(command, { timeout: 15000, ...options }, (error, stdout, stderr) => {
            resolve({ error, stdout: stdout || '', stderr: stderr || '' });
        });
    });
}

app.post('/api/projects/:projectName/compile', async (req, res) => {
    const { projectName } = req.params;
    const { code, language, input, checkOnly } = req.body;

    let projectData = projects.get(projectName);
    if (!projectData) {
        projectData = loadProjectFromDisk(projectName);
    }

    if (!projectData) {
        return res.status(404).json({ error: 'Project not found' });
    }

    const runDir = path.join(PROJECTS_DIR, `${projectName}_run`);
    if (!fs.existsSync(runDir)) {
        fs.mkdirSync(runDir, { recursive: true });
    }

    const isWin = process.platform === 'win32';
    const fileExt = {
        cpp: 'cpp',
        c: 'c',
        python: 'py',
        javascript: 'js',
        java: 'java',
        csharp: 'cs'
    }[language] || 'txt';

    const sourceFile = path.join(runDir, `main.${fileExt}`);
    fs.writeFileSync(sourceFile, code || projectData.code || '');

    let compileCmd = '';
    let executeCmd = '';
    let executablePath = path.join(runDir, isWin ? 'main.exe' : 'main');

    switch (language) {
        case 'c':
            compileCmd = `gcc "${sourceFile}" -o "${executablePath}"`;
            executeCmd = isWin ? `"${executablePath}"` : `"${executablePath}"`;
            break;
        case 'cpp':
            compileCmd = `g++ "${sourceFile}" -o "${executablePath}"`;
            executeCmd = isWin ? `"${executablePath}"` : `"${executablePath}"`;
            break;
        case 'python':
            executeCmd = `python "${sourceFile}"`;
            break;
        case 'javascript':
            executeCmd = `node "${sourceFile}"`;
            break;
        case 'java':
            compileCmd = `javac "${sourceFile}" -d "${runDir}"`;
            executeCmd = `java -cp "${runDir}" Main`;
            break;
        default:
            return res.status(400).json({ error: 'Limbaj de programare necunoscut' });
    }

    // Dacă e doar verificare sintaxă, compilează dar nu execută
    if (checkOnly && compileCmd) {
        const compileResult = await executeCommand(compileCmd, { cwd: runDir });
        if (compileResult.error) {
            return res.json({ success: false, compile: false, stdout: compileResult.stdout, stderr: compileResult.stderr || compileResult.error.message });
        }
        return res.json({ success: true, compile: true, stdout: 'Sintaxă OK', stderr: '' });
    }

    if (compileCmd) {
        const compileResult = await executeCommand(compileCmd, { cwd: runDir });
        if (compileResult.error) {
            return res.json({ success: false, compile: false, stdout: compileResult.stdout, stderr: compileResult.stderr || compileResult.error.message });
        }
    }

    const execResult = await executeCommand(executeCmd, { cwd: runDir, input: input || '' });

    res.json({
        success: true,
        compile: !!compileCmd,
        stdout: execResult.stdout,
        stderr: execResult.stderr
    });
});

app.post('/api/assistant', (req, res) => {
    const { question, code, language } = req.body;
    const q = (question || '').toLowerCase();

    if (!q) {
        return res.status(400).json({ error: 'Introduceți o întrebare pentru asistent.' });
    }

    let advice = 'Îmi pare rău, momentan asistentul nu are o soluție directă. Încearcă să oferi mai multe detalii despre problema ta.';

    // Răspunsuri mai detaliate și utile
    if (q.includes('compile') || q.includes('ruleaza') || q.includes('rulare') || q.includes('run')) {
        advice = 'Apasă butonul ▶️ Rulează. Dacă primești erori, verifică sintaxa pentru limbajul selectat. Asigură-te că ai selectat limbajul corect în dropdown.';
    } else if (q.includes('eroare') || q.includes('error') || q.includes('bug')) {
        advice = 'Citește atent mesajele din consolă. Erorile comune includ: sintaxă greșită ({ }, ;, indentare), tipuri de date incompatibile, sau variabile nedefinite. Verifică fiecare linie cu atenție.';
    } else if (q.includes('c++') || q.includes('cpp')) {
        advice = 'În C++: include <iostream> pentru cout/cin, folosește namespace std, sau std::cout. Verifică dacă ai punct și virgulă la sfârșit și acoladele sunt pereche.';
    } else if (q.includes('c ')) {
        advice = 'În C: include <stdio.h> pentru printf/scanf, folosește & pentru scanf. Verifică tipurile de date și pointerii.';
    } else if (q.includes('python')) {
        advice = 'În Python: indentarea este crucială (4 spații), folosește print() și input(). Verifică dacă variabilele sunt definite înainte de utilizare.';
    } else if (q.includes('javascript') || q.includes('js')) {
        advice = 'În JavaScript: folosește console.log() pentru output, let/const pentru variabile. Verifică sintaxa și tipurile de date.';
    } else if (q.includes('java')) {
        advice = 'În Java: clasa trebuie să aibă același nume cu fișierul, folosește System.out.println(). Verifică public static void main().';
    } else if (q.includes('input') || q.includes('citire') || q.includes('stdin')) {
        advice = 'Pentru input: introdu datele în câmpul "Input (stdin)" de mai jos, câte unul pe linie. Programul va citi de la stdin.';
    } else if (q.includes('salveaza') || q.includes('save')) {
        advice = 'Codul se salvează automat când editezi, dar poți apăsa 💾 Salvează pentru a forța salvarea. Proiectele sunt persistente.';
    } else if (q.includes('colaborare') || q.includes('multi-user')) {
        advice = 'Mai mulți utilizatori pot lucra simultan. Liniile sunt blocate când cineva le editează. Vezi lista utilizatorilor conectați în sidebar.';
    } else if (q.includes('ajutor') || q.includes('help') || q.includes('cum')) {
        advice = 'Sunt un asistent local simplu. Pentru întrebări avansate, consultă documentația oficială a limbajului sau folosește un AI extern precum ChatGPT.';
    } else if (q.includes('ce este') || q.includes('cum functioneaza') || q.includes('explica')) {
        advice = 'iTECify este un editor de cod colaborativ online. Permite scrierea și rularea codului în timp real cu mai mulți utilizatori. Suportă C, C++, Python, JavaScript, Java.';
    }

    res.json({ success: true, answer: advice });
});

// ===== WEBSOCKET HANDLERS =====
wss.on('connection', (ws) => {
    console.log('Client connected');

    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);

            switch (message.type) {
                case 'user_join':
                    handleUserJoin(ws, message);
                    break;
                case 'code_change':
                    handleCodeChange(ws, message);
                    break;
                case 'language_change':
                    handleLanguageChange(ws, message);
                    break;
                case 'line_locked':
                    handleLineLocked(ws, message);
                    break;
                case 'line_unlocked':
                    handleLineUnlocked(ws, message);
                    break;
            }
        } catch (error) {
            console.error('Error processing message:', error);
        }
    });

    ws.on('close', () => {
        handleUserDisconnect(ws);
    });

    ws.on('error', (error) => {
        console.error('WebSocket error:', error);
    });
});

function handleUserJoin(ws, message) {
    const { project, user } = message;
    
    userConnections.set(ws, {
        username: user,
        project: project
    });

    console.log(`User "${user}" joined project "${project}"`);

    // Send updated users list to all users in the project
    const users = getProjectUsers(project);
    broadcastToProject(project, {
        type: 'users_list',
        users: users
    });
}

function handleCodeChange(ws, message) {
    const { project, code, language } = message;

    let projectData = projects.get(project);
    if (projectData) {
        projectData.code = code;
        if (language) {
            projectData.language = language;
        }
    }

    // Broadcast code change to other users
    broadcastToProject(project, {
        type: 'code_update',
        user: message.user,
        code: code,
        language: language
    }, message.user);
}

function handleLanguageChange(ws, message) {
    const { project, language } = message;

    let projectData = projects.get(project);
    if (projectData) {
        projectData.language = language;
    }

    broadcastToProject(project, {
        type: 'language_change',
        language: language
    });
}

function handleLineLocked(ws, message) {
    const { project, lineNumber, user } = message;

    broadcastToProject(project, {
        type: 'line_locked',
        lineNumber: lineNumber,
        user: user
    });
}

function handleLineUnlocked(ws, message) {
    const { project, lineNumber } = message;

    broadcastToProject(project, {
        type: 'line_unlocked',
        lineNumber: lineNumber
    });
}

function handleUserDisconnect(ws) {
    const userInfo = userConnections.get(ws);
    if (userInfo) {
        console.log(`User "${userInfo.username}" left project "${userInfo.project}"`);
        userConnections.delete(ws);

        // Send updated users list
        const users = getProjectUsers(userInfo.project);
        broadcastToProject(userInfo.project, {
            type: 'user_left',
            users: users
        });
    }
}

// ===== DEFAULT CODE TEMPLATES =====
function getDefaultCode(language) {
    const templates = {
        cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, World!" << endl;\n    return 0;\n}\n',
        c: '#include <stdio.h>\n\nint main() {\n    printf("Hello, World!\\n");\n    return 0;\n}\n',
        python: 'def main():\n    print("Hello, World!")\n\nif __name__ == "__main__":\n    main()\n',
        javascript: 'console.log("Hello, World!");\n',
        java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, World!");\n    }\n}\n',
        csharp: 'using System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello, World!");\n    }\n}\n'
    };

    return templates[language] || '// Cod aici\n';
}

// ===== START SERVER =====
server.listen(PORT, () => {
    console.log(`\n🚀 iTECify Server running on http://localhost:${PORT}`);
    console.log(`📁 Projects directory: ${PROJECTS_DIR}`);
    console.log(`🔌 WebSocket available at ws://localhost:${PORT}\n`);
});
