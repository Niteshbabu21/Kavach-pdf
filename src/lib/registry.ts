export type ToolId =
  | 'redact' | 'summarizer' | 'translate' | 'ocr'
  | 'merge' | 'split' | 'delete' | 'duplicate'
  | 'extract-pages' | 'insert-blank' | 'insert-pages' | 'replace-pages'
  | 'reorder' | 'reverse' | 'rotate' | 'repair-pdf'
  | 'images-to-pdf' | 'office-to-pdf' | 'pptx-to-pdf' | 'xlsx-to-pdf'
  | 'html-to-pdf' | 'pdf-to-images' | 'pdf-to-word' | 'pdf-to-pptx'
  | 'pdf-to-excel' | 'pdf-to-markdown' | 'extract-text' | 'annotate'
  | 'watermark' | 'page-numbers' | 'metadata' | 'sign-pdf'
  | 'compress-pdf' | 'protect-pdf' | 'unlock-pdf' | 'compress-image'
  | 'resize-image' | 'crop-image' | 'rotate-image' | 'convert-image'
  | 'exif-remover' | 'svg-convert' | 'workflow' | 'qr-code'
  | 'password-generator' | 'word-counter' | 'json-formatter' | 'base64'
  | 'hash-generator' | 'uuid-generator' | 'unit-converter' | 'csv-excel';

export type CategoryId =
  | 'ai' | 'organise' | 'convert-to' | 'convert-from' | 'edit' | 'secure' | 'images' | 'automation' | 'utilities';

export interface ToolDef {
  id: ToolId;
  name: string;
  blurb: string;
  category: CategoryId;
  keywords: string;
}

export const CATEGORIES: { id: CategoryId; number: string; title: string; description: string }[] = [
  { id: 'ai', number: '01', title: 'AI Tools', description: 'Redaction, summaries, translation and OCR — on this device.' },
  { id: 'organise', number: '02', title: 'Organise PDF', description: 'Merge, split, rearrange and repair pages.' },
  { id: 'convert-to', number: '03', title: 'Convert to PDF', description: 'Word, slides, sheets, HTML and images into PDF.' },
  { id: 'convert-from', number: '04', title: 'Convert from PDF', description: 'PDF into Word, slides, sheets, Markdown and images.' },
  { id: 'edit', number: '05', title: 'Edit & Annotate', description: 'Annotate, sign, stamp and compress.' },
  { id: 'secure', number: '06', title: 'Secure', description: 'Password-protect or unlock a PDF.' },
  { id: 'images', number: '07', title: 'Image Tools', description: 'Compress, resize, crop and strip photo metadata.' },
  { id: 'automation', number: '08', title: 'Automation', description: 'Chain steps into one-click workflows.' },
  { id: 'utilities', number: '09', title: 'Utilities', description: 'Small everyday tools, generated on your device.' },
];

