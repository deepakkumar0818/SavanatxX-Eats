import multer from "multer";
import fs from "fs";
import os from "os";
import path from "path";

// Outside src, so a new photo does not restart the website while developing
// Vercel only allows writing to its temporary folder; photos wait there until they are sent to Cloudinary
export const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), "uploads")
  : path.join(process.cwd(), "uploads");
const imagesDir = path.join(uploadsDir, "images");

if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, imagesDir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || "") || ".jpg";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`);
  },
});

const upload = multer({ storage });

export default upload;
