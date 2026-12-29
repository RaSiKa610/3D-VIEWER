import { useState, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"

const MotionDiv = motion.div

function TerminalLogs({ plan }) {
  const lines = plan?.walls?.length ? [
    `$ Source: ${plan.imageWidth} × ${plan.imageHeight} px`,
    `$ Wall segments: ${plan.walls.length}`,
    "$ Scale: relative to source image",
    "$ Height: assumed",
    "$ Blue lines show detected walls",
  ] : ["$ No floor plan loaded"]
  const [visibleCount, setVisibleCount] = useState(0)

  useEffect(() => {
    if (visibleCount >= lines.length) return
    const timer = setTimeout(() => setVisibleCount((c) => c + 1), 150)
    return () => clearTimeout(timer)
  }, [visibleCount, lines.length])

  return (
    <div
      style={{
        background: "rgba(0, 0, 0, 0.85)",
        border: "1px solid rgba(0, 255, 140, 0.35)",
        borderRadius: "8px",
        padding: "16px",
        fontFamily: "'Courier New', Courier, monospace",
        fontSize: "13px",
        color: "#00ff8c",
        minHeight: "220px",
        overflowY: "auto",
        backdropFilter: "blur(6px)",
      }}
    >
      <div style={{ color: "#888", marginBottom: "8px", fontSize: "11px" }}>
        ── floorplan_to_json.py ──
      </div>
      <AnimatePresence>
        {lines.slice(0, visibleCount).map((line, i) => (
          <MotionDiv
            key={i}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            style={{ marginBottom: "4px", whiteSpace: "pre" }}
          >
            {line}
          </MotionDiv>
        ))}
      </AnimatePresence>
      {visibleCount < lines.length && (
        <span className="terminal-cursor" />
      )}
    </div>
  )
}

export default TerminalLogs
