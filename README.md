# 3D Viewer Pro & Floor Plan Extractor 🚀

An advanced, high-performance full-stack web application combining an **interactive 3D asset model inspector** with an **automated computer-vision pipeline** that converts 2D architectural blueprints into fully extruded 3D virtual environments in real time.

Built with **React 19**, **Vite**, **Three.js (React Three Fiber / Drei)**, **Express**, and **Python (OpenCV & NumPy)**.

---

## 🌟 Key Features

### 1. Interactive 3D Model Inspector (`/viewer`)
* **Multi-Format Support**: Open one `.obj` mesh up to 256 MiB or a self-contained `.glb` file up to 30 MiB. OBJ files above 30 MiB load in a background worker as a single indexed mesh with generated smooth normals. That path preserves geometry and omits groups, material slots, vertex colors and UVs. OBJ material libraries and external textures are not imported. For textured models, export as GLB.
* **Auto-Normalization**: Automatically scales, centers, and offsets complex models for immediate canvas alignment.
* **Mesh inspection**: Click a part to highlight it and see its name, vertex count and triangle count. Counts use the loaded geometry, so an OBJ can have duplicate vertices. Click the same part, click empty space or press Escape to clear the selection. Large OBJ scans load as one selectable mesh.
* **Premium Presentation Controls**:
  * **Rendering Modes**: Toggle between photorealistic solid meshes and high-fidelity wireframe blueprints.
  * **Environments**: Instantly swap lighting configurations (City, Sunset, Night, Dawn, Warehouse, Studio) utilizing Three.js HDR reflections.
  * **Camera**: Drag to orbit, right-drag to pan and scroll to zoom. Focus Selected centers the camera on a part. Reset Camera frames the whole model and stops rotation. Lock Camera freezes the view while keeping mesh selection available.
  * **Animation**: Animated GLBs play their first clip. Pause holds the current pose and Play resumes it.
* **High-Res Export**: Capture and download high-resolution screenshots (`PNG`) of the canvas directly from the browser.

### 2. 2D-to-3D Floor Plan Extractor (`/floor-upload`)
Upload a PNG or JPEG of one overhead plan (up to 15 MB, 24 megapixels). Use a straight scan with high contrast. The extractor aligns rotated drawings, measures horizontal and vertical wall bands, and checks for solid diagonal segments. The preview marks detected walls in blue.

The 3D view preserves the source aspect ratio and uses stroke widths for relative wall thickness. A clean gap stays open. Wall height is assumed, and units are relative. The extractor cannot infer real-world dimensions, classify doors and windows, or reliably distinguish all furniture and annotations. Crop out titles and other plans for best results. Check the overlay before relying on the layout.

---

## 🏗️ Architecture & Data Flow

```
┌────────────────────────┐
│   React Frontend       │◄── 3. Visualizes Extruded 3D Scene
│   (Vite + Three.js)    │─── 1. POST /upload-floorplan (Image) ──┐
└────────────────────────┘                                        │
            ▲                                                     │
            │ 4. Returns walls and inline PNG preview            ▼
┌────────────────────────┐                               ┌────────────────────────┐
│     Node/Express       │◄── 3. Returns Walls Coordinates│    Python Engine       │
│     (Upload Server)    │─── 2. child_process (execFile)─│   (OpenCV + NumPy)     │
└────────────────────────┘                               └────────────────────────┘
```

---

## 🛠️ Tech Stack & Dependencies

### Frontend (`/`)
* **Core Framework**: React 19, Vite, React Router DOM v7
* **3D Graphics Engine**: Three.js, `@react-three/fiber` (R3F), `@react-three/drei`, `three-stdlib`
* **Interactions & Animations**: Framer Motion
* **Linting**: ESLint, Globals

### Backend (`/backend`)
* **Server Framework**: Node.js, Express v5 (Pre-release)
* **File Handling**: Multer (Multipart uploads)
* **Network**: CORS
* **Automation**: Python integration via asynchronous subprocess execution (`child_process.execFile`)

### Computer Vision Pipeline (`/backend/processing`)
* **Language**: Python 3
* **Image Processing**: OpenCV (`opencv-python`)
* **Vector Mathematics**: NumPy

---

## ⚙️ Installation & Setup

