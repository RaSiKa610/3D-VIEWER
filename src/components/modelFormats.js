export const glbLimitMiB = 30
export const modelAccept = ".glb,.obj,.stl,.ply,.fbx"
export const modelLimits = "OBJ up to 256 MiB · GLB, STL, PLY and FBX up to 30 MiB"

export function modelFormat(name) {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase()
  return modelAccept.split(",").includes(extension) ? extension.slice(1) : null
}

export function modelName(name) {
  return modelFormat(name) ? name.slice(0, name.lastIndexOf(".")) : name
}

export function hasSourceUnits(format) {
  return !!format && format !== "glb"
}

export function loadHint(format) {
  if (format === "fbx") return "Choose an FBX mesh with embedded textures. Try exporting it as GLB if the version is unsupported."
  if (format === "ply") return "Choose a PLY with 3D points or triangle and quad faces."
  if (format === "stl") return "Choose a valid binary or ASCII STL with triangles."
  return "Choose a valid OBJ or GLB with mesh geometry."
}
