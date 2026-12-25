declare module 'jsonwebtoken'
declare module 'bcrypt'
declare namespace Express {
  interface Request {
    /** The uploaded photo, from multer */
    file?: { path: string; mimetype: string; originalname: string }
  }
}
