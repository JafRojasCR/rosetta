const normalizeCourseId = (courseId) => String(courseId || '').trim().toLowerCase();

export const getCourseAndDescendantIds = (courses, rootCourseId) => {
  const childrenByParent = (courses || []).reduce((groups, course) => {
    const parentId = normalizeCourseId(course.parentCourseId);
    groups.set(parentId, [...(groups.get(parentId) || []), course]);
    return groups;
  }, new Map());
  const courseIds = new Set();

  const addDescendants = (courseId) => {
    const normalizedId = normalizeCourseId(courseId);
    if (!normalizedId || courseIds.has(normalizedId)) return;
    courseIds.add(normalizedId);
    (childrenByParent.get(normalizedId) || []).forEach((course) => {
      addDescendants(course.courseId || course.subjectId);
    });
  };

  addDescendants(rootCourseId);
  return courseIds;
};
