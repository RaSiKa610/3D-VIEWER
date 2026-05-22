# 3D Viewer Pro & Floor Plan Extractor 🚀

An advanced, high-performance full-stack web application combining an **interactive 3D asset model inspector** with an **automated computer-vision pipeline** that converts 2D architectural blueprints into fully extruded 3D virtual environments in real time.

Built with **React 19**, **Vite**, **Three.js (React Three Fiber / Drei)**, **Express**, and **Python (OpenCV & NumPy)**.

---

## 🌟 Key Features

### 1. Interactive 3D Model Inspector (`/viewer`)
* **Multi-Format Support**: Seamlessly upload and visualize `.gltf`, `.glb`, and `.obj` 3D files.
* **Auto-Normalization**: Automatically scales, centers, and offsets complex models for immediate canvas alignment.
* **Granular Mesh Inspection**: Click on any individual mesh element within the 3D model to view detailed polycounts, vertex counts, and mesh-specific identifiers. Selected meshes glow with a custom emissive highlight.
* **Premium Presentation Controls**:
  * **Rendering Modes**: Toggle between photorealistic solid meshes and high-fidelity wireframe blueprints.
  * **Environments**: Instantly swap lighting configurations (City, Sunset, Night, Dawn, Warehouse, Studio) utilizing Three.js HDR reflections.
  * **Camera Options**: Lock, reset camera position, or enable automatic orbital rotation.
* **High-Res Export**: Capture and download high-resolution screenshots (`PNG`) of the canvas directly from the browser.

### 2. 2D-to-3D Floor Plan Extractor (`/floor-upload`)
* **Blueprint Upload**: Drop any standard image format (`PNG`, `JPG`, `JPEG`) containing a floor plan.
* **Computer Vision Pipeline**: Powered by an OpenCV engine that extracts wall vectors:
  1. **Preprocessing**: Gaussian smoothing and binary thresholding.
  2. **Morphological Cleanup**: Multi-stage opening/closing filters to erase fine noise while bridging breaks in structural walls.
  3. **Feature Detection**: Canny edge extraction followed by a **Probabilistic Hough Line Transform** (`HoughLinesP`) to compute geometric segment coordinates.
  4. **Dynamic Fallback**: Contour-bounding heuristics for low-contrast sketches.
* **Interactive 3D Virtualization**:
  * Real-world unit coordinate conversion.
  * Auto-extruded wall dimensions (thickness, length, height) centered in a modern dark grid environment.
  * Atmospheric depth with soft fog, purple emissive spotlights, dynamic directional shadows, and reflection properties.
* **Live Developer Panel**: Monitor the extraction pipeline in real time with the **Intermediate Mask Display** and scrolling **Terminal Logs**.

---

## 🏗️ Architecture & Data Flow

```
┌────────────────────────┐
│   React Frontend       │◄── 3. Visualizes Extruded 3D Scene
│   (Vite + Three.js)    │─── 1. POST /upload-floorplan (Image) ──┐
└────────────────────────┘                                        │
            ▲                                                     │
            │ 4. Responds with Walls JSON & Mask URL              ▼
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
git clone https://github.com/your-username/3d-viewer-pro.git
cd 3d-viewer-pro
```

### Step 2: Set Up Python Engine
Navigate to the root or ensure your system Python environment has the necessary libraries:
```bash
pip install opencv-python numpy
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
3. Make sure an `uploads/` directory exists inside `/backend`:
   ```bash
   mkdir uploads
   ```
4. Start the server (runs on `http://localhost:5000`):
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

## 📁 Key File Structure

```
3D-VIEWER/
│
├── backend/                       # Node Express Backend
│   ├── processing/
│   │   └── floorplan_to_json.py  # Computer Vision OpenCV Segmenter
│   ├── uploads/                   # Temporary directory for floorplans & masks
│   ├── server.js                  # Main upload server & API layer
│   └── package.json
│
├── src/                           # React Frontend
│   ├── components/
│   │   ├── FloorPlanViewer.jsx    # Custom vanilla Three.js floorplan renderer
│   │   ├── Viewer.jsx             # React Three Fiber 3D asset model inspector
│   │   ├── NeuralBackground.jsx   # Beautiful animated landing background
│   │   └── TerminalLogs.jsx       # Dev log console for backend feedback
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
├── objects/                       # Sample GLB files for inspection
├── package.json                   # Frontend dependencies
└── vite.config.js                 # Dev server setup
```

---

## 📝 Troubleshooting & Optimization

* **Python Command Errors**: The Node backend is configured to search for `python3` first, followed by `python`. If your platform uses a custom Python alias, modify line 70 of `backend/server.js` or ensure Python is added to your environment `PATH`.
* **OpenCV missing modules**: If you encounter errors like `ModuleNotFoundError: No module named 'cv2'`, run `pip install opencv-python` in your correct active global/virtual environment.
* **Large Blueprint Slowdown**: The Python script automatically scales down blueprints exceeding `1200px` on their longest side. This protects the Hough Line calculation from latency while preserving accurate architectural proportions.
* **Mesh click alignment**: Make sure to click inside structural lines in the Canvas. When inspecting external models, ensure they contain standard polygon coordinate maps so vertex metrics calculate successfully.

---

## 📄 License
This project is open-source and available under the [MIT License](LICENSE).
