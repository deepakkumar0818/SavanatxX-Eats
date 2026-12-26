// Vercel refuses requests above 4.5 MB
const MAX_MB = 4

/** Why a chosen photo cannot be used, or '' when it is fine. */
export const photoProblem = (file) => {
  if (!file.type.startsWith('image/')) return 'Please choose a picture.'
  if (file.size > MAX_MB * 1024 * 1024) return `This photo is too big. Please choose one under ${MAX_MB} MB.`
  return ''
}

/** The same photo in a smaller size, so a list of dishes loads fast on a phone. */
export const smallPhoto = (url, width = 480) => {
  if (url?.includes('images.unsplash.com')) return url.replace(/([?&])w=\d+/, `$1w=${width}`)
  if (url?.includes('res.cloudinary.com')) return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`)
  return url
}
