export interface Lyric {
  at: number;
  text: string;
}

export function parseLrc(source: string): Lyric[] {
  const offset = Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  const entries: Lyric[] = [];
  for (const line of source.split(/\r?\n/)) {
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const stamp of line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)) {
      const at = Number(stamp[1]) * 60 + Number(stamp[2]) + offset;
      if (Number.isFinite(at)) entries.push({ at, text });
    }
  }

  const merged: Lyric[] = [];
  for (const entry of entries.sort((a, b) => a.at - b.at)) {
    const previous = merged.at(-1);
    if (previous?.at === entry.at) previous.text += ` / ${entry.text}`;
    else merged.push(entry);
  }
  return merged;
}

export function lyricAt(lyrics: readonly Lyric[], time: number): string {
  let start = 0;
  let end = lyrics.length;
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    if (lyrics[middle]!.at <= time) start = middle + 1;
    else end = middle;
  }
  return lyrics[start - 1]?.text ?? '';
}
