import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Button, Card, Input } from '../components/common';
import { UiLanguageToggle } from '../components/i18n/UiLanguageToggle';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ParsedApiError } from '../api/error';
import { isParsedApiError } from '../api/error';
import { useAuth } from '../hooks';
import { useUiLanguage } from '../contexts/UiLanguageContext';
import { SettingsAlert } from '../components/settings';
import { resolveLoginRedirect } from '../utils/loginRedirect';

const LoginPage: React.FC = () => {
  const { login, passwordSet, setupState } = useAuth();
  const { t } = useUiLanguage();
  const navigate = useNavigate();

  // Set page title
  useEffect(() => {
    document.title = t('login.pageTitle');
  }, [t]);
  const [searchParams] = useSearchParams();
  const redirect = resolveLoginRedirect(searchParams.get('redirect'));

  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | ParsedApiError | null>(null);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isFirstTime = setupState === 'no_password' || !passwordSet;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittingRef.current) return;
    setError(null);
    if (isFirstTime && password !== passwordConfirm) {
      setError(t('login.passwordMismatch'));
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await login(password, isFirstTime ? passwordConfirm : undefined);
      if (!mountedRef.current) return;
      if (result.success) {
        navigate(redirect, { replace: true });
      } else {
        setError(result.error ?? t('login.loginFailed'));
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="absolute right-4 top-4">
        <UiLanguageToggle />
      </div>

      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold leading-tight text-foreground">DAILY STOCK</h2>
            <h3 className="text-xs text-secondary-text">Analysis Engine</h3>
          </div>
        </div>

        <Card padding="lg">
          <h1 className="text-lg font-semibold text-foreground">
            {isFirstTime ? t('login.setupTitle') : t('login.adminLogin')}
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            {isFirstTime ? t('login.setupDescription') : t('login.loginDescription')}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <Input
              id="password"
              type="password"
              allowTogglePassword
              iconType="password"
              label={isFirstTime ? t('login.adminPassword') : t('login.loginPassword')}
              placeholder={isFirstTime ? t('login.setupPasswordPlaceholder') : t('login.loginPasswordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              autoFocus
              autoComplete={isFirstTime ? 'new-password' : 'current-password'}
            />

            {isFirstTime && (
              <Input
                id="passwordConfirm"
                type="password"
                allowTogglePassword
                iconType="password"
                label={t('login.confirmPassword')}
                placeholder={t('login.confirmPasswordPlaceholder')}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                disabled={isSubmitting}
                autoComplete="new-password"
              />
            )}

            {error && (
              <SettingsAlert
                title={isFirstTime ? t('login.setupFailed') : t('login.validationFailed')}
                message={isParsedApiError(error) ? error.message : error}
                variant="error"
              />
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={isSubmitting}
              loadingText={isFirstTime ? t('login.setupSubmitting') : t('login.loginSubmitting')}
            >
              {isFirstTime ? t('login.setupSubmit') : t('login.loginSubmit')}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};

export default LoginPage;
