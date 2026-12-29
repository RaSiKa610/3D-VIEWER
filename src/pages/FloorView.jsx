import { Link, Navigate, useOutletContext } from "react-router-dom"
import { DraftingCompass, FilePlus2 } from "lucide-react"
import FloorPlanViewer from "../components/FloorPlanViewer"

export default function FloorView() {
  const { plan } = useOutletContext()
  if (!plan) return <Navigate to="/floor-upload" replace />

  return (
    <div className="floor-result">
      <aside className="floor-details">
        <div className="sidebar-header"><DraftingCompass/><h1>Floor plan</h1></div>
        <figure>
          <figcaption>Detected walls</figcaption>
          {plan.previewPng && (
            <img src={`data:image/png;base64,${plan.previewPng}`} alt="Detected walls in blue over the source plan"/>
          )}
        </figure>
        <dl>
          <div><dt>Wall segments</dt><dd>{plan.walls.length}</dd></div>
          <div><dt>Source size</dt><dd>{plan.imageWidth} × {plan.imageHeight} px</dd></div>
          <div><dt>Scale</dt><dd>Relative</dd></div>
        </dl>
        <p>Blue lines show detected walls. Wall height is estimated.</p>
        <Link className="primary-btn" to="/floor-upload"><FilePlus2/>New floor plan</Link>
      </aside>
      <div className="floor-scene">
        <FloorPlanViewer walls={plan.walls} imageWidth={plan.imageWidth} imageHeight={plan.imageHeight}/>
      </div>
    </div>
  )
}
