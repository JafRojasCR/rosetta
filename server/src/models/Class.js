const mongoose = require('mongoose');

const classSchema = new mongoose.Schema(
  {
    classCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    date: {
      type: Date,
      required: true,
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    recordingUrl: {
      type: String,
      trim: true,
      default: null,
    },
    recordingStorageProvider: {
      type: String,
      enum: ['gcs', 'drive', 'local'],
      default: 'gcs',
    },
    recordingStorageObjectKey: {
      type: String,
      trim: true,
      default: '',
    },
    canvaUrl: {
      type: String,
      trim: true,
      default: null,
    },
    canvaStorageProvider: {
      type: String,
      enum: ['gcs', 'drive', 'local'],
      default: 'gcs',
    },
    canvaStorageObjectKey: {
      type: String,
      trim: true,
      default: '',
    },
    subject: {
      subjectId: { type: String, lowercase: true, trim: true, required: true },
      name: { type: String, trim: true, required: true },
    },
    courses: {
      type: [{ courseId: { type: String, lowercase: true, trim: true }, name: { type: String, trim: true } }],
      default: [],
    },
    adminEmail: {
      type: String,
      lowercase: true,
      trim: true,
      required: true,
    },
    classStudents: [
      {
        student: {
          id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Student',
            required: true,
          },
          email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
          },
          name: {
            type: String,
            required: true,
            trim: true,
          },
          lastName: {
            type: String,
            required: true,
            trim: true,
          },
          phone: {
            type: String,
            trim: true,
            default: '',
          },
        },
        type: {
          type: String,
          enum: ['normal', 'tutored'],
          default: 'normal',
        },
        unlocked: {
          type: Boolean,
          default: false,
        },
        unlockedAt: {
          type: Date,
          default: null,
        },
        paymentDate: {
          type: Date,
          default: null,
        },
        vote: {
          type: String,
          enum: ['1', '-1', null],
          default: null,
        },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Class', classSchema);
