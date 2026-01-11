export type UploadedCvFile = {
  /** tên field trong multipart (vd: "file") */
  fieldname: string;
  /** tên file gốc user upload */
  originalname: string;
  /** ví dụ: "7bit" */
  encoding: string;
  /** ví dụ: "application/pdf" */
  mimetype: string;
  /** tên file đã được multer lưu (ví dụ: cv_123_... .pdf) */
  filename: string;
  /** thư mục đích, vd: "uploads/cv" */
  destination?: string;
  /** đường dẫn đầy đủ tới file sau khi lưu (nếu multer cấp) */
  path?: string;
  /** kích thước bytes */
  size: number;
  /** buffer nếu dùng memoryStorage (không dùng trong diskStorage, để optional) */
  buffer?: Buffer;
};

/** Object trả về từ Vercel Blob sau khi upload */
export type UploadedCvBlob = {
  url: string;
  downloadUrl?: string;
  pathname: string;
  contentType: string;
  size: number;
  filename: string;
};
