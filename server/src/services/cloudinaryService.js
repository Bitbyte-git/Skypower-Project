import fs from 'fs';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { ENV } from '../config/env.js';
import { StoredFile } from '../models/StoredFile.js';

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

const inferContentType = (filename, explicitMimeType) => {
  if (explicitMimeType) return explicitMimeType;
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'application/octet-stream';
};

export const persistFileToMongo = async (filePath, filename, mimeType) => {
  const buffer = await fs.promises.readFile(filePath);
  const contentType = inferContentType(filename, mimeType);
  await StoredFile.findOneAndUpdate(
    { filename },
    {
      filename,
      contentType,
      data: buffer,
      size: buffer.length
    },
    { upsert: true, new: true }
  );
  return {
    url: `/uploads/${filename}`,
    publicId: '',
    storage: 'mongodb'
  };
};

/**
 * Upload a local file (image or PDF) to Cloudinary and return { url, publicId, storage }.
 * Falls back to MongoDB StoredFile persistence (served via /uploads/<filename>)
 * if Cloudinary credentials are not set or upload fails, so files survive Railway redeploys.
 */
export const uploadImageToCloudinary = async (
  filePath,
  filename,
  folder = 'skypower_erp/payment_screenshots',
  mimeType
) => {
  const isPdf = (filename || '').toLowerCase().endsWith('.pdf') || mimeType === 'application/pdf';
  if (!isPdf && isCloudinaryConfigured()) {
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder,
        resource_type: 'auto'
      });

      return {
        url: result.secure_url,
        publicId: result.public_id,
        storage: 'cloudinary'
      };
    } catch (err) {
      console.warn(`Cloudinary upload failed for ${filename}, persisting to MongoDB:`, err.message);
    }
  }

  return persistFileToMongo(filePath, filename, mimeType);
};
