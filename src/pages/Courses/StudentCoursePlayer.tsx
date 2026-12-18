import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiClient } from '../../lib/apiClient';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Circle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Lesson {
  id: string;
  title: string;
  type: string;
  content: string | null;
  contentUrl: string | null;
  durationMinutes: number;
}

interface Course {
  id: string;
  title: string;
  description: string;
  modules: Array<{ id: string; title: string; lessons: Lesson[] }>;
}

interface Enrollment {
  courseId: string;
  status: string;
  progressPercentage: number;
  lessonProgress: Array<{ lessonId: string; isCompleted: boolean }>;
}

export const StudentCoursePlayer: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { id } = useParams<{ id: string }>();
  const [course, setCourse] = useState<Course | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCourse = useCallback(async () => {
    if (!id) {
      setError('Course was not specified.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [courseResponse, enrollmentsResponse] = await Promise.all([
        apiClient.get<Course>(`/courses/${encodeURIComponent(id)}`),
        apiClient.get<Enrollment[]>('/courses/my-enrollments'),
      ]);
      const courseEnrollment = enrollmentsResponse.data.find((item) => item.courseId === courseResponse.data.id);
      if (!courseEnrollment) {
        setError('You are not enrolled in this course. Browse the catalog to enroll.');
        setCourse(courseResponse.data);
        setEnrollment(null);
        return;
      }
      setCourse(courseResponse.data);
      setEnrollment(courseEnrollment);
      setCompletedIds(new Set(courseEnrollment.lessonProgress.filter((progress) => progress.isCompleted).map((progress) => progress.lessonId)));
    } catch (loadError) {
      setError(loadError instanceof ApiError && loadError.statusCode < 500
        ? loadError.message
        : 'Unable to load course content.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  const lessons = useMemo(() => course?.modules.flatMap((module) => module.lessons) || [], [course]);
  const currentLesson = lessons[lessonIndex];

  const markCurrentLessonComplete = async () => {
    if (!course || !currentLesson || !enrollment || saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await apiClient.post<{ progressPercentage: number }>(
        `/courses/${course.id}/lessons/${currentLesson.id}/progress`,
        { timeSpentSeconds: 0, completed: true },
      );
      setCompletedIds((previous) => new Set(previous).add(currentLesson.id));
      setEnrollment({ ...enrollment, progressPercentage: response.data.progressPercentage });
    } catch (saveError) {
      setError(saveError instanceof ApiError && saveError.statusCode < 500
        ? saveError.message
        : 'Could not save your lesson progress.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div role="status" style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>{_ts('loading_course_2b9aa9')}</div>;
  }

  if (error && !course) {
    return (
      <div className="card" role="alert" style={{ maxWidth: 680, margin: '48px auto', textAlign: 'center' }}>
        <h1>{_ts('course_unavailable_6e330d')}</h1>
        <p className="text-secondary">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => void loadCourse()}><RefreshCw size={15} /> {_ts('try_again_f915a9')}</button>
        <Link to="/my-learning" className="btn btn-secondary">{_ts('back_to_my_learning_26b25f')}</Link>
      </div>
    );
  }

  if (!course || !enrollment) {
    return (
      <div className="card" role="alert" style={{ maxWidth: 680, margin: '48px auto', textAlign: 'center' }}>
        <h1>{_ts('course_access_unavailable_d32a6b')}</h1>
        <p className="text-secondary">{error || 'Enrollment is required to access this course.'}</p>
        <Link to="/courses" className="btn btn-primary">{_ts('browse_courses_8aff4f')}</Link>
      </div>
    );
  }

  const isComplete = currentLesson ? completedIds.has(currentLesson.id) : false;
  const completionPercentage = lessons.length ? Math.round((completedIds.size / lessons.length) * 100) : 0;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(230px, 300px) minmax(0, 1fr)', gap: 20 }}>
      <aside className="card">
        <Link to="/my-learning" className="text-primary text-sm"><ArrowLeft size={14} style={{ verticalAlign: 'middle' }} /> {_ts('my_learning_30adb9')}</Link>
        <h1 style={{ fontSize: '1.2rem', margin: '14px 0 6px' }}>{course.title}</h1>
        <p className="text-secondary text-xs">{completionPercentage}{_ts('complete_6f316b')}</p>
        {course.modules.map((module) => (
          <section key={module.id} style={{ marginTop: 16 }}>
            <h2 className="text-sm">{module.title}</h2>
            <div style={{ display: 'grid', gap: 4 }}>
              {module.lessons.map((lesson) => {
                const index = lessons.findIndex((item) => item.id === lesson.id);
                const complete = completedIds.has(lesson.id);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-current={index === lessonIndex ? 'step' : undefined}
                    onClick={() => setLessonIndex(index)}
                    style={{ textAlign: 'left', justifyContent: 'flex-start', whiteSpace: 'normal' }}
                  >
                    {complete ? <CheckCircle2 size={14} color="var(--success)" /> : <Circle size={14} />}
                    {lesson.title}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </aside>

      <main style={{ display: 'grid', alignContent: 'start', gap: 16 }}>
        <header className="card">
          <h1 style={{ margin: 0 }}>{currentLesson?.title || course.title}</h1>
          <p className="text-secondary text-sm" style={{ marginBottom: 0 }}>{course.title}</p>
        </header>
        {error && <div role="alert" className="card" style={{ borderColor: 'var(--danger)' }}>{error}</div>}
        <article className="card" style={{ minHeight: 260 }}>
          {currentLesson ? (
            <>
              {currentLesson.content && <div className="text-secondary" style={{ whiteSpace: 'pre-wrap' }}>{currentLesson.content}</div>}
              {currentLesson.contentUrl && (
                <p><a href={currentLesson.contentUrl} target="_blank" rel="noreferrer">{_ts('open_lesson_material_81d679')}</a></p>
              )}
              {!currentLesson.content && !currentLesson.contentUrl && <p className="text-secondary">{_ts('no_lesson_material_has_been_publ_b174b1')}</p>}
              <p className="text-muted text-xs">{_ts('lesson_duration_fefa37')} {currentLesson.durationMinutes || 20} {_ts('minutes_640fd0')}</p>
              <button type="button" className={isComplete ? _ts('btn_btn_secondary_2d6dea') : _ts('btn_btn_primary_a5764c')} disabled={saving || isComplete} onClick={() => void markCurrentLessonComplete()}>
                {saving ? _ts('saving_progress_6cdfa8') : isComplete ? 'Lesson completed' : 'Mark lesson complete'}
              </button>
            </>
          ) : <p className="text-secondary">{_ts('this_course_does_not_have_any_pu_38d87e')}</p>}
        </article>
        <nav className="card" aria-label={_ts('lesson_navigation_e4f2a6')} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <button type="button" className="btn btn-secondary" disabled={lessonIndex === 0} onClick={() => setLessonIndex((index) => Math.max(0, index - 1))}>
            <ChevronLeft size={15} /> {_ts('previous_dd1f77')}
          </button>
          <span className="text-muted text-xs" style={{ alignSelf: 'center' }}>{lessons.length ? `${lessonIndex + 1} of ${lessons.length}` : _ts('no_lessons_ee579d')}</span>
          <button type="button" className="btn btn-primary" disabled={lessonIndex >= lessons.length - 1} onClick={() => setLessonIndex((index) => Math.min(lessons.length - 1, index + 1))}>
            {_ts('next_10ac3d')} <ChevronRight size={15} />
          </button>
        </nav>
      </main>
    </div>
  );
};
