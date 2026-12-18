import qrcode from 'qrcode-generator';

export interface QR {
  /** modules per side */
  N: number;
  /** row-major dark flags, N * N */
  dark: Uint8Array;
}

const cache = new Map<string, QR>();

/** Encode text (UTF-8, byte mode, ECC level M) into a module matrix. */
export function encodeQR(text: string): QR {
  const hit = cache.get(text);
  if (hit) return hit;
  const q = qrcode(0, 'M');
  // the library maps each char code to one byte, so hand it a UTF-8 byte string
  q.addData(unescape(encodeURIComponent(text || ' ')), 'Byte');
  q.make();
  const N = q.getModuleCount();
  const dark = new Uint8Array(N * N);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) dark[r * N + c] = q.isDark(r, c) ? 1 : 0;
  const out = { N, dark };
  cache.set(text, out);
  return out;
}

/** What actually goes in the code: add https:// so phones open it as a link. */
export function toQRText(link: string): string {
  return /^[a-z][a-z0-9+.-]*:/i.test(link) ? link : 'https://' + link;
}
