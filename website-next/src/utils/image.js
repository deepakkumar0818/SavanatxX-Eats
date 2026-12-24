/** Ask Cloudinary for a resized, modern-format image; other URLs are returned as is. */
export const optimizedImage = (url, width = 600) => {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com/')) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
};
