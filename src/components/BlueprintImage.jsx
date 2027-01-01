import { useEffect, useRef } from "react"

export default function BlueprintImage({ blueprint, width, height }) {
  const image = useRef(null)
  const { source, transform } = blueprint
  useEffect(() => {
    const url = URL.createObjectURL(source)
    image.current.setAttribute("href", url)
    return () => URL.revokeObjectURL(url)
  }, [source])
  return <svg width={width} height={height} overflow="hidden" pointerEvents="none">
    <image ref={image} width={blueprint.width ?? width} height={blueprint.height ?? height}
      transform={transform} preserveAspectRatio="none" opacity="0.58" style={{ imageOrientation: "none" }}/>
  </svg>
}
