import { Component, createRef } from "react"
import { canRender3D, watchGraphics } from "./webgl"
import { FurnitureSymbol } from "./Furniture.jsx"
import SurfaceDrawing from "./SurfaceDrawing"

function PlanDrawing({ walls, imageWidth, imageHeight, furniture = [], materials }) {
  const scale = Math.max(imageWidth, imageHeight)
  return (
    <svg className="plan-drawing" viewBox={`0 0 ${imageWidth} ${imageHeight}`}
      role="img" aria-label="Top view of floor plan">
      {materials && <SurfaceDrawing materials={materials} width={imageWidth} height={imageHeight}/>}
      {walls.map((wall, index) => (
        <line key={index}
          stroke={wall.finish?.color ?? materials?.surfaces.walls?.color}
          pathLength="1" strokeLinecap="butt"
          strokeDasharray={wall.opening
            ? [wall.opening.center - wall.opening.width / 2, wall.opening.width, 1, 0].join(" ")
            : undefined}
          x1={wall.x1 * imageWidth} y1={wall.y1 * imageHeight}
          x2={wall.x2 * imageWidth} y2={wall.y2 * imageHeight}
          strokeWidth={Math.max(wall.thickness || 0, 0.003) * scale}
        />
      ))}
      {furniture.map((item, i) => <FurnitureSymbol key={i} item={item} plan={{ imageWidth, imageHeight }}/>)}
    </svg>
  )
}

class WebGLGuard extends Component {
  host = createRef()
  state = { status: "checking" }

  componentDidMount() {
    this.unwatch = watchGraphics(this.host.current, status => this.setState({ status }))
    this.check()
  }

  componentWillUnmount() {
    this.unwatch()
  }

  static getDerivedStateFromError(error) {
    // A renderer can still fail after a successful probe. Let unrelated
    // errors reach their normal handler instead of blaming the graphics card.
    if (!/webgl/i.test(error.message)) throw error
    return { status: "unavailable" }
  }

  check = () => {
    const supported = canRender3D()
    this.setState(({ status }) => ({
      status: supported ? "ready" : status === "checking" ? "unavailable" : "retryFailed",
    }))
  }

  render() {
    const { status } = this.state
    const { children, plan, onReset } = this.props
    return (
      <div ref={this.host} style={{ display: "contents" }}>
        {status === "ready" ? children : status === "checking" ? null : (
          <section className={plan ? "graphics-notice plan-notice" : "graphics-notice"}>
            <div role="status">
              <h2>{plan ? "2D floor plan" : "3D preview unavailable"}</h2>
              <p>{status === "lost" ? "The graphics connection was interrupted."
                : status === "retryFailed" ? "WebGL 2 is still unavailable." : "WebGL 2 is unavailable."}
                {" "}Try enabling hardware acceleration or using another browser.</p>
            </div>
            {plan && <PlanDrawing {...plan} />}
            <div>
              <button className="primary-btn" onClick={this.check}>Retry 3D</button>
              {onReset && <button className="secondary-btn" onClick={onReset}>Clear model</button>}
            </div>
          </section>
        )}
      </div>
    )
  }
}

export default WebGLGuard
