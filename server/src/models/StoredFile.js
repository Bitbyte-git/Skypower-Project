import mongoose from 'mongoose';

const storedFileSchema = new mongoose.Schema(
  {
    filename: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    contentType: {
      type: String,
      default: 'application/octet-stream'
    },
    data: {
      type: Buffer,
      required: true
    },
    size: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

export const StoredFile = mongoose.model('StoredFile', storedFileSchema);

