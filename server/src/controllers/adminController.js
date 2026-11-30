const Student = require('../models/Student');
const Course = require('../models/Course');
const Class = require('../models/Class');
const Admin = require('../models/Admin');
const Payment = require('../models/Payment');
const path = require('path');
const { success, error } = require('../utils/apiResponse');
const { deleteFileFromGoogleDrive, removeTempFile } = require('../services/googleDriveService');
const { uploadDir } = require('../config/env');
const Joi = require('joi');
const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

const extractGoogleDriveFileId = (url = '') => {
  const idFromQuery = String(url || '').match(/[?&]id=([^&]+)/);
  if (idFromQuery?.[1]) return idFromQuery[1];

  const idFromPath = String(url || '').match(/\/d\/([^/]+)/);
  if (idFromPath?.[1]) return idFromPath[1];

  return '';
};

// GET /api/admin/admins
const getAdmins = async (_req, res) => {
  try {
    const admins = await Admin.find().sort({ createdAt: -1 });
    return success(res, admins);
  } catch (err) {
    return error(res, err.message);
  }
};

// POST /api/admin/admins
const createAdmin = async (req, res) => {
  const schema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string()
      .pattern(strongPasswordRegex)
      .required()
      .messages({
        'string.pattern.base':
          'La contraseña debe tener al menos 8 caracteres e incluir mayúscula, minúscula y número.',
      }),
  });

  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);

  try {
    const normalizedEmail = String(value.email).toLowerCase();
    const exists = await Admin.findOne({ email: normalizedEmail });
    if (exists) return error(res, 'Ya existe un administrador con ese correo.', 409);

    const admin = await Admin.create({
      email: normalizedEmail,
      password: value.password,
    });

    return success(res, admin, 'Administrador creado exitosamente.', 201);
  } catch (err) {
    return error(res, err.message);
  }
};

// PUT /api/admin/admins/:email/password
const updateAdminPassword = async (req, res) => {
  const schema = Joi.object({
    newPassword: Joi.string()
      .pattern(strongPasswordRegex)
      .required()
      .messages({
        'string.pattern.base':
          'La contraseña debe tener al menos 8 caracteres e incluir mayúscula, minúscula y número.',
      }),
  });

  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);

  try {
    const normalizedEmail = String(req.params.email || '').toLowerCase();
    const admin = await Admin.findOne({ email: normalizedEmail });
    if (!admin) return error(res, 'Administrador no encontrado.', 404);

    admin.password = value.newPassword;
    await admin.save();

    return success(res, null, 'Contraseña de administrador actualizada.');
  } catch (err) {
    return error(res, err.message);
  }
};

// DELETE /api/admin/admins/:email
const deleteAdmin = async (req, res) => {
  try {
    const normalizedEmail = String(req.params.email || '').toLowerCase();
    const requesterEmail = String(req.user?.email || '').toLowerCase();

    if (normalizedEmail === requesterEmail) {
      return error(res, 'No puedes eliminar tu propia cuenta de administrador.', 400);
    }

    const deleted = await Admin.findOneAndDelete({ email: normalizedEmail });
    if (!deleted) return error(res, 'Administrador no encontrado.', 404);

    return success(res, null, 'Administrador eliminado.');
  } catch (err) {
    return error(res, err.message);
  }
};

// GET /api/admin/students
const getStudents = async (req, res) => {
  try {
    const students = await Student.find().sort({ createdAt: -1 });
    return success(res, students);
  } catch (err) {
    return error(res, err.message);
  }
};

// GET /api/admin/students/:email
const getStudentByEmail = async (req, res) => {
  try {
    const student = await Student.findOne({ email: req.params.email });
    if (!student) return error(res, 'Estudiante no encontrado.', 404);
    return success(res, student);
  } catch (err) {
    return error(res, err.message);
  }
};

