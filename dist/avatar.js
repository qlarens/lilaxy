export async function avatarData(file) {
  if (!file?.size || file.size > 10 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
    throw new Error('avatar_format');
  }
  let image;
  try {
    image = await createImageBitmap(file);
    const size = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 256, 256);
    context.drawImage(image, (image.width-size)/2, (image.height-size)/2, size, size, 0, 0, 256, 256);
    return canvas.toDataURL('image/jpeg', .87);
  } catch {
    throw new Error('avatar_format');
  } finally {
    image?.close();
  }
}
