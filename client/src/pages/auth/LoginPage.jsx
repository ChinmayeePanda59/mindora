import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from './AuthLayout.jsx';
import { InputField } from '../../components/common/FormInputs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { useAuth, getHomePathForRole } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';

export function LoginPage() {
  const { login, isAuthenticated, user, sessionNotice, clearAuthError } = useAuth();
  const { notify } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated && user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearAuthError();

    if (!email.trim() || !password) {
      setError('Please enter your campus email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await login({ email: email.trim(), password });
      notify({
        type: 'success',
        title: `Welcome back, ${loggedInUser.name}`,
        message: 'Signed in securely to your MINDORA workspace.',
      });
      const fallback = getHomePathForRole(loggedInUser.role);
      const fromPath = location.state?.from?.pathname;
      navigate(fromPath && fromPath !== '/login' ? fromPath : fallback, { replace: true });
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      heading="Sign in to MINDORA"
      subheading="Access your campus wellbeing or support dashboard."
    >
      {sessionNotice && (
        <ErrorMessage
          title="Session ended"
          message={sessionNotice}
          onDismiss={clearAuthError}
        />
      )}

      {error && (
        <ErrorMessage
          title="Sign-in failed"
          message={error}
          onDismiss={() => setError('')}
        />
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <InputField
          id="login-email"
          label="Campus email"
          type="email"
          autoComplete="email"
          placeholder="you@campus.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
              Password <span className="text-rose-500">*</span>
            </label>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full rounded-xl border border-lavender-200 bg-white pl-3.5 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-lavender-300 focus:border-lavender-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          loading={submitting}
          leftIcon={LogIn}
          className="w-full mt-2"
        >
          Sign in
        </Button>
      </form>

      <p className="text-center text-sm text-slate-600">
        New student on campus?{' '}
        <Link
          to="/register"
          className="font-semibold text-lavender-700 hover:text-lavender-800 underline-offset-4 hover:underline"
        >
          Create your student account
        </Link>
      </p>
    </AuthLayout>
  );
}
