/** zoom 1 just fills the square. x and y move the photo off centre, counted in widths of the square. */
export interface Crop { zoom: number; x: number; y: number }
export interface Size { width: number; height: number }

export const MAX_ZOOM = 4;
export const START: Crop = { zoom: 1, x: 0, y: 0 };
const within = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** Keeps the square covered by the photo. */
export function hold({ width, height }: Size, { zoom, x, y }: Crop): Crop {
  const side = Math.min(width, height);
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  return { zoom: z, x: within(x, ((width / side) * z - 1) / 2), y: within(y, ((height / side) * z - 1) / 2) };
}

/** Zooms around the middle of the square. */
export const zoomTo = (size: Size, crop: Crop, zoom: number): Crop => {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  return hold(size, { zoom: z, x: (crop.x * z) / crop.zoom, y: (crop.y * z) / crop.zoom });
};

/** The part of the original photo that is inside the square. */
export function cutOut(size: Size, crop: Crop) {
  const side = Math.min(size.width, size.height) / crop.zoom;
  return { left: (size.width - side) / 2 - crop.x * side, top: (size.height - side) / 2 - crop.y * side, side };
}