// PUT /api/admin/students/:email (admin only)
const updateStudent = async (req, res) => {
  const schema = Joi.object({
    name: Joi.string().optional(),
    lastName: Joi.string().optional(),
    phone: Joi.string().allow('').optional(),
    cursos: Joi.array().items(Joi.string().trim().lowercase()).optional(),
  });

  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);

  try {
    let reservedCourseIds = [];
    let previousCourseIds = [];
    if (Array.isArray(value.cursos)) {
      value.cursos = [...new Set(value.cursos.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean))];
      const currentStudent = await Student.findOne({ email: req.params.email }).select('cursos').lean();
      const currentCourses = new Set((currentStudent?.cursos || []).map((id) => String(id).toLowerCase()));
      previousCourseIds = [...currentCourses];
      for (const courseId of value.cursos) {
        if (currentCourses.has(courseId)) continue;
        const course = await Course.findOne({ courseId }).select('maxStudents').lean();
        if (!course) continue;
        if (course.maxStudents != null) {
          const claimed = await Course.findOneAndUpdate({ courseId, $expr: { $lt: ['$enrolledCount', '$maxStudents'] } }, { $inc: { enrolledCount: 1 } }, { new: true });
          if (!claimed) {
            if (reservedCourseIds.length) await Course.updateMany({ courseId: { $in: reservedCourseIds } }, { $inc: { enrolledCount: -1 } });
            return error(res, `El curso ${courseId} ya llenó sus cupos.`, 409);
          }
          reservedCourseIds.push(courseId);
        } else { await Course.updateOne({ courseId }, { $inc: { enrolledCount: 1 } }); reservedCourseIds.push(courseId); }
      }
    }

    const student = await Student.findOneAndUpdate(
      { email: req.params.email },
      value,
      { new: true, runValidators: true }
    );
    if (!student) {
      if (reservedCourseIds.length) await Course.updateMany({ courseId: { $in: reservedCourseIds } }, { $inc: { enrolledCount: -1 } });
      return error(res, 'Estudiante no encontrado.', 404);
    }
    const removedCourseIds = previousCourseIds.filter((id) => Array.isArray(value.cursos) && !value.cursos.includes(id));
    if (removedCourseIds.length) await Course.updateMany({ courseId: { $in: removedCourseIds }, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
    return success(res, student, 'Estudiante actualizado');
  } catch (err) {
    return error(res, err.message);
  }
};

// DELETE /api/admin/students/:email (admin only)
const deleteStudent = async (req, res) => {
  try {
    const student = await Student.findOneAndDelete({ email: req.params.email });
    if (!student) return error(res, 'Estudiante no encontrado.', 404);

    await Class.updateMany(
      {},
      {
        $pull: {
          classStudents: {
            $or: [
              { 'student.email': String(student.email || '').toLowerCase() },
              { 'student.id': student._id },
            ],
          },
        },
      }
    );

    return success(res, null, 'Estudiante eliminado');
  } catch (err) {
    return error(res, err.message);
  }
};

// PUT /api/admin/profile (student self-update)
const updateMyProfile = async (req, res) => {
  const schema = Joi.object({
    name: Joi.string().optional(),
    lastName: Joi.string().optional(),
    phone: Joi.string().allow('').optional(),
  });

  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);

  try {
    const student = await Student.findOneAndUpdate(
      { email: req.user.email },
      value,
      { new: true, runValidators: true }
    );
    if (!student) return error(res, 'Estudiante no encontrado.', 404);
    return success(res, student, 'Perfil actualizado');
  } catch (err) {
    return error(res, err.message);
  }
};

// DELETE /api/admin/profile (student self-delete)
const deleteMyAccount = async (req, res) => {
  try {
    const normalizedEmail = String(req.user?.email || '').toLowerCase();
    const student = await Student.findOne({ email: normalizedEmail });
    if (!student) return error(res, 'Estudiante no encontrado.', 404);

    const studentPayments = await Payment.find({ studentEmail: normalizedEmail }).select(
      '_id billUrl'
    );

    await Promise.allSettled(
      studentPayments.map(async (payment) => {
        const billUrl = String(payment.billUrl || '');

        const driveFileId = extractGoogleDriveFileId(billUrl);
        if (driveFileId) {
          try {
            await deleteFileFromGoogleDrive(driveFileId);
          } catch (_) {
            // ignore cleanup failures
          }
        }

        if (billUrl.startsWith('/uploads/')) {
          const fileName = billUrl.replace(/^\/uploads\//, '');
          const localFilePath = path.resolve(__dirname, '..', uploadDir, fileName);
          await removeTempFile(localFilePath);
        }
      })
    );

    await Payment.deleteMany({ studentEmail: normalizedEmail });

    await Student.deleteOne({ _id: student._id });

    await Class.updateMany(
      {},
      {
        $pull: {
          classStudents: {
            $or: [
              { 'student.email': String(student.email || '').toLowerCase() },
              { 'student.id': student._id },
            ],
          },
        },
      }
    );

    return success(res, null, 'Cuenta eliminada');
  } catch (err) {
    return error(res, err.message);
  }
};

module.exports = {
  getStudents,
  getStudentByEmail,
  updateStudent,
  deleteStudent,
  updateMyProfile,
  deleteMyAccount,
  getAdmins,
  createAdmin,
  updateAdminPassword,
  deleteAdmin,
};
