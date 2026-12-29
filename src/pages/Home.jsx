import { Link } from "react-router-dom"
import { Upload, PanelsTopLeft, MousePointer2, Scan, Layers3 } from "lucide-react"
import Demo from "../components/Demo"

export default function Home() {
  return (
    <div className="home">
      <div className="hero">
        <section className="intro">
          <p className="eyebrow">Browser-based 3D tools</p>
          <h1>See every<br/><em>angle.</em></h1>
          <p className="lede">Inspect 3D models and turn floor plans into interactive spaces, right in your browser.</p>
          <div className="hero-buttons">
            <Link to="/viewer" className="primary-btn"><Upload/>Open model</Link>
            <Link to="/floor-upload" className="secondary-btn"><PanelsTopLeft/>Floor plans</Link>
          </div>
        </section>
        <Demo/>
      </div>
      <section className="features" aria-label="Features">
        <div><MousePointer2/><div><h2>Inspect parts</h2><p>Select a mesh to see its geometry.</p></div></div>
        <div><Layers3/><div><h2>View wireframes</h2><p>Switch between solid and wireframe.</p></div></div>
        <div><Scan/><div><h2>Trace floor plans</h2><p>Turn a blueprint into 3D walls.</p></div></div>
      </section>
    </div>
  )
}
