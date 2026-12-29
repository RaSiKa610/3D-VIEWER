import { useState } from "react"
import { Routes, Route, Outlet } from "react-router-dom"
import Navbar from "./components/Navbar"
import Home from "./pages/Home"
import ViewerPage from "./pages/ViewerPage"
import About from "./pages/About"
import Contact from "./pages/Contact"
import TestPage from "./pages/TestPage"
import FloorPlanUpload from "./pages/FloorPlanUpload"
import FloorView from "./pages/FloorView"

// Keep the drawing out of browser history and release it when leaving this flow.
function FloorPlanSession() {
  const [plan, setPlan] = useState(null)
  return <Outlet context={{ plan, setPlan }} />
}

function App() {
  return (
    <div className="app-container">
      <Navbar />

      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/viewer" element={<ViewerPage />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/test" element={<TestPage />} />
          <Route element={<FloorPlanSession />}>
            <Route path="/floor-upload" element={<FloorPlanUpload />} />
            <Route path="/floor-view" element={<FloorView />} />
          </Route>
        </Routes>
      </main>
    </div>
  )
}

export default App
