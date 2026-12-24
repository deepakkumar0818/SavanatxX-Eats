// Vercel refuses requests above 4.5 MB
const MAX_MB = 4

/** Why a chosen photo cannot be used, or '' when it is fine. */
export const photoProblem = (file) => {
  if (!file.type.startsWith('image/')) return 'Please choose a picture.'
  if (file.size > MAX_MB * 1024 * 1024) return `This photo is too big. Please choose one under ${MAX_MB} MB.`
  return ''
}
