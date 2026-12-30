import { useLayoutEffect, useMemo } from "react"
import { Scene } from "three"
import { createPortal, useFrame, useThree } from "@react-three/fiber"
import { splitViews } from "./compareViews"

export default function ComparisonScene({ comparison, radius, children }) {
  const { views, linked, stats } = comparison
  const { pairRef } = views
  const second = useMemo(() => new Scene(), [])
  const { gl, invalidate } = useThree()
  useLayoutEffect(() => {
    const pair = splitViews([views.a.current, views.b.current], gl.domElement, views, invalidate)
    pairRef.current = pair
    return () => {
      pair.dispose()
      pairRef.current = null
      invalidate()
    }
  }, [views, gl, invalidate, pairRef])

  useLayoutEffect(() => {
    pairRef.current.link(linked)
  }, [linked, pairRef, views])
  useLayoutEffect(() => {
    pairRef.current.fit(Math.max(radius, stats?.radius ?? 0))
  }, [pairRef, radius, stats, views])

  useFrame(({ scene }) => {
    pairRef.current.draw(gl, scene, stats ? second : null)
  }, 1)

  return children ? createPortal(
    <>
      <ambientLight intensity={0.5}/>
      <directionalLight position={[5, 5, 5]} intensity={2}/>
      {children}
    </>, second
  ) : null
}
