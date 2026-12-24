import { v2 as cloudinary } from "cloudinary";
import "./loadEnv.js";

const connectCloudinary = async () => {
  const cloud_name = process.env.CLOUDINARY_NAME?.trim();
  const api_key = process.env.CLOUDINARY_API_KEY?.trim();
  const api_secret = process.env.CLOUDINARY_SECRET_KEY?.trim();

  cloudinary.config({
    cloud_name,
    api_key,
    api_secret,
  });

  if (process.env.USE_LOCAL_IMAGE_UPLOAD === "true") {
    console.log("Images: local uploads only (USE_LOCAL_IMAGE_UPLOAD=true)");
  } else if (!cloud_name || !api_key || !api_secret) {
    console.warn(
      "Cloudinary env incomplete — food images will save in website-next/uploads (local) if upload fails or when Cloudinary is disabled."
    );
  } else {
    console.log(`Cloudinary configured (cloud_name: ${cloud_name})`);
  }
};

export default connectCloudinary;