export const TOOLS: ToolDef[] = [
  { id: 'redact', name: 'AI Redaction', blurb: 'Blur Aadhaar, card, PAN & more', category: 'ai', keywords: 'aadhaar atm debit credit card pan redact hide mask blur privacy sensitive bank statement kyc' },
  { id: 'summarizer', name: 'AI Summarizer', blurb: 'Key sentences from long text', category: 'ai', keywords: 'summarize summary ai textrank key points tldr notes pdf' },
  { id: 'translate', name: 'Translate', blurb: 'On-device translation in Chrome', category: 'ai', keywords: 'translate hindi telugu tamil kannada urdu language english' },
  { id: 'ocr', name: 'OCR PDF', blurb: 'Scanned pages to searchable text', category: 'ai', keywords: 'ocr scan scanned image text recognise recognize searchable' },
  { id: 'merge', name: 'Merge PDFs', blurb: 'Combine PDFs in any order', category: 'organise', keywords: 'combine join append multiple pdfs' },
  { id: 'split', name: 'Split PDF', blurb: 'Extract ranges or every page', category: 'organise', keywords: 'separate extract pages range divide' },
  { id: 'delete', name: 'Delete pages', blurb: 'Remove pages visually', category: 'organise', keywords: 'remove pages drop' },
  { id: 'duplicate', name: 'Duplicate pages', blurb: 'Copy pages inside the PDF', category: 'organise', keywords: 'duplicate copy pages repeat clone' },
  { id: 'extract-pages', name: 'Extract pages', blurb: 'Keep only the pages you pick', category: 'organise', keywords: 'extract pages keep select separate save pages' },
  { id: 'insert-blank', name: 'Insert blank pages', blurb: 'Add empty pages anywhere', category: 'organise', keywords: 'insert blank empty add page' },
  { id: 'insert-pages', name: 'Insert pages from PDF', blurb: 'Pull pages from another PDF', category: 'organise', keywords: 'insert pages from another pdf add pages combine' },
  { id: 'replace-pages', name: 'Replace pages', blurb: 'Swap pages with another PDF', category: 'organise', keywords: 'replace pages swap substitute pages from pdf' },
  { id: 'reorder', name: 'Reorder pages', blurb: 'Drag pages into place', category: 'organise', keywords: 'arrange sort move pages order' },
  { id: 'reverse', name: 'Reverse page order', blurb: 'Last page becomes first', category: 'organise', keywords: 'reverse order flip pages backwards' },
  { id: 'rotate', name: 'Rotate pages', blurb: 'Fix sideways scans', category: 'organise', keywords: 'turn orientation sideways landscape portrait' },
  { id: 'repair-pdf', name: 'Repair PDF', blurb: 'Rebuild a damaged document', category: 'organise', keywords: 'repair fix corrupted damaged broken recover xref' },
  { id: 'images-to-pdf', name: 'Images to PDF', blurb: 'Photos into one document', category: 'convert-to', keywords: 'jpg to pdf png to pdf photos combine scan' },
  { id: 'office-to-pdf', name: 'Word to PDF', blurb: 'DOCX into a clean PDF', category: 'convert-to', keywords: 'office word docx to pdf convert document' },
  { id: 'pptx-to-pdf', name: 'PowerPoint to PDF', blurb: 'Slides into a PDF', category: 'convert-to', keywords: 'powerpoint pptx slides presentation to pdf' },
  { id: 'xlsx-to-pdf', name: 'Excel to PDF', blurb: 'Sheets as formatted tables', category: 'convert-to', keywords: 'excel xlsx csv spreadsheet sheet to pdf' },
  { id: 'html-to-pdf', name: 'HTML to PDF', blurb: 'Web page markup into a PDF', category: 'convert-to', keywords: 'html webpage web page to pdf' },
  { id: 'pdf-to-images', name: 'PDF to images', blurb: 'Pages as JPG or PNG', category: 'convert-from', keywords: 'jpg png convert pages pictures pdf to jpg pdf to png' },
  { id: 'pdf-to-word', name: 'PDF to Word', blurb: 'Editable .docx from a PDF', category: 'convert-from', keywords: 'pdf to word docx editable convert' },
  { id: 'pdf-to-pptx', name: 'PDF to PowerPoint', blurb: 'One slide per page', category: 'convert-from', keywords: 'pdf to powerpoint pptx slides presentation' },
  { id: 'pdf-to-excel', name: 'PDF to Excel', blurb: 'Tables into a spreadsheet', category: 'convert-from', keywords: 'pdf to excel xlsx table spreadsheet data' },
  { id: 'pdf-to-markdown', name: 'PDF to Markdown', blurb: 'Headings, lists and tables as .md', category: 'convert-from', keywords: 'pdf to markdown md notes obsidian notion' },
  { id: 'extract-text', name: 'Extract text', blurb: 'Copy or download as .txt', category: 'convert-from', keywords: 'pdf to text copy text txt' },
  { id: 'annotate', name: 'Annotate PDF', blurb: 'Draw, highlight, arrows, text', category: 'edit', keywords: 'annotate draw highlight markup comment pen arrow text box' },
  { id: 'watermark', name: 'Watermark', blurb: 'CONFIDENTIAL, DRAFT…', category: 'edit', keywords: 'stamp confidential draft diagonal text' },
  { id: 'page-numbers', name: 'Page numbers', blurb: 'Stamp numbers on pages', category: 'edit', keywords: 'numbering pagination footer' },
  { id: 'metadata', name: 'Metadata editor', blurb: 'Title, author, keywords…', category: 'edit', keywords: 'metadata title author properties edit info clean' },
  { id: 'sign-pdf', name: 'Sign PDF', blurb: 'Draw or type your signature', category: 'edit', keywords: 'signature sign document e-sign autograph' },
  { id: 'compress-pdf', name: 'Compress PDF', blurb: 'Shrink file size for sharing', category: 'edit', keywords: 'reduce size smaller email upload limit' },
  { id: 'protect-pdf', name: 'Protect PDF', blurb: 'Add a password (AES-256)', category: 'secure', keywords: 'protect password encrypt lock secure add password' },
  { id: 'unlock-pdf', name: 'Unlock PDF', blurb: 'Remove password you know', category: 'secure', keywords: 'unlock remove password decrypt open protected' },
  { id: 'compress-image', name: 'Compress image', blurb: 'Quality slider, batch ready', category: 'images', keywords: 'reduce photo size kb smaller jpg png' },
  { id: 'resize-image', name: 'Resize image', blurb: 'Pixels or percentage', category: 'images', keywords: 'dimensions scale width height passport photo' },
  { id: 'crop-image', name: 'Crop image', blurb: 'Drag to select the area', category: 'images', keywords: 'cut trim select area' },
  { id: 'rotate-image', name: 'Rotate & flip image', blurb: 'Batch rotate, flip H/V', category: 'images', keywords: 'rotate flip image sideways mirror batch' },
  { id: 'convert-image', name: 'Convert format', blurb: 'JPG · PNG · WebP', category: 'images', keywords: 'jpg to png png to jpg webp to jpg format change' },
  { id: 'exif-remover', name: 'Remove photo metadata', blurb: 'Strip location and camera data', category: 'images', keywords: 'exif metadata location gps camera privacy strip remove photo' },
  { id: 'svg-convert', name: 'SVG converter', blurb: 'SVG to PNG or JPG', category: 'images', keywords: 'svg to png jpg convert vector logo icon' },
  { id: 'workflow', name: 'Workflow builder', blurb: 'Chain steps, run in one click', category: 'automation', keywords: 'automation workflow chain pipeline batch steps preset share safely' },
  { id: 'qr-code', name: 'QR Code Generator', blurb: 'Links, text and Wi-Fi codes', category: 'utilities', keywords: 'qr code wifi link url generate scan' },
  { id: 'password-generator', name: 'Password Generator', blurb: 'Strong passwords, made locally', category: 'utilities', keywords: 'password strong secure random generate' },
  { id: 'word-counter', name: 'Word Counter', blurb: 'Words, characters, reading time', category: 'utilities', keywords: 'count words characters essay length reading time' },
  { id: 'json-formatter', name: 'JSON formatter', blurb: 'Format, validate, minify', category: 'utilities', keywords: 'json format validate pretty minify developer' },
  { id: 'base64', name: 'Base64 encode / decode', blurb: 'Text and files', category: 'utilities', keywords: 'base64 encode decode data url developer' },
  { id: 'hash-generator', name: 'Hash generator', blurb: 'SHA-1, 256, 384, 512', category: 'utilities', keywords: 'hash sha256 sha512 checksum fingerprint verify' },
  { id: 'uuid-generator', name: 'UUID generator', blurb: 'Random v4 identifiers', category: 'utilities', keywords: 'uuid guid random id generate' },
  { id: 'unit-converter', name: 'Unit converter', blurb: 'Length, weight, data, speed…', category: 'utilities', keywords: 'unit convert length weight temperature data speed km miles kg' },
  { id: 'csv-excel', name: 'CSV ↔ Excel', blurb: 'Convert spreadsheets both ways', category: 'utilities', keywords: 'csv excel xlsx convert spreadsheet data' },
];

