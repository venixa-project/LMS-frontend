import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Clock, RefreshCw, Search } from 'lucide-react';
import { ApiError, apiClient } from '../../lib/apiClient';
import { getDefaultCourseCover } from '../../lib/courseStore';
import { useTranslation } from 'react-i18next';

interface CourseItem {
  id: string;
  slug: string;
  title: string;
  shortDescription: string | null;
  description: string;
  category: string;
  level: string;
  estimatedDuration: number;
  thumbnail?: string | null;
  thumbnailUrl?: string | null;
}

interface CourseEnrollment {
  id: string;
  courseId: string;
  status: string;
  progressPercentage: number;
  lessonProgress: Array<{ lessonId: string; isCompleted: boolean }>;
  course: CourseItem & { modules: Array<{ lessons: Array<{ id: string }> }> };
}

export const StudentCoursesPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const location = useLocation();
  const isMyLearning = location.pathname === '/my-learning' || location.pathname === '/my-courses';
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogResponse, enrollmentResponse] = await Promise.all([
        isMyLearning
          ? Promise.resolve(null)
          : apiClient.get<CourseItem[]>('/courses?status=published&limit=100'),
        apiClient.get<CourseEnrollment[]>('/courses/my-enrollments'),
      ]);
      setCourses(catalogResponse?.data || []);
      setEnrollments(enrollmentResponse.data);
    } catch (loadError) {
      setError(loadError instanceof ApiError && loadError.statusCode < 500
        ? loadError.message
        : 'Unable to load courses. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [isMyLearning]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const handleEnroll = async (courseId: string) => {
    setEnrollingId(courseId);
    setNotice(null);
    try {
      await apiClient.post(`/courses/${courseId}/enroll`, {});
      setNotice('You are enrolled. Your course is now available in My Learning.');
      await loadCourses();
    } catch (enrollError) {
      setNotice(enrollError instanceof ApiError && enrollError.statusCode < 500
        ? enrollError.message
        : 'Enrollment failed. Please try again.');
    } finally {
      setEnrollingId(null);
    }
  };

  const enrolledCourseIds = new Set(enrollments.map((enrollment) => enrollment.courseId));
  const availableCourses = isMyLearning
    ? enrollments.map((enrollment) => ({
        ...enrollment.course,
        progressPercentage: enrollment.progressPercentage,
        enrollmentStatus: enrollment.status,
      }))
    : courses.map((course) => ({ ...course, progressPercentage: 0, enrollmentStatus: '' }));
  const filteredCourses = availableCourses.filter((course) => {
    const query = search.trim().toLowerCase();
    return !query || `${course.title} ${course.description} ${course.category}`.toLowerCase().includes(query);
  });

  if (loading) {
    return <div role="status" style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>{_ts('loading_courses_822bb9')}</div>;
  }

  if (error) {
    return (
      <div className="card" role="alert" style={{ maxWidth: 680, margin: '48px auto', textAlign: 'center' }}>
        <h1>{_ts('courses_unavailable_e55627')}</h1>
        <p className="text-secondary">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => void loadCourses()}>
          <RefreshCw size={15} /> {_ts('try_again_f915a9')}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <span className="badge badge-primary">{isMyLearning ? _ts('my_enrolled_courses_9e54f4') : _ts('course_catalog_4d0662')}</span>
          <h1 style={{ margin: '8px 0 4px' }}>{isMyLearning ? _ts('my_learning_30adb9') : _ts('explore_courses_0d2d0c')}</h1>
          <p className="text-secondary text-sm" style={{ margin: 0 }}>
            {isMyLearning ? _ts('resume_courses_and_review_your_c_beed67') : _ts('explore_published_courses_and_en_c9c61f')}
          </p>
        </div>
        {!isMyLearning && <Link to="/my-learning" className="btn btn-secondary">{_ts('my_learning_30adb9')}</Link>}
      </header>

      <label className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px' }}>
        <Search size={16} className="text-muted" />
        <input aria-label={_ts('search_courses_b9091e')} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={_ts('search_courses_576228')} style={{ flex: 1, border: 0, background: 'transparent', color: 'inherit', outline: 0 }} />
      </label>

      {notice && <div role="status" className="card text-secondary">{notice}</div>}

      {filteredCourses.length ? (
        <section aria-label={isMyLearning ? _ts('enrolled_courses_31d12a') : _ts('available_courses_e61018')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 16 }}>
          {filteredCourses.map((course) => {
            const isEnrolled = enrolledCourseIds.has(course.id);
            const courseCover = course.thumbnail || course.thumbnailUrl || getDefaultCourseCover(course.category, course.title);

            return (
              <article className="card" key={course.id} style={{ display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
                {/* 16:9 Course Cover Page */}
                <div style={{ width: '100%', height: '140px', position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)' }}>
                  <img
                    src={courseCover || getDefaultCourseCover(course.category, course.title)}
                    alt={course.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    onError={(e) => {
                      const fallback = getDefaultCourseCover(course.category, course.title);
                      if (e.currentTarget.src !== fallback) {
                        e.currentTarget.src = fallback;
                      }
                    }}
                  />
                  <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 2 }}>
                    <span className="badge badge-secondary" style={{ background: 'rgba(5, 8, 22, 0.75)', backdropFilter: 'blur(6px)', color: '#FFFFFF', border: '1px solid rgba(255, 255, 255, 0.25)', fontSize: '0.68rem', fontWeight: 700 }}>
                      {course.category}
                    </span>
                  </div>
                </div>

                <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <span className="badge badge-secondary">{course.category}</span>
                    <span className="text-muted text-xs">{course.level}</span>
                  </div>
                  <div>
                    <h2 style={{ fontSize: '1.05rem', margin: '0 0 6px' }}>{course.title}</h2>
                    <p className="text-secondary text-sm" style={{ margin: 0 }}>{course.shortDescription || course.description}</p>
                  </div>
                  <div className="text-muted text-xs"><Clock size={13} style={{ verticalAlign: 'middle' }} /> {course.estimatedDuration} {_ts('minutes_640fd0')}</div>
                  {isMyLearning ? (
                    <>
                      <div className="progress-bar-bg" role="progressbar" aria-label={`${course.title} progress`} aria-valuenow={course.progressPercentage} aria-valuemin={0} aria-valuemax={100} style={{ height: 6 }}>
                        <div className="progress-bar-fill" style={{ width: `${course.progressPercentage}%`, height: '100%' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 'auto' }}>
                        <span className="text-muted text-xs">{course.progressPercentage}{_ts('complete_6f316b')}</span>
                        <Link to={`/course-player/${course.id}`} className="btn btn-primary btn-sm">{_ts('continue_a0bfb8')} <BookOpen size={14} /></Link>
                      </div>
                    </>
                  ) : (
                    <div style={{ marginTop: 'auto' }}>
                      {isEnrolled ? (
                        <Link to="/my-learning" className="btn btn-secondary btn-sm">{_ts('open_my_learning_3864aa')}</Link>
                      ) : (
                        <button type="button" className="btn btn-primary btn-sm" disabled={enrollingId === course.id} onClick={() => void handleEnroll(course.id)}>
                          {enrollingId === course.id ? 'Enrolling...' : _ts('enroll_ede34d')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <h2>{isMyLearning ? _ts('no_enrolled_courses_yet_8352ed') : _ts('no_courses_found_613df6')}</h2>
          <p className="text-secondary">{isMyLearning ? _ts('browse_the_catalog_and_enroll_in_fb30b6') : _ts('try_a_different_search_or_check__511fe7')}</p>
          {isMyLearning && <Link to="/courses" className="btn btn-primary">{_ts('browse_course_catalog_8f2da1')}</Link>}
        </div>
      )}
    </div>
  );
};
