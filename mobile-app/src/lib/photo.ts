import { API_URL } from './api'

/** Address of a dish photo. Cloudinary makes a small one, so the menu stays quick on mobile data. */
export const photo = (image: string, width: number) => (image.startsWith('/') ? API_URL + image
  : image.includes('res.cloudinary.com') && image.includes('/upload/') ? image.replace('/upload/', `/upload/c_limit,w_${width},q_auto,f_auto/`) : image)
