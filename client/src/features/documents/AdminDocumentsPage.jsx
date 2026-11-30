import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, UploadCloud, FileText, Trash2, Edit3, Save, X, ChevronDown } from 'lucide-react';
import api from '../../services/api';
import CustomSelectMenu from '../../components/CustomSelectMenu';
import FloatingExamButton from '../../components/FloatingExamButton';
import { uploadToSignedUrl } from '../../services/directUpload';
import { getCourseAndDescendantIds } from '../../utils/courseHierarchy';

const AdminDocumentsPage = () => {
  const navigate = useNavigate();
  const [isVisible, setIsVisible] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    subjectId: '',
    courseIds: [],
    accessOpen: true,
  });
  const [subjects, setSubjects] = useState([]);
  const [courses, setCourses] = useState([]);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState('');
  const [editingDocument, setEditingDocument] = useState(null);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [courseListExpanded, setCourseListExpanded] = useState(false);

  const orderedCourses = useMemo(() => {
    const coursesByParent = courses.reduce((groups, course) => {
      const parentId = String(course.parentCourseId || '').trim().toLowerCase();
      groups.set(parentId, [...(groups.get(parentId) || []), course]);
      return groups;
    }, new Map());

    const flatten = (parentId = '', visited = new Set()) =>
      (coursesByParent.get(parentId) || []).flatMap((course) => {
        const courseId = String(course.courseId || '').trim().toLowerCase();
        if (visited.has(courseId)) return [];
        const nextVisited = new Set(visited);
        nextVisited.add(courseId);
        return [
          { ...course, depth: visited.size },
          ...flatten(courseId, nextVisited),
        ];
      });

    return flatten();
  }, [courses]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const fetchSubjects = async () => {
      setLoadingSubjects(true);
      try {
        const [response, coursesResponse] = await Promise.all([api.get('/subjects'), api.get('/courses')]);
        setSubjects((response.data.data || []).filter((subject) => !subject.isCourse));
        setCourses(coursesResponse.data.data || []);
      } catch (err) {
        setError('No se pudieron cargar las materias.');
      } finally {
        setLoadingSubjects(false);
      }
    };

    fetchSubjects();
  }, []);

  const fetchDocuments = async () => {
    setLoadingDocuments(true);
    try {
      const response = await api.get('/documents');
      setDocuments(response.data.data || []);
    } catch (err) {
      setError('No se pudieron cargar los recursos.');
    } finally {
      setLoadingDocuments(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleFileChange = (event) => {
    setFile(event.target.files?.[0] || null);
  };

  const resetForm = () => {
    setEditingDocument(null);
    setForm({ title: '', description: '', subjectId: '', courseIds: [], accessOpen: true });
    setFile(null);
  };

  const startEditDocument = (doc) => {
    setEditingDocument(doc);
    setForm({
      title: doc.title || '',
      description: doc.description || '',
      subjectId: doc.subject?.subjectId || '',
      courseIds: (doc.courses || []).map((course) => course.courseId).filter(Boolean),
      accessOpen: Boolean(doc.accessOpen),
    });
    setFile(null);
    setError('');
    setSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    const selectedSubject = subjects.find((subject) => subject.subjectId === form.subjectId);

    if (!form.title.trim() || (!file && !editingDocument) || (form.subjectId && !selectedSubject)) {
      setError('Completa el título y adjunta un archivo para crear el recurso.');
      return;
    }

    setLoading(true);
    setUploadProgress(0);
    try {
      let uploadedObjectKey = '';
      if (file) {
        const mimeType = file.type || 'application/octet-stream';
        const initResponse = await api.post('/documents/upload/init', {
          fileName: file.name,
          mimeType,
          fileSize: file.size,
        });

        const uploadUrl = initResponse.data?.data?.uploadUrl;
        const objectKey = String(initResponse.data?.data?.objectKey || '').trim();
        if (!uploadUrl) {
          throw new Error('No se pudo iniciar la carga directa del recurso en GCS.');
        }

        if (!objectKey) {
          throw new Error('No se obtuvo la llave del archivo en GCS.');
        }

        setUploadProgress(5);

        await uploadToSignedUrl({
          uploadUrl,
          file,
          mimeType,
          onProgress: ({ loaded, total }) => {
            if (!total || total <= 0) return;
            const percent = Math.round((loaded * 85) / total) + 5;
            setUploadProgress(Math.max(5, Math.min(90, percent)));
          },
        });

        setUploadProgress((prev) => Math.max(prev, 90));

        const completeResponse = await api.post('/documents/upload/complete', {
          objectKey,
          mimeType,
        });
        setUploadProgress((prev) => Math.max(prev, 95));

        uploadedObjectKey = String(completeResponse.data?.data?.objectKey || '').trim();
        if (!uploadedObjectKey) {
          throw new Error('No se pudo confirmar el archivo en GCS.');
        }
      }

      const documentData = {
        title: form.title.trim(),
        description: form.description.trim(),
        subject: selectedSubject ? { subjectId: selectedSubject.subjectId, name: selectedSubject.name } : undefined,
        courses: (form.courseIds || []).map((courseId) => courses.find((course) => course.courseId === courseId)).filter(Boolean).map((course) => ({ courseId: course.courseId, name: course.name })),
        accessOpen: Boolean(form.accessOpen),
      };

      if (editingDocument) {
        documentData.subject = selectedSubject ? { subjectId: selectedSubject.subjectId, name: selectedSubject.name } : null;
        if (uploadedObjectKey) {
          documentData.storageObjectKey = uploadedObjectKey;
          documentData.storageProvider = 'gcs';
          documentData.mimeType = file.type || 'application/octet-stream';
        }
        await api.put(`/documents/${editingDocument.docId}`, documentData);
      } else {
        await api.post('/documents', {
          ...documentData,
          storageObjectKey: uploadedObjectKey,
          storageProvider: 'gcs',
          mimeType: file.type || 'application/octet-stream',
        });
      }

      setUploadProgress(100);

      setSuccess(editingDocument ? 'Recurso actualizado correctamente.' : 'Recurso cargado correctamente.');
      resetForm();
      await fetchDocuments();
    } catch (err) {
      setError(err.response?.data?.message || 'Error al cargar el recurso.');
    } finally {
      setLoading(false);
      setTimeout(() => setUploadProgress(0), 700);
    }
  };

  const handleDeleteDocument = async (docId) => {
    setError('');
    setSuccess('');
    setDeletingDocId(docId);

    try {
      await api.delete(`/documents/${docId}`);
      if (editingDocument?.docId === docId) resetForm();
      setSuccess('Recurso eliminado correctamente.');
      await fetchDocuments();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo eliminar el recurso.');
    } finally {
      setDeletingDocId('');
    }
  };

  return (
    <div
      className={`min-h-screen bg-gray-100 font-['Poppins'] flex flex-col transform transition-all duration-700 ease-out ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
      }`}
    >
      <style>
        {`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap');`}
      </style>

      <nav className="bg-white px-4 sm:px-8 py-4 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-600"
            type="button"
          >
            <ArrowLeft size={24} />
          </button>
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-gray-800 tracking-tight">
              Subir recursos
            </h1>
            <p className="text-sm text-gray-500">Panel de gestión de recursos</p>
          </div>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <UploadCloud size={26} />
        </div>
      </nav>

      <main className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 flex-1">
        <div className="bg-white rounded-[2.5rem] p-8 sm:p-10 shadow-sm border border-gray-100">
          <div className="mb-8">
            <h2 className="text-xl font-extrabold text-gray-900">
              {editingDocument ? 'Editar recurso' : 'Carga de documentos'}
            </h2>
            <p className="text-sm text-gray-500">
              {editingDocument
                ? 'Actualiza los datos, el acceso o reemplaza el archivo del recurso.'
                : 'Carga recursos en PDF o video para tus estudiantes.'}
            </p>
          </div>

          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 rounded-2xl p-3 text-sm font-semibold">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl p-3 text-sm font-semibold">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">
                  Titulo
                </label>
                <input
                  type="text"
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  className="w-full bg-gray-50 border-transparent border-2 focus:border-blue-500 focus:bg-white rounded-2xl px-5 py-3.5 font-semibold transition-all outline-none"
                  placeholder="Titulo del recurso"
                />
              </div>

              <div className="sm:col-span-2 rounded-2xl bg-gray-50 border border-gray-100 p-4">
                <button
                  type="button"
                  aria-expanded={courseListExpanded}
                  aria-controls="resource-course-unlock-list"
                  onClick={() => setCourseListExpanded((expanded) => !expanded)}
                  className="w-full flex items-center justify-between gap-3 text-left"
                >
                  <span>
                    <span className="block text-xs font-black uppercase tracking-widest text-gray-500">
                      Cursos para desbloquear
                    </span>
                    <span className="block mt-1 text-xs text-gray-500">
                      {form.courseIds.length
                        ? `${form.courseIds.length} curso(s) seleccionado(s)`
                        : 'Basta con pertenecer a uno de los cursos seleccionados.'}
                    </span>
                  </span>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 text-purple-600 transition-transform duration-300 ${
                      courseListExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div
                  id="resource-course-unlock-list"
                  aria-hidden={!courseListExpanded}
                  className={`grid transition-all duration-300 ease-in-out ${
                    courseListExpanded
                      ? 'mt-3 grid-rows-[1fr] opacity-100'
                      : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="border-t border-gray-200 pt-3 space-y-2">
                      {orderedCourses.length ? (
                        orderedCourses.map((course) => (
                          <label
                            key={course.courseId}
                            className="flex items-center gap-2 text-sm font-semibold text-gray-700"
                            style={{ paddingLeft: `${course.depth * 16}px` }}
                          >
                            <input
                              type="checkbox"
                              checked={form.courseIds.includes(course.courseId)}
                              onChange={(event) => {
                                const shouldSelect = event.target.checked;
                                const relatedCourseIds = getCourseAndDescendantIds(courses, course.courseId);
                                setForm((prev) => {
                                  const selectedCourseIds = new Set(
                                    prev.courseIds.map((id) => String(id).trim().toLowerCase())
                                  );
                                  relatedCourseIds.forEach((courseId) => {
                                    if (shouldSelect) selectedCourseIds.add(courseId);
                                    else selectedCourseIds.delete(courseId);
                                  });
                                  return { ...prev, courseIds: [...selectedCourseIds] };
                                });
                              }}
                              className="accent-purple-600"
                              tabIndex={courseListExpanded ? 0 : -1}
                            />
                            {course.depth > 0 && <span className="text-purple-500">↳</span>}
                            {course.name}
                          </label>
                        ))
                      ) : (
                        <p className="text-xs text-gray-500">No hay cursos disponibles.</p>
                      )}
                    </div>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm font-bold text-emerald-700 pt-2"><input type="checkbox" checked={form.accessOpen} onChange={(event) => setForm((prev) => ({ ...prev, accessOpen: event.target.checked }))} className="accent-emerald-600"/>Permitir acceso abierto incluso sin estar inscrito</label>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">
                  Materia
                </label>
                <CustomSelectMenu
                  value={form.subjectId}
                  onChange={(nextValue) =>
                    setForm((prev) => ({ ...prev, subjectId: nextValue }))
                  }
                  options={subjects.map((subject) => ({
                    value: subject.subjectId,
                    label: `${subject.name} (${subject.subjectId})`,
                  }))}
                  placeholder={
                    loadingSubjects
                      ? 'Cargando materias...'
                      : subjects.length === 0
                        ? 'No hay materias disponibles'
                        : 'Selecciona una materia'
                  }
                  disabled={loadingSubjects || subjects.length === 0}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">
                  Descripcion
                </label>
                <input
                  type="text"
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  className="w-full bg-gray-50 border-transparent border-2 focus:border-blue-500 focus:bg-white rounded-2xl px-5 py-3.5 font-semibold transition-all outline-none"
                  placeholder="Descripcion opcional"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">
                Archivo
              </label>
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                <label className="flex-1 flex items-center gap-3 px-5 py-4 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200 hover:border-blue-300 cursor-pointer transition-all">
                  <FileText className="text-gray-400" />
                  <span className="text-sm font-semibold text-gray-600">
                    {file
                      ? file.name
                      : editingDocument
                        ? 'Conservar archivo actual o elegir uno nuevo'
                        : 'Selecciona un archivo para subir'}
                  </span>
                  <input
                    type="file"
                    onChange={handleFileChange}
                    className="hidden"
                    accept=".pdf,.mp4,.webm,.mov,.mpeg"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <div className="flex gap-3">
                {editingDocument && (
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={loading}
                    className="px-5 py-4 rounded-2xl font-black text-gray-600 bg-gray-100 hover:bg-gray-200 transition-all disabled:opacity-60"
                  >
                    <span className="inline-flex items-center gap-2"><X size={16} />Cancelar</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 text-white hover:bg-blue-700 px-8 py-4 rounded-2xl font-black shadow-xl shadow-blue-200 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span className="inline-flex items-center gap-2">
                    {editingDocument ? <Save size={17} /> : <UploadCloud size={17} />}
                    {loading
                      ? file ? 'Subiendo...' : 'Guardando...'
                      : editingDocument ? 'Guardar cambios' : 'Subir recurso'}
                  </span>
                </button>
              </div>
            </div>

            {file && (loading || uploadProgress > 0) && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                    Progreso de carga
                  </span>
                  <span className="text-sm font-black text-blue-600">{uploadProgress}%</span>
                </div>
                <div className="h-3 rounded-full bg-gray-100 overflow-hidden border border-gray-200">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-500 ease-out"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </form>

          <div className="mt-10">
            <h3 className="text-lg font-bold text-gray-900 mb-3">Recursos registrados</h3>
            {loadingDocuments ? (
              <p className="text-gray-500 font-medium">Cargando recursos...</p>
            ) : documents.length === 0 ? (
              <p className="text-gray-500 font-medium">No hay recursos registrados.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {documents.map((doc) => (
                  <div
                    key={doc.docId}
                    className="bg-gray-50 border border-gray-100 rounded-2xl px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="text-gray-900 font-bold">{doc.title}</p>
                      <p className="text-xs uppercase tracking-widest text-gray-400 font-black mt-1">
                        {doc.docId}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEditDocument(doc)}
                        disabled={loading || deletingDocId === doc.docId}
                        className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 disabled:opacity-60 flex items-center justify-center"
                        title="Editar"
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(doc.docId)}
                        disabled={deletingDocId === doc.docId || loading}
                        className="w-9 h-9 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-60 flex items-center justify-center"
                        title="Eliminar"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <FloatingExamButton onClick={() => navigate('/admin/preguntas')} />

      <footer className="py-4 sm:py-6 text-center text-gray-400 text-xs sm:text-sm border-t border-gray-100 bg-white/60">
        © 2026 Rosetta - Plataforma de Aula Virtual
      </footer>
    </div>
  );
};

export default AdminDocumentsPage;
