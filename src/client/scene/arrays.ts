import * as THREE from "three";

/** Loads a strip of square tiles as one texture with layers. */
export async function loadLayers(url: string, colour: boolean, anisotropy: number): Promise<THREE.DataArrayTexture> {
  const image = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const canvas = new OffscreenCanvas(image.width, image.height), c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(image, 0, 0);
  const layers = image.height / image.width;
  const t = new THREE.DataArrayTexture(new Uint8Array(c.getImageData(0, 0, image.width, image.height).data.buffer), image.width, image.width, layers);
  t.format = THREE.RGBAFormat;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  image.close();
  return t;
}
