import { Link } from "react-router-dom"
import { ArrowUpRight } from "lucide-react"

export default function About() {
  return (
    <article className="info">
      <p className="eyebrow">About Bluaxoon Studio</p>
      <h1>Two ways to explore in 3D.</h1>
      <h2>Inspect a model</h2>
      <p>Open a GLB, OBJ, STL, PLY or FBX file in your browser. Drag to orbit, scroll to zoom, or click a part to inspect it. Your model stays on this device.</p>
      <Link to="/viewer">Open model viewer <ArrowUpRight/></Link>
      <h2>Build a floor plan</h2>
      <p>Upload a clear top-down drawing to detect walls. The server processes it in memory. Check the overlay for missed details. Wall heights are estimated and the layout uses relative dimensions.</p>
      <Link to="/floor-upload">Try a floor plan <ArrowUpRight/></Link>
    </article>
  )
}
