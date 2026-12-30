/**
 * A place on the ring for a name, in degrees from 0 up to 360. It uses whole numbers of 32 bits
 * only, so a server and every browser find the same one. For drawings, not for secrets.
 */
export function placeOf(name: string): number {
  // FNV-1a, one letter after the other.
  let hash = 0x811c9dc5
  for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193)
  // The last step of MurmurHash3. Without it `node 1` and `node 2` would be neighbours.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return (((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32) * 360
}
