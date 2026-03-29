# iTECify - Collaborative Code Editor

O platformă web modernă pentru codare colaborativă care permite mai multor utilizatori să scrie cod în limbaje diferite de programare în același timp.

## Caracteristici

✨ **Colaborare în Timp Real**
- Mai mulți utilizatori pot lucra la acelaș proiect simultaneu
- Sincronizare instantanee a codului via WebSocket
- Sistem de blocare a liniilor pentru evitarea conflictelor

🎨 **Interfață Modernă**
- Design elegant și responsive
- Tema dark mode professional
- Syntax highlighting pentru mai limbi de programare

💻 **Limbi de Programare Suportate**
- C++
- C
- Python
- JavaScript
- Java
- C#

🔐 **Securitate**
- Protecție prin parolă pentru fiecare proiect
- Autentificare simplă la alăturarea unui proiect

💾 **Persistență Datelor**
- Salvarea automată a codului pe server
- Recuperarea datelor chiar și după reinițializare server

## Instalare

### Cerințe
- Node.js 16+ 
- npm sau yarn
- Browser modern (Chrome, Firefox, Safari, Edge)

### Pași de Instalare

1. **Instalează dependențe**
```bash
cd ITECH
npm install
```

2. **Pornesc serverul**
```bash
npm start
```

Sau pentru development cu reîncărcare automată:
```bash
npm run dev
```

3. **Deschide în browser**
```
http://localhost:3000
```

## Utilizare

### Crearea unui Proiect

1. Apasă butonul **"Create"** pe pagina principală
2. Completează:
   - **Numele Proiectului**: Alege un nume unic (ex: "MyApp")
   - **Parola**: Setează o parolă pentru proiect (min 4 caractere)
   - **Limbaj de Programare**: Selectează limbajul dorit
3. Apasă **"Creează Proiect și Mergi la Editor"**
4. Vei fi redirecționat la editorul colaborativ

### Alăturarea la un Proiect Existent

1. Apasă butonul **"Join"** pe pagina principală
2. Completează:
   - **Numele Proiectului**: Introdu numele exact al proiectului
   - **Parola**: Introdu parola proiectului
3. Apasă **"Alăturează-te și Mergi la Editor"**
4. Vei putea lucra la proiect alături de alți utilizatori

### Lucrul în Editor

**Sidebar-ul din Stânga:**
- Selectează limbajul de programare
- Vizualizează utilizatorii conectați
- Acces la acțiuni rapide

**Acțiunile Disponibile:**
- 💾 **Salvează**: Salvează codul pe server
- 🧹 **Șterge Tot**: Șterge tot codul din editor
- 📥 **Descarcă**: Descarcă codul ca fișier local

**Funcții Speciale:**
- **Syntax Highlighting**: Colorare automată a codului
- **Line Numbers**: Afișare automată a numerelor de linie
- **Real-time Sync**: Sincronizarea instantanee cu alți utilizatori
- **Line Locking**: Evitarea editării simultane a aceleași linii

## Structura Proiectului

```
ITECH/
├── index.html          # Pagina principală
├── create.html         # Pagina de creare proiect
├── join.html           # Pagina de alăturare proiect
├── editor.html         # Editor de cod
├── styles.css          # Stiluri CSS
├── script.js           # Logic frontend (navigație)
├── editor.js           # Logic editor (colaborare)
├── server.js           # Backend Node.js
├── package.json        # Dependențe npm
├── projects/           # Directorul cu proiectele salvate
└── README.md           # Acest fișier
```

## Arhitectura Sistem

### Frontend
- **HTML5/CSS3/JavaScript** - Interfață
- **Highlight.js** - Syntax highlighting
- **WebSocket API** - Comunicare real-time cu server

### Backend
- **Node.js + Express** - Server HTTP
- **WebSocket (ws)** - Comunicare real-time
- **File System** - Persistență de date

### Fluxul Datelor

```
Browser 1          Browser 2
   |                 |
   |-- HTTP REST ----|  (Create/Join Project)
   |                 |
   |-- WebSocket ----|  (Real-time Sync)
   |                 |
   +--Server + Storage--+
```

## Funcții Avansate

### Sincronizare Real-time
- Fiecare modificare de cod este trimisă tuturor utilizatorilor
- Scroll și selecție sunt sincronizate
- Limba de programare este schimbată pentru toți utilizatorii

### Blocare de Linii
- Sistem de blocare previne editarea simultană a aceleași linii
- Evită conflictele și pierderea de date
- Utilizatorii sunt notificați când o linie este blocată

### Console Output
- Afișare de mesaje în timp real
- Coduri de culori: SUCCESS (verde), ERROR (roșu), WARNING (portocaliu)
- Timestamp pentru fiecare mesaj
- Clear console (curățare)

## Depanare

### Server nu pornește
```bash
# Verifică dacă portul 3000 este liber
netstat -an | grep 3000

# Dacă portul e ocupat, schimbă PORT în server.js
```

### WebSocket nu se conectează
- Verifica dacă server-ul ruleaza
- Verifica firewall-ul pentru portul 3000
- Deschide browser console (F12) pentru erori

### Proiectele nu se salvează
- Verifică permisiile folderului `projects/`
- Asigură-te că spațiul pe disc este suficient

## Roadmap (Funcții Future)

- [ ] Execution / Runner pentru fiecare limbaj
- [ ] Version control și git integration
- [ ] Chat și comentarii în timp real
- [ ] Themes și personalizare
- [ ] Export și partajare de proiecte
- [ ] Bug fixes și optimizări

## Contribuții

Sunt bine venite sugestii și rapoarte de bug! Deschide o issue sau contact direct.

## Licență

MIT License

---

**Creat pentru:** Atestat Tehnologic  
**Versiune:** 1.0.0  
**Data:** 2026
