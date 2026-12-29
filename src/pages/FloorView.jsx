import { Navigate, useOutletContext } from "react-router-dom"
import FloorPlanViewer from "../components/FloorPlanViewer"
import TerminalLogs from "../components/TerminalLogs"

function FloorView() {
  const { plan } = useOutletContext()
  if (!plan) return <Navigate to="/floor-upload" replace />

  return (
    <div
      className="floor-result"
      style={{
        display: "flex",
        height: "calc(100dvh - 70px)",
        width: "100%",
        background: "#0d0d0d",
        color: "#e0e0e0",
        overflow: "hidden",
      }}
    >
      {/* ── Left Panel: Processing Info ── */}
      <div
        className="floor-details"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          padding: "20px",
          borderRight: "1px solid rgba(255,255,255,0.08)",
          overflowY: "auto",
          background: "rgba(10,10,20,0.85)",
          backdropFilter: "blur(8px)",
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "16px",
            letterSpacing: "0.08em",
            color: "#00ff8c",
            textTransform: "uppercase",
          }}
        >
          Processing Pipeline
        </h2>

        {/* Mask image */}
        <div>
          <p
            style={{
              margin: "0 0 8px",
              fontSize: "11px",
              color: "#888",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            Detected Walls
          </p>
          <div
            style={{
              border: "1px solid rgba(0,255,140,0.25)",
              borderRadius: "6px",
              overflow: "hidden",
              background: "#111",
            }}
          >
            {plan.previewPng ? (
              <img
                src={`data:image/png;base64,${plan.previewPng}`}
                alt="Detected walls over the source plan"
                style={{ width: "100%", display: "block" }}
              />
            ) : (
              <div
                style={{
                  height: "160px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#444",
                  fontSize: "13px",
                }}
              >
                No mask available
              </div>
            )}
          </div>
        </div>

        {/* Terminal logs */}
        <div>
          <p
            style={{
              margin: "0 0 8px",
              fontSize: "11px",
              color: "#888",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            Processing Results
          </p>
          <TerminalLogs plan={plan} />
        </div>
      </div>

      {/* ── Right Panel: 3D Viewer ── */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <FloorPlanViewer
          walls={plan.walls}
          imageWidth={plan.imageWidth}
          imageHeight={plan.imageHeight}
        />
      </div>
    </div>
  )
}

export default FloorView