export const TOOL_COUNT = TOOLS.length;

export function toolById(id: ToolId): ToolDef {
  return TOOLS.find((t) => t.id === id)!;
}

export function toolsInCategory(category: CategoryId): ToolDef[] {
  return TOOLS.filter((t) => t.category === category);
}

export const QUICK_ACTIONS: ToolId[] = [
  'redact', 'merge', 'split', 'compress-pdf', 'sign-pdf', 'ocr',
  'pdf-to-images', 'images-to-pdf', 'compress-image', 'protect-pdf',
];

/** Sensible starting order for "Most used" before the user has history. */
export const MOST_USED_SEED: ToolId[] = [
  'redact', 'merge', 'compress-pdf', 'workflow', 'pdf-to-images',
  'compress-image', 'split', 'sign-pdf', 'protect-pdf', 'images-to-pdf',
];

export interface CommonTask {
  label: string;
  tool: ToolId;
  /** Optional preset passed to the tool (e.g. target format). */
  preset?: string;
}

export const COMMON_TASKS: CommonTask[] = [
  { label: 'Redact Aadhaar', tool: 'redact' },
  { label: 'Mask ATM card number', tool: 'redact' },
  { label: 'Share safely workflow', tool: 'workflow' },
  { label: 'Protect PDF with password', tool: 'protect-pdf' },
  { label: 'Unlock PDF', tool: 'unlock-pdf' },
  { label: 'Word to PDF', tool: 'office-to-pdf' },
  { label: 'PDF to Word', tool: 'pdf-to-word' },
  { label: 'Annotate PDF', tool: 'annotate' },
  { label: 'Merge PDF', tool: 'merge' },
  { label: 'Sign PDF', tool: 'sign-pdf' },
  { label: 'PDF to JPG', tool: 'pdf-to-images', preset: 'image/jpeg' },
  { label: 'PDF to PNG', tool: 'pdf-to-images', preset: 'image/png' },
  { label: 'JPG to PNG', tool: 'convert-image', preset: 'png' },
  { label: 'PNG to JPG', tool: 'convert-image', preset: 'jpg' },
  { label: 'WebP to JPG', tool: 'convert-image', preset: 'jpg' },
  { label: 'Compress PDF', tool: 'compress-pdf' },
  { label: 'Compress image', tool: 'compress-image' },
  { label: 'Images to PDF', tool: 'images-to-pdf' },
  { label: 'PDF to text', tool: 'extract-text' },
  { label: 'Split PDF', tool: 'split' },
  { label: 'Add watermark', tool: 'watermark' },
  { label: 'QR code for Wi-Fi', tool: 'qr-code', preset: 'wifi' },
  { label: 'Strong password', tool: 'password-generator' },
  { label: 'Count words', tool: 'word-counter' },
  { label: 'Resize photo', tool: 'resize-image' },
  { label: 'Summarize a PDF', tool: 'summarizer' },
  { label: 'OCR a scanned PDF', tool: 'ocr' },
  { label: 'PDF to Markdown', tool: 'pdf-to-markdown' },
  { label: 'PDF to Excel', tool: 'pdf-to-excel' },
  { label: 'Excel to PDF', tool: 'xlsx-to-pdf' },
  { label: 'Remove photo location data', tool: 'exif-remover' },
  { label: 'Repair a damaged PDF', tool: 'repair-pdf' },
  { label: 'Format JSON', tool: 'json-formatter' },
];

export type OpenTool = (id: ToolId, files?: File[], preset?: string) => void;
