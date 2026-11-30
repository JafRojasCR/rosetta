const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  courseId: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  price: { type: Number, min: 0, default: 0 },
  parentCourseId: { type: String, lowercase: true, trim: true, default: null },
  maxStudents: { type: Number, min: 1, default: null },
  enrolledCount: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('Course', courseSchema);
