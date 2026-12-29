import { useState } from "react"
import { Link, NavLink, useLocation } from "react-router-dom"
import { Menu, X, ArrowUpRight } from "lucide-react"

export default function Navbar() {
  const [expanded, setExpanded] = useState(false)
  const close = () => setExpanded(false)
  const { pathname } = useLocation()
  return (
    <header className="navbar" onKeyDown={event => { if (event.key === "Escape") close() }}>
      <Link to="/" className="brand" onClick={close}>
        <img src="/mark.svg" alt="" width="32" height="34" />
        <span>3D Viewer <strong>Pro</strong></span>
      </Link>
      <nav id="main-links" className={expanded ? "nav-links expanded" : "nav-links"} onClick={close}>
        <NavLink to="/">Home</NavLink>
        <NavLink to="/viewer">Model viewer</NavLink>
        <NavLink to="/floor-upload" className={pathname === "/floor-view" ? "active" : undefined}>Floor plans</NavLink>
        <NavLink to="/about">About</NavLink>
        <NavLink to="/contact" className="contact-link">Contact <ArrowUpRight size={16}/></NavLink>
      </nav>
      <button className="menu-button icon-btn" aria-expanded={expanded} aria-controls="main-links"
        aria-label={expanded ? "Close navigation" : "Open navigation"} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X/> : <Menu/>}
      </button>
    </header>
  )
}
