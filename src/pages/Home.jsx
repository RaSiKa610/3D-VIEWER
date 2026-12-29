import { motion as Motion } from "framer-motion"
import { Link } from "react-router-dom"
import NeuralBackground from "../components/NeuralBackground"

function Home() {
  return (
    <>
    <NeuralBackground />
    <Motion.div
      className="hero"
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: "easeOut" }}
    >
      <Motion.h1
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        Next-Gen 3D Model Platform
      </Motion.h1>

      <Motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        Upload, inspect and interact with your 3D assets
        in real-time directly in your browser.
      </Motion.p>

      <Motion.div
        className="hero-buttons"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.9 }}
      >
        <Link to="/viewer" className="primary-btn">
          Start Exploring
        </Link>

        <Link to="/floor-upload" className="primary-btn">
          Floor Plan 3D
        </Link>

        <Link to="/about" className="secondary-btn">
          Learn More
        </Link>
      </Motion.div>
    </Motion.div>
    </>
  )
}

export default Home