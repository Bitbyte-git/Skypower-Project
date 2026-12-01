import { v2 as cloudinary } from 'cloudinary';
import { ENV } from '../config/env.js';

export const isCloudinaryConfigured = () => {
  return Boolean(
    ENV.CLOUDINARY_CLOUD_NAME &&
    ENV.CLOUDINARY_API_KEY &&
    ENV.CLOUDINARY_API_SECRET &&
    !ENV.CLOUDINARY_CLOUD_NAME.includes('your_')
  );
};

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: ENV.CLOUDINARY_CLOUD_NAME,
    api_key: ENV.CLOUDINARY_API_KEY,
    api_secret: ENV.CLOUDINARY_API_SECRET
  });
}

/**
 * Upload a local image file to Cloudinary and return { url, publicId, storage }.
 * Falls back to local /uploads/<filename> if Cloudinary credentials are not set.
 */
export const uploadImageToCloudinary = async (filePath, filename, folder = 'skypower_erp/payment_screenshots') => {
  if (!isCloudinaryConfigured()) {
    return {
      url: `/uploads/${filename}`,
      publicId: '',
      storage: 'local'
    };
  }

  const result = await cloudinary.uploader.upload(filePath, {
    folder,
    resource_type: 'image'
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    storage: 'cloudinary'
  };
};
