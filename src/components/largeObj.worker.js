import { readLargeObj } from "./largeObj.js"

self.onmessage = async ({ data: file }) => {
  try {
    const data = await readLargeObj(file, progress => self.postMessage({ progress }))
    self.postMessage(data, [data.positions.buffer, data.normals.buffer, data.indices.buffer])
  } catch (error) {
    self.postMessage({ error: error.message || "Unable to read this OBJ." })
  }
}
