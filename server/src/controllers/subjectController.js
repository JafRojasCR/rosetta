const Joi = require('joi');
const Subject = require('../models/Subject');
const { success, error } = require('../utils/apiResponse');

const getSubjects = async (_req, res) => {
  try { return success(res, await Subject.collection.find({ isCourse: { $ne: true } }).sort({ name: 1 }).toArray()); }
  catch (err) { return error(res, err.message); }
};

const createSubject = async (req, res) => {
  const schema = Joi.object({ subjectId: Joi.string().trim().min(2).max(20).required(), name: Joi.string().trim().min(2).max(120).required() });
  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);
  try {
    const subjectId = value.subjectId.toLowerCase();
    if (await Subject.exists({ subjectId })) return error(res, 'La materia ya existe.', 409);
    return success(res, await Subject.create({ ...value, subjectId }), 'Materia creada exitosamente', 201);
  } catch (err) { return error(res, err.message); }
};

const updateSubject = async (req, res) => {
  const schema = Joi.object({ subjectId: Joi.string().trim().min(2).max(20).required(), name: Joi.string().trim().min(2).max(120).required() });
  const { error: validationError, value } = schema.validate(req.body);
  if (validationError) return error(res, validationError.details[0].message, 400);
  try {
    const currentId = String(req.params.subjectId || '').toLowerCase();
    const nextId = value.subjectId.toLowerCase();
    if (nextId !== currentId && await Subject.exists({ subjectId: nextId })) return error(res, 'Ya existe una materia con ese código.', 409);
    const raw = await Subject.collection.findOne({ subjectId: currentId, isCourse: { $ne: true } });
    const subject = raw ? await Subject.findByIdAndUpdate(raw._id, { ...value, subjectId: nextId }, { new: true, runValidators: true }) : null;
    if (!subject) return error(res, 'Materia no encontrada.', 404);
    return success(res, subject, 'Materia actualizada exitosamente');
  } catch (err) { return error(res, err.message); }
};

const deleteSubject = async (req, res) => {
  try {
    const removed = await Subject.collection.deleteOne({ subjectId: String(req.params.subjectId || '').toLowerCase(), isCourse: { $ne: true } });
    if (!removed.deletedCount) return error(res, 'Materia no encontrada.', 404);
    return success(res, null, 'Materia eliminada exitosamente');
  } catch (err) { return error(res, err.message); }
};

module.exports = { getSubjects, createSubject, updateSubject, deleteSubject };
