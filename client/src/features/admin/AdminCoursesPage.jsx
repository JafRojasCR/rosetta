import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Check, ChevronDown, GraduationCap, Pencil, Plus, Trash2, X } from 'lucide-react';
import api from '../../services/api';
import LoadingSpinner from '../../components/LoadingSpinner';
import CustomSelectMenu from '../../components/CustomSelectMenu';

const EMPTY_FORM = { courseId: '', name: '', description: '', price: '', parentCourseId: '', maxStudents: '' };
const inputClassName = 'w-full rounded-2xl bg-gray-50 border-2 border-transparent px-4 py-3 text-sm font-semibold text-gray-700 outline-none transition-all placeholder:text-gray-400 focus:border-purple-500 focus:bg-white focus:shadow-sm';

export default function AdminCoursesPage() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState('');
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [expandedCourseIds, setExpandedCourseIds] = useState(() => new Set());

  const loadCourses = async () => {
    setLoading(true);
    try {
      const response = await api.get('/courses');
      setCourses(response.data?.data || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudieron cargar los cursos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    loadCourses();
    return () => cancelAnimationFrame(frame);
  }, []);

  const childCourses = useMemo(() => courses.reduce((map, course) => {
    const parentId = course.parentCourseId || '';
    map.set(parentId, [...(map.get(parentId) || []), course]);
    return map;
  }, new Map()), [courses]);

  const flattenedCourses = useMemo(() => {
    const flatten = (parentId = '', depth = 0) => (childCourses.get(parentId) || [])
      .flatMap((course) => [{ ...course, depth }, ...flatten(course.courseId, depth + 1)]);
    return flatten();
  }, [childCourses]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!form.courseId.trim() || !form.name.trim() || form.price === '') {
      setError('Completa el nombre, el código y el precio del curso.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        courseId: form.courseId.trim().toLowerCase(),
        name: form.name.trim(),
        description: form.description.trim(),
        price: Number(form.price),
        maxStudents: form.maxStudents === '' ? null : Number(form.maxStudents),
        parentCourseId: form.parentCourseId || null,
      };
      if (editing) await api.put(`/courses/${editing}`, payload);
      else await api.post('/courses', payload);
      setSuccess(editing ? 'Curso actualizado correctamente.' : 'Curso creado correctamente.');
      setForm(EMPTY_FORM);
      setEditing('');
      await loadCourses();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo guardar el curso.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (course) => {
    setError('');
    setSuccess('');
    setEditing(course.courseId);
    setForm({
      courseId: course.courseId,
      name: course.name,
      description: course.description || '',
      price: String(course.price ?? 0),
      parentCourseId: course.parentCourseId || '',
      maxStudents: course.maxStudents == null ? '' : String(course.maxStudents),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditing('');
    setForm(EMPTY_FORM);
  };

  const deleteCourse = async (courseId) => {
    setError('');
    setSuccess('');
    setBusyId(courseId);
    try {
      await api.delete(`/courses/${courseId}`);
      setSuccess('Curso eliminado correctamente.');
      if (editing === courseId) cancelEdit();
      await loadCourses();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo eliminar el curso.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className={`min-h-screen bg-gray-100 font-['Poppins'] flex flex-col transition-all duration-700 ease-out ${visible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'}`}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap');`}</style>

      <nav className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-gray-100 bg-white/95 px-4 py-4 shadow-sm backdrop-blur-md sm:px-8">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <button onClick={() => navigate('/admin/materias')} className="rounded-full p-2 text-gray-600 transition-all hover:bg-gray-100 hover:text-purple-700 active:scale-95" type="button" aria-label="Volver a materias">
            <ArrowLeft size={23} />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-gray-800 sm:text-2xl">Administrar cursos</h1>
            <p className="hidden text-sm font-medium text-gray-500 sm:block">Cursos, subcursos, precios y cupos</p>
          </div>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-600"><GraduationCap size={23} /></div>
      </nav>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-7 sm:px-6 sm:py-10">
        {(error || success) && (
          <div className={`animate-[fadeIn_220ms_ease-out] rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`} role="status">
            {error || success}
          </div>
        )}

        <section className="rounded-[2rem] border border-gray-100 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md sm:p-8">
          <div className="mb-6 flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-600"><BookOpen size={22} /></div>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-gray-900">{editing ? 'Editar curso' : 'Crear curso o subcurso'}</h2>
              <p className="mt-0.5 text-xs font-medium text-gray-500">Organiza la estructura de cursos y define sus condiciones.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 md:gap-x-5">
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="course-name" className="ml-1 text-[10px] font-black uppercase tracking-widest text-gray-400">Nombre del curso</label>
              <input id="course-name" required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Ej. Curso completo" className={inputClassName} />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="course-code" className="ml-1 text-[10px] font-black uppercase tracking-widest text-gray-400">Código</label>
              <input id="course-code" required value={form.courseId} onChange={(event) => setForm((current) => ({ ...current, courseId: event.target.value.toLowerCase() }))} disabled={Boolean(editing)} placeholder="Ej. completo" className={`${inputClassName} lowercase disabled:cursor-not-allowed disabled:opacity-60`} />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="course-price" className="ml-1 text-[10px] font-black uppercase tracking-widest text-gray-400">Precio · CRC</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400">₡</span>
                <input id="course-price" required min="0" type="number" value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} placeholder="50000" className={`${inputClassName} pl-9`} />
              </div>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="course-capacity" className="ml-1 text-[10px] font-black uppercase tracking-widest text-gray-400">Cupo máximo</label>
              <input id="course-capacity" min="1" type="number" value={form.maxStudents} onChange={(event) => setForm((current) => ({ ...current, maxStudents: event.target.value }))} placeholder="Vacío = sin límite" className={inputClassName} />
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="course-parent" className="ml-1 text-[10px] font-black uppercase tracking-widest text-gray-400">Curso padre</label>
              <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                  <CustomSelectMenu
                    value={form.parentCourseId}
                    onChange={(parentCourseId) => setForm((current) => ({ ...current, parentCourseId }))}
                    placeholder="Ninguno · curso principal"
                    options={courses.filter((course) => course.courseId !== editing).map((course) => ({
                      value: course.courseId,
                      label: (
                        <span className="inline-flex items-center gap-1">
                          {course.parentCourseId && <span className="text-purple-500">↳</span>}
                          {course.name}
                        </span>
                      ),
                      description: course.parentCourseId ? 'Subcurso' : 'Curso principal',
                      code: course.courseId,
                    }))}
                    buttonClassName="!rounded-2xl !border-transparent !bg-gray-50 !px-4 !py-3 text-sm font-semibold"
                  />
                </div>
                {form.parentCourseId && (
                  <button
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, parentCourseId: '' }))}
                    aria-label="Quitar curso padre"
                    title="Quitar curso padre"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-500 transition-all hover:bg-red-50 hover:text-red-600 active:scale-95"
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
            </div>
            <div className="min-w-0 space-y-1.5">
              <label htmlFor="course-description" className="ml-1 text-[10px] font-black uppercase tracking-widest text-gray-400">Descripción</label>
              <textarea id="course-description" rows={2} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Información que verá el estudiante en Pagos" className={`${inputClassName} resize-y`} />
            </div>
            <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between md:col-span-2">
              <p className="text-xs font-medium text-gray-400">Puedes crear subcursos dentro de cualquier curso.</p>
              <div className="flex justify-end gap-2">
                {editing && <button type="button" onClick={cancelEdit} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gray-100 px-4 py-3 text-sm font-bold text-gray-600 transition-all hover:bg-gray-200 active:scale-95"><X size={17} />Cancelar</button>}
                <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-purple-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-purple-100 transition-all hover:-translate-y-0.5 hover:bg-purple-700 hover:shadow-xl active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60">
                  {editing ? <Check size={17} /> : <Plus size={17} />}{saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear curso'}
                </button>
              </div>
            </div>
          </form>
        </section>

        <section className="rounded-[2rem] border border-gray-100 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-gray-900">Cursos registrados</h2>
              <p className="mt-0.5 text-xs font-medium text-gray-500">La sangría muestra la relación entre cursos padre y subcursos.</p>
            </div>
            <span className="rounded-full bg-purple-50 px-3 py-1.5 text-xs font-black text-purple-700">{courses.length}</span>
          </div>

          {loading ? <LoadingSpinner /> : courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-5 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-gray-400 shadow-sm"><GraduationCap size={22} /></div>
              <p className="text-sm font-bold text-gray-700">Todavía no hay cursos</p>
              <p className="mt-1 text-xs font-medium text-gray-400">Crea un curso para comenzar a organizar la oferta.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {flattenedCourses.map((course) => {
                const seatsLow = course.maxStudents != null && course.availableSeats / course.maxStudents < 0.25;
                const isExpanded = expandedCourseIds.has(course.courseId);
                const detailsId = `course-details-${course.courseId}`;
                return (
                  <article
                    key={course.courseId}
                    style={{ marginLeft: `${Math.min(course.depth, 4) * 14}px` }}
                    className="group rounded-2xl border border-gray-100 bg-gray-50/80 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-purple-100 hover:bg-white hover:shadow-md sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        onClick={() =>
                          setExpandedCourseIds((previous) => {
                            const next = new Set(previous);
                            if (next.has(course.courseId)) next.delete(course.courseId);
                            else next.add(course.courseId);
                            return next;
                          })
                        }
                        className="flex min-w-0 flex-1 items-start gap-3 text-left sm:items-center"
                      >
                        <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm transition-transform duration-300 group-hover:scale-105 ${course.depth ? 'text-indigo-500' : 'text-purple-600'}`}>
                          <BookOpen size={18} />
                        </div>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-gray-900">
                              {course.depth > 0 && <span className="mr-1 text-purple-500">↳</span>}
                              {course.name}
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${course.parentCourseId ? 'bg-indigo-50 text-indigo-600' : 'bg-purple-50 text-purple-700'}`}>
                              {course.parentCourseId ? 'Subcurso' : 'Principal'}
                            </span>
                          </span>
                          <span className="mt-1 block text-[10px] font-black uppercase tracking-widest text-gray-400">
                            {course.courseId}
                          </span>
                        </span>
                        <ChevronDown
                          size={18}
                          className={`mt-1 shrink-0 text-purple-600 transition-transform duration-300 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <div className="flex shrink-0 gap-1.5">
                        <button type="button" onClick={() => startEdit(course)} disabled={busyId === course.courseId} aria-label={`Editar ${course.name}`} className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-all hover:-translate-y-0.5 hover:bg-blue-100 active:translate-y-0 disabled:opacity-50"><Pencil size={15} /></button>
                        <button type="button" onClick={() => deleteCourse(course.courseId)} disabled={busyId === course.courseId} aria-label={`Eliminar ${course.name}`} className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600 transition-all hover:-translate-y-0.5 hover:bg-red-100 active:translate-y-0 disabled:opacity-50"><Trash2 size={15} /></button>
                      </div>
                    </div>

                    <div
                      id={detailsId}
                      aria-hidden={!isExpanded}
                      className={`grid transition-all duration-300 ease-in-out ${
                        isExpanded
                          ? 'mt-3 grid-rows-[1fr] opacity-100'
                          : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="min-h-0 overflow-hidden">
                        <div className="border-t border-gray-200 pt-3">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-gray-500">
                            <span className="font-bold text-gray-700">
                              ₡{Number(course.price || 0).toLocaleString('es-CR')}
                            </span>
                            {course.maxStudents == null ? (
                              <span>Sin límite de cupo</span>
                            ) : (
                              <span className={seatsLow ? 'font-extrabold text-emerald-700' : ''}>
                                {course.availableSeats > 0
                                  ? `${course.availableSeats} de ${course.maxStudents} cupos disponibles`
                                  : 'Cupos agotados'}
                              </span>
                            )}
                          </div>
                          {course.description && (
                            <p className="mt-2 max-w-3xl text-xs font-medium leading-relaxed text-gray-500">
                              {course.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-gray-100 bg-white/60 py-5 text-center text-xs font-medium text-gray-400">© 2026 Rosetta - Plataforma de Aula Virtual</footer>
    </div>
  );
}
