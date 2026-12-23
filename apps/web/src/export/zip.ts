// biome-ignore-all lint/suspicious/noBitwiseOperators: the format is made of bits.

export interface FileToZip {
  /** In milliseconds since 1970. */
  readonly changedAt: number;
  /** With `/` between folders. */
  readonly path: string;
  readonly text: string;
}

const encoder = new TextEncoder();

const POLYNOMIAL = 0xed_b8_83_20;
const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? (value >>> 1) ^ POLYNOMIAL : value >>> 1;
  }
  return value;
});
const crc32 = (bytes: Uint8Array) => {
  let value = 0xff_ff_ff_ff;
  for (const byte of bytes) {
    value = (table[(value ^ byte) & 0xff] ?? 0) ^ (value >>> 8);
  }
  return (value ^ 0xff_ff_ff_ff) >>> 0;
};

/** Numbers of two or four bytes, the smallest byte first. */
const record = (...fields: readonly (readonly [2 | 4, number])[]) => {
  const view = new DataView(
    new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0))
  );
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) {
      view.setUint16(at, value, true);
    } else {
      view.setUint32(at, value, true);
    }
    at += size;
  }
  return new Uint8Array(view.buffer);
};

/** The local date and time, as ZIP has kept them since 1989. */
const dosTime = (millis: number) => {
  const date = new Date(Math.max(millis, new Date(1980, 0, 1).getTime()));
  return {
    date:
      ((date.getFullYear() - 1980) << 9) |
      ((date.getMonth() + 1) << 5) |
      date.getDate(),
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      (date.getSeconds() >> 1),
  };
};

/** Says that names are in UTF-8. */
const UTF8 = 0x08_00;
const VERSION = 20;

/**
 * A ZIP file of texts, stored as they are. It holds up to 65,535 files and
 * 4 GB, far above what a person may have. See
 * https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT
 */
export const zip = (files: readonly FileToZip[]): Blob => {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const { changedAt, path, text } of files) {
    const name = encoder.encode(path);
    const bytes = encoder.encode(text);
    const { date, time } = dosTime(changedAt);
    const about = [
      [2, VERSION],
      [2, UTF8],
      // Not compressed.
      [2, 0],
      [2, time],
      [2, date],
      [4, crc32(bytes)],
      [4, bytes.length],
      [4, bytes.length],
      [2, name.length],
      [2, 0],
    ] as const;
    const header = record([4, 0x04_03_4b_50], ...about);
    parts.push(header, name, bytes);
    directory.push(
      record(
        [4, 0x02_01_4b_50],
        [2, VERSION],
        ...about,
        // No comment, one disk, and nothing about the file for one system.
        [2, 0],
        [2, 0],
        [2, 0],
        [4, 0],
        [4, offset]
      ),
      name
    );
    offset += header.length + name.length + bytes.length;
  }
  const end = record(
    [4, 0x06_05_4b_50],
    [2, 0],
    [2, 0],
    [2, files.length],
    [2, files.length],
    [4, directory.reduce((sum, { length }) => sum + length, 0)],
    [4, offset],
    [2, 0]
  );
  return new Blob([...parts, ...directory, end], { type: "application/zip" });
};
