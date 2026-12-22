// Real PDF password encryption / decryption, fully client-side.
// Uses @cantoo/pdf-lib (a maintained pdf-lib fork with AES-256 encryption
// support), loaded lazily so it only downloads when a security tool or a
// protect workflow step actually runs. Nothing leaves the device.

async function cantoo() {
  return import('@cantoo/pdf-lib');
}

/** True if the PDF is encrypted (needs a password to open). */
export async function isEncryptedPdf(bytes: Uint8Array): Promise<boolean> {
  const { PDFDocument } = await cantoo();
  const doc = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
  return doc.isEncrypted;
}

/**
 * Encrypt a PDF with a user (open) password. AES-256 by default.
 * The owner password is set to the same value unless provided.
 */
export async function protectPdf(
  bytes: Uint8Array,
  password: string,
  ownerPassword?: string,
): Promise<Uint8Array> {
  if (!password) throw new Error('Enter a password first.');
  const { PDFDocument } = await cantoo();
  const doc = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
  doc.encrypt({
    userPassword: password,
    ownerPassword: ownerPassword || password,
    permissions: { printing: 'highResolution' },
  });
  return doc.save();
}

/**
 * Remove password protection using the known password, producing a
 * decrypted copy. Throws if the password is wrong. Only for PDFs you
 * own or have the right to open.
 */
export async function unlockPdf(
  bytes: Uint8Array,
  password: string,
): Promise<Uint8Array> {
  const { PDFDocument } = await cantoo();
  let doc;
  try {
    doc = await PDFDocument.load(bytes.slice(), { password });
  } catch {
    throw new Error('That password did not open this PDF. Check it and try again.');
  }
  // Copy every page into a fresh, unencrypted document.
  const out = await PDFDocument.create();
  const pages = await out.copyPages(doc, doc.getPageIndices());
  for (const page of pages) out.addPage(page);
  const title = doc.getTitle();
  if (title) out.setTitle(title);
  const author = doc.getAuthor();
  if (author) out.setAuthor(author);
  return out.save();
}
