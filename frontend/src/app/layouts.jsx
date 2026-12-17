import { DesignIcon } from '../components/DesignIcon';
import { Link, NavLink, Outlet, useLocation, useNavigation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth } from '../features/teacher/auth/AuthProvider';
import { Button } from '../components/Button';
import { LoadingState } from '../components/LoadingState';

export function RootLayout() {
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const home = pathname === '/';
  const login = pathname === '/teacher/login';
  const teacher = pathname.startsWith('/teacher');
  const graph = pathname.endsWith('/graph') || pathname === '/teacher/topics';
  useEffect(() => { document.querySelector('main')?.focus(); }, [pathname]);
  return <div className={graph ? 'app-root graph-theme' : 'app-root'}>
    <a href="#main-content" className="skip-link">Skip to content</a>
    {!home && <header className={`site-header ${login ? 'login-header' : ''}`}>
      {login ? <Link className="back-link" to="/">← Back to Login</Link> : <Link className="brand" to="/" aria-label="College Learning Platform home">{graph ? <img src="/figma/1192-8183-5a226.svg" alt="" /> : <span className="brand-icon"><DesignIcon frame="5709" name="brand" /></span>}{graph ? 'TopicFlow' : 'LearnGraph'}</Link>}
      <nav aria-label="Main navigation"><Link to="/student">Student portal</Link><Link to="/teacher/dashboard">Teacher portal</Link></nav>
      <span className="view-badge">{teacher ? 'Teacher' : 'Student'} View</span>
    </header>}
    <main id="main-content" tabIndex={-1} className="min-w-0 outline-none">{navigation.state !== 'idle' && <LoadingState />}<Outlet /></main>
  </div>;
}
export function TeacherLayout() {
  const { logout } = useAuth();
  return <><div className="workspace-nav"><nav aria-label="Teacher navigation">
    {['dashboard', 'setup', 'batches', 'semesters', 'subjects', 'classes', 'topics'].map(page => <NavLink key={page} to={`/teacher/${page}`}>{page[0].toUpperCase() + page.slice(1)}</NavLink>)}
  </nav><Button onClick={logout}>Sign out</Button></div><Outlet /></>;
}
export function StudentLayout() {
  return <><nav aria-label="Student navigation" className="workspace-nav"><NavLink to="/student" end>Explore</NavLink><NavLink to="/student/curriculum">Curriculum</NavLink><NavLink to="/student/subjects">Subjects</NavLink><NavLink to="/student/classes">Classes</NavLink></nav><Outlet /></>;
}
