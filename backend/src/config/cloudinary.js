const { v2: cloudinary } = require("cloudinary");
const { env } = require("./env");

// Singleton SDK config — every module that touches Cloudinary imports this
// instance rather than calling cloudinary.config() itself.
cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

module.exports = { cloudinary };
