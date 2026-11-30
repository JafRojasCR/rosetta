const Joi = require('joi');
const Course = require('../models/Course');
const Subject = require('../models/Subject');
const Student = require('../models/Student');
const Payment = require('../models/Payment');
const { success, error } = require('../utils/apiResponse');

const getCourses = async (_req, res) => {
  try {
    const legacy = await Subject.collection.find({ isCourse: true }).toArray();
    if (legacy.length) {
      await Course.bulkWrite(legacy.map((item) => ({ updateOne: { filter: { courseId: item.subjectId }, update: { $setOnInsert: { courseId: item.subjectId, name: item.name, description: '', price: item.price || 0, parentCourseId: null, maxStudents: null } }, upsert: true } })), { ordered: false });
      await Subject.collection.deleteMany({ _id: { $in: legacy.map((item) => item._id) } });
    }
    const rows = await Course.find().lean();
    const studentCounts = await Student.aggregate([{ $unwind: '$cursos' }, { $group: { _id: '$cursos', count: { $sum: 1 } } }]);
    const counts = new Map(studentCounts.map((x) => [String(x._id).toLowerCase(), x.count]));
    await Promise.all(rows.filter((course) => course.enrolledCount == null).map((course) => Course.updateOne({ courseId: course.courseId, enrolledCount: { $exists: false } }, { $set: { enrolledCount: counts.get(String(course.courseId).toLowerCase()) || 0 } })));
    return success(res, rows.map((course) => {
      const enrolledCount = counts.get(String(course.courseId).toLowerCase()) || 0;
      return { ...course, enrolledCount, availableSeats: course.maxStudents == null ? null : Math.max(0, course.maxStudents - enrolledCount), isFull: course.maxStudents != null && enrolledCount >= course.maxStudents };
    }).sort((a, b) => a.name.localeCompare(b.name)));
  } catch (err) { return error(res, err.message); }
};

const schema = Joi.object({
  courseId: Joi.string().trim().min(2).max(30).lowercase().required(),
  name: Joi.string().trim().min(2).max(120).required(),
  description: Joi.string().allow('').max(2000).default(''),
  price: Joi.number().min(0).required(),
  parentCourseId: Joi.string().trim().lowercase().allow('', null).default(null),
  maxStudents: Joi.number().integer().min(1).allow(null, '').default(null),
});

const saveCourse = async (req, res) => {
  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);
  try {
    const id = String(req.params.courseId || value.courseId).toLowerCase();
    if (req.method === 'PUT' && value.courseId !== id) return error(res, 'El código del curso no se puede cambiar porque está vinculado a matrículas y pagos.', 400);
    const existing = await Course.findOne({ courseId: id });
    if (req.method === 'POST' && (existing || await Subject.collection.findOne({ subjectId: id, isCourse: true }))) return error(res, 'Ya existe un curso con ese código.', 409);
    if (value.parentCourseId && value.parentCourseId === value.courseId) return error(res, 'Un curso no puede ser su propio subcurso.', 400);
    if (value.parentCourseId && !(await Course.exists({ courseId: value.parentCourseId }) || await Subject.collection.findOne({ subjectId: value.parentCourseId, isCourse: true }))) return error(res, 'No se encontró el curso padre.', 404);
    if (req.method === 'PUT' && value.parentCourseId) {
      let cursor = value.parentCourseId;
      const visited = new Set([id]);
      while (cursor) {
        if (visited.has(cursor)) return error(res, 'La jerarquía de cursos no puede contener ciclos.', 400);
        visited.add(cursor);
        const parent = await Course.findOne({ courseId: cursor }).select('parentCourseId').lean();
        cursor = parent?.parentCourseId || null;
      }
    }
    const normalized = { ...value, maxStudents: value.maxStudents === '' ? null : value.maxStudents, parentCourseId: value.parentCourseId || null };
    const course = req.method === 'POST'
      ? await Course.create(normalized)
      : await Course.findOneAndUpdate({ courseId: id }, normalized, { new: true, runValidators: true });
    if (!course) return error(res, 'Curso no encontrado.', 404);
    return success(res, course, req.method === 'POST' ? 'Curso creado exitosamente' : 'Curso actualizado exitosamente', req.method === 'POST' ? 201 : 200);
  } catch (err) { return error(res, err.message); }
};

const deleteCourse = async (req, res) => {
  try {
    const courseId = String(req.params.courseId).toLowerCase();
    if (await Course.exists({ parentCourseId: courseId })) return error(res, 'Mueve o elimina primero sus subcursos.', 409);
    const removed = await Course.findOneAndDelete({ courseId });
    if (!removed) return error(res, 'Curso no encontrado.', 404);
    await Student.updateMany({}, { $pull: { cursos: courseId } });
    await Payment.updateMany({ classCode: courseId, paymentType: 'course' }, { $set: { detail: 'Curso eliminado' } });
    return success(res, null, 'Curso eliminado exitosamente');
  } catch (err) { return error(res, err.message); }
};

const leaveCourse = async (req, res) => {
  try {
    const courseId = String(req.params.courseId).toLowerCase();
    const result = await Student.updateOne({ email: req.user.email, cursos: courseId }, { $pull: { cursos: courseId } });
    if (result.modifiedCount) await Course.updateOne({ courseId, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
    return success(res, null, 'Te retiraste del curso.');
  } catch (err) { return error(res, err.message); }
};

module.exports = { getCourses, createCourse: (req, res) => saveCourse(req, res), updateCourse: (req, res) => saveCourse(req, res), deleteCourse, leaveCourse };
