// The files people can attach to a request. The order server applies the same limits.
const acceptedExtensions = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'dxf', 'dwg', 'step', 'stp', 'csv', 'xlsx', 'stl', 'svg', 'qutlas'];
export const acceptAttribute = `${acceptedExtensions.map((extension) => `.${extension}`).join(',')},image/*`;
// What can be opened on the canvas and worked on. Everything else goes straight to the team.
export const isPicture = (name: string) => /\.(jpe?g|png|webp)$/i.test(name);
export const opensInDraw = (name: string) => isPicture(name) || /\.(step|stp|stl|dxf|svg|qutlas)$/i.test(name);
const maxFileSize = 10 * 1024 * 1024;
const maxFiles = 8;

export function checkFiles(incoming: FileList | File[], existing: number) {
  const accepted: File[] = [];
  const rejected: string[] = [];
  Array.from(incoming).forEach((file) => {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!acceptedExtensions.includes(extension)) rejected.push(`We cannot open ${file.name}. Send a PDF, photo, DXF, DWG, STEP, STL or spreadsheet.`);
    else if (file.size < 1) rejected.push(`${file.name} is empty.`);
    else if (file.size > maxFileSize) rejected.push(`${file.name} is over 10 MB.`);
    else if (existing + accepted.length >= maxFiles) rejected.push(`You can attach up to ${maxFiles} files.`);
    else accepted.push(file);
  });
  return { accepted, rejected };
}
