// Files picked on the homepage, held in memory while the visitor moves to the project form.
let pending: File[] = [];

export function setPendingFiles(files: File[]) {
  pending = files;
}

export function readPendingFiles() {
  return pending;
}

export function clearPendingFiles() {
  pending = [];
}
