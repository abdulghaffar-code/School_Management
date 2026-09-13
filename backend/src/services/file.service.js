const path = require("path");
const { prisma } = require("../config/prisma");
const { cloudinary } = require("../config/cloudinary");
const { AppError } = require("../utils/appError");
const { assertInCampusScope } = require("../utils/campusFilter");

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

async function saveUploadedFile(multerFile, { purpose, relatedStudentId, relatedTeacherId, isPublic = false }, actorUserId, campusScope) {
  // A file inherits the campus of whatever it's attached to — validate the
  // client-supplied attachment ids BEFORE creating anything, so a
  // campus-scoped user can't plant a document on another campus's student
  // or teacher record.
  if (relatedStudentId) {
    const student = await prisma.student.findUnique({ where: { id: relatedStudentId }, select: { campusId: true } });
    if (!student) throw AppError.badRequest("Related student does not exist.");
    assertInCampusScope(student, campusScope, "Student");
  }
  if (relatedTeacherId) {
    const teacher = await prisma.teacher.findUnique({ where: { id: relatedTeacherId }, select: { campusId: true } });
    if (!teacher) throw AppError.badRequest("Related teacher does not exist.");
    assertInCampusScope(teacher, campusScope, "Teacher");
  }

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

async function getFileForDownload(id, user, campusScope) {
  const file = await prisma.file.findUnique({ where: { id } });
  if (!file) throw AppError.notFound("File not found.");

  // Authorization: a PUBLIC file is fetchable by any authenticated user
  // (published notices etc.). A PRIVATE one only by its uploader, an
  // elevated cross-campus role, or a caller campus-scoped to the file's
  // own campus — the file inherits the campus of the student/teacher it's
  // attached to, falling back to its uploader's campus. Without this,
  // every signed Cloudinary URL was mintable by ANY authenticated user
  // for ANY private file just by guessing ids — the "signed" URL was
  // security theater. 404, not 403: never confirm a private file exists.
  if (!file.isPublic) {
    const isUploader = file.uploadedByUserId === user.id;
    const isElevated = user.role.isCrossCampus;
    if (!isUploader && !isElevated) {
      const [student, teacher, uploader] = await Promise.all([
        file.relatedStudentId ? prisma.student.findUnique({ where: { id: file.relatedStudentId }, select: { campusId: true } }) : null,
        file.relatedTeacherId ? prisma.teacher.findUnique({ where: { id: file.relatedTeacherId }, select: { campusId: true } }) : null,
        prisma.user.findUnique({ where: { id: file.uploadedByUserId }, select: { campusId: true } }),
      ]);
      const ownerCampusId = student?.campusId ?? teacher?.campusId ?? uploader?.campusId ?? null;
      if (!ownerCampusId || ownerCampusId !== campusScope) {
        throw AppError.notFound("File not found.");
      }
    }
  }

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
