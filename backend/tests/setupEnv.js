process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "pulseworks_test_only_jwt_secret_key_32chars_min";
process.env.CLIENT_URL = "http://localhost:5173";
delete process.env.MONGODB_URI;
delete process.env.OPENROUTER_API_KEY;
delete process.env.CLOUDINARY_CLOUD_NAME;
delete process.env.CLOUDINARY_API_KEY;
delete process.env.CLOUDINARY_API_SECRET;
