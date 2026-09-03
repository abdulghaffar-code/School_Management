const path = require("path");
const { prisma } = require("../config/prisma");
const { cloudinary } = require("../config/cloudinary");
const { AppError } = require("../utils/appError");

function sanitizeOriginalName(name) {
  // Strips any path segments and control characters — this value is only
  // ever displayed/downloaded-as, never used to resolve a filesystem path.
  return path.basename(name).replace(/[^\w.\- ]/g, "_").slice(0, 200);
}

function serializeFile(file) {
  return {
    id: file.id,
    originalName: file.originalNameSafe,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    purpose: file.purpose,
    isPublic: file.isPublic,
    relatedStudentId: file.relatedStudentId,
    relatedTeacherId: file.relatedTeacherId,
    createdAt: file.createdAt,
  };
}

// multer's memoryStorage hands us a Buffer, not a path — upload_stream pipes
// it to Cloudinary without ever touching disk, which is the whole point on
// a serverless host where disk writes don't persist across invocations.
function uploadBufferToCloudinary(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer);
  });
}

async function saveUploadedFile(multerFile, { purpose, relatedStudentId, relatedTeacherId, isPublic = false }, actorUserId) {
  const uploaded = await uploadBufferToCloudinary(multerFile.buffer, {
    // "auto" picks image vs. raw (PDFs) correctly for our whitelisted types.
    resource_type: "auto",
    // Public files (e.g. published notices) get a plain delivery URL;
    // anything else is only fetchable via a signed URL we mint per request
    // (see getFileForDownload), same protection a private local file had.
    type: isPublic ? "upload" : "authenticated",
    folder: "school-management",
  });

  const file = await prisma.file.create({
    data: {
      cloudinaryPublicId: uploaded.public_id,
      cloudinaryResourceType: uploaded.resource_type,
      cloudinaryFormat: uploaded.format ?? path.extname(multerFile.originalname).replace(".", ""),
      originalNameSafe: sanitizeOriginalName(multerFile.originalname),
      mimeType: multerFile.mimetype,
      sizeBytes: multerFile.size,
      purpose,
      uploadedByUserId: actorUserId,
      isPublic,
      relatedStudentId: relatedStudentId ?? null,
      relatedTeacherId: relatedTeacherId ?? null,
    },
  });
  return serializeFile(file);
}

async function getFileForDownload(id) {
  const file = await prisma.file.findUnique({ where: { id } });
  if (!file) throw AppError.notFound("File not found.");

  const url = cloudinary.url(file.cloudinaryPublicId, {
    resource_type: file.cloudinaryResourceType,
    type: file.isPublic ? "upload" : "authenticated",
    format: file.cloudinaryFormat,
    secure: true,
    // Signed so a private URL can't be forged/guessed; sign_url only takes
    // effect for non-"upload" delivery types, so it's a no-op for public
    // files. `flags` forces a Content-Disposition download with the
    // original (sanitized) filename rather than Cloudinary's public id.
    sign_url: !file.isPublic,
    flags: `attachment:${file.originalNameSafe}`,
  });

  return { file, url };
}

module.exports = { saveUploadedFile, getFileForDownload, serializeFile };
