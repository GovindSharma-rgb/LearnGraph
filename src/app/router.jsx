import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RootLayout, TeacherLayout, StudentLayout } from './layouts';
import { HomePage, NotFoundPage, RouteErrorPage } from './pages';
import { LoadingState } from '../components/LoadingState';
import { ProtectedRoute } from '../features/teacher/auth/ProtectedRoute';
const teacherPage = (name) => async () => ({ Component: (await import('../features/teacher/TeacherPages'))[name] });
const studentPage = (name) => async () => ({ Component: (await import('../features/student/StudentPages'))[name] });
export const router = createBrowserRouter([{
  element: <RootLayout />, hydrateFallbackElement: <LoadingState />, errorElement: <RouteErrorPage />, children: [
    { path: '/', element: <HomePage /> },
    { path: '/teacher/login', lazy: () => import('../features/teacher/LoginPage') },
    { path: '/teacher', element: <ProtectedRoute />, children: [{ element: <TeacherLayout />, children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', lazy: teacherPage('Dashboard') },
      { path: 'setup', lazy: teacherPage('Setup') },
      { path: 'batches', lazy: teacherPage('Batches') },
      { path: 'semesters', lazy: teacherPage('Semesters') },
      { path: 'subjects', lazy: teacherPage('Subjects') },
      { path: 'classes', lazy: teacherPage('Classes') },
      { path: 'topics', lazy: teacherPage('Topics') },
      { path: '*', element: <NotFoundPage /> },
    ] }] },
    { path: '/student', element: <StudentLayout />, children: [
      { index: true, lazy: studentPage('StudentHome') },
      { path: 'curriculum', lazy: studentPage('Curriculum') },
      { path: 'subjects', lazy: studentPage('Subjects') },
      { path: 'classes', lazy: studentPage('Classes') },
      { path: 'topics', lazy: studentPage('Topics') },
      { path: 'topic/:id/graph', lazy: () => import('../features/student/graph/GraphPage') },
      { path: 'topic/:id', lazy: studentPage('Topic') },
      { path: '*', element: <NotFoundPage /> },
    ] },
    { path: '*', element: <NotFoundPage /> },
  ],
}]);