### Prerequisites
Make sure you have the following installed on your system:
* [Node.js](https://nodejs.org/) (v18.x or newer)
* [Python 3.x](https://www.python.org/downloads/)
* Pip (Python Package Installer)

---

### Step 1: Clone and Prepare Workspace
```bash
git clone https://github.com/RaSiKa610/3D-VIEWER.git
cd 3D-VIEWER
```

### Step 2: Set Up Python Engine
Navigate to the root or ensure your system Python environment has the necessary libraries:
```bash
python -m pip install -r backend/requirements.txt
```

### Step 3: Configure Backend Server
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install Node dependencies:
   ```bash
   npm install
   ```
3. Start the server (runs on `http://localhost:5000`). Set the `PYTHON` environment variable to your interpreter path if necessary.
   ```bash
   node server.js
   ```

### Step 4: Configure & Run Frontend
1. Return to the root folder in a new terminal window:
   ```bash
   cd ..
   ```
2. Install frontend dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file (or copy `.env.example`):
   ```bash
   cp .env.example .env
   ```
   Ensure it contains the server connection string:
   ```env
   VITE_BACKEND_URL=http://localhost:5000
   ```
4. Launch the Vite development server:
   ```bash
   npm run dev
   ```
5. Open your browser to `http://localhost:5173` (or the port specified in terminal).

---

## Viewer checks

Run `npm test` from the root for model loading, material isolation, selection, camera movement and animation playback.

## Floor plan checks

From the repository root after installing the backend and Python dependencies, run

```bash
python -m unittest discover -s backend/processing
npm test --prefix backend
```

These tests exercise measured rooms, all sample blueprints, the upload-to-geometry path and file retention.

## Upload privacy

- OBJ and GLB models load in the browser. Floor plans go to the configured backend for processing. Use HTTPS outside local development.
- The server processes each drawing in memory and sends it to Python through stdin. The POST response contains normalized walls and a base64 PNG (`previewPng`) with `Cache-Control: private, no-store`. The app writes no upload or preview files and serves no preview URLs. Deploy the frontend and backend together when upgrading from `maskUrl`.
- The preview includes the drawing. The viewer keeps the result in React state while you use the floor plan pages. Refreshing or leaving those pages clears it. Avoid logging request and response bodies in hosting infrastructure.
- Older installations may have files in `backend/uploads/`. Review those files separately before deleting anything. Ignoring or untracking files does not remove historical Git copies. The standalone Python CLI still writes a local preview when given an explicit input path.

## 📁 Key File Structure

```
3D-VIEWER/
│
├── backend/                       # Node Express Backend
│   ├── processing/
│   │   └── floorplan_to_json.py  # Computer Vision OpenCV Segmenter
│   ├── server.js                  # Main upload server & API layer
│   └── package.json
│
├── src/                           # React Frontend
│   ├── components/
│   │   ├── FloorPlanViewer.jsx    # Custom vanilla Three.js floorplan renderer
│   │   ├── Viewer.jsx             # React Three Fiber 3D asset model inspector
│   │   ├── NeuralBackground.jsx   # Beautiful animated landing background
│   │   └── TerminalLogs.jsx       # Extraction result summary
│   │
│   ├── pages/
│   │   ├── Home.jsx               # Gorgeous premium landing page
│   │   ├── FloorPlanUpload.jsx    # Blueprint upload controls
│   │   ├── FloorView.jsx          # Live viewport split layout
│   │   └── ViewerPage.jsx         # GLTF/OBJ model uploader wrapper
│   │
│   ├── App.jsx                    # Routing configuration
│   └── main.jsx
│
├── blueprints/                    # Sample blueprints for testing
├── public/models/                 # Sample GLB files for inspection
├── package.json                   # Frontend dependencies
└── vite.config.js                 # Dev server setup
```

---

## 📝 Troubleshooting & Optimization

* **Python Command Errors**: Set `PYTHON` to the Python executable where you installed the dependencies. The server uses `python` first on Windows and `python3` first on macOS and Linux.
* **OpenCV missing modules**: If you encounter errors like `ModuleNotFoundError: No module named 'cv2'`, run `pip install opencv-python` in your correct active global/virtual environment.
* **Large Blueprint Slowdown**: The Python script automatically scales down blueprints exceeding `1800px` on their longest side. This protects wall detection from latency while preserving accurate architectural proportions.
* **Mesh click alignment**: Make sure to click inside structural lines in the Canvas. When inspecting external models, ensure they contain standard polygon coordinate maps so vertex metrics calculate successfully.

---

## 📄 License
This project is open-source and available under the [MIT License](LICENSE).
