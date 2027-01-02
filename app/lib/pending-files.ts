// Files picked on the homepage, held in memory while the visitor moves to the project form.
let pending: File[] = [];
let words = ''; // what they asked for, when it goes along with a file

export function setPendingFiles(files: File[], asked = '') {
  words = asked;
  pending = files;
}

export function readPendingFiles() {
  return pending;
}

export const pendingWords = () => words;

export function clearPendingFiles() {
  pending = [];
}
