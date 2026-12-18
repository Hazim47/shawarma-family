import { Injectable, ServiceUnavailableException, BadRequestException } from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { sniffImageType } from './image-sniff';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Injectable()
export class UploadsService {
  private configured(): boolean {
    return !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
  }

  /** Validates type and size, then uploads to Cloudinary. Credentials stay on the server. */
  async uploadImage(file: { buffer: Buffer; mimetype: string; size: number } | undefined, folder: 'products' | 'categories' | 'settings') {
    if (!this.configured()) {
      throw new ServiceUnavailableException({ code: 'UPLOADS_NOT_CONFIGURED', message: 'Image uploads are not configured on the server' });
    }
    if (!file) throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'An image file is required' });
    if (!ALLOWED.has(file.mimetype)) throw new BadRequestException({ code: 'FILE_TYPE', message: 'Only JPEG, PNG and WebP images are allowed' });
    if (file.size > MAX_BYTES) throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'Image must be 5 MB or smaller' });
    // The declared mimetype is client-controlled; the file content must really be the image type it claims.
    if (sniffImageType(file.buffer) !== file.mimetype) {
      throw new BadRequestException({ code: 'FILE_TYPE', message: 'File content does not match an allowed image type' });
    }

    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `shawarma-family/${folder}`, resource_type: 'image', transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }] },
        (err, res) => (err || !res ? reject(err ?? new Error('upload failed')) : resolve(res)),
      );
      stream.end(file.buffer);
    });
    return { url: result.secure_url, publicId: result.public_id };
  }
}
