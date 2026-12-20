type Pixel = readonly [number, number, number, number];

export function bitmap(width: number, height: number, background?: Pixel): ImageData {
  const image: ImageData = { width, height, data: new Uint8ClampedArray(width * height * 4), colorSpace: 'srgb' };
  if (background) paint(image, 0, 0, width, height, background);
  return image;
}

export function paint(image: ImageData, x: number, y: number, width: number, height: number, color: Pixel): void {
  for (let row = y; row < y + height; row++) {
    for (let col = x; col < x + width; col++) image.data.set(color, (row * image.width + col) * 4);
  }
}

function copy(source: ImageData, target: ImageData, sourceX: number, sourceY: number, width: number, height: number,
  targetX: number, targetY: number, outWidth: number, outHeight: number): void {
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const px = Math.floor(sourceX + (x + .5) * width / outWidth);
      const py = Math.floor(sourceY + (y + .5) * height / outHeight);
      const tx = targetX + x, ty = targetY + y;
      if (px < 0 || px >= source.width || py < 0 || py >= source.height ||
          tx < 0 || tx >= target.width || ty < 0 || ty >= target.height) continue;
      const start = (py * source.width + px) * 4;
      target.data.set(source.data.subarray(start, start + 4), (ty * target.width + tx) * 4);
    }
  }
}

/** jsdom has no pixel decoder or canvas. Supply deterministic RGBA input and implement the draw/read subset these flows use. */
export function installTechImageFixtures(images: ReadonlyMap<string, ImageData>): void {
  const ImageConstructor = window.Image;
  const pixelsFor = (image: HTMLImageElement) => images.get(image.getAttribute('src') ?? '');
  jest.spyOn(window, 'Image').mockImplementation(() => {
    const image = new ImageConstructor();
    Object.defineProperties(image, {
      naturalWidth: { get: () => pixelsFor(image)?.width ?? 0 },
      naturalHeight: { get: () => pixelsFor(image)?.height ?? 0 },
    });
    image.decode = async () => {
      if (!pixelsFor(image)) throw new Error('Unreadable image fixture');
    };
    return image;
  });

  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function(this: HTMLCanvasElement, type: string) {
    if (type !== '2d') return null;
    const target = bitmap(this.width, this.height);
    return {
      canvas: this,
      clearRect(x: number, y: number, width: number, height: number) {
        paint(target, x, y, width, height, [0, 0, 0, 0]);
      },
      drawImage(image: HTMLImageElement, ...bounds: number[]) {
        const source = pixelsFor(image);
        if (!source) throw new Error(`Fixture not found for ${image.src}`);
        const [sx, sy, sw, sh, dx, dy, dw, dh] = bounds.length === 4
          ? [0, 0, source.width, source.height, ...bounds] : bounds;
        copy(source, target, sx, sy, sw, sh, dx, dy, dw, dh);
      },
      getImageData(x: number, y: number, width: number, height: number) {
        const result = bitmap(width, height);
        copy(target, result, x, y, width, height, 0, 0, width, height);
        return result;
      },
      putImageData(data: ImageData, x: number, y: number) {
        copy(data, target, 0, 0, data.width, data.height, x, y, data.width, data.height);
      },
    } as unknown as CanvasRenderingContext2D;
  });
}
