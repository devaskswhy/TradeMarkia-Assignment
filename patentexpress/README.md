# GridSync: Real-Time Collaborative Spreadsheet

A high-performance, real-time collaborative spreadsheet web application built emphasizing rapid state synchronization, formula evaluation, and modern React patterns.

**Live Demo:** [YOUR_VERCEL_URL]

---

## 🛠 Tech Stack

| Technology                  | Role                                                                |
| --------------------------- | ------------------------------------------------------------------- |
| **Next.js 14 (App Router)** | Primary framework, React environment, and SSR shell.                |
| **TypeScript**              | Strict end-to-end type safety avoiding runtime crashes.             |
| **Tailwind CSS**            | Zero-runtime utility classes for a highly performant, custom UI.    |
| **Zustand**                 | Extremely lightweight, unopinionated client-side state management.  |
| **Firebase Auth**           | Secure Google OAuth authentication and session persistence.         |
| **Cloud Firestore**         | Document metadata storage allowing complex queries & indexing.      |
| **Realtime Database (RTDB)**| Low-latency WebSocket-driven core for live cell and presence sync.  |

---

## 📐 Architecture & Engineering Decisions

### Why Firebase RTDB for Cells vs. Firestore?
While Firestore is excellent for complex queries (like searching document collaborators), it struggles under high-frequency granular write limits (enforcing a soft ~1 write/sec/document limit). 

Spreadsheets are inherently key-value data structures (`{ "A1": "Data" }`) that require sub-millisecond propagation for thousands of keystrokes. Firebase Realtime Database utilizes an active zero-latency WebSocket pipe and allows pinpoint updates directly to child nodes without rewriting the entire document object. RTDB's native `onDisconnect` triggers also make building robust presence systems effortless.

### Why Zustand for Client State?
Spreadsheet components require immense optimization. Relying on React Context triggers mass re-renders across a 2,600+ node dom-tree whenever a single cell changes. 

Zustand was chosen over Redux because it requires practically zero boilerplate while yielding the same atomic selector reactivity. A cell component can subscribe directly to its exact key in the store (`useSheetStore(s => s.cells[id])`), ensuring that when `A1` updates, *only* `<Cell id="A1" />` re-renders, bypassing the rest of the virtual DOM entirely.

### Conflict Handling & Sync Strategy
The current application employs a **debounced, optimistic "last-write-wins"** network consensus. 
* Local UI updates instantly (optimistic).
* Outbound mutations are tagged with a unique browser `sessionId` to prevent local "echo" jitter when the server broadcasts the event back.
* **Limitations:** If two users edit `A1` at the exact same millisecond, the final value is determined purely by network latency packet-arrival order. 
* **Better Approach:** For a full enterprise solution, replacing `last-write-wins` with a **CRDT (Conflict-free Replicated Data Type)** architecture like *Yjs* or *Automerge* would guarantee mathematically perfect convergence by intertwining independent character strokes rather than overwriting the whole string.

### Formula Engine Design
The formula parser uses a multi-pass recursive evaluation strategy. 
* It intercepts `=`, normalizes whitespace, and extracts functions (`SUM`, `AVERAGE`) and operators (`+`, `-`, `/`, `*`).
* **Dependency Chaining:** It maps range expansions (i.e., `A1:B3` → `[A1, A2, B1...]`) into individual recursive lookups.
* **Graph Cycle Safety:** To prevent catastrophic call-stack explosions during evaluation, the parser maintains an inheritance set during deep-traversal. If a cell requests a dependency that is currently already in the active trace set, it immediately aborts the tree and throws a clean `#CIRC!` error string natively.

---

## ✨ Features Checklist

- [x] **Infinite Grid UI**: Virtualized, high-performance rendering with resizable headers.
- [x] **Formula Engine**: Parser supporting `SUM`, `AVERAGE`, `COUNT`, `MAX`, `MIN`, and complex nested arithmetic.
- [x] **Error Handling**: Native parsing protection yielding `#CIRC!`, `#REF!`, `#VALUE!`, and `#DIV/0!`.
- [x] **Formatting Toolbar**: Mutable formatting states (Bold, Italic, Text Color, Fill Color).
- [x] **Keyboard Navigation**: Spreadsheet-native routing mapping Arrow keys, Tab-skips, and Enter-to-edit states.
- [x] **Real-Time Synchronisation**: Multiplayer live typing via Google Firebase RTDB WebSockets.
- [x] **Active Presence**: Dynamic avatar pools and live tracking of collaborator bounding-boxes on the grid.
- [x] **Offline Resilience**: Queueing of dropped packets natively restoring gracefully upon connection re-establishment.
- [x] **Export System**: Dynamic generation of CSV and JSON snapshots triggering Blob browser-downloads natively.

---

## 🚫 What I Chose NOT to Build
*(As per the constraints of an MVP)*
1. **Drag-to-Fill / Autofill Ranges:** Extending drag handles to duplicate cells/formulas mathematically requires a complex relative-offset calculator (e.g. shifting `=A1+B1` to `=A2+B2`).
2. **Sheet Tabs / Multiple Worksheets:** This application restricts instances to a single infinitely scalable Canvas per Document ID to minimize complex 3-dimensional RTDB data schemas.
3. **Advanced Cell Types:** Rendering inline charts, dropdowns, and date-pickers adds massive DOM overhead for a 3-day MVP. Cells are strictly constrained to strings and numbers.

---

## ⚙️ Local Setup Instructions

**1. Clone the repository and install dependencies:**
```bash
git clone https://github.com/your-username/patentexpress.git
cd patentexpress
npm install
```

**2. Provision a Firebase Project:**
* Go to [console.firebase.google.com](https://console.firebase.google.com/) and create a project.
* Enable **Authentication** (Check *Google* as a sign-in provider).
* Enable **Firestore Database** (Start in Test Mode).
* Enable **Realtime Database** (Start in Test Mode).

**3. Set up your Environment Variables:**
Create a `.env.local` file at the root of the project using the matching keys provided by your Firebase Project Settings (Gear Icon -> Project Settings -> General -> Your Apps).

```env
# .env.local
NEXT_PUBLIC_FIREBASE_API_KEY=""
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=""
NEXT_PUBLIC_FIREBASE_PROJECT_ID=""
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=""
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=""
NEXT_PUBLIC_FIREBASE_APP_ID=""
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=""
NEXT_PUBLIC_FIREBASE_DATABASE_URL="https://[YOUR_PROJECT_ID]-default-rtdb.firebaseio.com"
```

**4. Create Firestore Indexes:**
Upon running the app for the first time, attempting to load the `/dashboard` will output an error link to the browser console. Click that link to automatically generate the necessary Firestore Composite Indexes for collaborator sorting.

**5. Start the Development Server:**
```bash
npm run dev
```
Visit `http://localhost:3000` to interact with the application.
