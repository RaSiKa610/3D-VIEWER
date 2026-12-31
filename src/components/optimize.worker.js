import { optimizeGlb } from "./optimizeGlb.js"

self.onmessage = async ({ data: { file, ratio } }) => {
  try {
    self.postMessage(await optimizeGlb(file, ratio))
  } catch (error) {
    self.postMessage({ error: error.message || "Could not optimize this model. Try Standard GLB." })
  }
}
