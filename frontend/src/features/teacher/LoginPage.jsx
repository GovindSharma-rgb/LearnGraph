import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { safeTeacherDestination } from './auth/ProtectedRoute';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { errorMessage } from '../../services/api';

export function Component() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [teacherId, setTeacherId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [help, setHelp] = useState(false);
  const [onboarding, setOnboarding] = useState(false);
  const destination = safeTeacherDestination(location.state?.from);
  if (auth.status === 'authenticated') return <Navigate to={destination} replace />;
  async function submit(event) {
    event.preventDefault(); setError('');
    try {
      if (await auth.login({ teacherId: teacherId.trim(), password })) { setPassword(''); navigate(destination, { replace: true }); }
    } catch (failure) { setPassword(''); setError(failure.response?.status === 403 ? 'Sign-in was blocked by the server. For local development, open http://localhost:5173/teacher/login and try again. If it still fails, contact your administrator.' : errorMessage(failure)); }
  }
  return <section className="login-screen" aria-labelledby="login-title">
    <p className="eyebrow">Teacher authentication</p><h1 id="login-title" aria-label="Teacher sign in">Teacher Sign In</h1>
    <div className="login-card"><form onSubmit={submit} className="space-y-6" aria-busy={auth.status === 'authenticating'}>
      <div><label htmlFor="teacher-id" className="mb-2 block">Teacher ID</label><div className="input-wrap"><input id="teacher-id" name="teacherId" autoComplete="username" placeholder="prof.chen or teacher_id" required maxLength={64} value={teacherId} onChange={e => setTeacherId(e.target.value)} /><img src="/figma/1192-7261-3324b.svg" alt="" /></div></div>
      <div><div className="mb-2 flex items-center justify-between gap-3"><label htmlFor="password">Password</label><button type="button" className="text-xs text-brand" onClick={() => setHelp(!help)} aria-expanded={help}>Forgot Password?</button></div><div className="input-wrap"><input id="password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required maxLength={72} value={password} onChange={e => setPassword(e.target.value)} /><img src="/figma/1192-7261-f9a59.svg" alt="" /></div></div>
      {help && <p role="status" className="login-help">Contact your college administrator to reset your teacher password.</p>}
      <p className="text-xs text-slate-500">Your sign-in session stays in this tab and ends when it closes.</p>
      {error && <ErrorState message={error} />}
      {auth.status === 'authenticating' && <LoadingState message="Signing in…" />}
      <Button aria-label="Sign in" variant="primary" type="submit" disabled={auth.status === 'authenticating'}>Sign In to Studio <img src="/figma/1192-7261-03d99.svg" alt="" /></Button>
    </form>
      <section className="mt-6 border-t border-[#dae2fd] pt-5 text-sm" aria-label="Teacher account access">
        <p>New teacher? Accounts are created by your college administrator.</p>
        <button type="button" className="mt-2 font-medium text-brand underline underline-offset-4" aria-expanded={onboarding} aria-controls="teacher-onboarding" onClick={() => setOnboarding(!onboarding)}>How to get teacher access</button>
        {onboarding && <div id="teacher-onboarding" className="login-help space-y-2 text-left mx-auto max-w-md">
          <p>Contact your college administrator with your full name, institutional email and preferred Teacher ID. They must approve and create your account.</p>
          <p>Ask them to share your Teacher ID and initial password through a private channel, then sign in here. Your Teacher ID is the assigned teacher code, not your email or database ID.</p>
          <p>This site does not accept online access requests or public self-registration. Student browsing does not require an account.</p>
        </div>}
      </section>
    </div>
  </section>;
}
