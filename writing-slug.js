import { basename } from 'node:path';

export function writingSlug(data, inputPath) {
  return data.slug ?? basename(inputPath, '.md');
}
