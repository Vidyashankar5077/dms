/** Only images and PDFs are accepted (assignment PDF §3.1.6). */
export const ACCEPTED_FILE_TYPES = {
  pdf: ['application/pdf'],
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp'],
} as const

export const ACCEPTED_MIME_TYPES: readonly string[] = [
  ...ACCEPTED_FILE_TYPES.pdf,
  ...ACCEPTED_FILE_TYPES.image,
]

export const ACCEPTED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'] as const

/** Value for the <input accept="..."> attribute. */
export const FILE_INPUT_ACCEPT = [...ACCEPTED_MIME_TYPES, ...ACCEPTED_EXTENSIONS].join(',')
